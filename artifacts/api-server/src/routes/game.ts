import { randomUUID } from "node:crypto";
import path from "node:path";
import { Router, type IRouter, type Request, type Response } from "express";
import { whoAsks } from "../lib/owner";
import { and, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { db, matchesTable, playersTable, unlocksTable } from "@workspace/db";
import { CreateMatchBody, CreatePlayerBody, ListAttemptsQueryParams, MatchActionBody, PreviewMatchBody, RecordProfileEventBody, TagMissBody, UpdatePlayerBody } from "@workspace/api-zod";
import { byId, inSubject, questions, SUBJECTS } from "../game/bank";
import { attempts, answered, repeated, history as questionHistory, MISS_TAGS, RESULTS, tagKey, toReview } from "../game/attempts";
import { buildQueue, candidates, isOfficial, rng, seenIn, similarPlan, type History } from "../game/select";
import { apply, currentQuestion, EARLY_BUZZ, loadQuestion, RuleError, unopposed } from "../game/engine";
import { view } from "../game/view";
import { ACHIEVEMENTS, resetFacts, type Facts } from "../game/achievements";
import { award, findPlayer, HttpError, localDay, notice, playerView, records, states, type Player } from "../game/store";
import { artFor } from "../game/art";
import { cardOf, ownsBanner, ownsFrame, worn } from "../game/elements";
import { DAILY_POINTS, dailyResults, dailyScore, streaks } from "../game/daily";
import { ownsReward } from "../game/rewards";
import { hasSkill, SKILL_SHELF, skillPlan } from "../game/skills";
import { speechify } from "../speech/normalize";
import { prefetchParts, Rank, synth, synthPart, type Clip } from "../speech/tts";
import { DEFAULT_VOICE, PHRASES, VOICES, voiceId } from "../speech/voices";
import { achievementList, stats, summary, momentsFor } from "../game/stats";
import type { MatchConfig, MatchState, Question, Seat } from "../game/types";

const router: IRouter = Router();
function history(all: MatchState[]): History {
  const list = attempts(all);
  return {
    seen: seenIn(all),
    missed: new Set(toReview(list).map((a) => a.question.id)),
    answered: new Set(list.filter(answered).map((a) => a.question.id)),
  };
}

/** Renders the lines a match is about to need, so the moderator does not hesitate. */
function rehearse(s: MatchState) {
  if (s.phase === "finished" || s.config.presentation === "text") return;
  const voice = voiceId(s.config.voice);
  prefetchParts(voice, s.announcement, Rank.Soon);
  const current = currentQuestion(s);
  if (current) prefetchParts(voice, current.speech, Rank.Soon);
  for (const id of [s.queue[s.index]?.[1], ...(s.queue[s.index + 1] ?? [])]) {
    const q = id ? byId.get(id) : undefined;
    if (q) prefetchParts(voice, q.speech);
  }
  // Newer than the published recordings, so it is made once, before it is needed.
  if (unopposed(s)) prefetchParts(voice, EARLY_BUZZ);
  // Only team names the players chose are not recorded.
  for (const team of Object.values(s.teamNames)) prefetchParts(voice, `Four points to ${team}.`);
}

// ---------------------------------------------------------------- moderator voice
async function sendClip(res: Response, clip: Promise<Clip>) {
  let file: string;
  try {
    file = (await clip).file;
  } catch (err) {
    res.req.log.error({ err }, "Speech rendering failed");
    throw new HttpError(503, "The moderator voice is unavailable right now.");
  }
  res.sendFile(file, { dotfiles: "allow", headers: { "Cache-Control": "no-store", "Content-Type": "audio/mpeg" } });
}
const SAMPLE = "Toss-up, Chemistry, short answer. What is the chemical formula for sulfuric acid? Bonus: to the nearest whole number, what is the square root of 150?";

router.get("/voices", (_req, res) => {
  res.json(VOICES.map((v) => ({ ...v, previewUrl: `/api/voices/${v.id}/preview`, isDefault: v.id === DEFAULT_VOICE })));
});
router.get("/voices/phrase/:phrase", async (req, res) => {
  const text = PHRASES[req.params.phrase];
  if (!text) throw new HttpError(404, "Unknown phrase");
  await sendClip(res, synth(voiceId(req.query.voice), text));
});
router.get("/voices/:voiceId/preview", async (req, res) => {
  if (voiceId(req.params.voiceId) !== req.params.voiceId) throw new HttpError(404, "Unknown voice");
  await sendClip(res, synth(req.params.voiceId, SAMPLE));
});

// ---------------------------------------------------------------- question bank
/** How many questions that can be asked each set holds, by kind. */
const bySet = (own: Question[]) => {
  const n = (fits: (q: Question) => boolean) => Object.fromEntries(count(own.filter((q) => fits(q) && !q.skipScoring), (q) => String(q.set)).map((x) => [x.name, x.count]));
  return { tossups: n((q) => q.kind === "tossup"), bonuses: n((q) => q.kind === "bonus"), official: n((q) => q.kind === "tossup" && !q.caution) };
};
const count = <T>(items: T[], key: (t: T) => string) => {
  const m = new Map<string, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + 1);
  return [...m].map(([name, count]) => ({ name, count }));
};

