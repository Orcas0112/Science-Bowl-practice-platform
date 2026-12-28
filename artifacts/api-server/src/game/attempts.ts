import { byId } from "./bank";
import { localDay } from "./achievements";
import { seenIn } from "./select";
import { mainSkill, SKILLS, skillQuestions } from "./skills";
import { newOnConcept, othersOnConcept, setWithNew, studyCard } from "./study";
import type { GameEvent, MatchState, Question } from "./types";

export const MISS_TAGS = ["unknown", "slip", "early", "misheard"] as const;
export type MissTag = (typeof MISS_TAGS)[number];
/** Reasons a player gave for their misses, by attempt. */
export type MissTags = Record<string, MissTag>;

export interface Attempt {
  matchId: string; event: GameEvent; question: Question;
  /** "other": someone else settled it, or the player had to see its answer to judge, so it says nothing about this player. */
  result: "correct" | "missed" | "nobuzz" | "other";
  /** The question was this player's own to take: they answered, or time ran out and no other person was on their team. */
  own: boolean;
  /** Their first chance of their own at this question. An earlier hearing, answered by someone else, was not one. */
  first: boolean;
  /** The first answer they gave to it, on whichever chance that was. */
  firstAnswer: boolean;
  /** It had been read to them before, in another session or by the same one's earlier question. */
  heardBefore: boolean;
}

/** Whether the question an event belongs to is still being played, so nothing about it may be shown yet. */
export const open = (s: Pick<MatchState, "index" | "current" | "phase">, e: GameEvent) =>
  e.tossIndex === s.index && e.kind === s.current && !["result", "halftime", "finished"].includes(s.phase);

/** One entry for each question played, in the order they were answered, seen from the player's own seat ("A-C"). */
export function attempts(all: MatchState[]): Attempt[] {
  const out: Attempt[] = [];
  const heard = new Map<string, string>();
  const hear = (id: string, at: string) => { if (!heard.has(id) || at < heard.get(id)!) heard.set(id, at); };
  const begun = new Map<Attempt, string>();
  for (const s of all) {
    // One question can leave several records: a wrong answer, then the other team's answer or a timeout.
    const played = new Map<string, GameEvent[]>();
    for (const e of s.events) {
      if (open(s, e)) continue;
      const key = `${e.tossIndex} ${e.kind}`;
      played.set(key, [...(played.get(key) ?? []), e]);
    }
    // Computer teammates decide nothing for a player; another person could have buzzed instead.
    const alone = !s.seats.some((x) => x.team === "A" && x.code !== "A-C" && x.type === "human");
    for (const [id, at] of Object.entries(s.heard ?? {})) hear(id, at);
    for (const list of played.values()) {
      const question = byId.get(list[0]!.qid);
      if (!question) continue;
      const mine = list.find((e) => e.seat === "A-C");
      const timeout = list.find((e) => e.kind === "tossup" && e.seat === null);
      const result = mine ? (mine.correct ? "correct" : "missed") : timeout && !list.some((e) => e.team === "A" || e.sawAnswer === "A-C") ? "nobuzz" : "other";
      const a: Attempt = {
        matchId: s.id, event: mine ?? timeout ?? list.at(-1)!, question, result,
        own: !!mine || (result === "nobuzz" && alone), first: false, firstAnswer: false, heardBefore: false,
      };
      const at = s.heard?.[question.id] ?? list[0]!.at;
      hear(question.id, at);
      begun.set(a, at);
      out.push(a);
    }
  }
  // A session can be left and finished after a newer one, so the order comes from the answers.
  out.sort((a, b) => a.event.at.localeCompare(b.event.at));
  const played = new Set<string>(), chance = new Set<string>(), said = new Set<string>();
  for (const a of out) {
    const id = a.question.id;
    a.heardBefore = played.has(id) || heard.get(id)! < begun.get(a)!;
    a.first = a.own && !chance.has(id);
    a.firstAnswer = answered(a) && !said.has(id);
    played.add(id);
    if (a.own) chance.add(id);
    if (answered(a)) said.add(id);
  }
  return out;
}

export const repeated = (list: Attempt[]) => new Set(list.filter((a) => a.heardBefore).map((a) => a.event));
export const answered = (a: Attempt) => a.result === "correct" || a.result === "missed";
const missed = (a: Attempt) => a.own && a.result !== "correct";

