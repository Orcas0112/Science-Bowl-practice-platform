// Plays as two teammates, somebody they share a room with, and a stranger, and looks through all that the server sends
// each of them for something that belongs to another player. For a running TEST copy only, because it creates players:
//   node scripts/check-privacy.mjs http://localhost:8080
const site = process.argv[2] ?? "http://localhost:8080";
if (!["localhost", "127.0.0.1"].includes(new URL(site).hostname)) throw new Error("Only for a test copy on this computer.");
const API = `${site.replace(/\/$/, "")}/api`;

let bad = 0;
function eq(label, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(ok ? "ok " : "BAD", label, ok ? "" : `${JSON.stringify(got)} want ${JSON.stringify(want)}`);
}

/** Everything each player was sent. */
const seen = new Map();
let n = 0;
/** One request as this player's own browser would send it. */
async function as(p, path, body) {
  n++;
  const headers = { "content-type": "application/json", "x-forwarded-for": `172.20.${(n >> 8) & 255}.${n & 255}` };
  if (p) headers.authorization = `Bearer ${p.id}`;
  const r = await fetch(API + path, body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers });
  const text = await r.text();
  if (p) seen.set(p.nickname, `${seen.get(p.nickname) ?? ""}\n${text}`);
  let data = null;
  try { data = JSON.parse(text); } catch { /* sound, or an empty answer */ }
  return { status: r.status, data, text };
}
const player = async (nickname) => (await as(null, "/players", { nickname, initials: nickname[0] })).data;

const misses = (p, topic, questionCount) => play(p, { mode: "custom", topics: [topic], questionCount });
/** Plays a session to its end with every answer wrong. */
async function play(p, config) {
  let m = (await as(p, "/matches", { playerId: p.id, config: { ...config, presentation: "voice", answerMethod: "judge", seats: [{ code: "A-C", type: "human", name: p.nickname }] } })).data;
  const act = async (action) => {
    const r = await as(p, `/matches/${m.id}/actions`, action);
    if (r.status !== 200) throw new Error(`${action.type}: ${r.status} ${r.text}`);
    m = r.data;
  };
  while (m.phase !== "finished") {
    await act({ type: "start_reading" });
    await act({ type: "reading_finished" });
    await act({ type: "buzz", seat: "A-C", msAfterRead: 0 });
    await act({ type: "answer", seat: "A-C", answer: "__incorrect__" });
    await act({ type: "next" });
  }
  return m.id;
}

const [ann, ben, cat, eve] = [await player("Ann"), await player("Ben"), await player("Cat"), await player("Eve")];
const everyone = [ann, ben, cat, eve];
const session = await misses(ann, "Mechanics", 6);
await misses(ben, "Mechanics", 5);
const own = (await as(ann, `/attempts?playerId=${ann.id}&result=toreview`)).data.items;
eq("the owner sees the questions they missed", own.length, 6);
const tag = await as(ann, `/players/${ann.id}/miss-tags`, { matchId: own[0].matchId, event: own[0].event, tag: "misheard" });
eq("the owner gives a reason", tag.status, 200);
const code = (await as(ann, `/players/${ann.id}/recovery-code`, {})).data.code;

// A practice session, by its address.
const paths = [`/matches/${session}`, `/matches/${session}/audio/announce`, `/matches/${session}/audio/announce/0`, `/matches/${session}/audio/question`];
for (const path of paths) {
  eq(`session closed to others: ${path.split("/").slice(3).join("/") || "itself"}`, [(await as(ben, path)).status, (await as(eve, path)).status, (await as(null, path)).status], [403, 403, 401]);
}
eq("session open to its owner", (await as(ann, paths[0])).status, 200);
const running = (await as(ann, "/matches", { playerId: ann.id, config: { mode: "quick", questionCount: 5, presentation: "voice", answerMethod: "typed" } })).data;
eq("nobody else can play on in it", [(await as(ben, `/matches/${running.id}/actions`, { type: "start_reading" })).status, (await as(null, `/matches/${running.id}/actions`, { type: "start_reading" })).status], [403, 401]);
eq("and nothing moved", (await as(ann, `/matches/${running.id}`)).data.version, running.version);
eq("sound for its owner", (await as(ann, `/matches/${running.id}/audio/announce`)).status, 200);

