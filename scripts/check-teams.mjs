// Tries the team rules on a running TEST copy, many requests at the same moment included:
//   node scripts/check-teams.mjs http://localhost:8080
// It creates players and teams, so it refuses any address that is not on this computer.
const site = process.argv[2] ?? "http://localhost:8080";
if (!["localhost", "127.0.0.1"].includes(new URL(site).hostname)) throw new Error("Only for a test copy on this computer.");
const B = site.replace(/\/$/, "") + "/api";
let n = 0,
  bad = 0;
const c = async (p, b, m = "POST") => {
  n++;
  const r = await fetch(B + p, {
    method: m,
    headers: { "content-type": "application/json", "x-forwarded-for": `172.9.${(n >> 8) & 255}.${n & 255}` },
    body: b && JSON.stringify(b),
  });
  const t = await r.text();
  seen.push(t);
  let j;
  try {
    j = JSON.parse(t);
  } catch {
    j = t;
  }
  return [r.status, j];
};
let seen = [];
const eq = (l, a, b) => {
  const x = JSON.stringify(a),
    y = JSON.stringify(b);
  if (x === y) return console.log("ok ", l);
  bad++;
  console.log("BAD", l, x, "want", y);
};
const mk = async (i) => {
  const p = (await c("/players", { nickname: "P" + i, initials: "P" }))[1];
  return p.id;
};
const P = [];
for (let i = 0; i < 20; i++) P.push(await mk(String(i).padStart(2, "0")));
seen = [];
const team = async (p) => (await c(`/players/${p}/team`, undefined, "GET"))[1].team;
eq("no team", await team(P[0]), null);
eq("blank name", (await c("/teams", { playerId: P[0], name: "   " }))[0], 400);
eq("name nobody can see", (await c("/teams", { playerId: P[0], name: "\u200b" }))[0], 400);
eq(
  "bad characters",
  [
    (await c("/teams", { playerId: P[0], name: "a\u0000b" }))[0],
    (await c("/teams/lookup", { playerId: P[0], code: "AB\u0000" }))[0],
    (await c("/teams/lookup", { playerId: "a\u0000", code: "ABCDEF" }))[0],
    (await c("/players/a%00b/team", undefined, "GET"))[0],
  ],
  [400, 400, 400, 400],
);
eq("long name", (await c("/teams", { playerId: P[0], name: "x".repeat(31) }))[0], 400);
eq("unknown player", (await c("/teams", { playerId: "nobody", name: "x" }))[0], 404);
eq(
  "create 5 at once: one works",
  (await Promise.all([1, 2, 3, 4, 5].map((i) => c("/teams", { playerId: P[0], name: " The  Quarks " })))).map((r) => r[0]).sort(),
  [201, 409, 409, 409, 409],
);
let t = await team(P[0]);
eq("name tidy", t.name, "The Quarks");
eq("leader", t.leader, true);
let r = await c("/teams/lookup", { playerId: P[1], code: t.code.toLowerCase() });
eq("lookup", r, [200, { name: "The Quarks", size: 1 }]);
eq("lookup joins nobody", (await team(P[0])).members.length, 1);
eq("wrong code", (await c("/teams/lookup", { playerId: P[1], code: "ZZZZZ2" }))[0], 404);
eq("lookup needs a player", (await c("/teams/lookup", { playerId: "x", code: t.code }))[0], 404);
eq(
  "same player joins 6 at once",
  (await Promise.all([1, 2, 3, 4, 5, 6].map(() => c("/teams/join", { playerId: P[1], code: t.code })))).map((r) => r[0]).sort(),
  [200, 409, 409, 409, 409, 409],
);
r = await Promise.all(P.slice(2).map((p) => c("/teams/join", { playerId: p, code: t.code })));
eq("18 join at once: 13 fit", [r.filter((x) => x[0] === 200).length, r.filter((x) => x[0] === 409).length], [13, 5]);
const inn = [P[0], P[1], ...P.slice(2).filter((_, i) => r[i][0] === 200)],
  out = P.slice(2).filter((_, i) => r[i][0] !== 200);
