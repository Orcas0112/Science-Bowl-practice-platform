import assert from "node:assert/strict";
import { test } from "node:test";
import { follow, pace, serverClock } from "./follow.ts";

function line() {
  let now = 1000;
  const opened: any[] = [], heard: string[] = [];
  const f = follow("/events", { message: (d) => heard.push(d), ping: () => {}, down: (d) => heard.push(d ? "down" : "up") }, () => {
    const s: any = { readyState: 0, close() { this.readyState = 2; }, addEventListener: (_: string, fn: unknown) => (s.ping = fn) };
    opened.push(s);
    return s;
  }, () => now);
  const last = () => opened.at(-1);
  return { f, opened, heard, last, wait: (ms: number) => { now += ms; f.check(); }, up: () => { last().readyState = 1; last().ping({ data: "1" }); } };
}

test("a connection that goes silent is replaced, and the dead one is no longer listened to", () => {
  const l = line();
  l.up();
  l.wait(5000);
  l.last().ping({ data: "1" });
  l.wait(5000);
  assert.equal(l.opened.length, 1, "regular signals keep it");
  const dead = l.last();
  l.wait(2000);
  assert.deepEqual([l.opened.length, l.heard], [2, ["down"]]);
  dead.onmessage({ data: "late" });
  l.up();
  l.last().onmessage({ data: "room" });
  assert.deepEqual(l.heard, ["down", "up", "room"]);
});

test("a refused connection is tried again, more slowly each time, until it works", () => {
  const l = line();
  const refuse = () => { l.last().readyState = 2; l.last().onerror(); };
  refuse();
  l.wait(900);
  assert.equal(l.opened.length, 1);
  l.wait(200);
  assert.equal(l.opened.length, 2);
  refuse();
  l.wait(1500);
  assert.equal(l.opened.length, 2);
  l.wait(600);
  assert.equal(l.opened.length, 3);
  l.up();
  assert.deepEqual(l.heard, ["down", "up"]);
  refuse();
  l.wait(1100);
  assert.equal(l.opened.length, 4, "a success starts the waits over");
});

test("a server that sends no regular signals is not taken for a dead one", () => {
  const l = line();
  l.last().readyState = 1;
  l.last().onmessage({ data: "room" });
  l.wait(60_000);
  assert.equal(l.opened.length, 1);
});

test("an attempt that never opens is started again", () => {
  const l = line();
  l.wait(9000);
  assert.equal(l.opened.length, 1);
  l.wait(2000);
  assert.equal(l.opened.length, 2);
});

test("one late message does not move the clock", () => {
  const c = serverClock();
  c.heard(5050, 100); // 50 ms on the way, so the server is 5000 ahead
  c.heard(6000, 3000); // 2 seconds on the way
  assert.equal(c.now(3000), 7950);
  c.heard(70_000, 65_100);
  assert.equal(c.now(65_100), 70_000, "old measurements are dropped");
});

test("late sound catches up without losing words, and somebody new joins where the room is", () => {
  assert.deepEqual(pace(0.05, 1), { jump: false, speedUp: 1 });
  assert.deepEqual(pace(1.5, 1), { jump: false, speedUp: 1.2 });
  assert.deepEqual(pace(0.2, 1.2), { jump: false, speedUp: 1.2 }, "until it has caught up");
  assert.deepEqual(pace(0.2, 1), { jump: false, speedUp: 1 });
  assert.deepEqual(pace(4, 1), { jump: false, speedUp: 1.2 }, "a slow phone still hears the start");
  assert.deepEqual(pace(4, 1, true), { jump: true, speedUp: 1 });
  assert.deepEqual(pace(8, 1), { jump: true, speedUp: 1 });
});
