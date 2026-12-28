import raw from "../../data/study-concepts.json";
import { byId } from "./bank";
import type { Question } from "./types";

interface Concept { id: string; name: string; focus: string; table?: string[][]; whereToLook: string; lesson: { title: string; publisher: string; url: string }; questions: Question[] }

const lessons = new Map(raw.resources.map((r) => [r.id, { title: r.title, publisher: r.publisher, url: r.url }]));
const concepts = raw.concepts.map((c): Concept => ({
  id: c.id, name: c.name, focus: c.focus, ...("table" in c && c.table && { table: c.table }), whereToLook: c.whereToLook, lesson: lessons.get(c.resourceId)!,
  questions: [...c.tossups, ...c.bonuses].map((q) => byId.get(q.id)).filter((q): q is Question => !!q && !q.skipScoring),
}));
/** The reminders on the scientific skill cards, on those marked `showSteps`, and on single questions marked `showStep`. The others were written for the reviewers, not for players, so they are not sent. */
const tips = new Map(raw.concepts.flatMap((c) => [...c.tossups, ...c.bonuses].flatMap((q) => "extraStep" in q && q.extraStep && ("skill" in c || "showSteps" in c || "showStep" in q) ? [[q.id, q.extraStep] as const] : [])));
const conceptOf = new Map(concepts.flatMap((c) => c.questions.map((q) => [q.id, c] as const)));

/** What to read about the one concept a question tests, or null when it has none. It names the answer's idea, so only for a question that is over. */
export function studyCard(questionId: string) {
  const card = conceptCard(conceptOf.get(questionId)?.id), tip = tips.get(questionId);
  return card && tip ? { ...card, tip } : card;
}
/** The card itself, for reading without a question. */
export function conceptCard(id: string | undefined) {
  const c = concepts.find((x) => x.id === id);
  return c ? { id: c.id, name: c.name, focus: c.focus, ...(c.table && { table: c.table }), whereToLook: c.whereToLook, lesson: c.lesson } : null;
}

/** The other questions on the same concept that may be suggested. One with a caution mark never is. */
export const othersOnConcept = (questionId: string) => (conceptOf.get(questionId)?.questions ?? []).filter((q) => q.id !== questionId && !q.caution);
/** Those never read to the player, from the chosen sets. No sets means all of them. */
export const newOnConcept = (questionId: string, seen: Set<string>, sets?: number[]) =>
  othersOnConcept(questionId).filter((q) => !seen.has(q.id) && (!sets?.length || sets.includes(q.set)));

/** Once the chosen sets have no new question on the concept: the set of one that is left, of the same kind when there is one. */
export function setWithNew(questionId: string, seen: Set<string>, sets?: number[]) {
  if (newOnConcept(questionId, seen, sets).length) return null;
  const left = newOnConcept(questionId, seen), kind = byId.get(questionId)?.kind;
  return (left.find((q) => q.kind === kind) ?? left[0])?.set ?? null;
}
