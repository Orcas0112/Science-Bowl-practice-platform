import type { Facts } from "./achievements";
import { ENOUGH, firstChances, open, subjectProgress, topicProgress, type Attempt } from "./attempts";
import { byId, questions, SUBJECTS } from "./bank";
import { mainSkill, SKILLS, skillQuestions } from "./skills";
import { flairView } from "./stats";
import type { GameEvent, MatchState } from "./types";

export const TEAM_MAX = 15;
export interface MemberRow { id: string; playerId: string; joinedAt: Date; nickname: string; initials: string; color: string; facts: unknown }

/** The member who has been there longest: the creator, or whoever is next when they leave. */
export const leaderOf = <T extends Pick<MemberRow, "id" | "joinedAt">>(members: T[]) =>
  members.reduce<T | undefined>((a, b) => (!a || b.joinedAt < a.joinedAt || (+b.joinedAt === +a.joinedAt && b.id < a.id) ? b : a), undefined);

/** Alphabetical, so nobody is ranked. */
export const byName = (a: { id: string; nickname: string }, b: { id: string; nickname: string }) => a.nickname.localeCompare(b.nickname) || a.id.localeCompare(b.id);

/** A team as one of its members sees it. No player id leaves here. */
export function teamView(team: { name: string; code: string }, members: MemberRow[], playerId: string) {
  const leader = leaderOf(members);
  return {
    name: team.name, code: team.code, leader: leader?.playerId === playerId, max: TEAM_MAX,
    members: [...members].sort(byName).map((m) => ({
      id: m.id, nickname: m.nickname, initials: m.initials, color: m.color, flair: flairView((m.facts as Facts).flair, false),
      you: m.playerId === playerId, leader: m === leader,
    })),
  };
}

/** A topic nobody has met for this many days is worth going back to. */
export const QUIET_DAYS = 14;
const TOPICS = (() => {
  const m = new Map<string, { subject: string; topic: string; size: number }>();
  for (const q of questions) if (q.kind === "tossup") {
    const t = m.get(q.topic);
    if (t) t.size++;
    else m.set(q.topic, { subject: q.subject, topic: q.topic, size: 1 });
  }
  return [...m.values()].sort((a, b) => b.size - a.size || a.topic.localeCompare(b.topic));
})();

/** All that a team summary needs to know about one player: numbers, never questions. Counted the way My Progress counts. */
export function numbersOf(list: Attempt[]) {
  const last: Record<string, string> = {};
  for (const a of list) if (a.event.at > (last[a.question.topic] ?? "")) last[a.question.topic] = a.event.at;
  return {
    subjects: subjectProgress(list).map(({ subject, tried, right }) => ({ subject, tried, right })),
    weak: topicProgress(list).filter((t) => t.status === "weak").map((t) => t.topic),
    last,
    skills: SKILLS.map(({ id }) => { const { tried, status } = firstChances(list.filter((a) => mainSkill(a.question) === id)); return { id, tried, weak: status === "weak" }; }),
  };
}
export type Numbers = ReturnType<typeof numbersOf>;

/** A match played in a room, and who sat where. */
export interface SharedMatch { state: Pick<MatchState, "events" | "seats" | "index" | "current" | "phase">; participants: Record<string, string> }
/**
 * The toss-ups at least two members played in the same room, and those left to run out of time. The people on one side
 * of a room are a team here; with members on both sides, neither may have buzzed. A question counts once, the first time.
 * One that the other side took, or only a computer teammate, says nothing about the team and is left out.
 */