// A team of two, seen by both and by somebody outside.
const team = (await as(ann, "/teams", { playerId: ann.id, name: "The Quarks" })).data;
await as(ben, "/teams/lookup", { playerId: ben.id, code: team.code });
await as(ben, "/teams/join", { playerId: ben.id, code: team.code });
const summary = (await as(ben, `/players/${ben.id}/team/summary`)).data;
await as(ben, `/players/${ben.id}/team`);
eq("the team sees the shared weak topic", summary.weak, [{ subject: "Physics", topic: "Mechanics", players: 2 }]);
eq("names in alphabetical order", summary.members.map((m) => m.nickname), ["Ann", "Ben"]);
eq("nothing else beside them", Object.keys(summary).sort(), ["days", "members", "next", "noBuzz", "quiet", "skills", "subjects", "weak"]);
eq("skills: a name and a count, never who, never a count of one", summary.skills.every((s) => Object.keys(s).sort().join() === "name,players,skill,tried" && s.players !== 1), true);
eq("numbers only", [Object.keys(summary.members[0]).sort(), Object.keys(summary.members[0].subjects[0]).sort()], [["id", "nickname", "subjects", "you"], ["right", "subject", "tried"]]);
eq("a stranger sees no team", [(await as(eve, `/players/${eve.id}/team`)).data.team, (await as(eve, `/players/${eve.id}/team/summary`)).status], [null, 404]);
for (const m of summary.members.filter((x) => !x.you)) {
  const tries = [`/players/${m.id}`, `/players/${m.id}/stats`, `/players/${m.id}/team`, `/players/${m.id}/daily`, `/attempts?playerId=${m.id}`, `/players/${m.id}/achievements`, `/players/${m.id}/recovery-code`];
  eq("a teammate's team id opens nothing", await Promise.all(tries.map(async (t) => (await as(ben, t)).status)), tries.map(() => 404));
}

// A match room with a teammate, an acquaintance and an onlooker, from the lobby to a match being played.
const room = (await as(ann, "/rooms", { playerId: ann.id, subject: "Physics" })).data;
for (const p of [ben, cat, eve]) await as(p, `/rooms/${room.code}/join`, { playerId: p.id });
for (const p of [ben, cat, eve]) await as(p, `/rooms/${room.code}/actions`, { playerId: p.id, type: "ready", ready: true });
const dan = await player("Dan");
eq("a room is closed to who has only its code", [(await as(dan, `/rooms/${room.code}/events?playerId=${dan.id}`)).status, (await as(dan, `/rooms/${room.code}/events`)).status, (await as(dan, `/rooms/${room.code}/sync`, { playerId: dan.id })).status], [403, 403, 403]);
// Whoever leaves stops being told about the room at once.
const gone = await player("Gil");
await as(gone, `/rooms/${room.code}/join`, { playerId: gone.id });
const stream = await fetch(`${API}/rooms/${room.code}/events?playerId=${gone.id}`);
const closed = (async () => { try { for await (const _ of stream.body); } catch { /* cut off */ } return true; })();
await as(gone, `/rooms/${room.code}/actions`, { playerId: gone.id, type: "leave" });
eq("the stream of someone who left is closed", await Promise.race([closed, new Promise((r) => setTimeout(() => r(false), 3000))]), true);
const begun = await as(ann, `/rooms/${room.code}/actions`, { playerId: ann.id, type: "start" });
eq("the room plays", [begun.status, begun.data?.status], [200, "playing"]);
await Promise.all(everyone.map(async (p) => {
  const stop = AbortSignal.timeout(4000);
  try {
    const r = await fetch(`${API}/rooms/${room.code}/events?playerId=${p.id}`, { signal: stop });
    for await (const part of r.body) seen.set(p.nickname, seen.get(p.nickname) + Buffer.from(part).toString());
  } catch (e) {
    if (!stop.aborted) throw e;
  }
}));
await play(ann, { mode: "daily" });
const friends = (await as(ben, `/players/${ben.id}/daily`)).data.friends;
eq("a daily score of someone from the room: name and score only", friends, [{ nickname: "Ann", score: 0 }]);
for (const p of everyone) for (const what of ["", "/daily"]) await as(p, `/players/${p.id}${what}`);

// Now all of it, for every viewer.
eq("everyone followed the room", everyone.filter((p) => !seen.get(p.nickname).includes("data: {")).length, 0);
for (const viewer of everyone) {
  const text = seen.get(viewer.nickname);
  eq(`${viewer.nickname} was sent no other player's id`, everyone.filter((p) => p !== viewer && text.includes(p.id)).map((p) => p.nickname), []);
  if (viewer === ann) continue;
  eq(`${viewer.nickname} was sent nothing of Ann's misses`, [text.includes(session), text.includes("misheard"), text.includes(code)], [false, false, false]);
}
const bens = new Set((await as(ben, `/attempts?playerId=${ben.id}`)).data.items.map((a) => a.questionId));
const onlyAnns = own.map((q) => q.questionId).filter((id) => !bens.has(id));
eq("Ann missed some questions that Ben never had", onlyAnns.length > 0, true);
eq("Ben was sent none of those", onlyAnns.filter((id) => seen.get("Ben").includes(id)).length, 0);
for (const viewer of [cat, eve]) eq(`${viewer.nickname} was sent none of the missed questions`, own.filter((q) => seen.get(viewer.nickname).includes(q.questionId)).length, 0);
eq("the search itself works", [seen.get("Ann").includes(ann.id), seen.get("Ann").includes("misheard"), seen.get("Ann").includes(own[0].questionId)], [true, true, true]);

console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
