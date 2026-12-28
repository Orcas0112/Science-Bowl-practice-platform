import assert from "node:assert/strict";
import { test } from "node:test";
import { heardOffer, noneLeft, planText } from "./left.ts";

test("heard questions are offered only when fewer than 5 new ones are left", () => {
  assert.deepEqual([heardOffer(70, 6), heardOffer(5, 6), heardOffer(4, 6), heardOffer(0, 3), heardOffer(0, 0)], [0, 0, 5, 3, 0]);
});

test("a related practice names the subtopic, and the wider topic when it needs it", () => {
  const p = { subtopic: "Minerals", topic: "Geology" };
  assert.equal(planText({ ...p, onSubtopic: 5, onTopic: 0 }), "5 new questions on Minerals.");
  assert.equal(planText({ ...p, onSubtopic: 2, onTopic: 3 }), "5 new questions: 2 on Minerals and 3 from the wider topic Geology.");
  assert.equal(planText({ ...p, onSubtopic: 0, onTopic: 1 }), "1 new question from the wider topic Geology.");
});
test("a concept with nothing new says why", () => {
  assert.match(noneLeft(0), /^No other question is available for this concept\. Practice related/);
  assert.match(noneLeft(1), /^You have already heard the only other question on/);
  assert.match(noneLeft(4), /^You have already heard all 4 other questions on/);
});
