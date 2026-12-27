import raw from "../../data/study-concepts.json";
import { byId } from "./bank";
import type { Question } from "./types";

interface Concept { id: string; name: string; focus: string; whereToLook: string; lesson: { title: string; publisher: string; url: string }; questions: Question[] }

const lessons = new Map(raw.resources.map((r) => [r.id, { title: r.title, publisher: r.publisher, url: r.url }]));
const concepts = raw.concepts.map((c): Concept => ({
  id: c.id, name: c.name, focus: c.focus, whereToLook: c.whereToLook, lesson: lessons.get(c.resourceId)!,
  questions: [...c.tossups, ...c.bonuses].map((q) => byId.get(q.id)).filter((q): q is Question => !!q && !q.skipScoring),
}));
const conceptOf = new Map(concepts.flatMap((c) => c.questions.map((q) => [q.id, c] as const)));

/** What to read about the one concept a question tests, or null when it has none. It names the answer's idea, so only for a question that is over. */
export function studyCard(questionId: string) {
  const c = conceptOf.get(questionId);
  return c ? { id: c.id, name: c.name, focus: c.focus, whereToLook: c.whereToLook, lesson: c.lesson } : null;
}

/** The other questions on the same concept that were never read to the player, from the chosen sets. No sets means all of them. */
export const newOnConcept = (questionId: string, seen: Set<string>, sets?: number[]) =>
  (conceptOf.get(questionId)?.questions ?? []).filter((q) => q.id !== questionId && !seen.has(q.id) && (!sets?.length || sets.includes(q.set)));
