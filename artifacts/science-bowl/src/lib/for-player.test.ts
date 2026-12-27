import assert from "node:assert/strict";
import { test } from "node:test";
import { forPlayer } from "./for-player.ts";

test("choices saved by one profile start with the name of the profile that plays", () => {
  const saved = { mode: "computer", teamAName: "Ann's team", seatRows: [{ code: "A-C", name: "Ann" }, { code: "B-C", name: "Curie" }] };
  assert.deepEqual(forPlayer(saved, "Ben"), { mode: "computer", teamAName: "Ben's team", seatRows: [{ code: "A-C", name: "Ben" }, { code: "B-C", name: "Curie" }] });
  assert.equal(forPlayer({ ...saved, teamAName: "The Quarks" }, "Ben").teamAName, "The Quarks", "a name they typed stays");
});
