import assert from "node:assert/strict";
import { test } from "node:test";
import type { SubjectInfo } from "@workspace/api-client-react";
import { topicsFor } from "./topics.ts";

const topic = (name: string, tossups: Record<string, number>, bonuses: Record<string, number> = {}, official = tossups) => ({ name, count: 99, tossups, bonuses, official, subtopics: [{ name: `${name} basics`, count: 99, tossups, bonuses, official }] });
const subject = (name: string, topics: SubjectInfo["topics"], alsoTopics: SubjectInfo["alsoTopics"] = []): SubjectInfo => ({ name, count: 0, tossups: 0, bonuses: 0, topics, alsoTopics });
const all = [
  subject("Physics", [topic("Mechanics", { 1: 4, 2: 3 }), topic("Optics", { 2: 1 }), topic("Sound", {}, { 1: 2 })]),
  subject("Energy", [topic("Grid", { 1: 1 })], [topic("Mechanics", { 2: 1 })]),
];
const names = (...a: Parameters<typeof topicsFor>) => topicsFor(...a).map((s) => s.topics.map((t) => t.name));

test("only topics with a question in the chosen subjects and sets are listed", () => {
  assert.deepEqual(names(all, []), [["Mechanics", "Optics"], ["Grid"]]);
  assert.deepEqual(names(all, [], [1]), [["Mechanics"], ["Grid"]]);
  assert.deepEqual(names(all, ["Energy"], [1]), [["Grid"]]);
  assert.deepEqual(names(all, ["Energy"], [2]), [["Mechanics"]], "a topic Energy borrows, in the set that has it");
  assert.deepEqual(names(all, [], [3]), [[], []]);
});
test("the numbers are those of the chosen sets, and bonuses count when bonuses are asked", () => {
  assert.deepEqual(topicsFor(all, ["Physics"], [2])[0]!.topics.map((t) => [t.count, t.subtopics[0]!.count]), [[3, 3], [1, 1]]);
  assert.deepEqual(names(all, ["Physics"], [], "bonuses"), [["Sound"]]);
  assert.deepEqual(names(all, ["Physics"], [1], "both"), [["Mechanics", "Sound"]]);
});
test("a full match lists only topics whose toss-ups it may use", () => {
  const some = [subject("Physics", [topic("Mechanics", { 1: 4 }, {}, { 1: 2 }), topic("Optics", { 1: 1 }, {}, {})])];
  assert.deepEqual(names(some, [], [1], "official"), [["Mechanics"]]);
});
