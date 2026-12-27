import assert from "node:assert/strict";
import { test } from "node:test";
import { heardOffer } from "./left.ts";

test("heard questions are offered only when fewer than 5 new ones are left", () => {
  assert.deepEqual([heardOffer(70, 6), heardOffer(5, 6), heardOffer(4, 6), heardOffer(0, 3), heardOffer(0, 0)], [0, 0, 5, 3, 0]);
});
