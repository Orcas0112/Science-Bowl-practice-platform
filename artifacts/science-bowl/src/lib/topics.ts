import type { SubjectInfo, TopicInfo } from "@workspace/api-client-react";

/** official: toss-ups allowed in full matches. */
export type Kind = "tossups" | "bonuses" | "official" | "both";
type Counted = Pick<TopicInfo, "tossups" | "bonuses" | "official">;

/** Only what has a question in these sets (none meaning all of them), each with its number there. */
function live<T extends Counted>(items: T[], sets: number[], kind: Kind) {
  const total = (by: Record<string, number>) => Object.entries(by).reduce((n, [set, x]) => n + (!sets.length || sets.includes(Number(set)) ? x : 0), 0);
  return items
    .map((i) => ({ ...i, count: kind === "both" ? total(i.tossups) + total(i.bonuses) : total(i[kind]) }))
    .filter((i) => i.count);
}
export const liveTopics = (topics: TopicInfo[], sets: number[], kind: Kind) =>
  live(topics, sets, kind).map((t) => ({ ...t, subtopics: live(t.subtopics, sets, kind) }));

/** The chosen subjects with every topic they can reach. A topic also reached through its own subject is listed there only. */
export function topicsFor(subjects: SubjectInfo[], picked: string[], sets: number[] = [], kind: Kind = "tossups") {
  const chosen = subjects.filter((s) => !picked.length || picked.includes(s.name)).map((s) => ({ ...s, topics: liveTopics(s.topics, sets, kind) }));
  const own = new Set(chosen.flatMap((s) => s.topics.map((t) => t.name)));
  return chosen.map((s) => ({ ...s, topics: [...s.topics, ...liveTopics(s.alsoTopics, sets, kind).filter((t) => !own.has(t.name))] }));
}
