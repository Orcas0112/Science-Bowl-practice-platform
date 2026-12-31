import { byId, inSubject, questions, SUBJECTS } from "../game/bank";
import { apply, currentQuestion, eligibleTeams, loadQuestion, reviewer, RuleError } from "../game/engine";
import { buildQueue, seenIn, type History } from "../game/select";
import { view, withChoice } from "../game/view";
import { artFor } from "../game/art";
import type { Facts } from "../game/achievements";
import { bannerView, frameView, worn } from "../game/elements";
import { flairView } from "../game/stats";
import type { MatchConfig, MatchState, Seat, Team, Unlock } from "../game/types";
import { advanceFlow, buzz, closing, idle, HOST_AWAY_MS, plan, RULING_MS, type Flow, type Timing } from "./flow";

export const CODES = ["A-C", "A-1", "A-2", "A-3", "B-C", "B-1", "B-2", "B-3"];

export interface RoomSettings {
  format: "friendly" | "regional" | "national"; questionCount: number; subjects: string[];
  answerMethod: "typed" | "spoken"; answerSeconds: number; difficulty: "rookie" | "varsity" | "champion";
  fillBots: boolean; moderator: "auto" | "human"; teamAName: string; teamBName: string; voice: string; speed: number;
  /** Limits the match to one topic of its one subject. Rooms from before topics do not have it. */
  topic?: string;
}
export interface Member { id: string; playerId: string; nickname: string; initials: string; seat: string | null; ready: boolean; flair?: string; frame?: string; banner?: string; buzzer?: string; nameStyle?: string }
export interface RoomState {
  code: string; version: number; hostPlayerId: string; settings: RoomSettings; members: Member[];
  status: "lobby" | "playing" | "finished"; matchId: string | null; flow: Flow | null;
  participants: Record<string, string> | null; unlocks: Record<string, Unlock[]>;
}
type Person = { id: string; nickname: string; initials: string; facts?: Facts };
export interface RoomRequest {
  playerId: string; type: string; seat?: string; memberId?: string; ready?: boolean; answer?: string; correct?: boolean;
  settings?: RoomSettings; team?: Team; points?: number;
}

const DEFAULTS: RoomSettings = {
  format: "friendly", questionCount: 10, subjects: [], answerMethod: "typed", answerSeconds: 8, difficulty: "varsity",
  fillBots: false, moderator: "auto", teamAName: "Team A", teamBName: "Team B", voice: "af_heart", speed: 1,
};

/** The toss-ups on one topic of a subject. */
const tossupsOn = (subject: string | undefined, topic: string) =>
  questions.filter((q) => q.kind === "tossup" && !q.skipScoring && q.topic === topic && !!subject && inSubject(q, subject)).length;

function clean({ topic, ...s }: RoomSettings): RoomSettings {
  const subjects = SUBJECTS.filter((x) => s.subjects.includes(x));
  return {
    ...s, subjects,
    // A topic belongs to its one subject, so it goes when the host picks others.
    ...(topic && subjects.length === 1 && tossupsOn(subjects[0], topic) ? { topic } : {}),
    teamAName: s.teamAName.trim().slice(0, 30) || "Team A",
    teamBName: s.teamBName.trim().slice(0, 30) || "Team B",
  };
}

/** What a new room starts with: the settings sent along, or the usual ones on one subject, or on one topic of it. */
export function openingSettings(settings?: RoomSettings, subject?: string, topic?: string): Partial<RoomSettings> | undefined {
  if (subject && !SUBJECTS.includes(subject)) throw new RuleError("There is no such subject.");
  if (topic && !tossupsOn(subject, topic)) throw new RuleError("There is no such topic.");
  return settings ?? (subject ? { subjects: [subject], topic } : undefined);
}

export function createRoom(code: string, host: Person, settings: Partial<RoomSettings> | undefined, memberId: string): RoomState {
  const room: RoomState = {
    code, version: 1, hostPlayerId: host.id, settings: clean({ ...DEFAULTS, ...settings }), members: [], status: "lobby",
    matchId: null, flow: null, participants: null, unlocks: {},
  };
  joinRoom(room, host, memberId);
  return room;
}

/** How a player chose to appear and sound to others. */
const look = (f?: Facts) => ({ flair: f?.flair, ...worn(f), buzzer: f?.buzzer, nameStyle: f?.nameStyle });

