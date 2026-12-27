import assert from "node:assert/strict";
import { test } from "node:test";
import { studyNextLine, weakest } from "./study-next.ts";

const topic = (name: string, status: "unknown" | "weak" | "fine", right: number, tried: number, toReview: number) => ({ topic: name, status, right, tried, toReview });
test("weak topics are named, the weakest two first", () => {
  const all = [topic("Waves", "weak", 2, 5, 3), topic("Cells", "fine", 5, 5, 1), topic("Rocks", "weak", 0, 6, 6), topic("Atoms", "weak", 1, 5, 4)];
  assert.deepEqual(weakest(all).map((t) => t.topic), ["Rocks", "Atoms"]);
  assert.deepEqual(studyNextLine(all), { line: "Rocks and Atoms", verdict: false });
});
test("with no weak topic the closed row counts the topics that have questions to review", () => {
  assert.equal(studyNextLine([topic("Waves", "unknown", 0, 2, 2), topic("Cells", "unknown", 0, 1, 1), topic("Rocks", "unknown", 1, 1, 0)]).line, "2 topics with questions to review");
  assert.equal(studyNextLine([topic("Waves", "fine", 4, 6, 2)]).line, "1 topic with questions to review", "also when a topic was judged and is not weak");
  assert.equal(studyNextLine([topic("Waves", "unknown", 0, 1, 1)]).line, "1 topic with a question to review");
});
test("with nothing to review the row gives the verdict, which the open section does not repeat", () => {
  assert.deepEqual(studyNextLine([topic("Waves", "unknown", 2, 2, 0)]), { line: "Not enough data yet", verdict: true });
  assert.deepEqual(studyNextLine([]), { line: "Not enough data yet", verdict: true });
  assert.deepEqual(studyNextLine([topic("Waves", "fine", 5, 5, 0)]), { line: "No weak topics so far", verdict: true });
});
