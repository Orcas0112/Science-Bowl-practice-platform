import assert from "node:assert/strict";
import { test } from "node:test";
import { ago, lastPracticed } from "./ago.ts";

test("the time since an update reads like a sentence", () => {
  const s = 1000, m = 60 * s;
  assert.deepEqual([-5 * s, 0, 9 * s, 10 * s, 29 * s, 59 * s, m, 2 * m, 59 * m, 60 * m, 150 * m].map(ago),
    ["just now", "just now", "just now", "10 seconds ago", "20 seconds ago", "50 seconds ago", "1 minute ago", "2 minutes ago", "59 minutes ago", "1 hour ago", "2 hours ago"]);
});
test("a topic nobody met yet is told apart from one met long ago", () => {
  assert.deepEqual([null, 0, 1, 18].map(lastPracticed), ["Not practiced yet", "Last practiced today", "Last practiced 1 day ago", "Last practiced 18 days ago"]);
});