const topicsOf = (own: Question[]) => count(own, (q) => q.topic).map((t) => {
  const inTopic = own.filter((q) => q.topic === t.name);
  return { ...t, ...bySet(inTopic), subtopics: count(inTopic, (q) => q.subtopic).map((s) => ({ ...s, ...bySet(inTopic.filter((q) => q.subtopic === s.name)) })) };
});

router.get("/bank/summary", (_req, res) => {
  res.json({
    total: questions.length,
    subjects: SUBJECTS.map((name) => {
      const own = questions.filter((q) => q.subject === name);
      return {
        name, count: own.length, tossups: own.filter((q) => q.kind === "tossup").length, bonuses: own.filter((q) => q.kind === "bonus").length,
        topics: topicsOf(own),
        // Topics of other subjects that a practice on this one can reach.
        alsoTopics: topicsOf(questions.filter((q) => q.subject !== name && inSubject(q, name))),
      };
    }),
    sets: [...new Set(questions.map((q) => q.set))].sort((a, b) => a - b),
    rounds: [...new Set(questions.map((q) => q.round))].sort((a, b) => a - b),
    cautionCount: questions.filter((q) => q.caution).length,
    importIssues: [
      { name: "Voice reading may be inaccurate (low text-recognition confidence)", count: questions.filter((q) => q.ocrConfidence < 85).length },
      { name: "On the caution list", count: questions.filter((q) => q.caution).length },
    ],
  });
});

/** Every scientific skill, how many questions it has, and its study cards, which can be read without missing a question first. */
router.get("/skills", (_req, res) => {
  res.json(SKILL_SHELF);
});

router.get("/questions", (req, res) => {
  const f = req.query as Record<string, string | undefined>;
  const search = f.search?.toLowerCase();
  const found = questions.filter((q) =>
    (!f.subject || q.subject === f.subject) && (!f.subtopic || q.subtopic === f.subtopic) && (!f.set || q.set === Number(f.set)) &&
    (!f.round || q.round === Number(f.round)) && (!f.kind || q.kind === f.kind) && (!f.format || q.format === f.format) && (!f.skill || hasSkill(q, Number(f.skill))) &&
    (!search || q.id.toLowerCase().includes(search) || q.speech.toLowerCase().includes(search) ||
      q.answer.toLowerCase().includes(search) || !!q.validatedAnswer?.toLowerCase().includes(search)));
  const page = Math.max(1, Math.floor(Number(f.page)) || 1), pageSize = 40;
  res.json({
    total: found.length, page, pageSize,
    items: found.slice((page - 1) * pageSize, page * pageSize).map((q) => ({
      id: q.id, subject: q.subject, topic: q.topic, subtopic: q.subtopic, set: q.set, round: q.round, number: q.number,
      kind: q.kind, format: q.format, caution: q.caution, preview: q.speech.replace(/\s+/g, " ").slice(0, 150),
    })),
  });
});

router.get("/questions/:questionId", (req, res) => {
  const q = byId.get(req.params.questionId);
  if (!q) throw new HttpError(404, "Question not found");
  res.json({ ...q, text: q.speech, imageUrl: `/api/question-images/${q.id}.png` });
});