/** What to study once a question is over, if the player missed it. `noStudy`: a miss that has no card. */
const studyFor = (a: Attempt | undefined) => {
  const study = a && missed(a) ? studyCard(a.question.id) : null;
  return { study, noStudy: !!a && missed(a) && !study };
};
/** The same, for the question on screen. */
export function studyAfter(s: MatchState) {
  const id = s.phase === "result" ? s.lastResult?.questionId : undefined;
  const a = id && attempts([s]).find((x) => x.question.id === id && x.event.tossIndex === s.index && x.event.kind === s.current);
  return studyFor(a || undefined);
}

/** The latest try at each question that was the player's own. */
export function latest(list: Attempt[]) {
  const m = new Map<string, Attempt>();
  for (const a of list) if (a.own) m.set(a.question.id, a);
  return [...m.values()];
}
export const toReview = (list: Attempt[]) => latest(list).filter((a) => missed(a) && !a.question.skipScoring);
/** Questions this player missed or left without a buzz on their first chance, and answered correctly later. */
export function recovered(list: Attempt[]) {
  const right = new Map<string, Attempt>(), failed = new Set<string>();
  for (const a of list) {
    if (a.first && a.result !== "correct") failed.add(a.question.id);
    else if (a.result === "correct" && failed.has(a.question.id) && !right.has(a.question.id)) right.set(a.question.id, a);
  }
  return [...right.values()];
}

export const tagKey = (a: Attempt) => `${a.matchId.slice(0, 8)}-${a.event.n}`;

export const RESULTS = {
  answered, correct: (a: Attempt) => a.result === "correct", missed: (a: Attempt) => a.result === "missed", nobuzz: (a: Attempt) => a.own && a.result === "nobuzz",
  first: (a: Attempt) => a.first, firstanswered: (a: Attempt) => a.first && answered(a), firstright: (a: Attempt) => a.first && a.result === "correct",
  firstmissed: (a: Attempt) => a.first && a.result === "missed", firstnobuzz: (a: Attempt) => a.first && a.result === "nobuzz",
  firstnotright: (a: Attempt) => a.first && a.result !== "correct",
  interrupts: (a: Attempt) => answered(a) && a.event.interrupted, timed: (a: Attempt) => answered(a) && a.event.msAfterRead !== null,
};
export interface HistoryFilter {
  matchId?: string; subject?: string; topic?: string; set?: number; kind?: string; day?: string; page?: number; tag?: MissTag | "none";
  /** The main scientific skill of the question. */
  skill?: number;
  result?: keyof typeof RESULTS | "toreview" | "recovered";
}

const LIVE_MS = 10 * 60_000;
/** Everything read to the player, but not a question being played right now: a count that drops would tell what it is about. */
function seenBeforeNow(all: MatchState[], now: number) {
  return seenIn(all.map((s) => {
    const id = s.queue[s.index]?.[s.current === "bonus" ? 1 : 0], at = id && s.heard?.[id];
    // One left long ago is not being played any more.
    if (!at || ["result", "halftime", "finished"].includes(s.phase) || now - Date.parse(at) > LIVE_MS) return s;
    return { ...s, events: s.events.filter((e) => e.qid !== id), heard: Object.fromEntries(Object.entries(s.heard!).filter(([q]) => q !== id)) };
  }));
}

