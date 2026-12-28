import assert from "node:assert/strict";
import { test } from "node:test";
import { howFor, nextHow, readHow, USUAL, type How } from "./how.ts";

const mine: How = { presentation: "text", answerMethod: "spoken", answerSeconds: 15, audioEnabled: false };
test("saved ways of practicing come back, and anything missing or spoiled is the usual", () => {
  assert.deepEqual(readHow(JSON.stringify(mine)), mine);
  for (const raw of [null, "", "{", "null", "[]", "7", '{"presentation":"loud","answerMethod":"judge","answerSeconds":900,"audioEnabled":"no"}']) assert.deepEqual(readHow(raw), USUAL, String(raw));
  assert.deepEqual(readHow('{"answerSeconds":20}'), { ...USUAL, answerSeconds: 20 });
});
test("only practice and review may show text, and matches with their own rules take nothing", () => {
  assert.deepEqual([howFor("custom", mine), howFor("review", mine)], [mine, mine]);
  assert.deepEqual(howFor("tossups", mine), { ...mine, presentation: "voice", audioEnabled: true });
  for (const mode of ["regional", "national", "daily"] as const) assert.deepEqual(howFor(mode, mine), {});
});
test("a listening-only session does not wipe the saved presentation, and a host who judges is not kept", () => {
  const voice = { presentation: "voice" as const, audioEnabled: true, answerSeconds: 10 };
  assert.deepEqual(nextHow(mine, { mode: "tossups", answerMethod: "typed", ...voice }), { ...mine, answerMethod: "typed", answerSeconds: 10 });
  assert.equal(nextHow(mine, { mode: "custom", answerMethod: "judge", ...voice }).answerMethod, "spoken");
  assert.equal(nextHow(mine, { mode: "national", answerMethod: "typed", ...voice }), mine);
});
