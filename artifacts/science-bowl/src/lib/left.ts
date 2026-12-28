import type { SimilarPlan } from "@workspace/api-client-react";

/** How many heard questions to offer: up to 5, and only when fewer than 5 new ones are left. */
export const heardOffer = (fresh: number, heard: number) => (fresh < 5 ? Math.min(5, heard) : 0);

/** What a practice on related questions is made of. The wider topic is named, so it never passes for the same thing. */
export function planText({ subtopic, topic, onSubtopic, onTopic }: Pick<SimilarPlan, "subtopic" | "topic" | "onSubtopic" | "onTopic">) {
  const all = onSubtopic + onTopic, start = `${all} new ${all === 1 ? "question" : "questions"}`, wider = `from the wider topic ${topic}`;
  return !onTopic ? `${start} on ${subtopic}.` : !onSubtopic ? `${start} ${wider}.` : `${start}: ${onSubtopic} on ${subtopic} and ${onTopic} ${wider}.`;
}

/** Why the concept of a missed question has nothing new to ask. `others`: its other questions, heard or not. */
export const noneLeft = (others: number) =>
  `${others === 0 ? "No other question is available for this concept." : `You have already heard ${others === 1 ? "the only other question" : `all ${others} other questions`} on this concept.`} Practice related questions below, or try this one again later.`;
