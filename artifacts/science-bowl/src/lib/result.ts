import type { Result } from "@workspace/api-client-react";

/** The result as shown. The moderator's words are the same for a wrong answer and for none, so the screen tells them apart. */
export function resultTitle(r: Pick<Result, "message" | "correct" | "seat" | "answerGiven" | "tried">) {
  if (r.correct) return r.message;
  if (r.seat === null) return r.tried ? "No other buzz" : "No buzz";
  return r.answerGiven === "" ? r.message.replace(/^(Early buzz\. )?Incorrect\.\s*/, "$1Time ran out. ").trim().replace(/Time ran out\.$/, "Time ran out") : r.message;
}
/** Where a session is, at the top of the screen. A bonus with no toss-up before it goes by its own name. */
export const counter = (s: { bonusAlone: boolean; questionNumber: number; totalQuestions: number }) => `${s.bonusAlone ? "Bonus" : "TU"} ${s.questionNumber}/${s.totalQuestions}`;
export const outOf = (t: { right: number; done: number; team: boolean }) => `${t.team ? "Team: " : ""}${t.right} of ${t.done} correct`;
/** One question can have been tried several times. */
export const historyTitle = (h: { total: number; different: number }) =>
  `${h.total} ${h.total === 1 ? "attempt" : "attempts"}, ${h.different} different ${h.different === 1 ? "question" : "questions"}`;