/** A question read again after it is over, sentence by sentence as in a match. */
router.get("/questions/:questionId/audio", (req, res) => {
  const q = byId.get(req.params.questionId);
  if (!q) throw new HttpError(404, "Question not found");
  prefetchParts(voiceId(req.query.voice), q.speech, Rank.Soon);
  res.set("Cache-Control", "no-store").json({ parts: speechify(q.speech).map((s) => s.length) });
});
router.get("/questions/:questionId/audio/:part", async (req, res) => {
  const q = byId.get(req.params.questionId);
  const sentence = q && speechify(q.speech)[Number(req.params.part)];
  if (!sentence) throw new HttpError(404, "Nothing to read");
  await sendClip(res, synthPart(voiceId(req.query.voice), sentence));
});

router.get("/question-images/:file", (req, res) => {
  const id = req.params.file.replace(/\.png$/, "");
  if (!byId.has(id)) throw new HttpError(404, "Image not found");
  res.sendFile(path.resolve(__dirname, "../data/images", `${id}.png`), { maxAge: "1d" });
});

// ---------------------------------------------------------------- players
router.post("/players", async (req, res) => {
  const body = CreatePlayerBody.parse(req.body);
  const [p] = await db.insert(playersTable).values({ id: randomUUID(), nickname: body.nickname, initials: body.initials.toUpperCase() }).returning();
  res.status(201).json(await playerView(p!));
});
router.get("/players/:playerId", async (req, res) => {
  res.json(await playerView(await findPlayer(req.params.playerId)));
});
router.patch("/players/:playerId", async (req, res) => {
  const body = UpdatePlayerBody.parse(req.body);
  const next = await db.transaction(async (tx) => {
    // Locked, so simultaneous updates and profile events never undo each other.
    const [p] = await tx.select().from(playersTable).where(eq(playersTable.id, req.params.playerId)).for("update");
    if (!p) throw new HttpError(404, "Player not found");
    const facts = { ...(p.facts as Facts) };
    if (body.nickname && body.nickname !== p.nickname) facts.nicknameChanges = (facts.nicknameChanges ?? 0) + 1;
    if (body.flair) {
      const [owned] = await tx.select().from(unlocksTable).where(and(eq(unlocksTable.playerId, p.id), eq(unlocksTable.achievementId, body.flair)));
      if (!owned) throw new HttpError(409, "Unlock this achievement before showing it.");
    }
    if (body.flair !== undefined) facts.flair = body.flair ?? undefined;
    // A page opened before banners had their own place still sends one as a frame.
    if (body.frame?.startsWith("plate-")) { body.banner = body.frame.slice(6); body.frame = undefined; }
    if (body.frame || body.banner) {
      const mine = await tx.select({ id: unlocksTable.achievementId }).from(unlocksTable).where(eq(unlocksTable.playerId, p.id));
      const ids = mine.map((u) => u.id);
      if (body.frame && !ownsFrame(body.frame, ids)) throw new HttpError(409, "Earn this frame before using it.");
      if (body.banner && !ownsBanner(body.banner, ids)) throw new HttpError(409, "Earn this banner before using it.");
    }
    Object.assign(facts, { frame: undefined, banner: undefined }, worn(facts));
    if (body.frame !== undefined) facts.frame = body.frame ?? undefined;
    if (body.banner !== undefined) facts.banner = body.banner ?? undefined;
    for (const [kind, key] of [["buzzer", "buzzer"], ["name", "nameStyle"]] as const) {
      const wanted = body[key];
      if (wanted) {
        const mine = await tx.select({ id: unlocksTable.achievementId }).from(unlocksTable).where(eq(unlocksTable.playerId, p.id));
        if (!ownsReward(kind, wanted, mine.map((u) => u.id))) throw new HttpError(409, "Earn the award that gives this first.");
      }
      if (wanted !== undefined) facts[key] = wanted ?? undefined;
    }
    const [updated] = await tx.update(playersTable).set({
      nickname: body.nickname ?? p.nickname, initials: body.initials?.toUpperCase() ?? p.initials,
      color: body.color ?? p.color, pinned: body.pinnedAchievements?.slice(0, 6) ?? p.pinned, facts: { ...facts },
    }).where(eq(playersTable.id, p.id)).returning();
    await award(tx, updated!);
    return updated!;
  });
  res.json(await playerView(next));
});
/** Results count from this moment on. No match is deleted, and badges already earned are stored first, so none is lost. */
router.post("/players/:playerId/reset", async (req, res) => {
  const next = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(playersTable).where(eq(playersTable.id, req.params.playerId)).for("update");
    if (!p) throw new HttpError(404, "Player not found");
    await award(tx, p);
    // The database's clock, which also dates the matches.
    const { rows } = await tx.execute<{ at: string }>(sql`select clock_timestamp()::text as at`);
    const [updated] = await tx.update(playersTable).set({ facts: { ...resetFacts(p.facts as Facts, rows[0]!.at) } }).where(eq(playersTable.id, p.id)).returning();
    return updated!;
  });
  res.json(await playerView(next));
});
/** Badge artwork for rooms, which send only the id. Hidden artwork is served only while someone wears it. */
router.get("/flair/:achievementId", async (req, res) => {
  const a = ACHIEVEMENTS.find((x) => x.id === req.params.achievementId);
  const shown = a && (!a.hidden || (await db.select({ id: playersTable.id }).from(playersTable).where(sql`${playersTable.facts}->>'flair' = ${a.id}`).limit(1)).length);
  if (!shown) throw new HttpError(404, "Badge not found");
  res.set("Cache-Control", "private, max-age=86400").json({ art: artFor(a.id) });
});
router.get("/players/:playerId/stats", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  const own = await records(p.id);
  res.json(stats(own.map((r) => r.state), new Set(own.filter((r) => r.record.people).map((r) => r.state.id))));
});
/** The questions behind the numbers: one match, one topic, everything missed, and so on. */
router.get("/attempts", async (req, res) => {
  const { playerId, ...f } = ListAttemptsQueryParams.parse(req.query);
  const p = await findPlayer(playerId);
  res.json(questionHistory(await states(p.id), f, (p.facts as Facts).missTags));
});
const TAGS_KEPT = 2000;
router.post("/players/:playerId/miss-tags", async (req, res) => {
  const body = TagMissBody.parse(req.body);
  await db.transaction(async (tx) => {
    const [p] = await tx.select().from(playersTable).where(eq(playersTable.id, req.params.playerId)).for("update");
    if (!p) throw new HttpError(404, "Player not found");
    const a = attempts(await states(p.id, tx)).find((x) => x.matchId === body.matchId && x.event.n === body.event);
    if (!a || (!RESULTS.missed(a) && !RESULTS.nobuzz(a))) throw new HttpError(404, "Missed question not found");
    const { [tagKey(a)]: _old, ...rest } = (p.facts as Facts).missTags ?? {};
    const tag = MISS_TAGS.find((t) => t === body.tag);
    const missTags = Object.fromEntries([...Object.entries(rest), ...(tag ? [[tagKey(a), tag]] : [])].slice(-TAGS_KEPT));
    await tx.update(playersTable).set({ facts: { ...(p.facts as Facts), missTags } }).where(eq(playersTable.id, p.id));
  });
  res.json({ tag: body.tag });
});
router.get("/players/:playerId/achievements", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  await db.transaction((tx) => award(tx, p)); // awards added since the last match count past matches too
  const unlocks = await db.select().from(unlocksTable).where(eq(unlocksTable.playerId, p.id));
  const holders = await db.select({ id: unlocksTable.achievementId, n: sql<number>`count(*)::int` }).from(unlocksTable).groupBy(unlocksTable.achievementId);
  const [{ n: players }] = (await db.select({ n: sql<number>`count(distinct ${matchesTable.playerId})::int` }).from(matchesTable).where(eq(matchesTable.finished, true))) as [{ n: number }];
  res.json(achievementList({ matches: (await records(p.id)).map((r) => r.record), facts: p.facts as Facts, unlocked: new Set(unlocks.map((u) => u.achievementId)) }, unlocks, holders, players));
});
router.post("/players/:playerId/events", async (req, res) => {
  const body = RecordProfileEventBody.parse(req.body);
  const newAchievements = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(playersTable).where(eq(playersTable.id, req.params.playerId)).for("update");
    if (!p) throw new HttpError(404, "Player not found");
    const facts: Facts = { ...(p.facts as Facts) };
    const addTo = (list: string[] | undefined, v: string | undefined) => (v ? [...new Set([...(list ?? []), v])].slice(0, 100) : (list ?? []));
    if (body.type === "dark_mode") facts.darkMode = true;
    if (body.type === "calibrated") facts.calibrated = true;
    if (body.type === "version_page") facts.versionPage = true;
    if (body.type === "secret_found") facts.secretFound = true;
    if (body.type === "voice_used") { facts.voices = addTo(facts.voices, VOICES.find((v) => v.id === body.value)?.id); facts.voiceTotal = body.total ?? facts.voiceTotal; }
    if (body.type === "bank_explored" && SUBJECTS.includes(body.value ?? "")) facts.categories = addTo(facts.categories, body.value);
    await tx.update(playersTable).set({ facts: { ...facts } }).where(eq(playersTable.id, p.id));
    return award(tx, { ...p, facts: { ...facts } });
  });
  res.json({ newAchievements });
});
/** Today's daily scores of the people this player has shared a room with. Nobody else is listed. */
async function friendScores(playerId: string, date: string) {
  const shared = await db.select({ participants: matchesTable.participants }).from(matchesTable).where(sql`jsonb_exists(${matchesTable.participants}, ${playerId})`);
  const ids = [...new Set(shared.flatMap((m) => Object.keys(m.participants ?? {})))].filter((id) => id !== playerId);
  if (!ids.length) return [];
  const rows = await db.select({ playerId: matchesTable.playerId, nickname: playersTable.nickname, state: matchesTable.state }).from(matchesTable)
    .innerJoin(playersTable, eq(playersTable.id, matchesTable.playerId))
    .where(and(inArray(matchesTable.playerId, ids), eq(matchesTable.finished, true), isNull(matchesTable.participants),
      gte(matchesTable.createdAt, new Date(Date.now() - 36 * 3600_000)), sql`${matchesTable.state}->'config'->>'mode' = 'daily'`))
    .orderBy(matchesTable.createdAt);
  const first = new Map<string, { nickname: string; score: number }>();
  for (const r of rows) {
    const s = r.state as MatchState;
    if (localDay(s.createdAt) === date && !first.has(r.playerId)) first.set(r.playerId, { nickname: r.nickname, score: dailyScore(s.events) });
  }
  return [...first.values()].sort((a, b) => b.score - a.score).slice(0, 20);
}
router.get("/players/:playerId/daily", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  const date = localDay(Date.now());
  const isDaily = (s: MatchState) => s.config.mode === "daily";
  const daily = (await states(p.id)).filter(isDaily);
  const finished = daily.filter((s) => s.phase === "finished");
  // Today's is done even if the player has reset their progress since.
  const first = (await states(p.id, db, true)).find((s) => isDaily(s) && s.phase === "finished" && localDay(s.createdAt) === date);
  const results = first ? dailyResults(first.events) : null;
  const streak = streaks(finished.map((s) => localDay(s.createdAt)), date);
  res.json({
    date, questionCount: DAILY_POINTS.length, completed: !!first, results, score: first ? dailyScore(first.events) : null,
    correct: results ? results.filter(Boolean).length : null, streak: streak.current, bestStreak: streak.best,
    friends: await friendScores(p.id, date),
    history: daily.reverse().slice(0, 30).map((s) => ({ ...summary(s), scoreA: dailyScore(s.events) })),
  });
});