export function teamNoBuzz(matches: SharedMatch[], playerIds: string[]) {
  const topics = new Map<string, { subject: string; topic: string; tossups: number; noBuzz: number }>(), counted = new Set<string>();
  for (const { state: s, participants } of matches) {
    const seats = playerIds.flatMap((id) => (Object.hasOwn(participants, id) ? [participants[id]!] : []));
    if (seats.length < 2) continue;
    const sides = new Set(seats.map((code) => code[0]));
    const people = new Set(s.seats.filter((x) => x.type === "human").map((x) => x.code));
    const played = new Map<number, GameEvent[]>();
    for (const e of s.events) if (e.kind === "tossup" && !open(s, e)) played.set(e.tossIndex, [...(played.get(e.tossIndex) ?? []), e]);
    for (const list of played.values()) {
      const q = byId.get(list[0]!.qid);
      if (!q || counted.has(q.id)) continue;
      const ours = list.filter((e) => e.seat && sides.has(e.seat[0]!));
      const buzzed = ours.some((e) => people.has(e.seat!)), ranOut = !ours.length && list.some((e) => e.seat === null);
      if (!buzzed && !ranOut) continue;
      counted.add(q.id);
      const t = topics.get(q.topic) ?? { subject: q.subject, topic: q.topic, tossups: 0, noBuzz: 0 };
      t.tossups++;
      if (ranOut) t.noBuzz++;
      topics.set(q.topic, t);
    }
  }
  return [...topics.values()].filter((t) => t.noBuzz).sort((a, b) => b.noBuzz - a.noBuzz || a.tossups - b.tossups || a.topic.localeCompare(b.topic));
}
export type NoBuzz = ReturnType<typeof teamNoBuzz>;

/**
 * What the team could practice together next, as one member sees it. No player id leaves here, and no name is put
 * beside a weak topic. A member without numbers joined while they were being counted, and shows the next time.
 */
export function teamSummary(rows: MemberRow[], counted: Map<string, Numbers>, playerId: string, now: number, noBuzz: NoBuzz = []) {
  const members = [...rows].sort(byName).flatMap((m) => {
    const numbers = counted.get(m.playerId);
    return numbers ? [{ id: m.id, nickname: m.nickname, you: m.playerId === playerId, numbers }] : [];
  });
  const together = members.length > 1;
  const since = new Date(now - QUIET_DAYS * 86_400_000).toISOString();
  const weak = !together ? [] : TOPICS.map(({ subject, topic }) => ({ subject, topic, players: members.filter((m) => m.numbers.weak.includes(topic)).length }))
    .filter((t) => t.players >= 2).sort((a, b) => b.players - a.players);
  /** Days since anybody met a topic; null when nobody has. */
  const lastDays = (topic: string) => {
    const at = members.reduce((a, m) => (m.numbers.last[topic] ?? "") > a ? m.numbers.last[topic]! : a, "");
    return at ? Math.floor((now - Date.parse(at)) / 86_400_000) : null;
  };
  const quiet = !together ? [] : TOPICS.filter((t) => !members.some((m) => (m.numbers.last[t.topic] ?? "") >= since)).map(({ subject, topic }) => ({ subject, topic, lastDays: lastDays(topic) }));
  // Shared weak topics first; then quiet ones, from different subjects while there are any.
  const firstOfSubject = quiet.filter((t, i) => quiet.findIndex((x) => x.subject === t.subject) === i);
  const isWeak = new Set(weak.map((t) => t.topic));
  const next = [
    ...weak.map((t) => ({ ...t, reason: "weak" as const })),
    ...[...new Set([...firstOfSubject, ...quiet])].filter((t) => !isWeak.has(t.topic)).map((t) => ({ ...t, players: 0, reason: "quiet" as const })),
  ].slice(0, 3);
  // Only skills with enough questions to judge anybody by. Like the topics: at least two players, and never who.
  const skills = SKILLS.filter((s) => skillQuestions.get(s.id)!.length >= ENOUGH).map(({ id, name }) => {
    const of = (m: (typeof members)[number]) => m.numbers.skills.find((x) => x.id === id);
    const players = members.filter((m) => of(m)?.weak).length;
    return { skill: id, name, players: players >= 2 ? players : 0, tried: members.some((m) => of(m)?.tried) };
  });
  return {
    skills: together ? skills : [],
    days: QUIET_DAYS, next, weak, quiet, noBuzz: together ? noBuzz : [], subjects: SUBJECTS,
    members: members.map((m) => ({
      id: m.id, nickname: m.nickname, you: m.you,
      subjects: SUBJECTS.map((subject) => m.numbers.subjects.find((s) => s.subject === subject) ?? { subject, tried: 0, right: 0 }),
    })),
  };
}
