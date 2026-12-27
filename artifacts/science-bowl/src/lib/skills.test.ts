import assert from "node:assert/strict";
import test from "node:test";
import { BALANCED, isBalanced, nextSkill, pressSkill, skillChoices } from "./skills.ts";

const info = (id: number, tossups = {}, bonuses = {}) => ({ id, name: `s${id}`, about: "", tossups, bonuses, found: 0, cards: [] });

test("the method and the variables are one choice, history is its own, and safety is not a practice", () => {
  const list = skillChoices([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((id) => info(id, { 11: 1, 12: 2 }, { 12: 4 })));
  assert.deepEqual(list.map((c) => c.ids), [[1, 2], [3], [4], [5], [7], [8], [9], [10]]);
  assert.deepEqual([list[0]!.tossups, list[0]!.bonuses, list[1]!.tossups], [6, 8, 3]);
  const only = skillChoices([info(3, { 11: 1, 12: 2 }, { 12: 4 })], [11])[0]!;
  assert.deepEqual([only.tossups, only.bonuses], [1, 0], "only the chosen sets are counted");
});
test("pressing skills", () => {
  assert.deepEqual(pressSkill(BALANCED, [5]), [5], "from Balanced, only that skill");
  assert.deepEqual(pressSkill([5], [7]), [5, 7]);
  assert.deepEqual(pressSkill([5, 7], [5]), [7]);
  assert.deepEqual(pressSkill([5], [5]), BALANCED, "never nothing");
  assert.deepEqual(pressSkill(BALANCED, [10]), [...BALANCED, 10], "history only when the player adds it");
  assert.deepEqual(pressSkill([...BALANCED, 10], [10]), BALANCED);
  assert.deepEqual(pressSkill([...BALANCED, 10], [3]), [10, 3]);
  assert.deepEqual([isBalanced([...BALANCED, 10]), isBalanced([3, 4])], [true, false]);
});
test("the next skill is the weakest, and none is weak before 5 questions", () => {
  const p = (skill: number, right: number, tried: number, status: "weak" | "fine" | "unknown", toReview = 0) => ({ skill, name: "", total: 50, left: 40, tried, right, wrong: 0, noBuzz: 0, early: 0, toReview, status });
  assert.equal(nextSkill([p(3, 2, 5, "weak"), p(5, 1, 5, "weak"), p(7, 0, 4, "unknown", 4)])!.skill.skill, 5);
  assert.equal(nextSkill([{ ...p(6, 0, 1, "unknown", 1), total: 1 }]), null, "laboratory safety is not a practice");
  assert.deepEqual([nextSkill([p(7, 0, 4, "unknown", 4)])!.why, nextSkill([p(3, 5, 5, "fine")])], ["review", null]);
});
