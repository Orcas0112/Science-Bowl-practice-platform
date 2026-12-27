import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { ApiError, customFetch, isRefusal } from "../../../../lib/api-client-react/src/custom-fetch.ts";

/** Answers with these replies in turn, and counts the requests. */
async function ask(replies: Response[], path = "/api/recovery") {
  let n = 0;
  const real = globalThis.fetch;
  globalThis.fetch = async () => replies[Math.min(n++, replies.length - 1)]!.clone();
  const began = Date.now();
  try {
    const out = await customFetch(path, { method: "POST" }).then((data) => ({ data, error: null }), (error: unknown) => ({ data: null, error }));
    return { ...out, asked: n, ms: Date.now() - began };
  } finally {
    globalThis.fetch = real;
  }
}
const ours = () => Response.json({ error: "Too many wrong tries for this nickname." }, { status: 429, headers: { "X-Answered-By": "science-bowl" } });
const host = () => new Response("Rate exceeded.", { status: 429 });
const fine = () => Response.json({ ok: true });

test("a refusal by our own server is shown right away, with its message", async () => {
  const r = await ask([ours(), fine()]);
  assert.equal(r.asked, 1);
  assert.ok(r.ms < 300);
  assert.ok(r.error instanceof ApiError && isRefusal(r.error));
  assert.deepEqual(r.error.data, { error: "Too many wrong tries for this nickname." });
});
test("a request the busy host turned away is tried again", async () => {
  const r = await ask([host(), fine()]);
  assert.deepEqual([r.asked, r.data], [2, { ok: true }]);
});
test("a busy host followed by our own refusal ends there", async () => assert.equal((await ask([host(), ours(), fine()])).asked, 2));
test("match actions are left to the page, and a host's refusal is not taken for ours", async () => {
  const r = await ask([host(), fine()], "/api/matches/1/actions");
  assert.equal(r.asked, 1);
  assert.equal(isRefusal(r.error), false);
});
test("every place that decides about trying again asks whose refusal it is", () => {
  const src = new URL("../", import.meta.url);
  const lines = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !f.includes(".test.") && !f.startsWith("components/ui/"))
    .flatMap((f) => readFileSync(new URL(f, src), "utf8").split("\n").filter((l) => /\bretry: \(\w+, |=== 429|!== 429/.test(l)).map((l) => `${f}: ${l.trim()}`));
  assert.ok(lines.length >= 5, String(lines.length));
  for (const l of lines) assert.match(l, /isRefusal\(|hostIsBusy\(/, l);
});
