import { ACHIEVEMENTS, derive, localDay, type Context } from "./achievements";
import { answered, attempts, firstChances, recovered, repeated, RESULTS, skillProgress, subjectProgress, toReview, topicProgress } from "./attempts";
import { artFor } from "./art";
import { tally, unopposed } from "./engine";
import { cardOf, plateOf } from "./elements";
import { rewardOf } from "./rewards";
import type { GameEvent, MatchState } from "./types";

export const summary = (s: MatchState, online = false) => ({
  online, versus: !unopposed(s), tally: tally(s),
  id: s.id, date: localDay(s.createdAt), mode: s.config.mode, scoreA: s.scores.A, scoreB: s.scores.B,
  finished: s.phase === "finished",
  result: s.phase !== "finished" ? "In progress" : !s.seats.some((x) => x.team === "B") ? "Practice" : s.winner === "A" ? "Win" : s.winner === "B" ? "Loss" : "Tie",
});

const accuracy = (name: string, e: GameEvent[]) => ({ name, attempts: e.length, correct: e.filter((x) => x.correct).length });
function grouped(events: GameEvent[], key: (e: GameEvent) => string) {
  const m = new Map<string, GameEvent[]>();
  for (const e of events) {
    const k = key(e), group = m.get(k);
    if (group) group.push(e);
    else m.set(k, [e]);
  }
  return [...m].map(([name, list]) => accuracy(name, list));
}

/** `repeats`: this player's answers to questions they had heard before. Buzzing early on those proves nothing. */
export function momentsFor(s: MatchState, repeats: Set<GameEvent>) {
  const date = localDay(s.createdAt), out: { title: string; detail: string; date: string }[] = [];
  const add = (title: string, detail: string) => out.push({ title, detail, date });
  const deficit = Math.max(0, ...s.events.map((e) => e.before.B - e.before.A));
  const name = s.seats.find((x) => x.code === "A-C")?.name ?? "Captain";
  const score = `${s.scores.A}-${s.scores.B}`;
  if (s.winner === "A" && deficit >= 20) add("Comeback", `${s.teamNames.A} trailed by ${deficit} and won ${score}.`);
  if (s.winner === "A" && s.events.some((e) => e.tiebreaker)) add("Tiebreaker victory", `${s.teamNames.A} won the tiebreaker, ${score}.`);
  /** After someone else's early miss the question is read again, so part of it was already known. */
  const reread = (e: GameEvent) => s.events.some((x) => x.n < e.n && x.tossIndex === e.tossIndex && x.kind === e.kind);
  for (const e of s.events)
    if (e.seat === "A-C" && e.correct && e.interrupted && e.fraction !== null && e.fraction <= 0.3 && !repeats.has(e) && !reread(e))
      add("Early interrupt", `${name} answered ${e.qid} correctly after about ${Math.round(e.fraction * 100)}% of the reading.`);
  let run = 0, best = 0;
  for (const e of s.events.filter((x) => x.seat === "A-C")) best = Math.max(best, (run = e.correct ? run + 1 : 0));
  if (best >= 8) add("Long streak", `${name} gave ${best} correct answers in a row.`);
  return out;
}

/** `online`: the matches played in a room, which are resumed there and not in the arena. */
export function stats(all: MatchState[], online = new Set<string>()) {
  const list = attempts(all);
  const events = list.filter(answered).map((a) => a.event);
  const timed = events.filter((e) => e.msAfterRead !== null);
  const subtopics = grouped(events, (e) => e.subtopic);
  const played = new Set(list.map((a) => a.matchId)), newest = all.at(-1);
  const firsts = firstChances(list), repeats = repeated(list);
  const contested = all.filter((s) => s.phase === "finished" && s.seats.some((x) => x.team === "B"));
  return {
    attempts: events.length, correct: events.filter((e) => e.correct).length,
    mastered: new Set(events.filter((e) => e.correct).map((e) => e.qid)).size,
    missedCount: toReview(list).length,
    noBuzz: list.filter(RESULTS.nobuzz).length,
    firstTry: { name: "First try", attempts: firsts.tried, correct: firsts.right },
    firstChances: firsts, subjects: subjectProgress(list), skills: skillProgress(all, list),
    recovered: recovered(list).length,
    topics: topicProgress(list), byTopic: grouped(events, (e) => e.topic),
    tossup: accuracy("Toss-ups", events.filter((e) => e.kind === "tossup")),
    bonus: accuracy("Bonuses", events.filter((e) => e.kind === "bonus")),
    interrupts: accuracy("Interrupts", events.filter((e) => e.interrupted)),
    avgBuzzMs: timed.length ? Math.round(timed.reduce((n, e) => n + e.msAfterRead!, 0) / timed.length) : null,
    bySubject: grouped(events, (e) => e.subject), bySubtopic: subtopics,
    byDay: grouped(events, (e) => localDay(e.at)),
    // Needs at least five attempts before a subtopic is called weak.
    weakSubtopics: subtopics.filter((x) => x.attempts >= 5 && x.correct / x.attempts < 0.6).sort((a, b) => a.correct / a.attempts - b.correct / b.attempts).slice(0, 5),
    wins: contested.filter((s) => s.winner === "A").length, losses: contested.filter((s) => s.winner === "B").length,
    recentMatches: [...all].reverse().filter((s) => played.has(s.id)).slice(0, 15).map((s) => summary(s, online.has(s.id))),
    // The newest session, if it was left before its first question was over.
    unfinished: newest && newest.phase !== "finished" && !played.has(newest.id) ? summary(newest, online.has(newest.id)) : null,
    moments: [...all].reverse().filter((s) => s.phase === "finished").flatMap((s) => momentsFor(s, repeats)).slice(0, 20),
  };
}

/** What everyone sees beside a player's name. Rooms leave the artwork out, because they send this on every update. */
export function flairView(id: string | null | undefined, withArt = true) {
  const a = id ? ACHIEVEMENTS.find((x) => x.id === id) : undefined;
  return a ? { id: a.id, title: a.title, tier: a.tier, category: a.category, art: withArt ? artFor(a.id) : null } : null;
}

/** Locked hidden achievements carry no title, requirement or progress. */
export function achievementList(
  context: Context, unlocks: { achievementId: string; unlockedAt: Date; times: number }[],
  holders: { id: string; n: number }[], players: number,
) {
  const d = derive(context);
  return ACHIEVEMENTS.map((a) => {
    const u = unlocks.find((x) => x.achievementId === a.id);
    const secret = a.hidden && !u;
    const progressive = !secret && !a.unavailable && a.target > 1;
    return {
      id: a.id, category: a.category, hidden: a.hidden, unlocked: !!u,
      title: secret ? null : a.title, description: secret ? null : a.description, hint: secret ? a.hint : null,
      tier: a.tier, icon: secret ? "locked" : a.icon,
      card: secret ? null : cardOf(a.id), reward: rewardOf(a.id), plate: plateOf(a.id),
      art: secret ? null : artFor(a.id), // locked hidden artwork never leaves the server
      progress: progressive ? Math.min(a.target, u ? a.target : a.progress(d)) : null, target: progressive ? a.target : null,
      unlockedAt: u ? u.unlockedAt.toISOString() : null, timesEarned: u?.times ?? 0,
      // Rarity is only meaningful with enough players.
      rarityPercent: players >= 20 ? Math.round((1000 * (holders.find((h) => h.id === a.id)?.n ?? 0)) / players) / 10 : null,
      unavailableReason: secret ? (a.unavailable ? "Not yet available." : null) : a.unavailable,
    };
  });
}