/** The questions behind a number, newest first; one match is listed in the order it was played. */
export function history(all: MatchState[], f: HistoryFilter, tags: MissTags = {}, now = Date.now()) {
  const list = attempts(all);
  const base = f.result === "toreview" ? toReview(list) : f.result === "recovered" ? recovered(list) : f.result ? list.filter(RESULTS[f.result]) : list;
  const found = base.filter((a) =>
    (!f.matchId || a.matchId === f.matchId) && (!f.subject || a.question.subject === f.subject) && (!f.topic || a.question.topic === f.topic) && (!f.skill || mainSkill(a.question) === f.skill) &&
    (!f.set || a.question.set === f.set) && (!f.kind || a.question.kind === f.kind) && (!f.day || localDay(a.event.at) === f.day) &&
    (!f.tag || (missed(a) && (tags[tagKey(a)] ?? "none") === f.tag)));
  if (!f.matchId) found.sort((a, b) => b.event.at.localeCompare(a.event.at));
  const seen = seenBeforeNow(all, now), sets = new Map(all.map((s) => [s.id, s.config.sets ?? []]));
  const page = Math.max(1, Math.floor(f.page ?? 1)), pageSize = f.matchId ? 200 : 25;
  return {
    total: found.length, different: new Set(found.map((a) => a.question.id)).size, page, pageSize,
    items: found.slice((page - 1) * pageSize, page * pageSize).map((a) => {
      const { question: q, event: e } = a;
      return {
        matchId: a.matchId, event: e.n, at: e.at, questionId: q.id, kind: q.kind, format: q.format, subject: q.subject, printedCategory: q.printedCategory, topic: q.topic, subtopic: q.subtopic,
        set: q.set, round: q.round, number: q.number, result: a.result, own: a.own, first: a.first, firstAnswer: a.firstAnswer, heardBefore: a.heardBefore, interrupted: answered(a) && e.interrupted,
        // null: the answer was not kept (older records and questions judged by a host); "": time ran out first.
        given: answered(a) ? (e.given ?? null) : null,
        correctAnswer: keyText(q), explanation: q.explanation, note: q.note, scorable: !q.skipScoring, tag: missed(a) ? (tags[tagKey(a)] ?? null) : null,
        ...studyFor(a), sets: sets.get(a.matchId)!, newOnConcept: missed(a) ? newOnConcept(q.id, seen, sets.get(a.matchId)).length : 0,
        newInSet: missed(a) ? setWithNew(q.id, seen, sets.get(a.matchId)) : null, othersOnConcept: missed(a) ? othersOnConcept(q.id).length : 0,
      };
    }),
  };
}
export const keyText = (q: Question) => (q.validatedAnswer ? `${q.validatedAnswer} (official key: ${q.answer})` : q.answer);

/** Five different questions are needed before a topic is judged at all. */
export const ENOUGH = 5;
/** What a player did with their first chance at each question. Every part of My Progress counts it this way. */
export function firstChances(list: Attempt[]) {
  const n = (f: (a: Attempt) => boolean) => list.filter(f).length;
  const tried = n(RESULTS.first), right = n(RESULTS.firstright);
  const status = tried < ENOUGH ? ("unknown" as const) : right / tried < 0.6 ? ("weak" as const) : ("fine" as const);
  return {
    tried, right, wrong: n(RESULTS.firstmissed), noBuzz: n(RESULTS.firstnobuzz),
    early: n((a) => RESULTS.firstmissed(a) && a.event.interrupted), toReview: toReview(list).length, status,
  };
}
function grouped(list: Attempt[], key: (a: Attempt) => string) {
  const m = new Map<string, Attempt[]>();
  for (const a of list) if (a.own) {
    const k = key(a), group = m.get(k);
    if (group) group.push(a);
    else m.set(k, [a]);
  }
  return [...m];
}
export const topicProgress = (list: Attempt[]) =>
  grouped(list, (a) => a.question.topic).map(([topic, own]) => ({ subject: own[0]!.question.subject, topic, ...firstChances(own) }))
    .sort((a, b) => b.tried - a.tried || a.topic.localeCompare(b.topic));
export const subjectProgress = (list: Attempt[]) =>
  grouped(list, (a) => a.question.subject).map(([subject, own]) => ({ subject, ...firstChances(own) }))
    .sort((a, b) => b.tried - a.tried || a.subject.localeCompare(b.subject));
/** First chances by scientific skill, in the order of the skills. Each question counts once, under its main skill, and these are never added to the subjects. `left`: not read to the player yet. The `practice` numbers are the same two without the caution questions, which a suggested practice never asks. */
export function skillProgress(all: MatchState[], list = attempts(all), now = Date.now()) {
  const own = new Map(grouped(list.filter((a) => mainSkill(a.question)), (a) => String(mainSkill(a.question)))), seen = seenBeforeNow(all, now);
  return SKILLS.map(({ id, name }) => {
    const questions = skillQuestions.get(id)!, practice = questions.filter((q) => !q.caution), unheard = (list: Question[]) => list.filter((q) => !seen.has(q.id)).length;
    return { skill: id, name, total: questions.length, left: unheard(questions), practiceTotal: practice.length, practiceLeft: unheard(practice), ...firstChances(own.get(String(id)) ?? []) };
  });
}