/** Joining again with the same profile restores the same place, which is how reconnection works. */
export function joinRoom(room: RoomState, player: Person, memberId: string) {
  const existing = room.members.find((m) => m.playerId === player.id);
  if (existing) return void Object.assign(existing, { nickname: player.nickname, initials: player.initials, ...look(player.facts) });
  if (room.members.length >= 30) throw new RuleError("This room is full.");
  const human = room.settings.moderator === "human" && player.id === room.hostPlayerId;
  const open = room.status === "lobby" && !human ? ["A-C", "B-C", "A-1", "B-1", "A-2", "B-2", "A-3", "B-3"].find((c) => !room.members.some((m) => m.seat === c)) : undefined;
  room.members.push({ id: memberId, playerId: player.id, nickname: player.nickname, initials: player.initials, seat: open ?? null, ready: false, ...look(player.facts) });
}

const roleOf = (room: RoomState, m: Member) =>
  room.settings.moderator === "human" && m.playerId === room.hostPlayerId ? ("moderator" as const) : m.seat ? ("player" as const) : ("spectator" as const);

export function startBlocker(room: RoomState): string | null {
  const seated = room.members.filter((m) => m.seat);
  if (!seated.length) return "At least one person needs a seat.";
  if (!room.settings.fillBots && (!seated.some((m) => m.seat!.startsWith("A")) || !seated.some((m) => m.seat!.startsWith("B"))))
    return "Both teams need a player, or turn on computer players.";
  const waiting = seated.filter((m) => !m.ready && m.playerId !== room.hostPlayerId);
  if (waiting.length) return `Waiting for ${waiting.map((m) => m.nickname).join(", ")} to be ready.`;
  return null;
}

function start(room: RoomState, now: number, random: () => number, past: History, id: string): MatchState {
  const why = startBlocker(room);
  if (why) throw new RuleError(why);
  const s = room.settings;
  const seated = room.members.filter((m) => m.seat);
  const seats: Seat[] = CODES.flatMap((code) => {
    const person = seated.find((m) => m.seat === code);
    if (!person && !s.fillBots) return [];
    return [{ code, team: code[0] as Team, type: person ? ("human" as const) : ("computer" as const), name: person?.nickname ?? `Computer ${code}` }];
  });
  const halfMs = s.format === "regional" ? 8 * 60_000 : s.format === "national" ? 10 * 60_000 : null;
  const config: MatchConfig = {
    mode: s.format === "friendly" ? "custom" : s.format, presentation: "voice", answerMethod: s.answerMethod, difficulty: s.difficulty,
    subjects: s.subjects.map((name) => ({ name, percent: 100 / s.subjects.length })), answerSeconds: s.answerSeconds,
    ...(s.topic ? { topics: [s.topic] } : {}),
    questionCount: halfMs ? 60 : s.questionCount, audioEnabled: true, voice: s.voice,
  };
  const queue = buildQueue(config, past, id, config.questionCount!);
  if (!queue.length) throw new RuleError("No questions match these settings.");
  const match: MatchState = {
    id, version: 1, playerId: room.hostPlayerId, createdAt: new Date(now).toISOString(), config, phase: "ready",
    seats, scores: { A: 0, B: 0 }, teamNames: { A: s.teamAName, B: s.teamBName }, queue, index: 0, current: "tossup", locked: [],
    recognized: null, bonusTeam: null, readingStarted: false, readingDone: false, restartReading: false, buzz: null, buzzedTeams: [],
    half: 1, halfMs, clockStartedAt: null, tiebreakStart: null, bots: {}, pending: null, lastResult: null, announcement: "",
    events: [], log: [], newAchievements: [], unlockedThisMatch: [], corrections: 0, violations: 0, winner: null, finishedAt: null, moments: [],
  };
  loadQuestion(match, "tossup", now, random);
  room.status = "playing";
  room.matchId = id;
  room.flow = idle(0);
  room.participants = Object.fromEntries(seated.map((m) => [m.playerId, m.seat!]));
  room.unlocks = {};
  return match;
}

function timing(room: RoomState, match: MatchState, clipMs: Timing["clipMs"], random: () => number): Timing {
  return {
    clipMs, random, answerSeconds: room.settings.answerSeconds, autoAdvance: room.settings.moderator === "auto",
    moreTiebreakers: () => {
      const used = new Set(match.queue.flat());
      return buildQueue({ ...match.config, questionCount: 100 }, { seen: new Set(), missed: new Set(), answered: new Set() }, `${match.id}-tie-${match.index}`, 100)
        .filter(([t]) => t && !used.has(t)).slice(0, 5).map(([t]) => [t!, null] as [string, null]);
    },
  };
}

function settle(room: RoomState, match: MatchState) {
  // Moments differ for each player, so My Progress works them out.
  if (match.phase === "finished" && room.status === "playing") room.status = "finished";
}

