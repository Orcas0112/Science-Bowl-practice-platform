import type { TopicProgress } from "@workspace/api-client-react";

type T = Pick<TopicProgress, "topic" | "status" | "tried" | "right" | "toReview">;

/** At most two weak topics, the lowest share right first. */
export const weakest = <X extends T>(topics: X[]) =>
  topics.filter((t) => t.status === "weak").sort((a, b) => a.right / a.tried - b.right / b.tried || b.tried - a.tried).slice(0, 2);

/** What "What to study next" says while it is closed. `verdict`: the line is the whole answer, so the section does not repeat it as a title. */
export function studyNextLine(topics: T[]): { line: string; verdict: boolean } {
  const weak = weakest(topics), review = topics.filter((t) => t.toReview > 0);
  if (weak.length) return { line: weak.map((t) => t.topic).join(" and "), verdict: false };
  if (review.length) {
    const one = review.length === 1 && review[0]!.toReview === 1;
    return { line: `${review.length} ${review.length === 1 ? "topic" : "topics"} with ${one ? "a question" : "questions"} to review`, verdict: false };
  }
  return { line: topics.some((t) => t.status !== "unknown") ? "No weak topics so far" : "Not enough data yet", verdict: true };
}
