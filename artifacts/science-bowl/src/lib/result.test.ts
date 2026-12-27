import assert from "node:assert/strict";
import { test } from "node:test";
import { counter, historyTitle, outOf, resultTitle } from "./result.ts";

const missed = { correct: false, seat: "A-C", answerGiven: "" as string | null, message: "Incorrect.", tried: true };
test("no buzz, no answer in time and a wrong answer have different names", () => {
  assert.equal(resultTitle({ ...missed, seat: null, answerGiven: null, message: "Time.", tried: false }), "No buzz");
  assert.equal(resultTitle({ ...missed, seat: null, answerGiven: null, message: "Time." }), "No other buzz", "someone buzzed and was wrong first");
  assert.equal(resultTitle(missed), "Time ran out");
  assert.equal(resultTitle({ ...missed, answerGiven: "W" }), "Incorrect.");
  assert.equal(resultTitle({ ...missed, answerGiven: null }), "Incorrect.", "a judge ruled it wrong");
  assert.equal(resultTitle({ ...missed, message: "Incorrect. Interrupt. Four points to Computer." }), "Time ran out. Interrupt. Four points to Computer.");
  assert.equal(resultTitle({ ...missed, message: "Early buzz. Incorrect." }), "Early buzz. Time ran out");
  assert.equal(resultTitle({ ...missed, message: "Early buzz. Incorrect.", answerGiven: "W" }), "Early buzz. Incorrect.");
  assert.equal(resultTitle({ ...missed, correct: true, message: "Correct." }), "Correct.");
});
test("practice alone is told in questions", () => {
  assert.equal(outOf({ right: 3, done: 5, team: false }), "3 of 5 correct");
  assert.equal(outOf({ right: 3, done: 5, team: true }), "Team: 3 of 5 correct");
});
test("a bonus on its own is counted as a bonus", () => {
  assert.equal(counter({ bonusAlone: true, questionNumber: 1, totalQuestions: 1 }), "Bonus 1/1");
  assert.equal(counter({ bonusAlone: false, questionNumber: 3, totalQuestions: 20 }), "TU 3/20");
});
test("the history title counts attempts and different questions", () => {
  assert.equal(historyTitle({ total: 4, different: 2 }), "4 attempts, 2 different questions");
  assert.equal(historyTitle({ total: 1, different: 1 }), "1 attempt, 1 different question");
});