// ---------------------------------------------------------------- matches
function seatsFor(config: MatchConfig, player: Player): Seat[] {
  const solo = ["solo", "quick", "review", "daily", "tossups", "bonuses"].includes(config.mode);
  let input = config.seats ?? [];
  if (config.mode === "daily") input = [];
  if (!input.length && !solo)
    input = [{ code: "A-C", type: "human", name: player.nickname }, ...["A-1", "A-2", "A-3", "B-C", "B-1", "B-2", "B-3"].map((code) => ({ code, type: "computer" as const, name: `Computer ${code}` }))];
  const byCode = new Map(input.map((s) => [s.code, s]));
  byCode.set("A-C", { code: "A-C", type: "human", name: byCode.get("A-C")?.name || player.nickname });
  return [...byCode.values()].map((s) => ({ code: s.code, team: s.code[0] as "A" | "B", type: s.type, name: s.name.slice(0, 24) || s.code }))
    .sort((a, b) => a.team.localeCompare(b.team) || "C123".indexOf(a.code.slice(2)) - "C123".indexOf(b.code.slice(2)));
}

/** One daily a day: starting again continues, or shows, the match already begun. The lock makes simultaneous starts agree. */
async function startDaily(s: MatchState) {
  return db.transaction(async (tx) => {
    await tx.select({ id: playersTable.id }).from(playersTable).where(eq(playersTable.id, s.playerId)).for("update");
    const begun = (await states(s.playerId, tx, true)).find((m) => m.config.mode === "daily" && localDay(m.createdAt) === localDay(s.createdAt));
    if (!begun) await tx.insert(matchesTable).values({ id: s.id, playerId: s.playerId, state: s });
    return begun ?? s;
  });
}

