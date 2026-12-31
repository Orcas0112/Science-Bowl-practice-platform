import assert from "node:assert/strict";
import { test } from "node:test";
import { ELEMENTS, frameColor } from "./elements.ts";

test("every element has a frame color of its own", () => {
  assert.equal(new Set(ELEMENTS.map((e) => frameColor(e.n))).size, 118);
});