/** Runs the timetable forward to the present. */
export function advance(room: RoomState, match: MatchState, now: number, clipMs: Timing["clipMs"], random: () => number) {
  if (!room.flow || (room.status !== "playing" && !closing(room.status, room.flow))) return;
  const t = timing(room, match, clipMs, random);
  if (room.flow.step === "idle" && match.phase === "ready") room.flow = plan(match, room.flow, now, t);
  // Rooms saved before the host had a time limit.
  if (room.flow.step === "idle" && match.phase === "judging") room.flow = plan(match, room.flow, now, t);
  if (room.flow.step === "result" && room.flow.at === null) room.flow = { ...room.flow, at: now + HOST_AWAY_MS };
  const next = advanceFlow(match, room.flow, now, t);
  if (next) room.flow = next;
  settle(room, match);
}

export async function applyAction(
  room: RoomState, match: MatchState | null, a: RoomRequest, now: number,
  io: { clipMs: Timing["clipMs"]; random: () => number; past: () => Promise<MatchState[]>; id: () => string },
): Promise<MatchState | null> {
  const need = (ok: boolean, why: string) => { if (!ok) throw new RuleError(why); };
  const me = room.members.find((m) => m.playerId === a.playerId);
  need(!!me, "Join the room first.");
  const host = a.playerId === room.hostPlayerId;
  const moderator = roleOf(room, me!) === "moderator";

  switch (a.type) {
    case "seat": {
      need(room.status === "lobby", "Seats are locked during a match.");
      const target = a.memberId ? room.members.find((m) => m.id === a.memberId) : me;
      need(!!target && (target === me || host), "Only the host can move other players.");
      const seat = a.seat || null;
      need(!seat || CODES.includes(seat), "No such seat.");
      need(!seat || roleOf(room, target!) !== "moderator", "The moderator does not play.");
      need(!seat || !room.members.some((m) => m.seat === seat && m !== target), "That seat is taken.");
      target!.seat = seat;
      target!.ready = false;
      return match;
    }
    case "ready":
      need(room.status === "lobby", "The match has started.");
      me!.ready = !!a.ready;
      return match;
    case "settings":
      need(host && room.status === "lobby", "Only the host can change settings, before the match.");
      room.settings = clean(a.settings ?? room.settings);
      for (const m of room.members) {
        m.ready = false;
        if (roleOf(room, m) === "moderator") m.seat = null;
      }
      return match;
    case "leave":
      need(room.status !== "playing", "Stay until the match ends. You can reconnect if you drop.");
      need(!host, "The host cannot leave their own room.");
      room.members = room.members.filter((m) => m !== me);
      return match;
    case "start": {
      need(host && room.status === "lobby", "Only the host can start the match.");
      const seen = seenIn(await io.past());
      return start(room, now, io.random, { seen, missed: new Set(), answered: new Set() }, io.id());
    }
    case "lobby":
      need(host && room.status === "finished", "Only the host can reopen the lobby.");
      Object.assign(room, { status: "lobby", matchId: null, flow: null, participants: null, unlocks: {} });
      room.members.forEach((m) => (m.ready = false));
      return null;
  }

  need(room.status === "playing" && !!match && !!room.flow, "No match is in progress.");
  const m = match!;
  const t = timing(room, m, io.clipMs, io.random);
  const replan = () => (room.flow = plan(m, room.flow!, now, t));
  const judge = moderator || (room.settings.moderator === "auto" && host);
  switch (a.type) {
    case "buzz":
      need(!!me!.seat, "Spectators cannot buzz.");
      room.flow = buzz(m, room.flow!, me!.seat!, now, t);
      break;
    case "answer":
      need(!!me!.seat && m.recognized === me!.seat && (m.phase === "recognized" || m.phase === "bonus"), m.current === "bonus" ? "Only the captain answers a bonus." : "You were not recognized.");
      apply(m, { type: "answer", seat: me!.seat!, answer: a.answer }, now, io.random, t.moreTiebreakers);
      replan();
      break;
    case "judge":
      need(judge, "Only the judge can rule.");
      apply(m, { type: "judge", correct: a.correct, judgeSeat: me!.seat ?? undefined }, now, io.random, t.moreTiebreakers);
      replan();
      break;
    case "next":
      need(host, "Only the host can move on.");
      apply(m, { type: "next" }, now, io.random, t.moreTiebreakers);
      replan();
      break;
    case "blurt":
    case "violation":
    case "correct_score":
    case "skip_question":
    case "end":
      need(host, "Only the host can do that.");
      apply(m, { type: a.type, seat: a.seat, team: a.team, points: a.points }, now, io.random, t.moreTiebreakers);
      if (a.type !== "violation" && a.type !== "correct_score") replan();
      break;
    default:
      throw new RuleError("Unknown action.");
  }
  settle(room, m);
  return m;
}

