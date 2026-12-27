import assert from "node:assert/strict";
import { test } from "node:test";
import { switchedAway } from "./switched.ts";

test("a tab stops only when the device has changed to another profile", () => {
  assert.deepEqual([switchedAway("a", "a"), switchedAway("a", "b"), switchedAway(null, "b"), switchedAway("a", null), switchedAway(null, null)], [false, true, true, false, false]);
});
