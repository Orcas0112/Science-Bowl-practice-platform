import type { Result } from "@workspace/api-client-react";

/** The result as shown. The moderator's words are the same for a wrong answer and for none, so the screen tells them apart. */
export function resultTitle(r: Pick<Result, "message" | "correct" | "seat" | "answerGiven" | "tried">) {
  if (r.correct) return r.message;
  if (r.seat === null) return r.tried ? "No other buzz" : "No buzz";
  return r.answerGiven === "" ? r.message.replace(/^Incorrect\.\s*/, "Time ran out. ").trim().replace(/^Time ran out\.$/, "Time ran out") : r.message;
}
export const outOf = (t: { right: number; done: number; team: boolean }) => `${t.team ? "Team: " : ""}${t.right} of ${t.done} correct`;