const wantedCount = (config: MatchConfig) =>
  isOfficial(config.mode) ? 60 : config.mode === "daily" ? DAILY_POINTS.length : (config.questionCount ?? (config.mode === "quick" ? 10 : 20));

/** How many questions a session could draw on, shown before it starts. */
router.post("/matches/preview", async (req, res) => {
  const body = PreviewMatchBody.parse(req.body);
  const config = body.config as MatchConfig;
  const player = await findPlayer(body.playerId);
  const past = history(await states(player.id)), wanted = wantedCount(config);
  const { pool } = candidates(config, past);
  const names = config.subjects?.length ? [...new Set(config.subjects.filter((s) => s.percent > 0).map((s) => s.name))] : SUBJECTS;
  res.json({
    available: pool.length, heard: pool.filter((q) => past.seen.has(q.id)).length, selected: Math.min(pool.length, wanted), similar: similarPlan(config, past, wanted), skills: skillPlan(config, pool, wanted),
    subjects: names.map((name) => ({ name, count: pool.filter((q) => (config.subjects?.length ? inSubject(q, name) : q.subject === name)).length })).filter((s) => s.count),
  });
});

router.post("/matches", async (req, res) => {
  const body = CreateMatchBody.parse(req.body);
  const player = await findPlayer(body.playerId);
  const config = body.config as MatchConfig;
  if (config.mode === "daily") Object.assign(config, { difficulty: "varsity" });
  // Written questions are an explicit option in custom practice, and in going over missed questions again; everything else is listen-only.
  if (config.mode !== "custom" && config.mode !== "review") config.presentation = "voice";
  if (config.presentation === "voice") config.audioEnabled = true;
  const id = randomUUID(), now = Date.now();
  const halfMs = config.mode === "regional" ? 8 * 60_000 : config.mode === "national" ? 10 * 60_000 : null;
  const wanted = wantedCount(config);
  const past = history(await states(player.id));
  const queue = buildQueue(config, past, config.mode === "daily" ? `daily-${localDay(now)}` : id, wanted);
  if (!queue.length) throw new HttpError(400, "No questions match these filters.");
  const s: MatchState = {
    id, version: 1, playerId: player.id, createdAt: new Date(now).toISOString(), config, phase: "ready",
    seats: seatsFor(config, player), scores: { A: 0, B: 0 }, teamNames: { A: config.teamAName?.slice(0, 30) || "Team A", B: config.teamBName?.slice(0, 30) || "Team B" },
    queue, index: 0, current: "tossup", locked: [], recognized: null, bonusTeam: null, readingStarted: false, readingDone: false,
    restartReading: false, buzz: null, buzzedTeams: [], half: 1, halfMs, clockStartedAt: null, tiebreakStart: null, bots: {},
    pending: null, lastResult: null, announcement: "", events: [], log: [], newAchievements: [], unlockedThisMatch: [],
    corrections: 0, violations: 0, winner: null, finishedAt: null, moments: [],
  };
  const bonusOnly = queue[0]![0] === null;
  loadQuestion(s, bonusOnly ? "bonus" : "tossup", now, rng(`${id}-0`));
  if (bonusOnly) { s.bonusTeam = "A"; s.recognized = "A-C"; }
  let started = s;
  if (config.mode === "daily") started = await startDaily(s);
  else await db.insert(matchesTable).values({ id, playerId: player.id, state: s });
  rehearse(started);
  res.status(201).json(view(started));
});