eq("full on lookup", (await c("/teams/lookup", { playerId: out[0], code: t.code }))[0], 409);
t = await team(P[0]);
eq("15", t.members.length, 15);
eq(
  "one leader, me",
  t.members.filter((m) => m.leader).map((m) => m.you),
  [true],
);
eq(
  "sorted by name",
  t.members.map((m) => m.nickname),
  t.members
    .map((m) => m.nickname)
    .slice()
    .sort(),
);
eq("member cannot replace", (await c("/teams/code", { playerId: P[1] }))[0], 403);
eq("member cannot remove", (await c("/teams/remove", { playerId: P[1], memberId: t.members[0].id }))[0], 403);
eq(
  "outsider cannot",
  [
    (await c("/teams/code", { playerId: out[0] }))[0],
    (await c("/teams/leave", { playerId: out[0] }))[0],
    (await c("/teams/remove", { playerId: out[0], memberId: t.members[0].id }))[0],
  ],
  [404, 404, 404],
);
eq(
  "teammate id is no key",
  [
    (await c(`/players/${t.members[1].id}`, undefined, "GET"))[0],
    (await c(`/players/${t.members[1].id}/team`, undefined, "GET"))[0],
    (await c("/teams/leave", { playerId: t.members[1].id }))[0],
  ],
  [404, 404, 404],
);
eq("not myself", (await c("/teams/remove", { playerId: P[0], memberId: t.members.find((m) => m.you).id }))[0], 409);
let old = t.code;
r = await c("/teams/code", { playerId: P[0] });
eq("replaced, all stay", [r[0], r[1].code !== old, r[1].members.length], [200, true, 15]);
eq("old code dead", (await c("/teams/lookup", { playerId: out[0], code: old }))[0], 404);
const last = (await team(inn[14])).members.find((m) => m.you).id;
old = r[1].code;
r = await c("/teams/remove", { playerId: P[0], memberId: last });
eq("removed, new code", [r[0], r[1].members.length, r[1].code !== old], [200, 14, true]);
eq("they see no team", await team(inn[14]), null);
eq("cannot come back", (await c("/teams/join", { playerId: inn[14], code: old }))[0], 404);
eq("removing twice", (await c("/teams/remove", { playerId: P[0], memberId: last }))[0], 404);
const summary = (p) => c(`/players/${p}/team/summary`, undefined, "GET");
r = await summary(P[0]);
eq("summary: members by their team id only", [r[0], r[1].members.map((m) => m.id).sort()], [200, (await team(P[0])).members.map((m) => m.id).sort()]);
eq("summary: not for a removed player, nor without a team", [(await summary(inn[14]))[0], (await summary(out[0]))[0]], [404, 404]);
const goer = (await team(inn[13])).members.find((m) => m.you).id;
await c("/teams/leave", { playerId: inn[13] });
eq("summary: gone right after leaving", (await summary(P[0]))[1].members.some((m) => m.id === goer), false);
await c("/teams/join", { playerId: inn[13], code: (await team(P[0])).code });
eq("room on a subject", (await c("/rooms", { playerId: out[2], subject: "Physics" }))[1].settings.subjects, ["Physics"]);
eq("room on an unknown subject", (await c("/rooms", { playerId: out[2], subject: "Nonsense" }))[0] >= 400, true);
eq("room on a topic", (({ settings: s, topicTossups: k }) => [s.subjects, s.topic, k > 0])((await c("/rooms", { playerId: out[2], subject: "Physics", topic: "Mechanics" }))[1]), [["Physics"], "Mechanics", true]);
eq("room on a topic of another subject", (await c("/rooms", { playerId: out[2], subject: "Chemistry", topic: "Mechanics" }))[0] >= 400, true);
// Two teammates let the first toss-up of a topic room run out.
const room = (await c("/rooms", { playerId: P[0], subject: "Physics", topic: "Mechanics" }))[1].code;
await c(`/rooms/${room}/join`, { playerId: P[1] });
await c(`/rooms/${room}/actions`, { playerId: P[1], type: "ready", ready: true });
eq("nothing counted before", (await summary(P[0]))[1].noBuzz, []);
eq("topic room starts", (await c(`/rooms/${room}/actions`, { playerId: P[0], type: "start" }))[0], 200);
for (let i = 0; i < 90; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const m = (await c(`/rooms/${room}/sync`, { playerId: P[0] }))[1].match;
  if (m.phase === "result" || m.questionNumber > 1) break;
}
for (let i = 0; i < 20 && !(await summary(P[0]))[1].noBuzz.length; i++) await new Promise((r) => setTimeout(r, 1000)); // counts are kept for a moment
r = (await summary(P[1]))[1].noBuzz;
eq("no buzz counted for the team", r.map((t) => [t.subject, t.topic, t.noBuzz === t.tossups, t.tossups <= 2]), [["Physics", "Mechanics", true, true]]);
const own = await c(`/players/${inn[14]}`, undefined, "GET");
eq("own record stays", own[0], 200);
r = await Promise.all([c("/teams/leave", { playerId: P[0] }), c("/teams/leave", { playerId: P[1] }), c("/teams/code", { playerId: P[0] })]);
eq(
  "leader and next leave together",
  r.slice(0, 2).map((x) => x[0]),
  [200, 200],
);
t = await team(inn[2]);
eq("one leader after", [t.members.length, t.members.filter((m) => m.leader).length], [12, 1]);
const code = t.code;
r = await Promise.all([...inn.slice(2, 14).map((p) => c("/teams/leave", { playerId: p })), c("/teams/join", { playerId: out[1], code })]);
eq(
  "all leave while one joins",
  r.slice(0, 12).every((x) => x[0] === 200),
  true,
);
const j = r[12][0],
  tt = await team(out[1]);
console.log("   joiner:", j);
eq("joiner consistent", j === 200 ? !!tt && tt.members.length === 1 && tt.leader : tt === null, true);
if (j === 200) await c("/teams/leave", { playerId: out[1] });
eq("empty team gone", (await c("/teams/lookup", { playerId: out[0], code }))[0], 404);
eq(
  "lookup limit from one network",
  await (async () => {
    let k = 0;
    for (let i = 0; i < 130; i++) {
      const x = await fetch(B + "/teams/lookup", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "9.9.9.9" },
        body: JSON.stringify({ playerId: P[0], code: "ZZZZZ3" }),
      });
      // The mark tells a page that this refusal is final.
      if (x.status === 429 && x.headers.has("x-answered-by") && (await x.json()).error) k++;
    }
    return k;
  })(),
  10,
);
seen = seen.filter((s) => !s.includes('"id":"' + own[1].id));
eq("no player id in any answer", P.filter((p) => seen.some((s) => s.includes(p))).length, 0);
console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