export function clipsNeeded(room: RoomState, match: MatchState | null) {
  if (match && closing(room.status, room.flow)) return [{ text: match.announcement, urgent: true }];
  if (!match || room.status !== "playing") return [];
  const out: { text: string; urgent: boolean }[] = [{ text: match.announcement, urgent: true }];
  const current = currentQuestion(match);
  if (current) out.push({ text: current.speech, urgent: true });
  for (const id of [match.queue[match.index]?.[1], ...(match.queue[match.index + 1] ?? [])]) {
    const q = id ? byId.get(id) : undefined;
    if (q) out.push({ text: q.speech, urgent: false });
  }
  for (const team of Object.values(match.teamNames)) out.push({ text: `Four points to ${team}.`, urgent: false });
  return out;
}

const LABEL: Partial<Record<Flow["step"], [string, number]>> = { window: ["Buzz window", 5000], bonus: ["Bonus", 20_000], answer: ["Answer", 0], judging: ["Host ruling", RULING_MS], halftime: ["Halftime", 120_000] };

/** Who judged the open toss-up and so may not buzz on it, and whether that left nobody to answer. */
function reviewed(match: MatchState) {
  const seat = match.phase === "finished" ? null : reviewer(match);
  const left = !!seat && match.phase === "result" && !match.locked.includes(seat[0] as Team) && !eligibleTeams(match).length;
  return seat ? { seat, nobodyLeft: left } : null;
}

/** Every answer to the question that has just ended. Until nobody can answer it any more, there are none to show. */
function rulings(match: MatchState) {
  const q = currentQuestion(match);
  if (match.phase !== "result" || !q) return [];
  return match.events.filter((e) => e.tossIndex === match.index && e.kind === match.current && e.seat)
    .map((e) => ({ seat: e.seat!, answer: e.given == null ? null : withChoice(q, e.given), correct: e.correct, blurt: e.blurt }));
}

/** What one member's device may see. Each viewer gets their own copy; no one receives another player's id. */
export function roomView(room: RoomState, match: MatchState | null, playerId: string, now: number) {
  const me = room.members.find((m) => m.playerId === playerId);
  const role = me ? roleOf(room, me) : "spectator";
  const host = !!me && playerId === room.hostPlayerId;
  const canJudge = role === "moderator" || (room.settings.moderator === "auto" && host);
  const flow = room.flow;
  let shown = null;
  if (match) {
    const v = view(match, now);
    const q = currentQuestion(match);
    shown = {
      ...v,
      question: v.question ? { ...v.question, id: null, speechText: null, imageUrl: null } : null,
      // Everyone sees the same result here. What each player missed is in their own review at the end.
      lastResult: v.lastResult && { ...v.lastResult, study: null, noStudy: false },
      botBuzzes: [], botWillAnswer: v.botWillAnswer,
      pendingAnswer: canJudge ? v.pendingAnswer : null, officialAnswer: canJudge ? v.officialAnswer : null, judgeNote: canJudge ? v.judgeNote : null,
      newAchievements: match.phase === "finished" ? (room.unlocks[playerId] ?? []).map((u) => ({ ...u, art: artFor(u.id) })) : [],
    };
    if (!q) shown.question = null;
  }
  const label = flow && LABEL[flow.step];
  const total = flow?.step === "answer" ? 2000 + room.settings.answerSeconds * 1000 : label?.[1];
  const q = match && role === "moderator" && match.phase !== "finished" && match.phase !== "halftime" ? currentQuestion(match) : null;
  return {
    code: room.code, version: room.version, status: room.status, settings: room.settings,
    topicTossups: room.settings.topic ? tossupsOn(room.settings.subjects[0], room.settings.topic) : null,
    you: { memberId: me?.id ?? "", seat: me?.seat ?? null, role, isHost: host, canJudge },
    members: room.members.map((m) => ({ id: m.id, nickname: m.nickname, initials: m.initials, seat: m.seat, ready: m.ready, role: roleOf(room, m), isHost: m.playerId === room.hostPlayerId, flair: flairView(m.flair, false), frame: frameView(worn(m).frame, false), banner: bannerView(worn(m).banner), buzzer: m.buzzer ?? null, nameStyle: m.nameStyle ?? null })),
    match: shown, reviewer: match && reviewed(match), rulings: match ? rulings(match) : [],
    clip: flow?.clip && room.status !== "lobby" ? { url: `/api/rooms/${room.code}/audio/${flow.clip.kind}?f=${flow.seq}-${flow.clip.startAt}`, startAt: flow.clip.startAt, rate: room.settings.speed } : null,
    deadline: label && flow!.at && room.status === "playing" ? { label: label[0], at: flow!.at, totalMs: total! } : null,
    serverNow: now,
    privateQuestion: q ? { text: q.speech, answer: q.validatedAnswer ?? q.answer } : null,
    startBlocker: room.status === "lobby" ? startBlocker(room) : null,
  };
}