/** A practice session is for the player who began it. Anyone else holding its address is turned away. */
function ownState(row: typeof matchesTable.$inferSelect | undefined, req: Pick<Request, "headers">) {
  if (!row || row.participants) throw new HttpError(404, "Match not found");
  const who = whoAsks(row.playerId, req.headers.authorization);
  if (who === "unknown") throw new HttpError(401, "Reload this page to continue.");
  if (who === "other") throw new HttpError(403, "This practice belongs to another player.");
  return row.state as MatchState;
}

router.get("/matches/:matchId", async (req, res) => {
  const [row] = await db.select().from(matchesTable).where(eq(matchesTable.id, req.params.matchId));
  res.set("Cache-Control", "no-store").json(view(ownState(row, req)));
});

async function lineOf(req: Request<{ matchId: string; kind: string }>) {
  const { matchId, kind } = req.params;
  const [row] = await db.select().from(matchesTable).where(eq(matchesTable.id, matchId));
  const s = ownState(row, req);
  const text = kind === "question" ? currentQuestion(s)?.speech : s.announcement;
  if (!text) throw new HttpError(404, "Nothing to read");
  return text;
}
/** How a line is split for playback: the length of each sentence, never its words. */
router.get("/matches/:matchId/audio/:kind", async (req, res) => {
  const text = await lineOf(req);
  prefetchParts(voiceId(req.query.voice), text, Rank.Next);
  res.set("Cache-Control", "no-store").json({ parts: speechify(text).map((s) => s.length) });
});
router.get("/matches/:matchId/audio/:kind/:part", async (req, res) => {
  const sentence = speechify(await lineOf(req))[Number(req.params.part)];
  if (!sentence) throw new HttpError(404, "Nothing to read");
  await sendClip(res, synthPart(voiceId(req.query.voice), sentence));
});

