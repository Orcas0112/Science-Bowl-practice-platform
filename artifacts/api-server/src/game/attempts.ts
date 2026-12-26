import { byId } from "./bank";
import { localDay } from "./achievements";
import type { GameEvent, MatchState, Question } from "./types";

export const MISS_TAGS = ["unknown", "slip", "early", "misheard"] as const;
export type MissTag = (typeof MISS_TAGS)[number];
/** Reasons a player gave for their misses, by attempt. */
export type MissTags = Record<string, MissTag>;

export interface Attempt {
  matchId: string; event: GameEvent; question: Question;
  /** "other": someone else settled it, so it says nothing about this player. */
  result: "correct" | "missed" | "nobuzz" | "other";
  /** The question had not come up for this player before. */
  first: boolean;
}

/** Whether the question an event belongs to is still being played, so nothing about it may be shown yet. */
const open = (s: MatchState, e: GameEvent) =>
  e.tossIndex === s.index && e.kind === s.current && !["result", "halftime", "finished"].includes(s.phase);

/** One entry for each question played, in the order they were answered, seen from the player's own seat ("A-C"). */
export function attempts(all: MatchState[]): Attempt[] {
  const out: Attempt[] = [];
  for (const s of all) {
    // One question can leave several records: a wrong answer, then the other team's answer or a timeout.
    const played = new Map<string, GameEvent[]>();
    for (const e of s.events) {
      if (open(s, e)) continue;
      const key = `${e.tossIndex} ${e.kind}`;
      played.set(key, [...(played.get(key) ?? []), e]);
    }
    for (const list of played.values()) {
      const question = byId.get(list[0]!.qid);
      if (!question) continue;
      const mine = list.find((e) => e.seat === "A-C");
      const timeout = list.find((e) => e.kind === "tossup" && e.seat === null);
      const result = mine ? (mine.correct ? "correct" : "missed") : timeout && !list.some((e) => e.team === "A") ? "nobuzz" : "other";
      out.push({ matchId: s.id, event: mine ?? timeout ?? list.at(-1)!, question, result, first: false });
    }
  }
  // A session can be left and finished after a newer one, so the order comes from the answers.
  out.sort((a, b) => a.event.at.localeCompare(b.event.at));
  const seen = new Set<string>();
  for (const a of out) {
    a.first = !seen.has(a.question.id);
    seen.add(a.question.id);
  }
  return out;
}

export const answered = (a: Attempt) => a.result === "correct" || a.result === "missed";
const missed = (a: Attempt) => a.result === "missed" || a.result === "nobuzz";

/** The latest try at each question, where the player or their team had the chance to answer. */
export function latest(list: Attempt[]) {
  const m = new Map<string, Attempt>();
  for (const a of list) if (a.result !== "other") m.set(a.question.id, a);
  return [...m.values()];
}
export const toReview = (list: Attempt[]) => latest(list).filter((a) => missed(a) && !a.question.skipScoring);
/** Questions not right the first time they came up, and answered correctly later. */
export function recovered(list: Attempt[]) {
  const right = new Map<string, Attempt>(), atFirst = new Set<string>();
  for (const a of list) {
    if (a.result !== "correct") continue;
    if (a.first) atFirst.add(a.question.id);
    else if (!atFirst.has(a.question.id) && !right.has(a.question.id)) right.set(a.question.id, a);
  }
  return [...right.values()];
}

export const tagKey = (a: Attempt) => `${a.matchId.slice(0, 8)}-${a.event.n}`;

export const RESULTS = {
  answered, correct: (a: Attempt) => a.result === "correct", missed: (a: Attempt) => a.result === "missed", nobuzz: (a: Attempt) => a.result === "nobuzz",
  first: (a: Attempt) => a.first && answered(a), firstright: (a: Attempt) => a.first && a.result === "correct",
  firstmissed: (a: Attempt) => a.first && a.result === "missed",
  interrupts: (a: Attempt) => answered(a) && a.event.interrupted, timed: (a: Attempt) => answered(a) && a.event.msAfterRead !== null,
};
export interface HistoryFilter {
  matchId?: string; subject?: string; topic?: string; set?: number; kind?: string; day?: string; page?: number;
  result?: keyof typeof RESULTS | "toreview" | "recovered";
}

/** The questions behind a number, newest first; one match is listed in the order it was played. */
export function history(all: MatchState[], f: HistoryFilter, tags: MissTags = {}) {
  const list = attempts(all);
  const base = f.result === "toreview" ? toReview(list) : f.result === "recovered" ? recovered(list) : f.result ? list.filter(RESULTS[f.result]) : list;
  const found = base.filter((a) =>
    (!f.matchId || a.matchId === f.matchId) && (!f.subject || a.question.subject === f.subject) && (!f.topic || a.question.topic === f.topic) &&
    (!f.set || a.question.set === f.set) && (!f.kind || a.question.kind === f.kind) && (!f.day || localDay(a.event.at) === f.day));
  if (!f.matchId) found.sort((a, b) => b.event.at.localeCompare(a.event.at));
  const page = Math.max(1, Math.floor(f.page ?? 1)), pageSize = f.matchId ? 200 : 25;
  return {
    total: found.length, page, pageSize,
    items: found.slice((page - 1) * pageSize, page * pageSize).map((a) => {
      const { question: q, event: e } = a;
      return {
        matchId: a.matchId, event: e.n, at: e.at, questionId: q.id, kind: q.kind, format: q.format, subject: q.subject, topic: q.topic, subtopic: q.subtopic,
        set: q.set, round: q.round, number: q.number, result: a.result, first: a.first, interrupted: answered(a) && e.interrupted,
        // null: the answer was not kept (older records and questions judged by a host); "": time ran out first.
        given: answered(a) ? (e.given ?? null) : null,
        correctAnswer: keyText(q), explanation: q.explanation, note: q.note, scorable: !q.skipScoring, tag: tags[tagKey(a)] ?? null,
      };
    }),
  };
}
export const keyText = (q: Question) => (q.validatedAnswer ? `${q.validatedAnswer} (official key: ${q.answer})` : q.answer);

/** Five different questions are needed before a topic is judged at all. */
export const ENOUGH = 5;
export function topicProgress(list: Attempt[]) {
  const m = new Map<string, Attempt[]>();
  for (const a of list) if (a.result !== "other") m.set(a.question.topic, [...(m.get(a.question.topic) ?? []), a]);
  return [...m].map(([topic, own]) => {
    const firsts = own.filter(RESULTS.first), right = firsts.filter((a) => a.result === "correct").length;
    const status = firsts.length < ENOUGH ? ("unknown" as const) : right / firsts.length < 0.6 ? ("weak" as const) : ("fine" as const);
    return {
      subject: own[0]!.question.subject, topic, tried: firsts.length, right, early: firsts.filter((a) => a.result === "missed" && a.event.interrupted).length,
      noBuzz: own.filter((a) => a.result === "nobuzz").length, toReview: toReview(own).length, status,
    };
  }).sort((a, b) => b.tried - a.tried || a.topic.localeCompare(b.topic));
}
