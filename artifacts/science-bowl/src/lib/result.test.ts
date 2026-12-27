import assert from "node:assert/strict";
import { test } from "node:test";
import { outOf, resultTitle } from "./result.ts";

const missed = { correct: false, seat: "A-C", answerGiven: "" as string | null, message: "Incorrect.", tried: true };
test("no buzz, no answer in time and a wrong answer have different names", () => {
  assert.equal(resultTitle({ ...missed, seat: null, answerGiven: null, message: "Time.", tried: false }), "No buzz");
  assert.equal(resultTitle({ ...missed, seat: null, answerGiven: null, message: "Time." }), "No other buzz", "someone buzzed and was wrong first");
  assert.equal(resultTitle(missed), "Time ran out");
  assert.equal(resultTitle({ ...missed, answerGiven: "W" }), "Incorrect.");
  assert.equal(resultTitle({ ...missed, answerGiven: null }), "Incorrect.", "a judge ruled it wrong");
  assert.equal(resultTitle({ ...missed, message: "Incorrect. Interrupt. Four points to Computer." }), "Time ran out. Interrupt. Four points to Computer.");
  assert.equal(resultTitle({ ...missed, correct: true, message: "Correct." }), "Correct.");
});
test("practice alone is told in questions", () => {
  assert.equal(outOf({ right: 3, done: 5, team: false }), "3 of 5 correct");
  assert.equal(outOf({ right: 3, done: 5, team: true }), "Team: 3 of 5 correct");
});
