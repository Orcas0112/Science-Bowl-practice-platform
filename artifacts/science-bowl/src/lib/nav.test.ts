import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isHere, MAIN, PROFILE } from "./nav.ts";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
test("the main menu has five places and the profile button the other three", () => {
  assert.deepEqual(MAIN.map((n) => n.label), ["Play", "Multiplayer", "Team", "My Progress", "Question Bank"]);
  assert.deepEqual(PROFILE.map((n) => n.label), ["Awards", "Collection", "Settings"]);
});
test("every address from before still opens a page", () => {
  const app = read("../App.tsx");
  for (const path of ["/", "/multiplayer", "/team", "/multiplayer/:code", "/arena/:matchId", "/daily", "/bank", "/performance", "/achievements", "/collection", "/settings", "/version"])
    assert.ok(app.includes(`path="${path}"`), path);
  for (const n of [...MAIN, ...PROFILE]) assert.ok(app.includes(`path="${n.href}"`), n.href);
});
test("Daily can be opened from Play", () => assert.match(read("../pages/play.tsx"), /href="\/daily"/));
test("the open page is marked, and no other", () => {
  const marked = (loc: string) => [...MAIN, ...PROFILE].filter((n) => isHere(n.href, loc)).map((n) => n.label);
  assert.deepEqual([marked("/"), marked("/multiplayer/ABCD"), marked("/settings"), marked("/daily")], [["Play"], ["Multiplayer"], ["Settings"], []]);
});