router.post("/matches/:matchId/actions", async (req, res) => {
  const action = MatchActionBody.parse(req.body);
  const state = await db.transaction(async (tx) => {
    // The row lock makes the first buzz to arrive win; later ones see the new state and are refused.
    const [row] = await tx.select().from(matchesTable).where(eq(matchesTable.id, req.params.matchId)).for("update");
    const s = ownState(row, req);
    const now = Date.now(), random = rng(`${s.id}-${s.version}`);
    const events = s.events.length;
    apply(s, action, now, random, () => {
      const used = new Set(s.queue.flat());
      return buildQueue({ ...s.config, questionCount: 100 }, history([s]), `${s.id}-tie-${s.index}`, 100)
        .filter(([t]) => t && !used.has(t)).slice(0, 5).map(([t]) => [t!, null] as [string, null]);
    });
    s.version++;
    const finished = s.phase === "finished";
    if (finished) s.moments = momentsFor(s, repeated(attempts([...(await states(s.playerId, tx)).filter((m) => m.id !== s.id), s])));
    await tx.update(matchesTable).set({ state: s, finished }).where(eq(matchesTable.id, s.id));
    if (s.events.length > events || finished) {
      const player = await findPlayer(s.playerId, tx);
      const found = await award(tx, player);
      const earlier = s.unlockedThisMatch;
      s.unlockedThisMatch = [...earlier, ...found.map((f) => f.id)];
      // The results screen repeats everything earned during the match.
      s.newAchievements = finished
        ? ACHIEVEMENTS.filter((a) => s.unlockedThisMatch.includes(a.id)).map(notice)
        : found;
      await tx.update(matchesTable).set({ state: s }).where(eq(matchesTable.id, s.id));
    }
    return s;
  });
  rehearse(state);
  res.json(view(state));
});

export default router;
