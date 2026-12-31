import { createHash } from "node:crypto";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { byId, inSubject, questions, SUBJECTS } from "./bank";
import { acceptedAnswers, evaluate, negativeAmount, orderMatters, otherAnswer, type Verdict } from "./answers";
import { plainBrackets } from "./math-notation";
import { readNumber } from "./numbers";
import { ANY_ORDER, SET_ORDER } from "./part-answers";
import { FULL_ANSWERS } from "./key-answers";
import { OTHER_ANSWERS } from "./other-answers";
import { apply, loadQuestion, RuleError, type Action } from "./engine";
import { attempts, history, repeated, skillProgress, studyAfter, subjectProgress, topicProgress } from "./attempts";
import { momentsFor, stats } from "./stats";
import { buildQueue, candidates, rng, seenIn, similarPlan } from "./select";
import { newOnConcept, othersOnConcept, setWithNew, studyCard } from "./study";
import { mainSkill, SKILL_SHELF, skillPlan, SKILLS } from "./skills";
import skillTags from "../../data/skills.json";
import concepts from "../../data/study-concepts.json";
import { view, withChoice } from "./view";
import { perspective } from "./perspective";
import { applyAction, clipsNeeded, createRoom, openingSettings, joinRoom, roomView, advance, type RoomState } from "../rooms/room";
import { joinClips, keyOf, readClip, saveClip } from "../speech/clip";
import { STANDARD_LINES } from "../speech/lines";
import { artFor } from "./art";
import { DAILY_POINTS, dailyScore, streaks } from "./daily";
import { ownsReward, REWARDS } from "./rewards";
import { speechify } from "../speech/normalize";
import { corrections } from "../speech/pronounce";
import { bannerView, CARDS, frameView, ownsBanner, ownsFrame, PLATES, rowComplete, worn } from "./elements";
import { counter, LIMITS, limitsFor, network } from "../lib/limits";
import { whoAsks } from "../lib/owner";
import { joinCode } from "../lib/codes";
import { leaderOf, numbersOf, QUIET_DAYS, teamNoBuzz, teamSummary, teamView, type MemberRow, type SharedMatch } from "./team";
import { GUESSES, hashCode, nameKey, newCode, readCode, current, newDay, waitFor, waitText, wrongGuess } from "./recovery";
import { resetFacts, ACHIEVEMENTS, newlyUnlocked, type MatchRecord } from "./achievements";
import type { GameEvent, MatchConfig, MatchState, Question } from "./types";

const config: MatchConfig = { mode: "computer", presentation: "voice", answerMethod: "typed" };
const tossup = questions.find((q) => q.kind === "tossup" && q.format === "mc" && q.pairId && /^[WXYZ]\)/.test(q.answer) && !q.caution)!;
const letter = tossup.answer[0]!;
const wrong = letter === "W" ? "X" : "W";

function match(mode: MatchConfig["mode"] = "computer"): MatchState {
  const s: MatchState = {
    id: "t", version: 1, playerId: "p", createdAt: new Date(0).toISOString(), config: { ...config, mode }, phase: "ready",
    seats: [{ code: "A-C", team: "A", type: "human", name: "Ann" }, { code: "B-C", team: "B", type: "human", name: "Bo" }],
    scores: { A: 0, B: 0 }, teamNames: { A: "A", B: "B" }, queue: [[tossup.id, tossup.pairId], [tossup.id, null]], index: 0,
    current: "tossup", locked: [], recognized: null, bonusTeam: null, readingStarted: false, readingDone: false, restartReading: false,
    buzz: null, buzzedTeams: [], half: 1, halfMs: null, clockStartedAt: null, tiebreakStart: null, bots: {}, pending: null,
    lastResult: null, announcement: "", events: [], log: [], newAchievements: [], unlockedThisMatch: [], corrections: 0,
    violations: 0, winner: null, finishedAt: null, moments: [],
  };
  loadQuestion(s, "tossup", 0, rng("x"));
  return s;
}
const act = (s: MatchState, ...actions: Action[]) => actions.forEach((a) => apply(s, a, 1000, rng("y")));
const buzz = (seat: string): Action => ({ type: "buzz", seat, readFraction: 0.5, msAfterRead: 500 });
const answer = (text: string): Action => ({ type: "answer", answer: text });
const read: Action[] = [{ type: "start_reading" }, { type: "reading_finished" }];

test("correct toss-up scores 4, then only the captain's bonus scores 10", () => {
  const s = match();
  act(s, ...read, buzz("A-C"), answer(letter));
  assert.deepEqual(s.scores, { A: 4, B: 0 });
  act(s, { type: "next" });
  assert.equal(s.current, "bonus");
  assert.throws(() => act(s, { type: "start_reading" }, { type: "answer", seat: "B-C", answer: "1" }), RuleError);
  const bonus = byId.get(tossup.pairId!)!;
  act(s, { type: "reading_finished" }, answer(bonus.answer));
  if (s.phase === "judging") act(s, { type: "judge", correct: true });
  assert.equal(s.scores.A, 14);
});

test("wrong interrupt gives 4 to the other team, rereads, and hides the answer", () => {
  const s = match();
  act(s, { type: "start_reading" }, buzz("A-C"), answer(wrong));
  assert.deepEqual(s.scores, { A: 0, B: 4 });
  assert.equal(s.restartReading, true);
  assert.equal(view(s).lastResult, null);
  assert.equal(view(s).officialAnswer, null);
  assert.throws(() => act(s, buzz("A-C")), RuleError);
});

test("double interrupt awards each opponent 4 and ends the toss-up", () => {
  const s = match();
  act(s, { type: "start_reading" }, buzz("A-C"), answer(wrong), buzz("B-C"), answer(wrong));
  assert.deepEqual(s.scores, { A: 4, B: 4 });
  assert.equal(s.phase, "result");
});

test("wrong answer after full reading has no penalty and no reread", () => {
  const s = match();
  act(s, ...read, buzz("A-C"), answer(wrong));
  assert.deepEqual(s.scores, { A: 0, B: 0 });
  assert.equal(s.restartReading, false);
  act(s, { type: "timeout" });
  assert.equal(s.phase, "result");
});

test("blurt removes the team's chance without judging the answer", () => {
  const s = match();
  act(s, { type: "start_reading" }, { type: "blurt", seat: "A-C" });
  assert.equal(s.scores.B, 4);
  assert.deepEqual(s.locked, ["A"]);
});

test("a team without a captain answers its bonus through the seat the server names", () => {
  const s = match();
  s.seats[1] = { code: "B-1", team: "B", type: "human", name: "Bo" };
  act(s, ...read, buzz("B-1"), answer(letter), { type: "next" }, ...read);
  assert.equal(view(s).recognizedSeat, "B-1");
  act(s, { type: "answer", seat: view(s).recognizedSeat!, answer: "__no such answer__" });
  assert.notEqual(s.phase, "bonus");
});

test("a second buzz is refused", () => {
  const s = match();
  act(s, ...read, buzz("A-C"));
  assert.throws(() => act(s, buzz("B-C")), RuleError);
});

test("tied official match goes to toss-up tiebreakers", () => {
  const s = match("regional");
  s.halfMs = 480_000; s.queue = [[tossup.id, null]];
  act(s, ...read, { type: "timeout" });
  apply(s, { type: "next" }, 2000, rng("z"), () => Array.from({ length: 5 }, () => [tossup.id, null] as [string, null]));
  assert.equal(s.tiebreakStart, 1);
  assert.equal(s.phase, "ready");
});

test("half expiry leads to halftime and a fresh second-half clock", () => {
  const s = match("national");
  s.halfMs = 600_000;
  act(s, ...read, { type: "timeout" });
  apply(s, { type: "next" }, 700_000, rng("z"));
  assert.equal(s.phase, "halftime");
  apply(s, { type: "next" }, 800_000, rng("z"));
  assert.equal(s.half, 2);
  assert.equal(view(s, 800_000).clockMs, 600_000);
});

test("answer evaluation", () => {
  const q = (answer: string, format: Question["format"] = "short") => ({ ...tossup, answer, format, validatedAnswer: null, caution: false });
  assert.equal(evaluate(q("3/4"), "3/4"), "correct");
  assert.equal(evaluate(q("3/4"), "6/8"), "review");
  assert.equal(evaluate(q("12"), "13"), "incorrect");
  assert.equal(evaluate(q("2, 3, 4"), "4, 2, 3"), "correct");
  assert.equal(evaluate(q("3 (accept: muscovite)"), "Muscovite"), "correct");
  assert.equal(evaluate(q("MITOCHONDRIA"), "mitochondrion"), "review");
});

test("selection respects subject percentages, pairing and the daily seed", () => {
  const past = { seen: new Set<string>(), missed: new Set<string>(), answered: new Set<string>() };
  const queue = buildQueue({ ...config, mode: "custom", subjects: [{ name: "Mathematics", percent: 50 }, { name: "Physics", percent: 30 }, { name: "Energy", percent: 20 }] }, past, "s", 10);
  const held = queue.map(([t]) => byId.get(t!)!);
  assert.equal(held.filter((q) => q.subject === "Mathematics" && q.printedCategory !== "Energy").length, 5);
  assert.ok(held.every((q) => ["Mathematics", "Physics", "Energy"].some((n) => inSubject(q, n))));
  for (const [t, b] of queue) if (b) assert.equal(byId.get(b)!.id, byId.get(t!)!.pairId);
  const daily = () => buildQueue({ ...config, mode: "daily" }, past, "daily-2026-12-23", 10);
  assert.deepEqual(daily(), daily());
});

test("a subject repeated in a request gets one share, never more questions than asked for", () => {
  const none = { seen: new Set<string>(), missed: new Set<string>(), answered: new Set<string>() };
  const [x, y] = ["Mathematics", "Chemistry"];
  const subjects = [...Array(500).fill({ name: x, percent: 50 }), { name: y, percent: 50 }] as MatchConfig["subjects"];
  const queue = buildQueue({ ...config, mode: "custom", subjects }, none, "s", 20);
  assert.equal(queue.length, 20);
  assert.equal(queue.filter(([id]) => byId.get(id!)!.subject === x).length, 10);
});

test("bank is complete and ids are unique", () => {
  assert.equal(questions.length, 3752);
  assert.equal(new Set(questions.map((q) => q.id)).size, 3752);
});

const event = (e: Partial<GameEvent>): GameEvent => ({
  n: 0, at: new Date(0).toISOString(), kind: "tossup", qid: tossup.id, subject: tossup.subject, topic: tossup.topic, subtopic: tossup.subtopic,
  format: "mc", answer: "x", letter: "w", seat: "A-C", team: "A", correct: true, interrupted: false, blurt: false, msAfterRead: null,
  fraction: null, remainingMs: null, half: 1, expired: false, clockMs: null, before: { A: 0, B: 0 }, after: { A: 4, B: 0 },
  penaltyTo: null, points: 4, tossIndex: 0, otherTeamBuzzed: false, tiebreaker: false, ...e,
});
const record = (events: GameEvent[], scores = { A: 0, B: 0 }): MatchRecord => ({
  id: "m", config, date: "2026-01-01", finished: false, scores, winner: null, events, seats: match().seats, violations: 0, corrections: 0,
});
const unlocks = (matches: MatchRecord[], unlocked = new Set<string>()) => newlyUnlocked({ matches, facts: {}, unlocked }).map((a) => a.title);

test("catalog holds the 150 original achievements, 60 of them hidden, and 42 milestones", () => {
  assert.equal(ACHIEVEMENTS.length, 192);
  assert.equal(ACHIEVEMENTS.filter((a) => a.category !== "milestone").length, 150);
  assert.ok(ACHIEVEMENTS.every((a) => artFor(a.id)));
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 192);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.title)).size, 192);
  assert.equal(ACHIEVEMENTS.filter((a) => a.hidden).length, 60);
});

test("Nobody Expected That compares a win with the weakest subject of earlier matches only", () => {
  const of = (subject: string, correct: boolean, n: number) => Array.from({ length: n }, (_, i) => event({ subject, correct, tossIndex: i, at: new Date(i).toISOString() }));
  const past = record([...of("Physics", false, 10), ...of("Energy", true, 10)]);
  const win = (subject: string): MatchRecord => ({ ...record(of(subject, true, 10), { A: 40, B: 0 }), finished: true, winner: "A" });
  assert.ok(unlocks([past, win("Physics")]).includes("Nobody Expected That"));
  assert.ok(!unlocks([past, win("Energy")]).includes("Nobody Expected That"));
  assert.ok(!unlocks([win("Physics"), past]).includes("Nobody Expected That"));
});

test("an empty history unlocks nothing", () => assert.deepEqual(unlocks([]), []));

test("Take the W needs three distinct correct W answers and never unlocks twice", () => {
  const events = questions.slice(0, 3).map((q) => event({ qid: q.id, answer: q.id }));
  assert.ok(unlocks([record(events)]).includes("Take the W"));
  assert.ok(!unlocks([record(events.slice(0, 2))]).includes("Take the W"));
  assert.ok(!unlocks([record([events[0]!, events[0]!, events[0]!])]).includes("Take the W"));
  assert.ok(!unlocks([record(events)], new Set(["a001"])).includes("Take the W"));
});

const person = (id: string) => ({ id, nickname: id, initials: "AA" });
const io = { clipMs: () => 1000, random: rng("r"), past: async () => [], id: () => "m1" };
async function liveRoom() {
  const room: RoomState = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  await applyAction(room, null, { playerId: "guest", type: "ready", ready: true }, 0, io);
  const m = (await applyAction(room, null, { playerId: "host", type: "start" }, 0, io))!;
  let now = 0;
  // the server alone announces and starts reading
  while (room.flow!.step !== "reading") advance(room, m, (now += 100), io.clipMs, rng("t"));
  return { room, m, now: room.flow!.clip!.startAt + 400 };
}

test("room: players take opposite teams and reconnect to the same seat", () => {
  const room = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  joinRoom(room, person("guest"), "another");
  assert.deepEqual(room.members.map((m) => m.seat), ["A-C", "B-C"]);
});

test("room: members show the badge they wear, without its artwork, and rejoining updates it", () => {
  const room = createRoom("ABCDEF", { ...person("host"), facts: { flair: "a063" } }, undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  const shown = () => roomView(room, null, "guest", 0).members.map((m) => m.flair);
  assert.deepEqual(shown(), [{ id: "a063", title: "Laser Precision", tier: "Legendary", category: "skill", art: null }, null]);
  joinRoom(room, person("host"), "again");
  assert.deepEqual(shown(), [null, null]);
  room.members[0]!.flair = "removed-achievement";
  assert.equal(shown()[0], null);
});

test("room: first buzz locks out the other, and no device receives text or answers", async () => {
  const { room, m, now } = await liveRoom();
  for (const id of ["host", "guest"]) {
    const v = roomView(room, m, id, now);
    assert.equal(v.match!.question!.speechText, null);
    assert.equal(v.match!.question!.id, null);
    assert.equal(v.match!.lastResult, null);
    assert.equal(v.privateQuestion, null);
    assert.ok(!JSON.stringify(v).includes('"playerId"'));
  }
  await applyAction(room, m, { playerId: "guest", type: "buzz" }, now, io);
  await assert.rejects(applyAction(room, m, { playerId: "host", type: "buzz" }, now + 1, io), RuleError);
  assert.equal(m.recognized, "B-C");
  assert.equal(m.buzz!.interrupted, true);
  assert.equal(roomView(room, m, "host", now).clip!.url.includes("/announce"), true);
  await assert.rejects(applyAction(room, m, { playerId: "host", type: "answer", answer: "W" }, now + 2, io), RuleError);
});

test("room: an unanswered recognition times out on the server", async () => {
  const { room, m, now } = await liveRoom();
  await applyAction(room, m, { playerId: "host", type: "buzz" }, now, io);
  advance(room, m, now + 60_000, io.clipMs, rng("t"));
  assert.equal(m.scores.B, 4);
});

test("each online player sees the match from their own seat", async () => {
  const { room, m, now } = await liveRoom();
  await applyAction(room, m, { playerId: "guest", type: "buzz" }, now, io);
  advance(room, m, now + 60_000, io.clipMs, rng("t"));
  const guest = perspective(m, room.participants, "guest");
  assert.equal(guest.state.events[0]!.seat, "A-C");
  assert.equal(guest.state.scores.B, 4);
  assert.deepEqual(guest.record.people, { "A-C": "guest", "B-C": "host" });
  assert.equal(m.events[0]!.seat, "B-C");
});

test("audio-only single matches carry no written question", () => {
  const s = match();
  const q = view(s).question!;
  assert.deepEqual([q.id, q.speechText, q.imageUrl], [null, null, null]);
});

test("spoken form of choices and formulas", () => {
  assert.deepEqual(speechify("What is H2O?\nW) Water\nX) Salt"), ["What is H 2 O?", "W. Water", "X. Salt"]);
});

test("shape names and letters are spelled out, and pronunciation notes are not read", () => {
  const say = (t: string) => speechify(t).join(" ");
  assert.equal(say("Square ABCD and triangle BYC share side BC."), "Square A-B-C-D and triangle B-Y-C share side B-C.");
  assert.equal(say("In triangle ABC, angle A measures 43 degrees."), "In triangle A-B-C, angle eh measures 43 degrees.");
  assert.equal(say("A square has four sides."), "A square has four sides.");
  assert.equal(say("Final score: Team A 40. Team B 8."), "Final score: Team eh 40. Team B 8.");
  assert.equal(say("W) Chitin [KYE-tin]\nX) Keratin /KAIR-\nah-tin]\nY) A cell organelle forgan-ELL]"), "W. Chitin X. Keratin Y. A cell organelle");
  assert.equal(say("How is ATP used by the DOE?"), "How is A-T-P used by the D-O-E?");
  assert.equal(say("What is x — 7 at the point (-3, —8) and/or 5 m/s?"), "What is x minus 7 at the point negative 3 comma negative 8 and/or 5 meters per second?");
  assert.equal(say("Which is copper(II) [copper-two] oxide in Prophase II?"), "Which is copper two oxide in Prophase two?");
  // No question may still contain a bracketed note.
  for (const q of questions) {
    assert.doesNotMatch(say(q.speech), /[[\]|]/, q.id);
    // Removing notes must not take the question with them.
    const words = (t: string) => t.split(/\s+/).length, notes = (q.speech.match(/\[/g) ?? []).length;
    assert.ok(words(say(q.speech)) >= words(q.speech) - 2 - 6 * notes, `${q.id}: ${say(q.speech)}`);
  }
  assert.deepEqual([say("Z) B"), say("Z) Boron"), say("Team B 88."), say("Team B 8."), say("the 100™ term of the £ of x")], ["Z. B.", "Z. Boron", "Team B, 88.", "Team B 8.", "the 1 hundredth term of the f of x"]);
  assert.match(say(questions.find((q) => q.speech.includes("[AM-on-tuns]"))!.speech), /Amonton.s laws/);
  assert.match(say(questions.find((q) => q.speech.includes("[MAH-ree-ah]"))!.speech), /The lunar mariaseas are primarily composed of what rock type\?/);
});

test("powers, formulas and charges are said as a moderator would, and no scanning damage is left", () => {
  const say = (t: string) => speechify(t).join(" ");
  assert.equal(say("What is x² + y⁴ – 3x at 10⁻⁵?"), "What is x squared + y to the fourth minus 3x at 10 to the negative 5?");
  assert.equal(say("C₆H₁₂O₆, SO₄²⁻, H⁺ and Mg²⁺"), "C 6 H 12 O 6, S O 4 2 minus, H plus and M-G 2 plus");
  assert.equal(say("Fe₃O₄ and SiO₂"), "F-E 3 O 4 and S-I O 2");
  assert.equal(say("X) –½\nY) 8√3\nZ) eˣ"), "X. negative one half Y. 8 root 3 Z. e to the x");
  assert.equal(say("Simplify a⁷ times a⁵ in the years 10–20."), "Simplify eh to the seventh times eh to the fifth in the years 10–20.");
  assert.equal(say("Z) CaO yields Ca(OH)₂; 1) Na+; 2) Cl-"), "Z. C-eh O yields C-eh, O H, taken twice; 1. N-eh plus; 2. C-L minus");
  assert.equal(say("eˣ – 2, x² y³, Prophase I, 3²², 2HCl"), "e to the x, minus 2, x squared, y cubed, Prophase one, 3 to the 22nd, 2 H C-L");
  assert.equal(say("Is x/3 or 1/x at (0,5) and/or 5 m/s?"), "Is x over 3 or 1 over x at 0 comma 5 and/or 5 meters per second?");
  assert.equal(say("Is (–2, 3) or (30,3) on f(x)?"), "Is negative 2 comma 3 or 30 comma 3 on f of x?");
  assert.equal(say("through (2, 3) and (6,–4)"), "through 2 comma 3, and 6 comma negative 4");
  assert.equal(say("What is 1/3 + 5/6 – 3/2?"), "What is one third plus 5 sixths minus 3 halves?");
  assert.equal(say("Mix 2 1/4 cups."), "Mix 2 and one fourth cups.");
  assert.equal(say("the fractions 3 1/3 and 1 1/2"), "the fractions 3 and one third, and 1 and one half");
  assert.equal(say("What is 16/35 – 12/25?"), "What is 16 over 35 minus 12 over 25?");
  assert.equal(say("In 79 AD, H2 and CO: the ab term, the 100th NAIs"), "In 79 A-D, H 2 and C-O: the A-B term, the 1 hundredth N-eh-I’s");
  // words written alike but said two ways
  assert.equal(say("What do cells use to divide?"), "What do cells useverb to divide?");
  assert.equal(say("What is open parenthesis x + 3 close parenthesis squared?"), "What is open parenthesis x + 3 closeverb parenthesis squared?");
  assert.deepEqual(speechify("Is it at the point (1,\n1), on a 3-4-5 triangle?"), ["Is it at the point 1 comma 1, on a 3, 4, 5 triangle?"]);
  assert.equal(say("Is NADPH made in 4096 cells since 2019?"), "Is N-eh-D-P-H made in 4,096 cells since 2019?");
  assert.deepEqual(speechify("Which metal?\nW) Lead\nX) Tin"), ["Which metal?", "W. Leadmetal", "X. Tin"]);
  assert.equal(say("An increase in heat will increase it"), "An increase in heat will increaseverb it");
  // a corrected pronunciation needs a new recording; other lines keep theirs
  assert.equal(corrections("Meiosis, not mitosis, in chitin."), "maɪˈoʊsɪs kˈaɪtɪn");
  assert.equal(keyOf("x", ["Correct."]), createHash("sha1").update("4|x|Correct.").digest("hex"));
  assert.notEqual(keyOf("x", ["Meiosis."]), createHash("sha1").update("4|x|Meiosis.").digest("hex"));
  // 13 to 19 are stressed at the end, so "fifteen" is not heard as "fifty"; the voice itself needs this, whether written 15 or fifteen
  for (const t of ["is 15 and", "W. 13", "negative 17", "115 cents", "18,000", "13,332", "15.5 meters", "19%", "2019", "carbon-14", "the 15th", "Fifteen", "15000", "$1.15"]) assert.equal(corrections(t), "tˈiːn", t);
  for (const t of ["is 50 and", "5", "0.15", "1.15", "in 1933", "in 1905", "in 1911", "1500", "150", "canteen", "protein"]) assert.equal(corrections(t), "", t);
  // the same rule on the sounds themselves, in the voice process
  const worker = readFileSync("tts-worker.cjs", "utf8");
  const teens = new Function(`${worker.slice(worker.indexOf("const STEM"), worker.indexOf("async function say"))}; return teens;`)() as (s: string) => string;
  for (const [was, is] of [["fˈɪftiːn", "fˌɪftˈiːn"], ["sˈɛvəntˌiːn", "sˌɛvəntˈiːn"], ["ˈeɪtiːn θˈaʊzənd", "ˌeɪtˈiːn θˈaʊzənd"], ["fˈɪftiːnθ", "fˌɪftˈiːnθ"], ["fˈɔːtiːn", "fˌɔːtˈiːn"], ["fˈɪftiːn ˈoʊmz", "fˌɪftˈiːn ˈoʊmz"], ["fˈɪftiːn ˈeɪtθs", "fˌɪftˈiːn ˈeɪtθs"]]) assert.equal(teens(was!), is);
  // fifty, protein, and the years 1933, 1905 (both accents), 1911, 1918 and 1500 stay as they are
  for (const s of ["fˈɪfti", "pɹˈoʊtiːn", "nˈaɪntiːn θˈɜːɾiθɹˈiː", "nˈaɪntiːn ˈoʊ fˈaɪv", "nˈaɪntiːn ˈəʊ fˈaɪv", "nˈaɪntiːn ɪlˈɛvən", "fˈɪftiːn hˈʌndɹɪd"]) assert.equal(teens(s), s);
  assert.equal(speechify("If Mr. Malone buys two.").length, 1);
  assert.ok(speechify("word ".repeat(37).trim() + ".").length === 1, "no stray last words");
  // The wording was checked against the DOE originals on 2026-12-25. After an intended correction, check the question again and update this.
  assert.equal(createHash("sha256").update(questions.map((q) => `${q.id}\t${q.speech}`).join("\n")).digest("hex"), "3470be1f1f5da0db5c969261c84c6c17fec63a9a2a6bd90fb0119b4bd303f572");
  for (const q of questions.filter((q) => q.format === "mc" && q.id !== "S12-R06-B12")) assert.deepEqual(q.speech.match(/^[WXYZ]\)(?= )/gm), ["W)", "X)", "Y)", "Z)"], q.id);
  assert.match(say(questions.find((q) => q.id === "S14-R05-TU07")!.speech), /produces actinium-225 for/);
  for (const q of questions) {
    assert.doesNotMatch(q.speech, /[™®¢¥£§»«~|*@]|[a-z)]\?\d|\b1f\b|\bldent/, q.id);
    assert.match(q.speech, /^(?:[A-Z0-9"“(]|x\/2)/, q.id);
    assert.ok(speechify(q.speech).every((l) => /[a-z0-9]/i.test(l)), q.id);
    assert.doesNotMatch(say(q.speech), /[⁰¹²³⁴-⁹⁺⁻₀-₉½¾√]/, q.id);
  }
});

test("request limits: each address has its own allowance, which comes back when the window ends", () => {
  const count = counter();
  for (let i = 0; i < LIMITS.newPlayers.max; i++) assert.equal(count("newPlayers", "a", 0), 0);
  assert.equal(count("newPlayers", "a", 1000), 599);
  assert.equal(count("newPlayers", "b", 1000), 0);
  assert.equal(count("newRooms", "a", 1000), 0);
  assert.equal(count("newPlayers", "a", 600_000), 0);
});

test("addresses: IPv4 stays whole, IPv6 counts by its /64 block", () => {
  assert.equal(network("::ffff:203.0.113.7"), "203.0.113.7");
  assert.equal(network("2001:db8:1:2:aaaa::1"), network("2001:db8:1:2:bbbb:1:2:3"));
  assert.notEqual(network("2001:db8:1:2::1"), network("2001:db8:1:3::1"));
  assert.equal(network("2001:db8::1"), "2001:db8:0:0");
});

test("every original badge gives a card, every element can be earned, and frames must be owned", () => {
  assert.equal(CARDS.size, 150);
  const first = [...CARDS].filter(([, c]) => !c.special);
  assert.deepEqual(first.map(([, c]) => c.element).sort((a, b) => a - b), Array.from({ length: 118 }, (_, i) => i + 1));
  for (const [id] of first) assert.ok(!ACHIEVEMENTS.find((a) => a.id === id)!.unavailable, `${id} cannot be earned`);
  const idOf = (n: number) => first.find(([, c]) => c.element === n)![0];
  const [h, he] = [idOf(1), idOf(2)];
  assert.equal(rowComplete(1, [h]), false);
  assert.equal(rowComplete(1, [h, he]), true);
  assert.equal(ownsFrame("row-1", [h]), false);
  assert.equal(ownsFrame("row-1", [h, he]), true);
  assert.equal(ownsFrame(h, [he]), false);
  assert.equal(ownsFrame(h, [h]), true);
  for (const bad of ["row-0", "row-8", "row-1x", "", "nope"]) assert.equal(ownsFrame(bad, [h, he, bad]), false, bad);
  assert.equal(frameView("removed"), null);
  assert.equal(frameView(h, false)!.id, "");
  assert.deepEqual(frameView("row-2"), { id: "row-2", tier: "Row", element: null, row: 2 });
});

test("banners come from the right badges and must be earned", () => {
  const titles = Object.fromEntries([...PLATES].map(([id, plate]) => [plate, ACHIEVEMENTS.find((a) => a.id === id)!.title]));
  assert.deepEqual(titles, {
    wave: "Powered Up", seed: "Field Biologist", ring: "Lab Partner", moon: "Week Streak",
    line: "Lightning Reflexes", tour: "Houston, No Problems", chaos: "The Impossible Comeback", echo: "Walking Encyclopedia",
  });
  for (const [id, plate] of PLATES) {
    const badge = ACHIEVEMENTS.find((a) => a.id === id)!;
    assert.ok(!badge.hidden && !badge.unavailable, `${badge.title} cannot be earned in the open`);
    assert.equal(ownsBanner(plate, [id]), true);
    assert.equal(ownsBanner(plate, [...PLATES.keys()].filter((x) => x !== id)), false);
    assert.equal(bannerView(plate), plate);
    assert.deepEqual(worn({ frame: `plate-${plate}` }), { frame: undefined, banner: plate }, "one chosen before banners had their own place stays on");
  }
  for (const bad of ["plate-", "plate-nope", "moon"]) {
    assert.equal(ownsFrame(bad, [...PLATES.keys()]), false, bad);
    assert.equal(frameView(bad), null, bad);
  }
  for (const bad of ["", "nope", "plate-moon"]) assert.deepEqual([ownsBanner(bad, [...PLATES.keys()]), bannerView(bad)], [false, null], bad);
  assert.deepEqual(worn({ frame: "row-1", banner: "moon" }), { frame: "row-1", banner: "moon" }, "worn together");
  assert.deepEqual(worn({ frame: "plate-wave", banner: "moon" }), { frame: undefined, banner: "wave" }, "the old way of saving is the later choice");
  assert.deepEqual(worn(undefined), { frame: undefined, banner: undefined });
});

test("no two element frames look alike", () => {
  const looks = [...CARDS].map(([id, c]) => `${c.element} ${ACHIEVEMENTS.find((a) => a.id === id)!.tier}`);
  assert.equal(new Set(looks).size, looks.length, "the symbol and the rarity together tell every frame apart");
});

test("starting over keeps what a player wears, and drops counts toward badges", () => {
  const f = { flair: "a001", frame: "row-1", banner: "moon", buzzer: "bell", nameStyle: "teal", darkMode: true, nicknameChanges: 4, voices: ["x"], voiceTotal: 9, categories: ["Physics"] };
  assert.deepEqual(resetFacts(f, "2026-12-31"), { flair: "a001", frame: "row-1", banner: "moon", buzzer: "bell", nameStyle: "teal", darkMode: true, resetAt: "2026-12-31" });
});

test("a beginner who loses still earns milestones, and the numbers count only the player's own answers", () => {
  const q = (i: number) => questions[i]!;
  const said = (i: number, correct: boolean, seat = "A-C") => event({ qid: q(i).id, subject: q(i).subject, seat, team: "A", correct, tossIndex: i });
  const lost = { ...record([said(0, true), said(1, false), said(2, true, "A-1")], { A: 4, B: 20 }), winner: "B" as const, finished: true, seats: [{ code: "B-C", team: "B" as const, type: "computer" as const, name: "B" }] };
  const got = unlocks([lost]);
  for (const t of ["First Steps", "Got One!", "Good Sport"]) assert.ok(got.includes(t), t);
  for (const t of ["First Win", "Better Together", "Learned It"]) assert.ok(!got.includes(t), t);
  assert.ok(!unlocks([{ ...record([]), finished: true }]).includes("First Steps"), "a match nobody answered in does not count");
  assert.ok(unlocks([lost, record([said(1, true)])]).includes("Learned It"));
  assert.ok(!unlocks([{ ...lost, seats: [] }]).includes("Good Sport"), "nobody to lose to");
  const friend = { ...lost, people: { "A-C": "me", "B-C": "you" } };
  assert.ok(unlocks([friend]).includes("Better Together"));
});

test("daily challenge: points, streaks and awards", () => {
  assert.equal(DAILY_POINTS.reduce((a, b) => a + b), 1000);
  const all = DAILY_POINTS.map((_, i) => event({ kind: "tossup", seat: "A-C", correct: true, tossIndex: i }));
  assert.equal(dailyScore(all), 1000);
  assert.equal(dailyScore([...all.slice(0, 1), event({ kind: "tossup", seat: "A-C", correct: false, tossIndex: 9 })]), 50);
  const queue = buildQueue({ ...config, mode: "daily" }, { seen: new Set(), missed: new Set(), answered: new Set() }, "daily-2027-01-02", DAILY_POINTS.length);
  assert.equal(queue.length, DAILY_POINTS.length);
  assert.ok(queue.every(([toss, bonus]) => toss && !bonus), "ten toss-ups, no bonuses");
  assert.deepEqual(streaks([], "2027-01-02"), { best: 0, current: 0 });
  assert.deepEqual(streaks(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-01"], "2027-01-02"), { best: 3, current: 3 });
  assert.deepEqual(streaks(["2026-12-28", "2026-12-29", "2026-12-31"], "2027-01-02"), { best: 2, current: 0 });
  const day = (date: string, events = all.slice(0, 8)) => ({ ...record(events), finished: true, date, config: { ...config, mode: "daily" as const } });
  // 8 of 10 but only the easy ones is 700; the second try on a day never counts
  assert.ok(!unlocks([day("2027-01-01"), day("2027-01-01", all)]).includes("Perfect Day"));
  const got = unlocks([day("2027-01-01"), day("2027-01-02"), day("2027-01-03", all)]);
  for (const t of ["Daily Dose", "On Fire", "Daily Ace", "Perfect Day"]) assert.ok(got.includes(t), t);
  assert.ok(!got.includes("Week Streak"));
});

test("rewards belong to milestones and must be earned", () => {
  for (const [id, r] of REWARDS) {
    assert.equal(ACHIEVEMENTS.find((a) => a.id === id)?.category, "milestone", id);
    assert.equal(ownsReward(r.kind, r.id, [id]), true);
    assert.equal(ownsReward(r.kind, r.id, []), false);
  }
  assert.equal(new Set([...REWARDS.values()].map((r) => r.kind + r.id)).size, REWARDS.size);
  assert.equal(ownsReward("name", "bell", ["a151"]), false);
});

test("joined sentences keep their full length, and a damaged part is an error", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 && "needs ffmpeg" }, async () => {
  const dir = mkdtempSync(path.join(tmpdir(), "it's a clip-"));
  const tone = (seconds: number) => Float32Array.from({ length: 24_000 * seconds }, (_, i) => Math.sin(i / 10));
  const [a, b] = [await saveClip(dir, "a", tone(1)), await saveClip(dir, "b", tone(2))];
  const both = await joinClips(dir, "both", [a, b]);
  assert.ok(both.ms >= 3000 && both.ms < 3200, `${both.ms} ms`);
  assert.deepEqual(readClip(dir, "both"), both);
  writeFileSync(b.file, "");
  await assert.rejects(joinClips(dir, "broken", [a, b]));
  assert.equal(readClip(dir, "broken"), null);
  writeFileSync(path.join(dir, "a.json"), "");
  assert.equal(readClip(dir, "a"), null);
  assert.notEqual(keyOf("x", ["a", "b"]), keyOf("x", ["ab"]));
  rmSync(dir, { recursive: true });
});

test("every line the engine says with the standard team names is recorded ahead", () => {
  const recorded = new Set(STANDARD_LINES.flatMap(speechify));
  const said = (s: MatchState) => { for (const p of speechify(s.announcement)) assert.ok(recorded.has(p), p); };
  const finish = (a: number, b: number) => {
    const s = match();
    s.teamNames = { A: "Team A", B: "Team B" };
    s.scores = { A: a, B: b };
    apply(s, { type: "end" }, 1000, () => 0.5, () => []);
    assert.equal(s.phase, "finished");
    said(s);
    return s.announcement;
  };
  assert.equal(finish(40, 8), "Final score: Team A 40. Team B 8.");
  finish(0, 0); finish(124, 124); finish(4, 214);
  for (const n of [1, 51, 100]) for (const kind of ["Toss-up", "Bonus"]) assert.ok(recorded.has(`${kind} ${n}.`));
  const s = match();
  s.teamNames = { A: "Team A", B: "Team B" };
  for (const a of [{ type: "correct_score", team: "A", points: 4 }, { type: "correct_score", team: "B", points: -10 }, { type: "violation", seat: "A-C" }] as Action[]) {
    apply(s, a, 1000, () => 0.5, () => []);
    said(s);
  }
});

test("a room reads out the final score even when its voice is not ready at once, but not forever", async () => {
  const end = async () => {
    const { room, m, now } = await liveRoom();
    await applyAction(room, m, { playerId: "host", type: "end" }, now, { ...io, clipMs: () => null });
    assert.deepEqual([room.status, room.flow!.step], ["finished", "prepare"]);
    assert.deepEqual(clipsNeeded(room, m), [{ text: m.announcement, urgent: true }]);
    return { room, m, now };
  };
  const a = await end();
  advance(a.room, a.m, a.now + 1000, () => 3000, rng("t"));
  assert.equal(a.room.flow!.clip!.text, a.m.announcement);
  assert.deepEqual([a.room.flow!.step, a.room.flow!.at, clipsNeeded(a.room, a.m).length], ["idle", null, 0]);
  const b = await end();
  advance(b.room, b.m, b.now + 40_000, () => null, rng("t"));
  assert.deepEqual([b.room.flow!.step, b.room.flow!.clip], ["idle", null]);
});

const none = () => ({ seen: new Set<string>(), missed: new Set<string>(), answered: new Set<string>() });
const results = (s: MatchState) => attempts([s]).map((a) => a.result);

test("the student's own answer is kept, and older or judged records say it was not", () => {
  const s = match();
  act(s, ...read, buzz("A-C"), answer(wrong), { type: "timeout" });
  const [row] = history([s], {}).items;
  assert.equal(row!.given, wrong);
  assert.match(row!.correctAnswer, new RegExp(`${letter}\\)`));
  delete s.events[0]!.given; // as saved before answers were kept
  assert.equal(history([s], {}).items[0]!.given, null);
  const judged = match();
  judged.config.answerMethod = "judge";
  act(judged, ...read, buzz("A-C"), answer("__incorrect__"), { type: "timeout" });
  assert.equal(history([judged], {}).items[0]!.given, null);
  const late = match();
  act(late, ...read, buzz("A-C"), { type: "timeout" }, { type: "timeout" });
  assert.equal(history([late], {}).items[0]!.given, "");
});

test("no buzz counts only when time ran out and nobody on the team buzzed", () => {
  const silent = match();
  act(silent, ...read, { type: "timeout" });
  assert.deepEqual(results(silent), ["nobuzz"]);
  const wrongThenTimeout = match();
  act(wrongThenTimeout, ...read, buzz("A-C"), answer(wrong), { type: "timeout" });
  assert.equal(wrongThenTimeout.events.length, 2);
  assert.deepEqual(results(wrongThenTimeout), ["missed"]);
  const theyMissed = match();
  act(theyMissed, ...read, buzz("B-C"), answer(wrong), { type: "timeout" });
  assert.deepEqual(results(theyMissed), ["nobuzz"]);
  // The same match from the other side: they did buzz.
  assert.deepEqual(results(perspective(theyMissed, { x: "A-C", y: "B-C" }, "y").state), ["missed"]);
  const theyGotIt = match();
  act(theyGotIt, ...read, buzz("B-C"), answer(letter));
  assert.deepEqual(results(theyGotIt), ["other"]);
  assert.equal(stats([silent, wrongThenTimeout, theyMissed, theyGotIt]).noBuzz, 2);
  // A teammate's miss is not the team staying silent.
  const mate = match();
  mate.seats.push({ code: "A-1", team: "A", type: "human", name: "Cy" });
  act(mate, ...read, buzz("A-1"), answer(wrong), { type: "timeout" });
  assert.deepEqual(results(mate), ["other"]);
});

test("a question still open to the other team is not in the history", () => {
  const s = match();
  act(s, ...read, buzz("A-C"), answer(wrong));
  assert.equal(s.phase, "tossup");
  assert.equal(history([s], {}).total, 0);
  act(s, { type: "timeout" });
  assert.equal(history([s], {}).total, 1);
});

test("a bonus missed after a correct toss-up comes back by itself, once", () => {
  const tossup = questions.find((q) => q.kind === "tossup" && q.format === "mc" && !q.skipScoring && !q.validatedAnswer && q.pairId && !byId.get(q.pairId)!.skipScoring)!;
  const bonus = tossup.pairId!, letter = tossup.answer[0]!;
  const only = buildQueue({ ...config, mode: "review" }, { ...none(), missed: new Set([bonus]) }, "x", 20);
  assert.deepEqual(only, [[null, bonus]]);
  const both = buildQueue({ ...config, mode: "review" }, { ...none(), missed: new Set([bonus, tossup.id]) }, "x", 20);
  assert.deepEqual(both.flat().filter(Boolean).sort(), [bonus, tossup.id].sort());
  const chosen = buildQueue({ ...config, mode: "review", questionIds: [tossup.id, bonus, tossup.id, "nope"] }, none(), "x", 20);
  assert.equal(chosen.length, 2);
  assert.ok(chosen.some(([t, b]) => t === tossup.id && b === null) && chosen.some(([t, b]) => t === null && b === bonus));
  // A match can hold both kinds.
  const s = match("review");
  s.queue = [[tossup.id, null], [null, bonus]];
  act(s, ...read, buzz("A-C"), answer(letter), { type: "next" });
  assert.equal(s.current, "bonus");
  act(s, ...read, answer("__nothing like it__"));
  if (s.phase === "judging") act(s, { type: "judge", correct: false });
  act(s, { type: "next" });
  assert.equal(s.phase, "finished");
  assert.deepEqual(results(s), ["correct", "missed"]);
});

test("getting a question right later does not raise first-try accuracy", () => {
  const first = match(), again = match();
  act(first, ...read, buzz("A-C"), answer(wrong), { type: "timeout" });
  act(again, ...read, buzz("A-C"), answer(letter));
  const before = stats([first]), after = stats([first, again]);
  assert.deepEqual([before.firstTry.correct, before.firstTry.attempts, before.recovered, before.missedCount], [0, 1, 0, 1]);
  assert.deepEqual([after.firstTry.correct, after.firstTry.attempts, after.recovered, after.missedCount], [0, 1, 1, 0]);
  // Every number opens a list of the same length.
  for (const [n, result] of [[after.firstTry.attempts, "first"], [after.recovered, "recovered"], [after.missedCount, "toreview"], [after.attempts, "answered"]] as const)
    assert.equal(history([first, again], { result }).total, n);
});

test("a topic is called weak only after five different questions", () => {
  const topic = tossup.topic, list = questions.filter((q) => q.kind === "tossup" && q.topic === topic).slice(0, 5);
  const play = (q: Question) => {
    const s = match();
    s.queue = [[q.id, null]];
    s.config.answerMethod = "judge";
    act(s, ...read, buzz("A-C"), answer("__incorrect__"), { type: "timeout" });
    return s;
  };
  const four = list.slice(0, 4).map(play);
  assert.equal(topicProgress(attempts([...four, play(list[0]!)]))[0]!.status, "unknown");
  const five = topicProgress(attempts([...four, play(list[4]!)]))[0]!;
  assert.deepEqual([five.status, five.tried, five.right], ["weak", 5, 0]);
  // 60% is fine, anything under it is weak.
  const status = (right: number) => topicProgress(attempts(list.map((q, i) => solo(q, i < right ? "right" : "wrong"))))[0]!.status;
  assert.deepEqual([status(2), status(3)], ["weak", "fine"]);
});

test("chosen subjects and topics are kept to, shared evenly, and topped up when one runs short", () => {
  const ask = (c: Partial<MatchConfig>, n = 10) => buildQueue({ ...config, mode: "custom", ...c }, none(), "x", n).map(([t]) => byId.get(t!)!);
  const even = ask({ subjects: [{ name: "Physics", percent: 50 }, { name: "Energy", percent: 50 }] });
  assert.ok(even.filter((q) => q.subject === "Physics").length >= 5 && even.filter((q) => inSubject(q, "Energy")).length >= 5);
  // Set 16 has 27 Energy toss-ups for a share of 32, so Physics fills in.
  const short = ask({ sets: [16], subjects: [{ name: "Energy", percent: 90 }, { name: "Physics", percent: 10 }] }, 36);
  assert.equal(short.filter((q) => inSubject(q, "Energy")).length, 27);
  assert.equal(new Set(short.map((q) => q.id)).size, 36);
  assert.ok(ask({ topics: ["Mechanics"] }).every((q) => q.topic === "Mechanics"));
});

test("an older session finished later does not change what the first try was", () => {
  const older = match(), newer = match();
  act(newer, ...read, buzz("A-C"), answer(wrong), { type: "timeout" });
  for (const a of [...read, buzz("A-C"), answer(letter)]) apply(older, a, 9000, rng("y"));
  const r = stats([older, newer]);
  assert.deepEqual([r.firstTry.correct, r.firstTry.attempts, r.recovered, r.missedCount], [0, 1, 1, 0]);
});

test("numbers wait, like the lists, until a question is over", () => {
  const s = match();
  act(s, ...read, buzz("A-C"), answer(wrong));
  assert.equal(s.phase, "tossup");
  const r = stats([s]);
  assert.deepEqual([r.attempts, r.tossup.attempts, r.interrupts.attempts, r.byTopic.length, r.bySubject.length], [0, 0, 0, 0, 0]);
  act(s, { type: "timeout" });
  assert.deepEqual([stats([s]).attempts, stats([s]).byTopic.length], [1, 1]);
});

test("bonuses in a topic practice are on the topic, and new when new questions were asked for", () => {
  const topics = ["Mechanics"], topicOf = (id: string) => byId.get(id)!.topic;
  const ask = (h = none(), status: MatchConfig["status"] = "any") => buildQueue({ ...config, mode: "custom", topics, status }, h, "x", 100);
  const bonuses = ask().map(([, b]) => b).filter((b): b is string => !!b);
  assert.ok(bonuses.length > 0 && bonuses.every((b) => topicOf(b) === "Mechanics"));
  assert.ok(ask({ ...none(), seen: new Set(bonuses) }, "unseen").every(([, b]) => !b));
});

test("an even split across all subjects is not the percentages award", () => {
  const names = [...new Set(questions.map((q) => q.subject))];
  const record = (percents: number[]): MatchRecord => {
    const s = match("custom");
    return { id: "m", config: { ...s.config, subjects: names.map((name, i) => ({ name, percent: percents[i]! })) }, date: "2026-01-01", finished: false, scores: s.scores, winner: null, events: [], seats: s.seats, violations: 0, corrections: 0 };
  };
  assert.equal(names.length, 6);
  assert.ok(!unlocks([record([1, 1, 1, 1, 1, 1])]).includes("Control Freak"));
  assert.ok(unlocks([record([20, 20, 20, 20, 10, 10])]).includes("Control Freak"));
});

test("the chosen review questions are not sent while they are being played", () => {
  const s = match("review");
  s.config.questionIds = [tossup.id];
  assert.ok(!JSON.stringify(view(s)).includes(tossup.id));
  s.phase = "finished";
  assert.deepEqual(view(s).config.questionIds, [tossup.id]);
});

// S11-R01-TU16 is a Chemistry toss-up printed with a Physics bonus.
const crossed = byId.get("S11-R01-TU16")!;
const crossedOnly: Partial<MatchConfig> = { sets: [crossed.set], rounds: [crossed.round], subjects: [{ name: crossed.subject, percent: 1 }] };

test("a toss-up keeps its printed bonus when the two have different subjects", () => {
  assert.notEqual(byId.get(crossed.pairId!)!.subject, crossed.subject);
  const pairs = questions.filter((q) => q.kind === "tossup" && !q.skipScoring && q.pairId && !byId.get(q.pairId)!.skipScoring);
  assert.equal(pairs.filter((q) => byId.get(q.pairId!)!.subject !== q.subject).length, 284);
  for (const mode of ["regional", "national", "computer", "solo", "custom"] as const)
    assert.equal(buildQueue({ ...config, mode, ...crossedOnly }, none(), "x", 60).find(([t]) => t === crossed.id)![1], crossed.pairId, mode);
  assert.ok(buildQueue({ ...config, mode: "tossups", ...crossedOnly }, none(), "x", 60).every(([, b]) => b === null));
  assert.ok(buildQueue({ ...config, mode: "bonuses" }, none(), "x", 20).every(([t, b]) => t === null && b));
});

test("full matches are made of whole pairs that can be scored", () => {
  for (const mode of ["regional", "national", "computer"] as const) {
    const queue = buildQueue({ ...config, mode }, none(), mode, 60);
    assert.equal(queue.length, 60);
    assert.ok(queue.every(([t, b]) => b && byId.get(t!)!.pairId === b && !byId.get(b)!.skipScoring), mode);
  }
});

test("unseen covers the bonus too, in any subject and without a topic", () => {
  const seen = new Set([crossed.pairId!]);
  const alone = buildQueue({ ...config, mode: "custom", status: "unseen", ...crossedOnly }, { ...none(), seen }, "x", 60);
  assert.equal(alone.find(([t]) => t === crossed.id)![1], null);
  // Heard bonuses in all sets but one: a match takes its pairs from that set.
  const most = new Set(questions.filter((q) => q.kind === "bonus" && q.set !== 13).map((q) => q.id));
  const match = buildQueue({ ...config, mode: "national", status: "unseen" }, { ...none(), seen: most }, "x", 60);
  assert.ok(match.every(([t, b]) => b && byId.get(t!)!.set === 13 && !most.has(b)));
});

test("a session with bonuses takes pairs whose bonus is new, in every mode, and so does a room", async () => {
  const heard = new Set(questions.filter((q) => q.kind === "bonus" && q.set !== 13).map((q) => q.id));
  for (const mode of ["solo", "computer", "custom", "quick"] as const) {
    const queue = buildQueue({ ...config, mode }, { ...none(), seen: heard }, "x", 20);
    assert.ok(queue.some(([, b]) => b) && queue.every(([, b]) => !b || !heard.has(b)), mode);
  }
  const past = match();
  past.heard = Object.fromEntries(questions.filter((q) => q.set !== 13).map((q) => [q.id, "2027-01-01T00:00:00.000Z"]));
  const room = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  await applyAction(room, null, { playerId: "guest", type: "ready", ready: true }, 0, io);
  const m = (await applyAction(room, null, { playerId: "host", type: "start" }, 0, { ...io, past: async () => [past] }))!;
  assert.ok(m.queue.every(([t]) => byId.get(t!)!.set === 13));
});

test("the first time a question was heard is kept when it is read again", () => {
  const s = match();
  apply(s, { type: "start_reading" }, 1000, rng("x"));
  const first = s.heard![tossup.id];
  s.phase = "ready";
  apply(s, { type: "start_reading" }, 9000, rng("x"));
  assert.equal(s.heard![tossup.id], first);
});

test("a question left in the middle of its reading counts as heard", () => {
  const s = match();
  assert.equal(seenIn([s]).size, 0);
  act(s, { type: "start_reading" });
  assert.deepEqual([...seenIn([s])], [tossup.id]);
  assert.ok(!("heard" in view(s)));
});

/** One toss-up played alone, a second after the one before it. */
let tick = 0;
function solo(q: Question, how: "right" | "wrong" | "silent") {
  const s = match("custom");
  Object.assign(s, { id: `solo-${++tick}`, seats: s.seats.filter((x) => x.team === "A"), queue: [[q.id, null]] });
  s.config.answerMethod = "judge";
  const steps: Action[] = [...read, ...(how === "silent" ? [{ type: "timeout" }] : [buzz("A-C"), answer(how === "right" ? "__correct__" : "__incorrect__")])];
  for (const a of steps) apply(s, a, 1_000_000 + tick * 1000, rng("y"));
  assert.equal(s.phase, "result");
  return s;
}
const count = (all: MatchState[], f: Parameters<typeof history>[1]) => history(all, f).total;

test("fifteen first chances: 4 correct, 1 incorrect and 10 with no buzz", () => {
  const list = questions.filter((q) => q.kind === "tossup" && q.topic === "Mechanics" && !q.skipScoring).slice(0, 15);
  const all = list.map((q, i) => solo(q, i < 4 ? "right" : i < 5 ? "wrong" : "silent"));
  const check = (r: ReturnType<typeof stats>) => {
    for (const x of [r.firstChances, r.topics[0]!, r.subjects[0]!]) assert.deepEqual([x.right, x.wrong, x.noBuzz, x.tried, x.status], [4, 1, 10, 15, "weak"]);
  };
  check(stats(all));
  for (const where of [{}, { topic: "Mechanics" }, { subject: "Physics" }])
    for (const [result, n] of [["first", 15], ["firstanswered", 5], ["firstright", 4], ["firstmissed", 1], ["firstnobuzz", 10], ["firstnotright", 11]] as const)
      assert.equal(count(all, { ...where, result }), n, result);
  assert.deepEqual(history(all, { result: "firstnobuzz" }).items.map((x) => x.questionId).sort(), list.slice(5).map((q) => q.id).sort());
  // Playing them all again, and right, leaves the first results as they were.
  const again = [...all, ...list.map((q) => solo(q, "right"))];
  check(stats(again));
  assert.equal(stats(again).recovered, 11);
  assert.equal(count(again, { result: "recovered" }), 11);
});

test("someone else's answer is neither a miss, a no buzz nor a chance, and being right later is not a recovery", () => {
  const theirs = match();
  act(theirs, ...read, buzz("B-C"), answer(letter));
  const later = solo(tossup, "right");
  const list = attempts([theirs, later]);
  assert.deepEqual(list.map((a) => [a.result, a.own, a.first, a.firstAnswer, a.heardBefore]), [["other", false, false, false, false], ["correct", true, true, true, true]]);
  const r = stats([theirs, later]);
  assert.deepEqual([r.firstChances.right, r.firstChances.tried, r.recovered, r.noBuzz], [1, 1, 0, 0]);
});

test("time running out is a player's own no buzz unless another person was on their team", () => {
  const bots = match();
  bots.seats[1]!.type = "computer";
  act(bots, ...read, { type: "timeout" });
  assert.deepEqual(attempts([bots]).map((a) => [a.result, a.first]), [["nobuzz", true]]);
  const withMates = (...types: ("human" | "computer")[]) => {
    const s = match();
    types.forEach((type, i) => s.seats.push({ code: `A-${i + 1}`, team: "A", type, name: `Mate ${i}` }));
    act(s, ...read, { type: "timeout" });
    return s;
  };
  const alone = stats([withMates("computer", "computer")]);
  assert.deepEqual([alone.missedCount, alone.noBuzz, alone.firstChances.noBuzz, alone.topics[0]!.toReview], [1, 1, 1, 1], "bots decide nothing for the player");
  for (const team of [withMates("human"), withMates("computer", "human")]) {
    assert.deepEqual(attempts([team]).map((a) => [a.result, a.own, a.first]), [["nobuzz", false, false]]);
    const r = stats([team]);
    assert.deepEqual([r.missedCount, r.noBuzz, r.firstChances.tried, r.topics.length], [0, 0, 0, 0]);
    for (const f of [{ result: "toreview" }, { result: "nobuzz" }, { result: "firstnotright" }, { tag: "none" }] as const) assert.equal(count([team], f), 0, JSON.stringify(f));
    assert.equal(count([team], {}), 1, "the team's timeout stays in the full history");
    assert.equal(history([team], {}, { [`${team.id.slice(0, 8)}-0`]: "unknown" }).items[0]!.tag, null, "a reason saved under the old rule is not shown");
  }
  // A person on the other side is not a teammate, also when the match is seen from there.
  assert.equal(attempts([perspective(match2(), { x: "A-C", y: "B-C" }, "y").state])[0]!.own, true);
  // The team's silence later does not clear a miss that is the player's own.
  assert.equal(stats([solo(tossup, "wrong"), withMates("human")]).missedCount, 1);
});

test("a first answer after a silent first chance is told apart, and a recovered question counts once", () => {
  const all = [solo(tossup, "silent"), solo(tossup, "wrong"), solo(tossup, "right"), solo(tossup, "right")];
  assert.deepEqual(attempts(all).map((a) => [a.first, a.firstAnswer]), [[true, false], [false, true], [false, false], [false, false]]);
  assert.equal(stats(all).recovered, 1);
  assert.equal(stats([solo(tossup, "right"), solo(tossup, "wrong"), solo(tossup, "right")]).recovered, 0);
});

test("history can be narrowed to a reason, and misses without one stay listed", () => {
  const all = [solo(tossup, "wrong"), solo(crossed, "silent"), solo(tossup, "right")];
  const tags = { [`${all[0]!.id.slice(0, 8)}-0`]: "slip" as const };
  assert.deepEqual(history(all, { tag: "slip" }, tags).items.map((x) => [x.questionId, x.tag]), [[tossup.id, "slip"]]);
  assert.deepEqual(history(all, { tag: "none" }, tags).items.map((x) => x.questionId), [crossed.id]);
  assert.equal(history(all, {}, tags).total, 3);
});

test("a session left before its first result can be resumed, with the last one that has results", () => {
  const done = solo(tossup, "right"), left = match("custom");
  left.id = "left";
  act(left, { type: "start_reading" });
  const r = stats([done, left]);
  assert.deepEqual([r.unfinished?.id, r.recentMatches.map((m) => m.id)], ["left", [done.id]]);
  assert.equal(stats([left, done]).unfinished, null);
  assert.equal(stats([left], new Set(["left"])).unfinished!.online, true);
});

test("every question carries its printed category beside its learning subject", () => {
  const n = new Map<string, number>();
  for (const q of questions) n.set(q.printedCategory, (n.get(q.printedCategory) ?? 0) + 1);
  assert.deepEqual(Object.fromEntries([...n].sort()), { Biology: 54, Chemistry: 54, "Earth and Space Science": 798, Energy: 522, "Life Science": 740, Mathematics: 794, "Physical Science": 736, Physics: 54 });
  assert.equal(byId.get("S11-R14-TU05")!.subject, "Physics");
  assert.equal(byId.get("S11-R14-TU05")!.printedCategory, "Energy");
});

test("Energy practice holds learning-subject and printed Energy, 264 toss-ups and 27 in Set 16, each once", () => {
  const energy = [{ name: "Energy", percent: 1 }];
  const pool = (c: Partial<MatchConfig>) => candidates({ ...config, mode: "custom", ...c }, none()).pool;
  const all = pool({ subjects: energy });
  assert.equal(all.length, 264);
  assert.equal(new Set(all).size, 264);
  assert.ok(all.some((q) => q.subject === "Energy" && q.printedCategory !== "Energy") && all.some((q) => q.subject !== "Energy"));
  assert.equal(pool({ subjects: energy, sets: [16] }).length, 27);
  const both = { sets: [16], subjects: [...energy, { name: "Physics", percent: 1 }, { name: "Biology and Life Science", percent: 1 }] };
  const queue = buildQueue({ ...config, mode: "custom", ...both }, none(), "x", 100);
  assert.equal(queue.length, pool(both).length, "the preview counts what a session can hold");
  assert.equal(new Set(queue.map(([t]) => t)).size, queue.length);
  assert.ok(candidates({ ...config, mode: "bonuses", subjects: energy }, none()).pool.every((q) => q.kind === "bonus" && inSubject(q, "Energy")));
  // In results an Energy question keeps its learning subject.
  assert.equal(stats([solo(byId.get("S11-R14-TU05")!, "right")]).subjects[0]!.subject, "Physics");
});

test("a question of two chosen subjects never costs either its share", () => {
  for (const other of ["Biology and Life Science", "Physics", "Chemistry"])
    for (const names of [["Energy", other], [other, "Energy"]]) {
      const c = { ...config, mode: "custom" as const, sets: [16], subjects: names.map((name) => ({ name, percent: 1 })) };
      const { pool } = candidates(c, none());
      const only = (a: string, b: string) => pool.filter((q) => inSubject(q, a) && !inSubject(q, b)).length, shared = pool.length - only("Energy", other) - only(other, "Energy");
      const picked = buildQueue(c, none(), "x", 40).map(([t]) => byId.get(t!)!);
      assert.equal(picked.length, Math.min(40, pool.length));
      // Each side reaches 20, or everything it has.
      for (const [a, b] of [["Energy", other], [other, "Energy"]] as const)
        assert.ok(picked.filter((q) => inSubject(q, a)).length >= Math.min(20, only(a, b) + shared), `${a} beside ${b}`);
    }
});

test("similar questions come from the subtopic first, then the topic, new ones only", () => {
  const near = (q: Question) => questions.filter((x) => !x.skipScoring && !x.caution && x.id !== q.id && x.subject === q.subject && x.topic === q.topic);
  const from = questions.find((q) => q.kind === "tossup" && near(q).filter((x) => x.subtopic === q.subtopic).length > 6 && near(q).filter((x) => x.subtopic !== q.subtopic).length > 9)!;
  const close = near(from).filter((x) => x.subtopic === from.subtopic), rest = near(from).filter((x) => x.subtopic !== from.subtopic);
  const ask = (seen: Question[], heard = false) => {
    const h = { ...none(), seen: new Set([from, ...seen].map((q) => q.id)) }, c: MatchConfig = { ...config, mode: "custom", similarTo: { questionId: from.id, heard } };
    const queue = buildQueue(c, h, "x", 5), ids = queue.map(([t, b]) => (t ?? b)!), got = ids.map((id) => byId.get(id)!), plan = similarPlan(c, h, 5)!;
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!ids.includes(from.id) && got.every((q) => h.seen.has(q.id) === heard && q.topic === from.topic));
    assert.deepEqual([plan.onSubtopic, plan.onTopic], [got.filter((q) => q.subtopic === from.subtopic).length, got.filter((q) => q.subtopic !== from.subtopic).length], "what is told is what is played");
    return [plan.onSubtopic, plan.onTopic, plan.heard];
  };
  assert.deepEqual(ask([]), [5, 0, 0]);
  assert.deepEqual(ask(close.slice(2)), [2, 3, close.length - 2]);
  assert.deepEqual(ask([...close.slice(1), ...rest.slice(1)]), [1, 1, close.length + rest.length - 2], "fewer than asked for, and not filled with heard ones");
  assert.deepEqual(ask([...close, ...rest]).slice(0, 2), [0, 0]);
  assert.deepEqual(ask([...close, ...rest], true).slice(0, 2), [5, 0]);
  assert.deepEqual(buildQueue({ ...config, mode: "custom", similarTo: { questionId: "nope" } }, none(), "x", 5), []);
});

test("practice on similar questions is not a random selection", () => {
  const by = SUBJECTS.flatMap((s) => questions.filter((q) => q.subject === s && !q.skipScoring).slice(0, 17));
  const run = (extra: Partial<MatchConfig>) => unlocks([{ ...record(by.map((q, i) => event({ qid: q.id, subject: q.subject, tossIndex: i }))), config: { ...config, mode: "custom", ...extra } }]).includes("Maximum Entropy");
  assert.deepEqual([run({}), run({ similarTo: { questionId: tossup.id } })], [true, false]);
});

const FAST = ["Lightning Reflexes", "Faster Than Light", "Quick on the Buzzer", "Apparently I Knew That", "Worth the Risk", "Laser Precision", "Calculated Risk", "Clockwork", "Right on the Dot"];
test("speed and early-buzz awards need a question never heard before, and old matches keep what they earned", () => {
  const ids = questions.filter((q) => q.kind === "tossup" && !q.skipScoring).slice(0, 20).map((q) => q.id);
  const at = (day: number) => new Date(Date.UTC(2027, 0, day)).toISOString();
  const early = (day: number, heard: boolean): MatchRecord => ({
    ...record(ids.map((qid, i) => event({ qid, at: at(day), tossIndex: i, interrupted: true, fraction: 0.1 }))), ...(heard && { heard: Object.fromEntries(ids.map((id) => [id, at(day)])) }),
  });
  const quick = (day: number, heard: boolean): MatchRecord => ({ ...early(day, heard), events: ids.map((qid, i) => event({ qid, at: at(day), tossIndex: i, msAfterRead: i < 10 ? 100 : 1000 })) });
  const missed = (day: number, heard: boolean): MatchRecord => ({ ...early(day, heard), events: ids.map((qid, i) => event({ qid, at: at(day), tossIndex: i, correct: false, seat: null, team: null })) });
  const fast = (ms: MatchRecord[]) => unlocks(ms).filter((t) => FAST.includes(t));
  assert.deepEqual([fast([early(2, true)]).length, fast([quick(2, true)]).length], [5, 4], "all of them, on new questions");
  assert.deepEqual(fast([missed(1, true), early(2, true), quick(3, true)]), [], "none, on questions heard before");
  assert.deepEqual(fast([missed(1, false), early(2, true)]), [], "an old match shows that a question was heard");
  assert.equal(fast([missed(1, false), early(2, false)]).length, 5, "old matches keep the old rule");
  // Left in the middle, a question was still heard.
  assert.deepEqual(fast([{ ...missed(1, true), events: [] }, early(2, true)]), []);
  assert.ok(unlocks([missed(1, true), early(2, true)]).includes("Unbreakable Streak"), "other awards still count retries");
  // An award already earned is never offered or taken again.
  assert.ok(!unlocks([early(2, true)], new Set([ACHIEVEMENTS.find((a) => a.title === "Quick on the Buzzer")!.id])).includes("Quick on the Buzzer"));
});

test("Learned It still rewards a retry", () => {
  const learned = ACHIEVEMENTS.find((a) => a.title === "Learned It")!;
  const heard = (day: number) => ({ [tossup.id]: new Date(Date.UTC(2027, 0, day)).toISOString() });
  const first: MatchRecord = { ...record([event({ correct: false, at: heard(1)[tossup.id] })]), heard: heard(1) };
  const again: MatchRecord = { ...record([event({ at: heard(3)[tossup.id] })]), heard: heard(3) };
  assert.ok(learned && newlyUnlocked({ matches: [first, again], facts: {}, unlocked: new Set() }).some((a) => a.id === learned.id));
});

test("practice alone gives no points to an absent team and ends in questions, not a score", () => {
  const s = match("custom");
  s.seats = s.seats.filter((x) => x.team === "A");
  act(s, { type: "start_reading" }, buzz("A-C"), answer(wrong));
  assert.deepEqual([s.phase, s.scores, s.lastResult!.message, s.lastResult!.points, s.events[0]!.penaltyTo], ["result", { A: 0, B: 0 }, "Early buzz. Incorrect.", 0, null]);
  assert.deepEqual(view(s).tally, { team: false, right: 0, done: 1 });
  apply(s, { type: "end" }, 2000, rng("x"));
  assert.equal(s.announcement, "0 of 1 correct.");
  const { versus, tally } = stats([s]).recentMatches[0]!;
  assert.deepEqual([versus, tally], [false, { team: false, right: 0, done: 1 }]);
  // Against a computer the penalty and the score stay.
  const vs = match();
  vs.seats[1]!.type = "computer";
  act(vs, { type: "start_reading" }, buzz("A-C"), answer(wrong));
  assert.equal(vs.scores.B, 4);
  assert.match(vs.announcement, /Four points to/);
  apply(vs, { type: "end" }, 2000, rng("x"));
  assert.match(vs.announcement, /^Final score/);
});

test("no buzz and running out of answer time are told apart", () => {
  const quiet = solo(tossup, "silent"), slow = match("custom");
  slow.seats = slow.seats.filter((x) => x.team === "A");
  act(slow, ...read, buzz("A-C"), { type: "timeout" });
  assert.deepEqual([quiet.lastResult!.seat, quiet.lastResult!.answerGiven], [null, null]);
  assert.deepEqual([slow.lastResult!.seat, slow.lastResult!.answerGiven], ["A-C", ""]);
  assert.deepEqual([quiet, slow].map((m) => attempts([m])[0]!.result), ["nobuzz", "missed"]);
});

test("what was heard reaches the awards from a stored match, from either side of a room", () => {
  const played = (id: string, day: number, right: boolean, seat: string) => {
    const s = match();
    Object.assign(s, { id, createdAt: new Date(Date.UTC(2027, 0, day)).toISOString() });
    s.config.answerMethod = "judge";
    for (const a of [{ type: "start_reading" }, buzz(seat), answer(right ? "__correct__" : "__incorrect__")] as Action[]) apply(s, a, Date.UTC(2027, 0, day), rng("x"));
    return s;
  };
  for (const [people, seat] of [[null, "A-C"], [{ me: "B-C", other: "A-C" }, "B-C"]] as const) {
    const quick = (...ms: MatchState[]) => unlocks(ms.map((s) => perspective(s, people, "me").record)).includes("Quick on the Buzzer");
    assert.ok(quick(played("new", 2, true, seat)));
    assert.ok(!quick(played("old", 1, false, seat), played("new", 2, true, seat)), seat);
  }
});

test("a full match with nobody on the other side ends without a tiebreaker", () => {
  const s = match("regional");
  s.seats = s.seats.filter((x) => x.team === "A");
  s.halfMs = 480_000;
  s.queue = [[tossup.id, null]];
  s.config.answerMethod = "judge";
  let more = 0;
  for (const a of [{ type: "start_reading" }, buzz("A-C"), answer("__incorrect__"), { type: "next" }] as Action[]) apply(s, a, 1000, rng("x"), () => (more++, [[tossup.id, null]]));
  assert.deepEqual([s.phase, more], ["finished", 0]);
});

test("time running out after a wrong answer is not called no buzz", () => {
  const s = match();
  s.config.answerMethod = "judge";
  act(s, ...read, buzz("A-C"), answer("__incorrect__"), { type: "timeout" });
  assert.deepEqual([s.lastResult!.seat, view(s).lastResult!.tried], [null, true]);
  assert.equal(view(solo(tossup, "silent")).lastResult!.tried, false);
});

/** Two people, one a side, and nobody buzzed. */
function match2() {
  const s = match();
  act(s, ...read, { type: "timeout" });
  return s;
}

test("a question printed as Energy is announced as Energy and keeps its learning subject in review", () => {
  const q = questions.find((x) => x.kind === "tossup" && x.printedCategory === "Energy" && x.subject === "Physics")!;
  const s = match("custom");
  s.queue = [[q.id, null]];
  loadQuestion(s, "tossup", 0, rng("x"));
  assert.match(s.announcement, /^Toss-up 1\. Energy\. /);
  assert.equal(view(s).question!.subject, "Energy");
  act(s, ...read, { type: "timeout" });
  const item = history([s], {}).items[0]!;
  assert.deepEqual([item.subject, item.printedCategory], ["Physics", "Energy"]);
  // Any other printed category leaves the learning subject to be said.
  const other = questions.find((x) => x.kind === "tossup" && x.printedCategory !== "Energy" && x.subject === "Mathematics")!;
  s.queue = [[other.id, null]];
  loadQuestion(s, "tossup", 0, rng("x"));
  assert.equal(view(s).question!.subject, "Mathematics");
});

test("new questions and heard ones are never mixed, toss-ups and bonuses alike", () => {
  const pairs = questions.filter((q) => q.kind === "tossup" && q.topic === "Mechanics" && !q.skipScoring && q.pairId && byId.get(q.pairId)!.topic === "Mechanics" && !byId.get(q.pairId)!.skipScoring);
  const pool = questions.filter((q) => q.kind === "tossup" && q.topic === "Mechanics" && !q.skipScoring);
  // All heard but three; and half of the bonuses.
  const fresh = pairs.slice(0, 3), seen = new Set([...pool.filter((q) => !fresh.includes(q)).map((q) => q.id), fresh[0]!.pairId!, ...pairs.slice(3, 5).map((q) => q.pairId!)]);
  assert.ok(pairs.length > 5, "some heard toss-ups have a bonus that is still new");
  const ask = (status: MatchConfig["status"]) => buildQueue({ ...config, mode: "custom", topics: ["Mechanics"], status }, { ...none(), seen }, "x", 100);
  const fresh3 = ask("unseen"), heard = ask("heard");
  assert.deepEqual(fresh3.map(([t]) => t).sort(), fresh.map((q) => q.id).sort(), "three left means three, not five");
  assert.ok(fresh3.flat().every((id) => !id || !seen.has(id)));
  assert.equal(fresh3.filter(([, b]) => b).length, 2);
  assert.ok(heard.length > 5 && heard.some(([, b]) => b) && heard.flat().every((id) => !id || seen.has(id)));
});

test("an early interrupt is a moment only the first time a question is heard", () => {
  const early = (id: string, at: number) => {
    const s = match("custom");
    Object.assign(s, { id, createdAt: new Date(at).toISOString() });
    for (const a of [{ type: "start_reading" }, { type: "buzz", seat: "A-C", readFraction: 0.1 }, answer(letter), { type: "end" }] as Action[]) apply(s, a, at, rng("y"));
    assert.ok(s.events[0]!.fraction! <= 0.3 && s.events[0]!.correct, "a real early interrupt");
    return s;
  };
  const one = early("one", 1_000_000), two = early("two", 2_000_000);
  const titles = (s: MatchState, all: MatchState[]) => momentsFor(s, repeated(attempts(all))).filter((m) => m.title === "Early interrupt").length;
  assert.deepEqual([titles(one, [one, two]), titles(two, [one, two]), titles(two, [two])], [1, 0, 1]);
  assert.equal(stats([one, two]).moments.filter((m) => m.title === "Early interrupt").length, 1);
  // Read again after the other side's early miss.
  const again = match();
  act(again, { type: "start_reading" }, buzz("B-C"), answer(wrong), { type: "buzz", seat: "A-C", readFraction: 0.1 }, answer(letter));
  assert.ok(again.events[1]!.correct && again.events[1]!.interrupted && again.events[1]!.fraction! <= 0.3);
  assert.equal(titles(again, [again]), 0);
  // Heard before, without an answer.
  const left = match("custom");
  apply(left, { type: "start_reading" }, 500_000, rng("y"));
  assert.equal(titles(one, [left, one]), 0);
});

test("only a wrong early buzz alone is called early", () => {
  const alone = (...steps: Action[]) => {
    const s = match("custom");
    s.seats = s.seats.filter((x) => x.team === "A");
    act(s, ...steps);
    return s.lastResult!.message;
  };
  assert.equal(alone({ type: "start_reading" }, buzz("A-C"), answer(wrong)), "Early buzz. Incorrect.");
  assert.equal(alone(...read, buzz("A-C"), answer(wrong)), "Incorrect.");
  assert.equal(alone({ type: "start_reading" }, buzz("A-C"), answer(letter)), "Correct.");
});

test("the history counts attempts and the different questions among them, over all pages", () => {
  const h = history([solo(tossup, "wrong"), solo(tossup, "wrong"), solo(crossed, "right"), solo(tossup, "right")], {});
  assert.deepEqual([h.total, h.different], [4, 2]);
  const many = history(Array.from({ length: 30 }, () => solo(tossup, "right")), { page: 2 });
  assert.deepEqual([many.items.length, many.total, many.different], [5, 30, 1]);
});

test("recovery codes: six digits, spaced as you like, kept only as a hash that belongs to the nickname", async () => {
  for (let i = 0; i < 200; i++) assert.match(newCode(), /^\d{6}$/);
  assert.deepEqual(["012345", "012 345", " 012-345 ", "12345", "1234567", "12345a", "", "１２３４５６"].map(readCode), ["012345", "012345", "012345", null, null, null, null, null]);
  assert.equal(nameKey("  MAYA  Lee "), nameKey("maya lee"));
  assert.notEqual(nameKey("mayalee"), nameKey("maya lee"));
  const a = await hashCode(nameKey("Maya"), "012345");
  assert.ok(!a.includes("012345"));
  assert.equal(a, await hashCode(nameKey("maya "), "012345"));
  assert.notEqual(a, await hashCode(nameKey("Noah"), "012345"), "the same digits under another nickname look different");
});

test("recovery guesses: five wrong ones pause a nickname, twenty in a day stop it until the day is over", () => {
  let now = 1_000_000, g = { ...newDay(1_000_000), made: 7 }, tried = 0;
  const day = now + GUESSES.day;
  for (let round = 1; round <= 4; round++) {
    for (let i = 1; i <= GUESSES.recent; i++) {
      assert.equal(waitFor(g, now), 0, `guess ${tried + 1} is allowed`);
      g = wrongGuess(g, now);
      tried++;
    }
    const wait = waitFor(g, now);
    assert.equal(wait, round < 4 ? GUESSES.pause : day - now);
    assert.ok(waitFor(g, now + wait - 1) > 0);
    now += wait;
  }
  assert.equal(tried, GUESSES.today);
  assert.equal(waitFor(g, day), 0);
  assert.equal(g.made, 7, "guessing does not touch the count of codes made");
  assert.equal(current(g, day - 1), g);
  const next = current(g, day);
  assert.deepEqual([next.today, next.made, next.recent, waitFor(next, day)], [0, 0, 0, 0], "a new day starts again");
  // Five wrong just before the day ends: the pause runs on into the next one.
  let late = { ...newDay(0), today: 3 };
  for (let i = 0; i < 5; i++) late = wrongGuess(late, GUESSES.day - 1000) as typeof late;
  assert.equal(waitFor(current(late, GUESSES.day), GUESSES.day), GUESSES.pause - 1000);
  assert.deepEqual([60_000, 61_000, 15 * 60_000, 23.2 * 3_600_000].map(waitText), ["1 minute", "2 minutes", "15 minutes", "24 hours"]);
});

test("recovery has its own allowance for each network", () => {
  assert.deepEqual(limitsFor("POST", "/recovery"), ["recoveries", "recoveriesToday"]);
  assert.deepEqual(limitsFor("POST", "/players/abc/recovery-code"), ["newCodes"]);
  assert.deepEqual(limitsFor("GET", "/players/abc/recovery-code"), []);
  assert.deepEqual([limitsFor("POST", "/players"), limitsFor("POST", "/matches/x/actions")], [["newPlayers"], []]);
});

test("a team shows its members by name, never their player ids, and the longest member leads", () => {
  const at = (n: number) => new Date(1_000_000 + n);
  const row = (id: string, nickname: string, joined: number): MemberRow => ({ id, playerId: `secret-${id}`, joinedAt: at(joined), nickname, initials: nickname[0]!, color: "#000", facts: { missTags: { x: "slip" }, flair: ACHIEVEMENTS[0]!.id } });
  const rows = [row("m1", "Zoe", 5), row("m2", "Ann", 9), row("m3", "Max", 7)];
  const seen = teamView({ name: "Quarks", code: "ABCDEF" }, rows, "secret-m2");
  assert.deepEqual(seen.members.map((m) => [m.nickname, m.you, m.leader]), [["Ann", true, false], ["Max", false, false], ["Zoe", false, true]]);
  assert.equal(seen.leader, false);
  assert.equal(teamView({ name: "Quarks", code: "ABCDEF" }, rows, "secret-m1").leader, true);
  assert.doesNotMatch(JSON.stringify(seen), /secret|missTags|joinedAt/);
  assert.deepEqual(Object.keys(seen.members[0]!).sort(), ["color", "flair", "id", "initials", "leader", "nickname", "you"]);
  assert.equal(leaderOf(rows.slice(1))!.id, "m3", "the next longest takes over");
  assert.equal(leaderOf([row("b", "B", 1), row("a", "A", 1)])!.id, "a", "everyone agrees who leads, also after a tie");
  for (let i = 0; i < 100; i++) assert.match(joinCode(), /^[A-HJ-NP-Z2-9]{6}$/);
});
test("trying team codes has its own allowance", () => {
  for (const path of ["/teams/lookup", "/teams/join"]) assert.deepEqual(limitsFor("POST", path), ["teamCodes"]);
  assert.deepEqual(limitsFor("POST", "/teams"), ["newTeams"]);
});

const onTopic = (topic: string, n: number) => questions.filter((q) => q.kind === "tossup" && q.topic === topic && !q.skipScoring).slice(0, n);
const mate = (id: string, all: MatchState[]) => ({
  row: { id, playerId: `secret-${id}`, joinedAt: new Date(0), nickname: id.toUpperCase(), initials: "X", color: "#000", facts: {} } satisfies MemberRow, numbers: numbersOf(attempts(all)),
});
/** Seen by the first of them, and read from the database in no particular order. */
const summaryOf = (mates: ReturnType<typeof mate>[], now: number) =>
  teamSummary(mates.map((m) => m.row).reverse(), new Map(mates.map((m) => [m.row.playerId, m.numbers])), mates[0]!.row.playerId, now);
test("a team summary counts like My Progress and finds what two or more players are weak in", () => {
  const mech = onTopic("Mechanics", 6);
  const five = mech.slice(0, 5);
  const weak = five.map((q, i) => solo(q, i < 2 ? "right" : i < 4 ? "wrong" : "silent")), good = five.map((q) => solo(q, "right")), few = five.slice(0, 4).map((q) => solo(q, "wrong"));
  const now = Date.parse(weak[0]!.events[0]!.at) + 60_000;
  const two = summaryOf([mate("a", weak), mate("b", weak), mate("c", good), mate("d", few), mate("e", [])], now);
  assert.deepEqual(two.weak, [{ subject: "Physics", topic: "Mechanics", players: 2 }], "four questions are too few to judge");
  assert.deepEqual(two.members.map((m) => [m.id, m.you]), [["a", true], ["b", false], ["c", false], ["d", false], ["e", false]]);
  assert.deepEqual(two.next[0], { subject: "Physics", topic: "Mechanics", players: 2, reason: "weak" }, "how lately a weak topic was practiced is not told");
  const own = stats(weak).subjects[0]!;
  assert.deepEqual(two.members[0]!.subjects.find((s) => s.subject === "Physics"), { subject: "Physics", tried: own.tried, right: own.right });
  assert.deepEqual([own.tried, own.right], [5, 2]);
  assert.deepEqual(two.members[4]!.subjects.map((s) => s.tried), [0, 0, 0, 0, 0, 0], "no practice is shown as none");
  assert.deepEqual(summaryOf([mate("a", weak), mate("c", good)], now).weak, [], "one weak player is told to nobody");
  // Practicing again does not change a first chance.
  assert.deepEqual(mate("a", [...weak, ...five.map((q) => solo(q, "right"))]).numbers.subjects, mate("a", weak).numbers.subjects);
});
test("a topic is quiet when nobody in the team met it for 14 days", () => {
  const s = solo(onTopic("Mechanics", 1)[0]!, "right"), at = Date.parse(attempts([s])[0]!.event.at), day = 86_400_000;
  const quiet = (now: number) => summaryOf([mate("a", []), mate("b", [s])], now);
  assert.equal(quiet(at + QUIET_DAYS * day).quiet.some((t) => t.topic === "Mechanics"), false);
  assert.equal(quiet(at + QUIET_DAYS * day + 1).quiet.some((t) => t.topic === "Mechanics"), true);
  const days = (now: number) => quiet(now).quiet.find((t) => t.topic === "Mechanics")!.lastDays;
  assert.deepEqual([days(at + 14 * day + 1), days(at + 18 * day), days(at + 19 * day - 1), days(at + 19 * day)], [14, 18, 18, 19]);
  const newer = structuredClone(s);
  for (const e of newer.events) e.at = new Date(at + 3 * day).toISOString();
  assert.equal(summaryOf([mate("a", [newer]), mate("b", [s])], at + 20 * day).quiet.find((t) => t.topic === "Mechanics")!.lastDays, 17, "the latest of any member");
  assert.ok(quiet(at + 18 * day).quiet.filter((t) => t.topic !== "Mechanics").every((t) => t.lastDays === null), "not practiced yet");
  const r = quiet(at);
  assert.equal(r.quiet.length, new Set(questions.map((q) => q.topic)).size - 1);
  assert.equal(new Set(r.next.map((t) => t.subject)).size, 3, "three suggestions from three subjects");
  assert.ok(r.next.every((t) => t.reason === "quiet"));
});
test("a team summary names no question, answer, reason, player id or weak player, and nothing for a team of one", () => {
  const weak = onTopic("Mechanics", 5).map((q) => solo(q, "wrong"));
  const r = summaryOf([mate("a", weak), mate("b", weak)], Date.now());
  assert.deepEqual(Object.keys(r).sort(), ["days", "members", "next", "noBuzz", "quiet", "skills", "subjects", "weak"]);
  assert.deepEqual(Object.keys(r.members[1]!).sort(), ["id", "nickname", "subjects", "you"]);
  assert.deepEqual(Object.keys(r.members[1]!.subjects[0]!).sort(), ["right", "subject", "tried"]);
  assert.deepEqual(Object.keys(r.weak[0]!).sort(), ["players", "subject", "topic"]);
  for (const n of r.next) assert.deepEqual(Object.keys(n).sort(), [...(n.reason === "quiet" ? ["lastDays"] : []), "players", "reason", "subject", "topic"]);
  assert.deepEqual(r.next.map((n) => n.reason), ["weak", "quiet", "quiet"]);
  assert.doesNotMatch(JSON.stringify(r), /secret/);
  const alone = summaryOf([mate("a", weak)], Date.now());
  assert.deepEqual([alone.next, alone.weak, alone.quiet], [[], [], []]);
});
test("the topic most players are weak in comes first, and none is suggested twice", () => {
  const wrong = (topic: string) => onTopic(topic, 5).map((q) => solo(q, "wrong"));
  const astro = wrong("Astronomy and Space Science"), mech = wrong("Mechanics");
  const r = summaryOf([mate("a", [...astro, ...mech]), mate("b", [...astro, ...mech]), mate("c", mech)], Date.now() + 365 * 86_400_000);
  assert.deepEqual(r.weak.map((t) => [t.topic, t.players]), [["Mechanics", 3], ["Astronomy and Space Science", 2]]);
  assert.ok(r.quiet.some((t) => t.topic === "Mechanics"), "weak and long ago");
  assert.equal(new Set(r.next.map((t) => t.topic)).size, 3);
});
test("a member who left during the count is gone, and one who just joined waits for the next look", () => {
  const a = mate("a", []), b = mate("b", []), c = mate("c", []);
  const numbers = new Map([a, b].map((m) => [m.row.playerId, m.numbers]));
  assert.deepEqual(teamSummary([a.row, c.row], numbers, "secret-a", 0).members.map((m) => m.id), ["a"]);
});
test("a room can open on one subject with the usual settings", () => {
  const r = createRoom("ABCDEF", { id: "p", nickname: "P", initials: "P" }, openingSettings(undefined, "Physics"), "m");
  assert.deepEqual([r.settings.subjects, r.settings.questionCount, r.settings.teamAName], [["Physics"], 10, "Team A"]);
  assert.throws(() => openingSettings(undefined, "Nonsense"));
  assert.equal(openingSettings(), undefined);
});

test("a room can open on one topic, stays on it, and can be widened", async () => {
  const r = createRoom("ABCDEF", person("host"), openingSettings(undefined, "Physics", "Mechanics"), "m-host");
  assert.deepEqual([r.settings.subjects, r.settings.topic], [["Physics"], "Mechanics"]);
  assert.equal(roomView(r, null, "host", 0).topicTossups, questions.filter((q) => q.kind === "tossup" && !q.skipScoring && q.topic === "Mechanics").length);
  joinRoom(r, person("guest"), "m-guest");
  const ready = { playerId: "guest", type: "ready", ready: true };
  const wide = structuredClone(r);
  await applyAction(r, null, ready, 0, io);
  const m = (await applyAction(r, null, { playerId: "host", type: "start" }, 0, io))!;
  assert.equal(m.queue.length, 10);
  assert.ok(m.queue.flat().every((id) => !id || byId.get(id)!.topic === "Mechanics"), "toss-ups and bonuses");
  await assert.rejects(applyAction(wide, null, { playerId: "guest", type: "settings", settings: { ...wide.settings, topic: undefined } }, 0, io), RuleError);
  await applyAction(wide, null, { playerId: "host", type: "settings", settings: { ...wide.settings, topic: undefined } }, 0, io);
  assert.deepEqual([wide.settings.subjects, "topic" in wide.settings, roomView(wide, null, "host", 0).topicTossups], [["Physics"], false, null]);
  await applyAction(wide, null, ready, 0, io);
  const all = (await applyAction(wide, null, { playerId: "host", type: "start" }, 0, { ...io, id: () => "m2" }))!;
  assert.ok(new Set(all.queue.map(([id]) => byId.get(id!)!.topic)).size > 1);
});
test("a topic goes when the host picks other subjects, and a wrong one opens no room", async () => {
  const r = createRoom("ABCDEF", person("host"), openingSettings(undefined, "Physics", "Mechanics"), "m-host");
  for (const subjects of [["Physics", "Chemistry"], ["Chemistry"], []]) {
    const x = structuredClone(r);
    await applyAction(x, null, { playerId: "host", type: "settings", settings: { ...x.settings, subjects } }, 0, io);
    assert.equal(x.settings.topic, undefined);
  }
  assert.throws(() => openingSettings(undefined, "Chemistry", "Mechanics"), RuleError);
  assert.throws(() => openingSettings(undefined, undefined, "Mechanics"), RuleError);
});
test("a room saved before topics still starts on its subjects", async () => {
  const r = createRoom("ABCDEF", person("host"), { subjects: ["Physics"] }, "m-host");
  const old = JSON.parse(JSON.stringify(r)) as RoomState;
  assert.equal("topic" in old.settings, false);
  assert.equal(roomView(old, null, "host", 0).topicTossups, null);
  joinRoom(old, person("guest"), "m-guest");
  await applyAction(old, null, { playerId: "guest", type: "ready", ready: true }, 0, io);
  const m = (await applyAction(old, null, { playerId: "host", type: "start" }, 0, io))!;
  assert.equal(m.config.topics, undefined);
  assert.equal(m.queue.length, 10);
});

/** A finished room match. Each toss-up is a list of who buzzed, "time" when it ran out. */
const roomMatch = (participants: Record<string, string>, plays: [Question, string[]][], bots: string[] = []): SharedMatch => ({
  participants,
  state: {
    phase: "finished", index: plays.length, current: "tossup",
    seats: [...Object.values(participants).map((code) => ({ code, type: "human" as const })), ...bots.map((code) => ({ code, type: "computer" as const }))].map((x) => ({ ...x, team: x.code[0] as "A" | "B", name: "x" })),
    events: plays.flatMap(([q, list], tossIndex) => list.map((who) => ({ kind: "tossup", qid: q.id, tossIndex, seat: who === "time" ? null : who, team: who === "time" ? null : who[0] }) as unknown as GameEvent)),
  },
});
const mech = (n: number) => onTopic("Mechanics", n);
const counts = (matches: SharedMatch[], ids = ["ann", "ben", "cy"]) => teamNoBuzz(matches, ids).map((t) => [t.topic, t.noBuzz, t.tossups]);
test("a toss-up nobody on the side buzzed on counts once for the team", () => {
  const [a, b, c, d, e, f] = mech(6) as [Question, Question, Question, Question, Question, Question];
  const both = { ann: "A-C", ben: "A-1", rival: "B-C" };
  const m = roomMatch(both, [[a, ["time"]], [b, ["time"]], [c, ["B-C", "time"]], [d, ["A-1"]], [e, ["A-C", "time"]], [f, ["B-C"]]]);
  assert.deepEqual(teamNoBuzz([m], ["ann", "ben"]), [{ subject: "Physics", topic: "Mechanics", tossups: 5, noBuzz: 3 }], "the one the other side took is left out");
  assert.deepEqual(counts([m, m]), [["Mechanics", 3, 5]], "the same question again changes nothing");
  assert.deepEqual(counts([roomMatch(both, [[a, ["A-C"]]]), roomMatch(both, [[a, ["time"]]])]), [], "the first time counts");
  assert.deepEqual(counts([roomMatch(both, [[a, ["B-C"]]]), roomMatch(both, [[a, ["time"]]])]), [["Mechanics", 1, 1]], "a chance the other side took was not one");
});
test("a team no buzz needs two current members in the room", () => {
  const [a] = mech(1) as [Question];
  assert.deepEqual(counts([roomMatch({ ann: "A-C", rival: "A-1" }, [[a, ["time"]]])]), []);
  assert.deepEqual(counts([roomMatch({ ann: "A-C", ben: "A-1" }, [[a, ["time"]]])], ["ann", "cy"]), [], "ben has left the team");
  assert.deepEqual(counts([roomMatch({ ann: "A-C", ben: "B-C" }, [[a, ["time"]]])]), [["Mechanics", 1, 1]]);
  assert.deepEqual(counts([roomMatch({ ann: "A-C", ben: "B-C" }, [[a, ["B-C", "time"]]])]), [], "with members on both sides, one of them buzzed");
  assert.deepEqual(counts([roomMatch({ ann: "A-C", ben: "A-1", rival: "A-2" }, [[a, ["A-2"]]])]), [], "somebody on their side buzzed");
});
test("a computer teammate's buzz says nothing about the team, and an open question is not counted yet", () => {
  const [a, b] = mech(2) as [Question, Question];
  const m = roomMatch({ ann: "A-C", ben: "A-1" }, [[a, ["A-2", "time"]], [b, ["time"]]], ["A-2"]);
  assert.deepEqual(counts([m]), [["Mechanics", 1, 1]]);
  Object.assign(m.state, { index: 1, phase: "tossup" });
  assert.deepEqual(counts([m]), []);
});
test("the team's no buzzes name no player and no question", () => {
  const rows = [mate("a", []).row, mate("b", []).row], two = new Map(rows.map((r) => [r.playerId, numbersOf([])]));
  const list = teamNoBuzz([roomMatch({ "secret-a": "A-C", "secret-b": "A-1" }, mech(3).map((q) => [q, ["time"]]))], ["secret-a", "secret-b"]);
  const r = teamSummary(rows, two, "secret-a", 0, list);
  assert.deepEqual(r.noBuzz, [{ subject: "Physics", topic: "Mechanics", tossups: 3, noBuzz: 3 }]);
  assert.doesNotMatch(JSON.stringify(r), /secret/);
  for (const q of mech(3)) assert.ok(!JSON.stringify(r).includes(q.id));
  assert.deepEqual(teamSummary(rows.slice(0, 1), two, "secret-a", 0, list).noBuzz, []);
});

test("a practice session knows its owner from anyone else and from a page that says nothing", () => {
  assert.equal(whoAsks("abc-1", "Bearer abc-1"), "owner");
  for (const other of ["Bearer abc-2", "Bearer abc-", "Bearer abc-11", "Bearer ABC-1"]) assert.equal(whoAsks("abc-1", other), "other", other);
  for (const none of [undefined, "", "Bearer ", "abc-1", "Bearer a b"]) assert.equal(whoAsks("abc-1", none), "unknown", String(none));
});

const mapped = concepts.concepts.map((c) => ({ id: c.id, ids: [...c.tossups, ...c.bonuses].map((q) => q.id) }));
const waves = mapped.find((c) => c.id === "wave-speed-equation")!, missedWave = byId.get("S14-R04-TU23")!;
const unmapped = questions.find((q) => q.kind === "tossup" && !q.skipScoring && !studyCard(q.id))!;
const bonusAlone = (q: Question, right: boolean) => {
  const s = solo(tossup, "right");
  Object.assign(s, { queue: [[null, q.id]], current: "bonus", phase: "bonus", bonusTeam: "A", events: [], heard: {}, lastResult: null, recognized: "A-C" });
  act(s, answer(right ? "__correct__" : "__incorrect__"));
  assert.equal(s.phase, "result");
  return s;
};

test("every mapped question is a scored middle school question with one concept and a lesson, and only skill cards bring in Mathematics", () => {
  const ids = mapped.flatMap((c) => c.ids);
  assert.deepEqual([mapped.length, ids.length, new Set(ids).size], [730, 2899, 2899]);
  for (const id of ids) {
    const q = byId.get(id)!, card = studyCard(id)!;
    assert.ok(q && !q.skipScoring && (["Physics", "Energy", "Chemistry", "Biology and Life Science", "Earth and Space Science"].includes(q.subject) || q.skills), id);
    assert.ok(card.name && card.focus && card.whereToLook && card.lesson.title && card.lesson.url.startsWith("https://"), id);
  }
  for (const h of concepts.heldOut) assert.equal(studyCard(h.questionId), null, `${h.questionId} was left out on purpose`);
});

test("item numbers count in any common form, and only when the question numbers its items", () => {
  const check = (id: string, want: Verdict, given: string[]) => {
    for (const a of given) for (const spoken of [false, true]) assert.equal(evaluate(byId.get(id)!, a, spoken), want, `${id}: ${a}`);
  };
  // A ranking, key "1, 3, 2"
  check("S13-R07-B01", "correct", ["132", "1-3-2", "1 > 3 > 2", "1>3>2", "1 then 3 then 2", "1; 3; 2", "1, 3, 2", "1 3 2", "one, three, two"]);
  check("S13-R07-B01", "incorrect", ["123", "231", "1-2-3", "2 > 3 > 1", "1 then 2 then 3", "13", "1322", "135"]);
  // The key adds the names in parentheses
  check("S11-R14-B12", "correct", ["3, 1, 2, 4", "3124", "3 > 1 > 2 > 4"]);
  check("S11-R14-B12", "incorrect", ["1, 2, 3, 4", "4213", "3, 1, 2"]);
  // Identify all, key "1 and 3": any order, but "1-3" could mean 1 to 3
  check("S12-R14-B11", "correct", ["13", "31", "3-1", "3 then 1", "1; 3", "3, 1"]);
  check("S12-R14-B11", "incorrect", ["12", "1", "3"]);
  check("S12-R14-B11", "review", ["1-3", "123", "1, 2, 3"]); // all three: a reviewed answer that may also be right
  check("S12-R14-B07", "review", ["1-3", "1 - 3", "1 – 3"]); // all three, which goes to a judge
  for (const id of ["S14-R15-B12", "S16-R08-B16"]) check(id, "review", ["1-3", "1 - 3", "1 – 3"]);
  // The same inside a longer list, key "1, 3, 4"
  check("S13-R05-B09", "correct", ["1, 3, 4", "1-3-4", "431", "1, 3-4"]);
  check("S13-R05-B09", "review", ["1-3, 4"]);
  check("S13-R05-B09", "incorrect", ["1-2, 4", "1-4", "1, 2-4", "1, 1, 3, 4"]);
  check("S11-R17-B23", "review", ["1-3, 4", "1-4"]); // all four are right
  // "All (accept: 1, 2, 3)"
  for (const id of ["S11-R12-B22", "S11-R03-TU22"]) {
    check(id, "correct", ["All", "1, 2, 3", "3, 2, 1", "1 2 3", "123", "3-2-1"]);
    check(id, "incorrect", ["1, 2", "13", "1, 2, 2"]);
  }
  // Not item numbers: an ordinary number, and a list of values
  const whole = questions.find((q) => q.answer === "132" && q.format !== "mc")!;
  check(whole.id, "correct", ["132"]);
  check(whole.id, "incorrect", ["123", "312"]);
  for (const a of ["1-3-2", "1 > 3 > 2", "1, 3, 2"]) assert.notEqual(evaluate(whole, a), "correct", a);
  check("S13-R16-TU09", "correct", ["2, 3, and 5", "5, 3, 2"]);
  for (const a of ["235", "2-3-5", "2 > 3 > 5"]) assert.notEqual(evaluate(byId.get("S13-R16-TU09")!, a), "correct", a);
});

const gives = (rows: [string, string, string][]) => { for (const [id, given, want] of rows) assert.equal(evaluate(byId.get(id)!, given), want, `${id}: ${given}`); };

test("each accepted answer in the key counts on its own, and remarks for the judge are not part of the answer", () => {
  gives([
    ["S13-R02-B08", "citric acid cycle", "correct"], ["S13-R02-B08", "tricarboxylic acid cycle", "correct"],
    ["S12-R05-TU12", "NOx", "correct"], ["S12-R05-TU12", "NO and NO2", "correct"],
    ["S12-R11-TU12", "Doppler", "correct"], ["S12-R11-TU12", "Doppler effect", "correct"],
    ["S11-R16-TU09", "3 and 7", "correct"], ["S11-R16-TU09", "3, 7", "correct"],
    ["S11-R03-B14", "-8 and 15", "correct"], ["S11-R13-TU21", "x + 8", "correct"], ["S14-R16-B11", "10269", "correct"],
    ["S13-R08-B06", "Mars and Venus", "correct"], ["S14-R10-TU12", "H2O and CO2", "correct"],
    ["S16-R09-TU15", "Eukarya", "correct"], ["S14-R05-TU11", "(-12, 0)", "correct"], ["S12-R15-TU21", "10,000 to 1", "correct"],
  ]);
  gives([["S13-R09-TU19", "x = -6 and y = 0", "correct"], ["S13-R09-TU19", "-6", "correct"]]);
  // No accepted answer gets lost: every one that stands between semicolons counts, in every key
  let checked = 0;
  for (const q of questions.filter((q) => q.format !== "mc" && !q.skipScoring && !q.validatedAnswer)) {
    for (const [, body] of q.answer.matchAll(/\((?:also )?accept: ((?:[^()]|\([^()]*\))*)\)/g))
      for (const one of body!.split(/;\s*do not accept/)[0]!.split(/;\s*/).filter((x) => !/,|\bor\b|\bfor\b/.test(x))) { checked++; assert.equal(evaluate(q, one), "correct", `${q.id}: ${one}`); }
  }
  assert.ok(checked > 200, String(checked));
  // Every scored question accepts its own printed key, with and without the remarks
  for (const q of questions.filter((q) => q.format !== "mc" && !q.skipScoring && !q.validatedAnswer)) {
    assert.equal(evaluate(q, acceptedAnswers(q.answer).raw[0]!), "correct", q.id);
    for (const loose of ["in any order", "in either order", "in that order", "accept", "do not accept"]) assert.notEqual(evaluate(q, loose), "correct", q.id);
  }
});

test("a part of an answer, a refused answer or the other order is never accepted by reading the key", () => {
  const no: [string, string[]][] = [
    ["S12-R06-B02", ["5½", "11/2", "6", "6 and 5½"]], ["S14-R03-B01", ["6½", "13/2", "6"]], ["S11-R11-B02", ["-1.75", "-1¾", "3", "-7/4 and 3"]],
    ["S13-R01-B14", ["2.5", "2½", "28", "28 and 5/2"]], ["S12-R02-TU07", ["methane for natural gas", "petroleum", "methane"]], ["S15-R01-TU12", ["full moon", "full moon for after", "full and first quarter"]],
    ["S14-R10-TU12", ["CO2", "water", "in any order"]], ["S12-R17-TU12", ["x = 8", "y = -3", "8"]], ["S16-R06-B02", ["x = -9"]], ["S16-R08-B17", ["x = -5 and y = 2"]],
    ["S11-R16-TU09", ["7 and 3", "7, 3", "3", "7"]], ["S13-R17-TU15", ["9 and 3"]], ["S11-R16-B13", ["6"]], ["S11-R08-TU21", ["1 mile"]], ["S11-R10-B10", ["in that order", "zinc", "manganese oxide and zinc"]],
    ["S11-R12-B22", ["1", "2"]], ["S11-R02-B18", ["arkose", "shale"]], ["S11-R17-B12", ["hybrid"]], ["S11-R03-B14", ["15", "-8"]],
    ["S14-R16-TU09", ["NADP", "NADP+"]], ["S13-R11-B06", ["adrenaline", "epinephrine"]], ["S14-R02-TU19", ["watershed", "catchment"]], ["S15-R07-TU03", ["special theory of relativity"]], ["S12-R16-TU05", ["H+"]],
  ];
  for (const [id, list] of no) for (const given of list) for (const spoken of [false, true]) assert.notEqual(evaluate(byId.get(id)!, given, spoken), "correct", `${id}: ${given}`);
});

test("the answers written out by hand belong to keys that are in the bank", () => {
  const keys = new Set(questions.map((q) => q.answer));
  for (const key of Object.keys(FULL_ANSWERS)) assert.ok(keys.has(key), key);
  // An accepted answer for one part ("... for the mean") always needs a full answer written out
  for (const q of questions) if (/\baccept\b[^;)]*\bfor\b/i.test(q.answer)) assert.ok(FULL_ANSWERS[q.answer], q.id);
});

test("powers, roots and number bases count as typed on a keyboard or said aloud", () => {
  gives([
    ...["a^12", "a**12", "a ^ 12", "a^(12)", "a to the 12th", "a¹²"].map((g) => ["S11-R04-TU07", g, "correct"] as [string, string, string]),
    ...["a^11", "a**11"].map((g) => ["S13-R03-TU19", g, "correct"] as [string, string, string]),
    ...["1.3 x 10^7", "1.3*10^7", "1.3*10**7", "1.3×10⁷", "1.3 times 10 to the 7th"].map((g) => ["S11-R03-B10", g, "correct"] as [string, string, string]),
    ...["sqrt(110)", "sqrt 110", "√(110)", "the square root of 110"].map((g) => ["S12-R01-B11", g, "correct"] as [string, string, string]),
    ...["10sqrt(3)", "10 sqrt 3", "10*sqrt(3)", "10 x sqrt(3)"].map((g) => ["S13-R03-B21", g, "correct"] as [string, string, string]),
    ...["1323", "1323 base 7", "1323_7", "1323₇"].map((g) => ["S14-R15-B21", g, "correct"] as [string, string, string]),
    ["S11-R10-B01", "304", "correct"], ["S11-R02-TU17", "x^8y", "correct"], ["S11-R05-TU07", "x^2-3x-10", "correct"], ["S13-R08-B11", "7.5 x 10^-14", "correct"],
    ["S11-R07-B19", "2 x 3 x 7^2", "correct"], ["S13-R05-B21", "16pi^2", "correct"], ["S14-R13-B05", "5*sqrt(61)*pi", "correct"], ["S13-R10-B12", "2 cube root of 90", "correct"],
    ["S11-R03-B10", "1.3e7", "correct"], ["S13-R08-B11", "7.5e-14", "correct"], ["S11-R03-B10", "1.3 times ten to the seventh", "correct"], ["S13-R17-TU06", "10 to the minus 16", "correct"],
    ["S11-R05-TU07", "x squared minus 3x minus 10", "correct"], ["S14-R13-B05", "5πroot 61", "correct"],
    // Another number, so wrong
    ["S12-R08-B04", "1015", "incorrect"], ["S11-R03-B10", "1.3 × 107", "incorrect"], ["S12-R10-B06", "1011", "incorrect"], ["S13-R17-TU06", "10-16", "incorrect"], ["S11-R07-B19", "2 · 3 · 72", "incorrect"],
    ["S14-R15-B21", "13237", "incorrect"], ["S14-R17-TU15", "426", "incorrect"], ["S11-R10-B01", "3046", "incorrect"],
    // Could be meant as a power: a judge decides
    ["S11-R04-TU07", "a12", "review"], ["S11-R02-TU17", "x8y", "review"], ["S11-R05-TU07", "x2 - 3x - 10", "review"], ["S13-R03-TU01", "4x3y4", "review"], ["S13-R15-B20", "2x2 - 6x", "review"], ["S13-R03-TU01", "4x^3y^4", "correct"], ["S13-R05-B21", "16pi2", "review"],
  ]);
  assert.equal(evaluate(byId.get("S12-R08-B04")!, "1015", true), "review", "a microphone may write 10 to the 15 this way");
  // Another meaning is never the same answer
  for (const [id, given] of [["S11-R02-TU17", "x^(8y)"], ["S11-R16-TU18", "sqrt(4+10)"], ["S12-R09-B07", "∛(36/3)"], ["S14-R13-B05", "5√(61π)"], ["S12-R01-B11", "sqrt(11)0"], ["S13-R03-B21", "√300"], ["S14-R13-B05", "any order of factors"], ["S11-R03-B10", "1.310^7"], ["S11-R04-TU07", "a^(1)2"], ["S13-R08-B11", "7.5 x 10^(-1)4"], ["S11-R03-B10", "1.3e6"]])
    for (const spoken of [false, true]) assert.notEqual(evaluate(byId.get(id!)!, given!, spoken), "correct", `${id}: ${given}`);
  const root = { ...byId.get("S12-R01-B11")!, answer: "√2/2" };
  assert.equal(evaluate(root, "sqrt(2)/2"), "correct");
  assert.notEqual(evaluate(root, "sqrt(2/2)"), "correct");
});

test("answers written with the symbol buttons mean what they show", () => {
  const right: Record<string, string[]> = {
    "S11-R05-TU07": ["x²−3x−10", "x^2-3x-10", "x**2-3x-10", "x^(2)−3x−10"], "S13-R02-B12": ["x^(4)−6x³+6x²+9x"], "S13-R03-TU01": ["4x³y^(4)"],
    "S12-R01-B11": ["√(110)", "√110", "sqrt(110)"], "S11-R01-B19": ["5√(2)", "5×√(2)", "(5)√(2)", "5sqrt(2)"], "S11-R15-B12": ["∛(4)", "cbrt(4)"], "S11-R03-B23": ["−2+√(3)", "√(3)−2"], "S11-R09-B12": ["24√(π)"],
    "S11-R03-TU03": ["49π", "49×π", "(49)π", "49pi"], "S13-R05-B21": ["16π²", "16π^(2)"], "S13-R17-TU06": ["10^(−16)", "10^-16"], "S13-R08-B11": ["7.5×10^(−14)"], "S11-R07-B19": ["2×3×7²"],
    "S11-R03-B03": ["(3)/(10)", "3÷10", "3/10"], "S11-R04-B18": ["−(7)/(9)", "(−7)/(9)", "−(7/9)"], "S11-R12-TU18": ["(1)/(x)", "1÷x"], "S16-R09-B05": ["(v)/(4)", "v÷4"], "S11-R02-B04": ["((2)/(3), (−26)/(3))", "((2)/(3), −8 (2)/(3))"],
    "S14-R12-TU12": ["sp²", "sp^(2)"], "S16-R06-B17": ["1s^(2)2s^(2)2p^(1)", "1s²2s²2p^(1)", "1s^(2) 2s^(2) 2p^(1)", "1s² 2s² 2p^(1)", "1s^2 2s^2 2p^(1)", "1s^2 2s^2 2p^1", "1s^22s^22p^1"], "S12-R11-B01": ["Fe³⁺", "Fe^(3+)"], "S11-R08-B11": ["CO2"], "S12-R05-TU21": ["−8, ±1"], "S11-R05-B16": ["−64", "(−64)"], "S11-R11-TU16": ["(8, −3)"],
  };
  for (const [id, all] of Object.entries(right)) for (const given of all) assert.equal(evaluate(byId.get(id)!, given), "correct", `${id}: ${given}`);
  const wrong: Record<string, string[]> = {
    "S11-R05-TU07": ["x²−3x+10", "x³−3x−10", "(x−3)²−10", "x²−3x"], "S12-R01-B11": ["√(11)", "∛(110)", "√(110)+1", "√()", "110"], "S11-R01-B19": ["√(5)2", "2√(5)", "√(5×2)", "2(5)√(2)", "5+√(2)", "−5√(2)"],
    "S11-R15-B12": ["√(4)", "3√(4)", "4³"], "S11-R03-B23": ["2+√(3)", "−2−√(3)", "√(3−2)", "−2±√(3)"], "S11-R16-TU18": ["4±√(10)", "√(4+10)"], "S11-R09-B12": ["√(24π)", "24π"],
    "S11-R03-TU03": ["49π²", "49", "π", "4(9)π", "−49π"], "S13-R05-B21": ["(16π)²", "16π³"], "S13-R17-TU06": ["10^(16)", "−10^(16)", "(−10)^(16)"], "S13-R08-B11": ["7.5×10^(14)", "7.5÷10^(−14)"],
    "S11-R03-B03": ["(10)/(3)", "(3)(10)", "2 (3)/(10)", "2(3)/(10)", "−(3)/(10)", "(3)/()"], "S11-R04-B18": ["(7)/(9)", "−(9)/(7)", "(−7)/(−9)", "3−(7)/(9)"], "S11-R12-TU18": ["(x)/(1)", "(1)/(x²)", "−(1)/(x)"], "S16-R09-B05": ["(4)/(v)", "(v)/(2)"],
    "S14-R12-TU12": ["sp³", "sp^(3)"], "S16-R06-B17": ["1s^(2)2s^(2)2p^(2)", "1s^(2)2s^(1)2p^(2)", "1s^(2) 2s^(2) 2p^(2)", "1s^(2) 2s^(1) 2p^(2)", "1s^(2) 2s^(2)", "1s^(2) 2s^(2) 3p^(1)", "1s^(2) 2s^(2) 2p^(11)"], "S12-R11-B01": ["Fe^(2+)", "Fe^(3−)"], "S11-R08-B11": ["CO²", "CO^(2)"], "S11-R05-B16": ["64", "±64"], "S11-R11-TU16": ["(−3, 8)", "(8, 3)"],
  };
  for (const [id, all] of Object.entries(wrong)) for (const given of all) assert.notEqual(evaluate(byId.get(id)!, given), "correct", `${id}: ${given}`);
  assert.equal(evaluate(byId.get("S11-R03-B03")!, "(3)/(10)", true), "correct", "typed while the spoken way is on");
  const half = byId.get("S11-R13-TU14")!;
  for (const given of ["(1)/(2)", "1÷2"]) assert.deepEqual(otherAnswer(half, given), otherAnswer(half, "1/2"), "the judge is told the same");
  assert.ok(otherAnswer(half, "(1)/(2)"));
  // Only brackets that change nothing are dropped
  for (const [given, plain] of [["(x+2)²", "(x+2)²"], ["√(x+1)", "√(x+1)"], ["(x+1)/(2)", "(x+1)/2"], ["(1)/(2π)", "1/(2π)"], ["(5π)/(6)", "5π/6"], ["(√(3))/(2)", "√(3)/2"], ["2 (3)/(4)", "2 3/4"], ["2(3)/(4)", "2(3)/4"],
    ["6/(2π)/(3)", "6/(2π)/3"], ["6÷(2π)/(3)", "6/(2π)/3"], ["7/(−9)", "7/(−9)"], ["(1)/(4)v", "1/(4)v"], ["(2)/(3)²", "2/(3)²"], ["x^((1)/(2))", "x^(1/2)"], ["10^(3)²", "10^(3)²"], ["a^(1)2", "a^(1)2"], ["10 (3)π", "10 (3)π"], ["()/()", "()/()"], ["sqrt(3π)/2", "sqrt(3π)/2"], ["ln(2)/(k)", "ln(2)/k"], ["π/−(2x)÷x", "π/−(2x)/x"], ["10^−(3)/(4)", "10^−(3)/4"], ["iron(III)", "iron(III)"]]) assert.equal(plainBrackets(given!), plain);
  const square = { ...byId.get("S11-R05-TU07")!, answer: "(x+2)²" }, root = { ...square, answer: "√(x+1)" };
  assert.equal(evaluate(square, "(x+2)^2"), "correct");
  assert.equal(evaluate(root, "sqrt(x+1)"), "correct");
  for (const given of ["x+2²", "(x²+2)", "(x−2)²", "(x+2)³"]) assert.notEqual(evaluate(square, given), "correct", given);
  for (const given of ["√(x)+1", "√x+1", "√(x−1)", "∛(x+1)"]) assert.notEqual(evaluate(root, given), "correct", given);
  // An answer nobody would type must not hold the server up
  const t = performance.now();
  for (const c of ["(", "1", " ", "1s^(2) ", "(1)/", "√(", "(1 ", "a "]) plainBrackets(c.repeat(2000));
  assert.ok(performance.now() - t < 1500, String(performance.now() - t));
});

test("no key accepts itself with its powers run together, outside chemistry", () => {
  const powers = questions.filter((q) => q.subject === "Mathematics" && !q.skipScoring && q.format !== "mc" && /[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(q.answer));
  assert.ok(powers.length >= 25, String(powers.length));
  for (const q of powers) for (const spoken of [false, true]) assert.notEqual(evaluate(q, acceptedAnswers(q.answer).main, spoken), "correct", q.id);
});

test("chemistry formulas and multiple choice keep working with powers", () => {
  gives([
    ["S11-R08-B11", "CO2", "correct"], ["S11-R12-TU09", "H2O", "correct"], ["S14-R12-TU12", "sp2", "correct"], ["S14-R12-TU12", "sp^2", "correct"], ["S12-R11-B01", "Fe^3+", "correct"],
    ["S16-R06-B17", "1s^2 2s^2 2p^1", "correct"], ["S16-R06-B17", "1s22s22p1", "correct"],
    ["S13-R09-TU11", "Y) 10^-10", "correct"], ["S13-R09-TU11", "10^-13", "incorrect"], ["S13-R09-TU11", "Y) 10^-13", "incorrect"],
    ["S13-R09-TU11", "Y!", "correct"], ["S13-R09-TU11", "Y?", "correct"], ["S13-R09-TU11", "the Y", "correct"], ["S13-R03-TU11", "W – √9", "correct"], ["S13-R03-TU11", "X!", "incorrect"], ["S13-R03-TU11", "W – √10", "incorrect"],
    ["S14-R12-TU12", "sp**2", "correct"], ["S12-R12-TU10", "W) 3 x 10^5", "correct"], ["S12-R12-TU10", "W) 3 x 10^6", "incorrect"], ["S13-R03-TU11", "sqrt(9)", "correct"], ["S13-R03-TU11", "W) sqrt(10)", "incorrect"],
  ]);
  assert.notEqual(evaluate(byId.get("S11-R08-B11")!, "CO^2"), "correct");
});

test("naming the printed items counts the same as giving their numbers", () => {
  gives([
    ...["methane, ethane, propane, butane", "Methane > ethane > propane > butane", "methane ethane propane and butane", "4) Methane, 1) Ethane, 3) Propane, 2) Butane"].map((g) => ["S13-R06-B14", g, "correct"] as [string, string, string]),
    ["S13-R06-B14", "methane, ethane, butane, propane", "incorrect"], ["S13-R06-B14", "butane, propane, ethane, methane", "incorrect"], ["S13-R06-B14", "4, 1, 3, 2", "correct"],
    ["S13-R06-B14", "methene, ethane, propane, butane", "review"], ["S13-R06-B14", "1) Methane, 4) Ethane, 3) Propane, 2) Butane", "review"],
    // Order counts only when the question asks for one
    ["S11-R01-TU17", "real, irrational", "correct"], ["S11-R01-TU17", "rational and real", "incorrect"], ["S11-R01-TU17", "real", "incorrect"],
    // One name inside another
    ["S12-R14-B06", "schmidt-cassegrain, newtonian and cassegrain", "correct"], ["S12-R14-B06", "newtonian, schmidt-cassegrain", "incorrect"], ["S15-R04-B10", "all", "incorrect"],
    ["S12-R12-B05", "prophase I", "correct"], ["S12-R12-B05", "prophase II", "incorrect"], ["S12-R12-B05", "prophase", "review"],
    ["S14-R16-B17", "A", "correct"], ["S14-R16-B17", "AB", "incorrect"], ["S14-R16-B17", "A and AB", "incorrect"],
    ["S12-R08-B18", "the Sun, Sirius, Proxima Centauri", "correct"], ["S12-R08-B18", "the Sun, Sirius", "incorrect"], ["S12-R08-B18", "all", "correct"],
    ["S11-R13-B15", "Cl-, Na+, Mg²⁺", "correct"], ["S11-R13-B15", "Na+, Cl-, Mg²⁺", "incorrect"],
    // The right order written from the other end, a remark in brackets, a misspelling, wrong numbers, slashes
    ["S11-R14-B12", "Industrial > Transportation > Residential > Commercial", "review"], ["S11-R14-B12", "Commercial, Residential, Transportation, Industrial", "correct"],
    ["S11-R14-B12", "Industrial, Transportation, Residential, Commercial", "incorrect"],
    ["S12-R12-B06", "Gabbo and basalt are chemically equivalent", "review"], ["S13-R07-B01", "1) Mars 2) Neptune 3) Jupiter", "review"], ["S12-R10-TU22", "Vitamin A/Vitamin D", "correct"],
    ["S12-R04-B16", "738 and 504", "correct"], ["S12-R04-B16", "504 and 469", "incorrect"],
  ]);
  assert.equal(evaluate(byId.get("S13-R06-B14")!, "methane ethane propane butane", true), "correct");
  for (const g of ["[not] Mars", "Mars [no, Jupiter]", "not Mars"]) assert.notEqual(evaluate(byId.get("S12-R03-B09")!, g), "correct", g);
  assert.equal(evaluate(byId.get("S11-R01-TU17")!, "rational and real", true), "review", "a microphone may have lost the first letters");
});

test("an item that is itself a number is not taken for an item number", () => {
  const q = { ...byId.get("S12-R04-B16")!, speech: "Identify all of the following that are prime: 1) 4; 2) 3; 3) 2.", answer: "2, 3", validatedAnswer: null, caution: false };
  assert.equal(evaluate(q, "2, 3"), "correct");
  assert.equal(evaluate({ ...q, speech: "Identify all of the following that are odd: 1) 2; 2) 1; 3) 3.", answer: "2, 3" }, "1, 3"), "review");
});

test("every question with printed items takes the names of the right items", () => {
  let checked = 0;
  for (const q of questions) {
    const a = q.validatedAnswer ?? q.answer, right = a.match(/^\d(?:(?:, | and |, and )\d)*$/) ? a.match(/\d/g)!.map(Number) : null;
    if (q.format === "mc" || q.skipScoring || !right) continue;
    const parts = q.speech.replace(/\s*\[[^\]]*\]/g, "").split(/(?:^|[\s:;,])[1-9]\)\s*/).slice(1).map((p) => p.trim().replace(/[;,]?\s+and$/, "").replace(/[;.,?]+$/, ""));
    if (parts.length < 2 || right.some((n) => n > parts.length)) continue;
    checked++;
    assert.equal(evaluate(q, right.map((n) => parts[n - 1]).join(", ")), "correct", q.id);
    const wrong = parts.map((_, i) => i + 1).filter((n) => !right.includes(n));
    if (wrong.length) assert.notEqual(evaluate(q, wrong.map((n) => parts[n - 1]).join(", ")), "correct", q.id);
  }
  assert.ok(checked > 280, String(checked));
});

test("the parts of an approved question count in any order, however they are joined", () => {
  const orders = <T,>(a: T[]): T[][] => (a.length < 2 ? [a] : a.flatMap((x, i) => orders(a.filter((_, j) => j !== i)).map((rest) => [x, ...rest])));
  for (const [id, parts] of Object.entries(ANY_ORDER)) {
    const q = byId.get(id)!;
    assert.ok(q && q.format !== "mc" && !q.skipScoring && !SET_ORDER[id], id);
    for (const p of parts) assert.ok(p.split("|").some((v) => q.answer.replace(/[−–]/g, "-").replace("±1", "-1, 1").toLowerCase().includes(v.toLowerCase())), `${id}: ${p} is in the key`);
    for (const n of [0, 9]) {
      const names = parts.map((p) => p.split("|")[n] ?? p.split("|").at(-1)!);
      for (const list of orders(names)) for (const join of [" and ", ", ", " "]) for (const spoken of [false, true])
        assert.equal(evaluate(q, list.join(join), spoken), "correct", `${id}: ${list.join(join)}`);
      assert.notEqual(evaluate(q, names.slice(1).join(" and ")), "correct", `${id} without its first part`);
      assert.notEqual(evaluate(q, [...names, "helium"].join(", ")), "correct", `${id} with one too many`);
      assert.notEqual(evaluate(q, `${names[0]} and ${names[0]}`), "correct", `${id} with one part twice`);
    }
  }
});

test("when the question sets the order, only labels allow another one", () => {
  for (const [id, parts] of Object.entries(SET_ORDER)) {
    const q = byId.get(id)!, values = parts.map(([, v]) => v.split("|")[0]!), labels = parts.map(([l]) => l.split("|")[0]!);
    assert.ok(q && q.format !== "mc" && !q.skipScoring, id);
    assert.equal(evaluate(q, values.join(", ")), "correct", id);
    if (labels[0]) {
      const named = labels.map((l, i) => `${l} = ${values[i]}`);
      for (const g of [named.join(", "), [...named].reverse().join(", "), labels.map((l, i) => `${values[i]} ${l}`).reverse().join(" and ")]) assert.equal(evaluate(q, g), "correct", `${id}: ${g}`);
      if (values[0] !== values[1]) assert.notEqual(evaluate(q, `${labels[0]} = ${values[1]}, ${labels[1]} = ${values[0]}`), "correct", `${id} with the labels swapped`);
    }
    if (new Set(values).size > 1) for (const spoken of [false, true]) assert.notEqual(evaluate(q, [...values].reverse().join(", "), spoken), "correct", id);
  }
  gives([
    ["S11-R16-TU09", "7, 3", "incorrect"], ["S13-R01-B14", "28, 5/2", "incorrect"], ["S12-R14-B10", "Paleozoic, Phanerozoic", "incorrect"],
    ["S16-R08-B17", "center (-5, 2), radius 2sqrt(10)", "correct"], ["S13-R01-B14", "y-intercept is 28 and slope is 2½", "correct"],
    ["S13-R01-B14", "28, slope 5/2", "review"], ["S11-R08-B05", "2 or -1/2", "correct"], ["S15-R05-B14", "0 or 2", "correct"], ["S16-R04-TU05", "A, G", "correct"], ["S16-R04-TU05", "an adenine and a guanine", "correct"], ["S16-R07-B16", "one vertical and one horizontal", "correct"],
    ["S12-R14-B22", "(-3, -6)", "review"], ["S11-R11-TU16", "(-3, 8)", "review"],
    ["S12-R16-TU18", "x = 13 or x = -1", "correct"], ["S12-R05-TU21", "±1, -8", "correct"], ["S11-R08-B07", "Mercury and Venis", "review"], ["S11-R07-B16", "copper and zinc", "incorrect"],
  ]);
  // A wrong label on one part, a comma inside a number, one part only, a choice or a fraction instead of two parts
  for (const [id, given] of [["S14-R03-B01", "6 median, 6.5"], ["S11-R10-B10", "zinc (cathode), manganese oxide"], ["S12-R14-B10", "Phanerozoic era, Paleozoic"], ["S14-R13-TU21", "8 double, 0"], ["S13-R13-TU08", "11 smallest, 0"], ["S13-R01-B14", "5/2 y-intercept, 28"], ["S16-R08-B17", "2√10 center, (-5, 2)"],
    ["S13-R01-B14", "2, 1/2, 28"], ["S14-R03-B01", "6, 6, 1/2"], ["S16-R04-TU05", "a guanine"], ["S14-R03-B01", "6 or 6.5"], ["S16-R07-B16", "1 or 1"], ["S13-R01-TU14", "1/3"], ["S13-R01-TU14", "1 or 3"], ["S12-R12-B14", "53/32"]])
    for (const spoken of [false, true]) assert.notEqual(evaluate(byId.get(id!)!, given!, spoken), "correct", `${id}: ${given}`);
});

test("numbers count in words, with spaces around a slash, and as a pair without brackets", () => {
  gives([
    ["S11-R01-B17", "seven hundred twenty-nine", "correct"], ["S11-R01-B17", "seven hundred and twenty nine", "correct"], ["S11-R01-B17", "7 hundred 29", "correct"], ["S11-R01-B17", "seven hundred thirty", "incorrect"],
    ["S11-R01-B11", "fifteen", "correct"], ["S11-R01-B11", "fifty", "incorrect"], ["S11-R01-B11", "1 5", "incorrect"],
    ["S11-R05-B16", "minus 64", "correct"], ["S11-R05-B16", "negative sixty-four", "correct"], ["S11-R05-B16", "sixty-four", "incorrect"],
    ["S11-R15-B22", ".18", "correct"], ["S11-R15-B22", "point one eight", "correct"], ["S11-R07-TU14", "3 1/2", "correct"], ["S11-R07-TU14", "three and a half", "correct"],
    ["S14-R14-TU07", "1/2", "correct"], ["S14-R14-TU07", "2/4", "review"], ["S11-R03-B03", "3 / 10", "correct"], ["S11-R03-B03", "three tenths", "correct"],
    // A space between two digits stays
    ["S13-R17-TU07", "1 1/3", "correct"], ["S13-R17-TU07", "11/3", "incorrect"], ["S12-R12-B03", "11/3", "incorrect"], ["S12-R12-B03", "1 1/3", "review"],
    ["S11-R11-TU16", "8, -3", "correct"], ["S11-R11-TU16", "(8,-3)", "correct"], ["S11-R11-TU16", "x=8, y=-3", "correct"], ["S11-R11-TU16", "x = 8, y = 3", "review"],
    ["S11-R03-TU03", "49 pi", "correct"], ["S11-R03-TU03", "49*pi", "correct"], ["S11-R03-TU03", "forty-nine pi", "correct"], ["S12-R10-TU21", "h+18", "correct"], ["S11-R10-B16", "y=4x+5", "correct"], ["S13-R14-TU22", "a-15", "correct"], ["S13-R14-TU22", "15", "review"], ["S14-R14-B22", "4, -8", "correct"], ["S13-R16-B06", "(-1/4, -3 1/4)", "correct"],
  ]);
  assert.equal(evaluate(byId.get("S11-R01-B17")!, "seven hundred twenty nine", true), "correct");
  assert.notEqual(evaluate(byId.get("S11-R11-TU16")!, "-3, 8"), "correct");
  for (const [id, given] of [["S12-R08-B04", "one thousand fifteen"], ["S12-R10-B06", "one thousand eleven"], ["S11-R10-B01", "three thousand forty-six"], ["S14-R17-TU15", "four hundred twenty-six"]])
    for (const spoken of [false, true]) assert.notEqual(evaluate(byId.get(id!)!, given!, spoken), "correct", "a power or base is not part of the number");
  const start = performance.now();
  evaluate(byId.get("S15-R10-B04")!, `(1${" ".repeat(98)}and${" ".repeat(96)}=`);
  assert.ok(performance.now() - start < 100, "a long answer is read quickly");
  for (const [text, number] of [["twenty-five hundredths", "25/100"], ["two and two thirds", "2 2/3"], ["fifteen hundred", "1500"], ["12½%", "12 1/2%"], ["1,500", "1500"], ["seven twenty-nine", null], ["20 5", null], ["twenty fifth", null], ["twenty and five", null], ["seven hundred and two", "702"], ["two thousand and five", "2005"], ["one and two", null], ["5-3/5", null], ["1,2", null]])
    assert.equal(readNumber(text!), number, text!);
});

test("a unit counts only when it is the one the question asks for", () => {
  gives([
    ["S11-R01-B08", "1.5 meters per second squared", "correct"], ["S11-R01-B08", "1.5 m/s²", "correct"], ["S11-R01-B08", "1.5 m/s^2", "correct"], ["S11-R01-B08", "1.5 meters per second per second", "correct"], ["S11-R01-B08", "1.5 meters per second", "review"],
    ["S11-R02-B12", "3 hours", "correct"], ["S11-R02-B12", "three hours", "correct"], ["S11-R02-B12", "3 minutes", "review"], ["S11-R02-B12", "4 hours", "incorrect"],
    ["S11-R09-B06", "84 dollars", "correct"], ["S11-R09-B06", "$84", "correct"], ["S11-R09-B06", "84 cents", "review"], ["S12-R02-B17", "210 cents", "correct"], ["S12-R02-B17", "210 dollars", "review"], ["S12-R02-B17", "$210", "review"], ["S11-R01-B11", "15%", "review"], ["S11-R01-B11", "$15", "review"],
    ["S12-R03-TU19", "8.10 dollars", "correct"], ["S12-R03-TU19", "8.10", "correct"], ["S12-R03-TU19", "8 dollars and 10 cents", "correct"],
    ["S11-R01-B11", "15°", "correct"], ["S13-R09-B11", "-273 degrees Celsius", "correct"], ["S13-R09-B11", "-273 F", "review"], ["S14-R08-B15", "160 degrees Fahrenheit", "review"],
    ["S13-R03-B21", "10sqrt(3) meters per second", "correct"], ["S13-R08-B11", "7.5 x 10^-14 seconds", "correct"],
    // 8% is a probability, so 8 alone is another number. 156 answers "by what percent".
    ["S12-R06-B21", "8 percent", "correct"], ["S12-R06-B21", "8", "incorrect"], ["S12-R12-TU14", "156", "correct"], ["S12-R12-TU14", "156 percent", "correct"], ["S12-R12-TU14", "1.56", "review"], ["S15-R05-B15", "40", "correct"],
    ["S12-R12-TU14", "about 156%", "review"], ["S12-R03-TU19", "$8.10 total", "review"], ["S12-R10-B06", "11 meters", "review"], ["S14-R12-B20", "7 kelvins", "review"],
    ["S13-R01-TU16", "6 mV", "correct"], ["S13-R01-TU16", "6 MV", "review"], ["S16-R01-B17", "2.67", "review"], ["S16-R01-B17", "2.68", "incorrect"],
    ["S11-R13-TU10", "60%", "correct"], ["S11-R08-TU21", "1 mile east", "correct"], ["S11-R08-TU21", "1 mile", "review"],
  ]);
});

test("a reviewed answer that may also be right goes to a judge, however it is written, and never counts by itself", () => {
  assert.equal(Object.keys(OTHER_ANSWERS).length, 39);
  for (const [id, others] of Object.entries(OTHER_ANSWERS)) {
    const q = byId.get(id)!;
    assert.equal(evaluate(q, q.answer.replace(/ \((?:accept|do not accept):.*/, "")), "correct", id);
    for (const other of others) {
      const { answer, also = [], reason, source } = other;
      const [, letter, words] = /^([WXYZ])\) (.+)$/.exec(answer) ?? [];
      const bare = answer.replace(/ \(accept:.*/, "");
      const listed = /\(accept: (.*)\)$/.exec(answer)?.[1]?.split(", ") ?? [];
      for (const given of letter ? [letter, letter.toLowerCase(), words!, `${letter}) ${words}`, `${letter} ${words}`] : /\d, \d/.test(answer) ? [bare, bare.replace(/, /g, " and ")] : [bare, bare.toLowerCase(), ...listed]) {
        assert.equal(otherAnswer(q, given), other, `${id}: ${given}`); // its own reason, not another one
        assert.equal(evaluate(q, given), "review", `${id}: ${given}`);
        assert.equal(evaluate(q, given, true), "review", `${id} spoken: ${given}`);
      }
      for (const given of also) {
        assert.equal(evaluate(q, given), "review", `${id}: ${given}`);
        assert.equal(otherAnswer(q, given), other, `${id}: ${given}`);
      }
      assert.ok(reason.length > 20 && reason.length < 200 && !reason.includes("http"), id);
      assert.ok(source === undefined || source.startsWith("https://"), id);
    }
  }
  gives([
    // number words, item names, short names
    ["S11-R11-B05", "2", "review"], ["S14-R08-TU12", "2", "review"], ["S13-R04-B13", "90.8 liters", "review"], ["S13-R03-B13", "1,500 grams", "review"],
    ["S13-R14-B16", "Earth, Venus, Mercury", "review"], ["S14-R10-B19", "intrusion of dikes and cross-cutting relationships", "review"],
    ["S12-R10-B01", "Idaho", "review"], ["S12-R10-B01", "INL", "review"], ["S12-R10-B01", "Oak Ridge", "review"], ["S11-R16-TU08", "binary", "review"],
    ["S14-R05-B04", "none of them", "review"], ["S12-R15-B17", "none", "review"],
    ["S11-R06-TU07", "Y) wind", "review"], ["S11-R02-TU11", "X) 10%", "review"], ["S14-R09-B06", "cosmic-rays", "review"], ["S11-R11-B05", "2.0", "review"], ["S14-R15-B12", "all of them", "review"],
    ["S11-R14-TU06", "W or X", "incorrect"], ["S11-R06-TU07", "Z) wind", "incorrect"], ["S14-R09-B06", "cosmic dust", "incorrect"], ["S12-R10-B01", "Los Alamos", "incorrect"],
    // a letter with another choice's words is still wrong, and so is every choice that was not reviewed
    ["S11-R01-TU14", "X) Wind", "incorrect"], ["S11-R01-TU14", "Z", "incorrect"], ["S11-R02-TU11", "Y", "incorrect"], ["S11-R14-TU06", "Y", "incorrect"],
    ["S12-R12-TU03", "Y", "incorrect"], ["S11-R16-TU08", "dry steam", "incorrect"], ["S14-R08-TU12", "six", "incorrect"], ["S12-R14-B11", "2, 3", "incorrect"], ["S12-R14-B07", "1 and 2", "correct"], ["S12-R14-B07", "water, light and sound", "review"], ["S12-R14-B07", "all three", "review"], ["S12-R14-B07", "2 and 3", "incorrect"], ["S12-R14-B07", "2", "incorrect"],
    // the six that the review keeps wrong
    ["S11-R04-TU08", "Y", "incorrect"], ["S11-R12-B09", "Y", "incorrect"], ["S13-R13-B11", "nickel", "incorrect"],
    ["S16-R04-B03", "1", "incorrect"], ["S11-R13-TU14", "2", "correct"], ["S11-R13-TU14", "1/2", "review"], ["S11-R13-TU14", "0.5", "review"], ["S11-R13-TU14", "one half", "review"], ["S11-R13-TU14", "one-half", "review"], ["S11-R13-TU14", "½", "review"], ["S11-R13-TU14", "1/2 square units", "review"], ["S11-R13-TU14", "-1/2", "incorrect"], ["S11-R13-TU14", "1", "incorrect"], ["S11-R13-TU14", "4", "incorrect"], ["S11-R13-TU14", "12", "incorrect"], ["S11-R07-B16", "zinc and copper", "incorrect"], ["S14-R16-TU23", "zero", "incorrect"],
  ]);
  for (const id of ["S11-R04-TU08", "S11-R12-B09", "S13-R13-B11", "S16-R04-B03", "S11-R07-B16", "S14-R16-TU23"]) assert.equal(id in OTHER_ANSWERS, false);
});

test("the reason is shown with the ruling only, and in a room only to the judge", () => {
  const given = (id: string, text: string, presentation: MatchConfig["presentation"] = "text") => {
    const s = match("custom");
    Object.assign(s, { seats: s.seats.filter((x) => x.team === "A"), queue: [[id, null]] });
    s.config.answerMethod = "typed"; s.config.presentation = presentation;
    const before: Action[] = [...read, buzz("A-C")];
    for (const a of before) { act(s, a); assert.equal(view(s).judgeNote, null); }
    act(s, answer(text));
    return s;
  };
  const s = given("S11-R01-TU14", "X");
  assert.equal(s.phase, "judging");
  assert.deepEqual(view(s).judgeNote, { reason: OTHER_ANSWERS["S11-R01-TU14"]![0]!.reason, source: OTHER_ANSWERS["S11-R01-TU14"]![0]!.source });
  assert.equal(view(s).officialAnswer, "W) Solar");
  act(s, { type: "judge", correct: false });
  assert.deepEqual([s.phase, view(s).judgeNote, view(s).lastResult!.correct], ["result", null, false]);
  // each answer has its own reason
  assert.notEqual(view(given("S12-R10-B01", "Oak Ridge")).judgeNote!.reason, view(given("S12-R10-B01", "Idaho")).judgeNote!.reason);
  assert.match(view(given("S12-R10-B01", "Oak Ridge")).judgeNote!.reason, /^Oak Ridge's Graphite Reactor/);
  assert.match(view(given("S11-R14-TU06", "Z")).judgeNote!.reason, /^Potassium oxide/);
  // a ruling for another cause has no reason, and voice-only play still hides the question
  assert.equal(view(given("S11-R02-B18", "2 and 4")).judgeNote, null);
  const heard = view(given("S11-R01-TU14", "X", "voice"));
  assert.ok(heard.judgeNote);
  assert.deepEqual([heard.question!.speechText, heard.question!.imageUrl], [null, null]);
  const room = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  assert.ok(roomView(room, given("S11-R01-TU14", "X"), "host", 0).match!.judgeNote);
  assert.equal(roomView(room, given("S11-R01-TU14", "X"), "guest", 0).match!.judgeNote, null);
});

test("on numbered items, the common ways to say all or none count, and no other answer does", () => {
  const plain = (q: Question) => (q.validatedAnswer ?? q.answer).replace(/ \(.*/, "");
  const numbered = questions.filter((q) => q.format === "short" && !q.skipScoring && /1\).*2\)/s.test(q.speech) && !orderMatters(q.speech));
  const how = (q: Question) => q.speech.match(/(?:^|[\s;:,(])\d\)/g)!.length, word = ["", "", "two", "three", "four", "five"];
  const all = numbered.filter((q) => /^all( of them)?$/i.test(plain(q))), none = numbered.filter((q) => /^none( of them)?$/i.test(plain(q)));
  assert.deepEqual([all.length, none.length], [42, 12]); // with one corrected key, S13-R13-B06
  const ALL = (n: number) => ["all", "All of them", "all of these", "all of the above", `all ${n}`, `all ${word[n]}`, `all ${word[n]} of them`, `all of the ${word[n]}`, "all of the statements", "all of the following", "“All of the above”?", "all-of-the-above", "everything", `all of them (${"1, 2, 3, 4".slice(0, 3 * n - 2)})`];
  const NONE = (n: number) => ["none", "None of them", "none of these", "none of the above", `none of the ${word[n]}`, "none of the statements", "none of the following"];
  for (const spoken of [false, true]) {
    for (const q of all) for (const g of ALL(how(q))) assert.equal(evaluate(q, g, spoken), "correct", `${q.id}: ${g}`);
    for (const q of none) for (const g of NONE(how(q))) assert.equal(evaluate(q, g, spoken), "correct", `${q.id}: ${g}`);
  }
  for (const q of all) for (const g of [...NONE(how(q)), `all ${word[how(q) - 1]}`, "all but 2", "all except 1", "all of them but 3", "all are true besides 2", "all or none", "not all", "zero", "all of them (1, 2)"]) for (const spoken of [false, true]) assert.notEqual(evaluate(q, g, spoken), "correct", `${q.id}: ${g}`);
  for (const q of none) for (const g of [...ALL(how(q)), "none but 1", "none except 2", "one"]) for (const spoken of [false, true]) assert.notEqual(evaluate(q, g, spoken), "correct", `${q.id}: ${g}`);
  // a key that names only some of the items is not "all" or "none"
  for (const q of numbered) if (!all.includes(q) && !none.includes(q)) for (const g of [...ALL(how(q)), ...NONE(how(q))]) for (const spoken of [false, true]) assert.notEqual(evaluate(q, g, spoken), "correct", `${q.id}: ${g}`);
  gives([
    ["S11-R04-B23", "all three rocks", "correct"], ["S12-R16-TU11", "all three rock types", "correct"], ["S15-R03-B11", "all three kingdoms of life", "correct"], ["S11-R17-B23", "all four tectonic features", "correct"],
    ["S12-R01-B02", "all three phases", "correct"], ["S12-R01-B02", "all earthquake", "incorrect"], ["S14-R08-B10", "none of the characteristics", "correct"], ["S12-R01-B02", "they all apply", "review"], ["S12-R01-B02", "all are true besides 2", "incorrect"],
    ["S12-R06-B23", "not any of them", "review"], ["S14-R05-B04", "zero", "review"], ["S12-R15-B17", "none are correct", "review"], ["S11-R04-B23", "all three metals", "incorrect"], ["S11-R04-B23", "all four", "incorrect"],
    ["S12-R06-B23", "zero", "review"], ["S12-R06-B23", "none are true", "review"], ["S12-R01-B02", "all are true", "review"], ["S13-R05-B09", "all but 2", "correct"],
  ]);
});

test("on multiple choice, a letter and words must name the same choice", () => {
  const all = questions.filter((q) => q.format === "mc" && !q.skipScoring && !q.validatedAnswer && /^[WXYZ]\)/.test(q.answer));
  assert.ok(all.length > 1000);
  for (const q of all) {
    const text = Object.fromEntries([...q.speech.matchAll(/(?:^|\n)([WXYZ])\) ([^\n]+(?:\n(?![WXYZ]\))[^\n]+)*)/g)].map((c) => [c[1]!, c[2]!]));
    const right = q.answer[0]!, plain = (l: string) => text[l]!.replace(/\s*\[[^\]]*\]/g, "");
    for (const spoken of [false, true]) {
      const is = (given: string, want: string) => assert.equal(evaluate(q, given, spoken), want, `${q.id}: ${given}`);
      for (const given of [right, right.toLowerCase(), `${right})`, `(${right})`, `${right}.`, q.answer, plain(right), `${right}) ${text[right]}`, `${right}) ${plain(right)}`, `(${right}) ${plain(right)}`, `${right} ${plain(right)}`]) is(given, "correct");
      for (const l of ["W", "X", "Y", "Z"].filter((l) => l !== right)) {
        const reviewed = OTHER_ANSWERS[q.id]?.some((o) => o.answer.startsWith(`${l})`));
        for (const given of [l, `(${l})`, plain(l), `${l}) ${plain(l)}`]) is(given, reviewed ? "review" : "incorrect");
        for (const given of [`${right}) ${plain(l)}`, `(${right}) ${text[l]}`, `${right} ${plain(l)}`, `${l}) ${plain(right)}`, `${l} ${plain(right)}`, `${right} or ${l}`, `${l}, ${right}`]) is(given, "incorrect");
      }
      is(`${right}) something else entirely`, "review");
    }
  }
});

test("a leading W, X, Y or Z that belongs to the words is not read as a letter", () => {
  const mc = (answer: string, ...c: string[]) => ({ ...tossup, answer, validatedAnswer: undefined, speech: `Which one?\nW) ${c[0]}\nX) ${c[1]}\nY) ${c[2]}\nZ) ${c[3]}` }) as unknown as Question;
  const cases: [Question, string, string][] = [
    [mc("W) X-ray", "X-ray", "Gamma ray", "Radio", "Visible"), "X-ray", "correct"],
    [mc("W) X-ray", "X-ray", "Gamma ray", "Radio", "Visible"), "x ray", "correct"],
    [mc("X) Gamma ray", "X-ray", "Gamma ray", "Radio", "Visible"), "X-ray", "incorrect"],
    [mc("Z) W boson", "Photon", "Gluon", "Z boson", "W boson"), "W boson", "correct"],
    [mc("Z) W boson", "Photon", "Gluon", "Z boson", "W boson"), "Z boson", "incorrect"],
    [mc("Y) x + 4", "x - 6", "x + 3", "x + 4", "x + 5"), "x + 4", "correct"],
    [mc("Y) x + 4", "x - 6", "x + 3", "x + 4", "x + 5"), "x + 3", "incorrect"],
    [mc("Y) 5", "-12", "-5", "5", "12"), "x = 5", "review"],
    [mc("X) -5", "-12", "-5", "5", "12"), "x-5", "review"],
    [mc("X) -5", "-12", "-5", "5", "12"), "X) -5", "correct"],
    [mc("X) -5", "-12", "-5", "5", "12"), "X) 5", "incorrect"],
    [mc("X) -1", "-2", "-1", "0", "1"), "X - 1", "review"],
    [mc("X) -1", "-2", "-1", "0", "1"), "X – 1", "review"],
    [mc("X) -1", "-2", "-1", "0", "1"), "X -1", "correct"],
    [mc("Z) 2", "-2", "-1", "1", "2"), "Z - 2", "review"],
    [mc("Z) 2", "-2", "-1", "1", "2"), "Z -2", "incorrect"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "W - water", "correct"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "[W] water", "correct"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "[X] water", "incorrect"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "water [X]", "review"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "water [or wood]", "review"],
    [mc("Y) x = 5", "x = -12", "x = -5", "x = 5", "x = 12"), "Y) x=5", "correct"],
    [mc("Y) x = 5", "x = -12", "x = -5", "x = 5", "x = 12"), "x=-5", "incorrect"],
    // A corrected question: the words of the printed official key go to a judge
    [byId.get("S16-R02-B17")!, "W) Carbon dioxide", "review"],
    [byId.get("S16-R02-B17")!, "W carbon dioxide", "review"],
    [byId.get("S16-R02-B17")!, "X) Carbon dioxide", "correct"],
    [byId.get("S16-R02-B17")!, "W", "incorrect"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "water", "correct"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "wood", "incorrect"],
    [mc("W) Water", "Water", "Wood", "Yeast", "Zinc"), "wat", "review"],
    [mc("W) Terminal velocity", "Terminal velocity", "Velocity", "Mass", "Force"), "W) velocity", "incorrect"],
    [mc("X) Velocity", "Terminal velocity", "Velocity", "Mass", "Force"), "X) terminal velocity", "incorrect"],
    [mc("W) Centripetal force", "Centripetal force", "Friction", "Mass", "Drag"), "W centripetal", "review"],
    [mc("W) Centripetal force", "Centripetal force", "Friction", "Mass", "Drag"), "X) centripetal", "incorrect"],
  ];
  for (const [q, given, want] of cases) assert.equal(evaluate(q, given), want, `${q.answer}: ${given}`);
});

test("every item number counts as All when the key says only All, and nothing else changes", () => {
  const plain = questions.filter((q) => q.format !== "mc" && /^All( of them)?( \(1, 2, 3, 4\))?$/.test(q.answer));
  assert.equal(plain.length, 35);
  for (const q of plain) {
    const n = q.speech.includes("4)") ? [1, 2, 3, 4] : [1, 2, 3];
    for (const spoken of [false, true]) {
      for (const right of [q.answer, n.join(", "), n.join(""), n.join(" "), [...n].reverse().join(", "), n.join("-"), `${n.slice(0, -1).join(", ")}, and ${n.at(-1)}`]) assert.equal(evaluate(q, right, spoken), "correct", `${q.id}: ${right}`);
      for (const wrong of ["1", "1, 2", "23", "1, 1, 2", "none"]) assert.notEqual(evaluate(q, wrong, spoken), "correct", `${q.id}: ${wrong}`);
    }
    assert.equal(evaluate(q, "1, 2"), q.caution || q.answer.includes("(") ? "review" : "incorrect", q.id);
  }
  // "1-3" can mean 1 and 3 or 1 to 3, so a judge decides
  assert.equal(evaluate(byId.get("S12-R01-B02")!, "1-3"), "review");
  // Not every item: the key only mentions "all but 2"
  assert.equal(evaluate(byId.get("S13-R05-B09")!, "1, 2, 3, 4"), "incorrect");
});

test("the order counts when a question asks for one, and only then", () => {
  const stars = byId.get("S12-R02-B23")!;
  assert.match(stars.speech, /^Rank the following three spectral types/);
  for (const right of ["1, 2, 3", "1 2 3", "1,2 ,3", "one, two, and three"]) assert.equal(evaluate(stars, right), "correct", right);
  for (const wrong of ["2, 1 ,3", "3, 2, 1", "1, 3, 2", "1, 2"]) for (const spoken of [false, true]) assert.equal(evaluate(stars, wrong, spoken), "incorrect", wrong);

  const lists = questions.filter((q) => q.format !== "mc" && !q.skipScoring && /^\d+(, \d+| and \d+|, and \d+)+$/.test(q.answer));
  const swapped = (q: Question) => q.answer.match(/\d+/g)!.reverse().join(", ");
  const asked = lists.filter((q) => /\b(rank|order|place|arrange) /i.test(q.speech) && !/identify all/i.test(q.speech));
  assert.ok(asked.length > 80 && lists.length - asked.length > 100);
  for (const q of lists) {
    const inOrder = asked.includes(q) || ["S14-R13-B07", "S14-R13-TU21"].includes(q.id);
    assert.equal(orderMatters(q.speech), inOrder, q.id);
    assert.equal(evaluate(q, q.answer), "correct", q.id);
    assert.equal(evaluate(q, swapped(q)), inOrder ? "incorrect" : "correct", q.id);
  }
});

test("Energy questions show their own card", () => {
  for (const [id, concept] of [["S11-R12-TU10", "fracking-and-shale"], ["S15-R10-TU07", "machine-learning"], ["S11-R03-TU11", "silicon-solar-cells"], ["S11-R10-TU10", "fission-and-fusion"], ["S11-R08-B09", "capacitors"]])
    assert.equal(studyCard(id!)?.id, concept, id);
});

test("Chemistry questions show their own card", () => {
  for (const [id, concept] of [["S12-R06-TU23", "finding-the-parts-of-the-atom"], ["S12-R03-TU03", "where-the-particles-are"], ["S11-R03-B19", "counting-atoms-in-a-formula"], ["S14-R14-TU20", "molarity-and-dilution"], ["S14-R04-B13", "specific-heat"], ["S15-R09-TU11", "triple-point"], ["S11-R16-TU17", "graphene"], ["S15-R10-B05", "combined-gas-law"]])
    assert.equal(studyCard(id!)?.id, concept, id);
});

test("a question with a caution mark that the reviews left out shows no card", () => {
  assert.ok(byId.get("S16-R06-TU17")!.caution);
  assert.equal(studyCard("S16-R06-TU17"), null);
});

test("Biology questions show their own card with its reminder and table", () => {
  const miss = view(bonusAlone(byId.get("S13-R09-B17")!, false)).lastResult!.study! as { id: string; tip?: string };
  assert.deepEqual([miss.id, miss.tip], ["liver", "Heavy alcohol use or a long hepatitis infection can harm the liver for years. Scar tissue then takes the place of healthy cells, and this is cirrhosis."]);
  for (const [id, concept] of [["S13-R12-B23", "rods-and-cones"], ["S12-R17-TU01", "fungi"], ["S13-R16-TU10", "osmosis-and-tonicity"]]) assert.equal(studyCard(id!)?.id, concept, id);
  const tables = concepts.concepts.flatMap((c) => "table" in c && c.table ? [[c, c.table] as const] : []);
  assert.equal(tables.length, 76);
  for (const [c, t] of tables) {
    assert.ok(t.length >= 3 && t.every((r) => r.length === t[0]!.length) && new Set(t[0]).size === t[0]!.length, c.id);
    assert.deepEqual(studyCard([...c.tossups, ...c.bonuses][0]!.id)!.table, t);
  }
});

test("Earth and Space questions show their own card with its reminder and table", () => {
  const miss = view(bonusAlone(byId.get("S14-R14-B11")!, false)).lastResult!.study! as { id: string; tip?: string };
  assert.deepEqual([miss.id, miss.tip], ["earths-inner-heat", "Decay of radioactive atoms heats the inside. The tides raised by the Moon and Sun add only a tiny amount."]);
  for (const [id, concept] of [["S12-R04-TU15", "distances-in-space"], ["S15-R06-TU10", "age-of-ocean-floor"], ["S12-R14-B16", "keplers-laws"], ["S12-R09-TU23", "mass-extinctions"]]) assert.equal(studyCard(id!)?.id, concept, id);
  assert.deepEqual(studyCard("S13-R14-B19")!.table!.at(-1), ["Breccia", "Sharp, angular gravel"]);
});

test("every scored Physics, Energy, Chemistry, Biology, and Earth and Space question without a caution mark has a card", () => {
  const some = questions.filter((q) => q.level === "Middle School" && ["Physics", "Energy", "Chemistry", "Biology and Life Science", "Earth and Space Science"].includes(q.subject) && !q.skipScoring && !q.caution);
  assert.ok(some.length > 2800);
  assert.deepEqual(some.filter((q) => !studyCard(q.id)).map((q) => q.id), []);
});

test("a question added to an older card brings its own reminder, and the older ones on it stay as they were", () => {
  assert.equal((studyCard("S12-R09-TU17") as { tip?: string }).tip, "Spintronics uses the spin of electrons as well as their charge.");
  const added = concepts.concepts.flatMap((c) => [...c.tossups, ...c.bonuses].filter((q) => "showStep" in q).map((q) => [c, q] as const));
  assert.equal(added.length, 103);
  for (const [c, q] of added) {
    assert.ok("tip" in studyCard(q.id)!, q.id);
    if (!("showSteps" in c || "skill" in c)) for (const old of [...c.tossups, ...c.bonuses]) if (!("showStep" in old)) assert.ok(!("tip" in studyCard(old.id)!), old.id);
  }
});

test("each concept has one or two sentences, a lesson of its own list, and at least 1 question unless it is a skill card", () => {
  const lessons = concepts.resources.map((r) => r.id);
  assert.equal(new Set(concepts.resources.map((r) => r.url)).size, lessons.length);
  for (const c of concepts.concepts) {
    assert.match(c.focus, /^(?:(?:[^.!?]|\d\.\d)+\.(?: |$)){1,2}$/, c.id);
    assert.ok(lessons.includes(c.resourceId) && (c.skill || c.tossups.length + c.bonuses.length >= 1), c.id);
  }
  assert.ok(!concepts.resources.some((r) => r.url.includes("noaa.gov")), "that lesson stopped opening");
});

test("a miss of one's own names the concept to study, on the answer screen and in review", () => {
  const both = (s: MatchState) => [view(s).lastResult!.study?.id ?? null, history([s], {}).items[0]!.study?.id ?? null];
  assert.deepEqual(both(solo(missedWave, "wrong")), [waves.id, waves.id]);
  assert.deepEqual(both(solo(missedWave, "silent")), [waves.id, waves.id], "a solo no buzz");
  assert.deepEqual(both(solo(missedWave, "right")), [null, null]);
  assert.deepEqual(both(solo(unmapped, "wrong")), [null, null], "a question with no concept");
  const none = (s: MatchState) => [view(s).lastResult!.noStudy, history([s], {}).items[0]!.noStudy];
  for (const how of ["wrong", "silent"] as const) assert.deepEqual(none(solo(unmapped, how)), [true, true], "and both places say so");
  assert.deepEqual([none(solo(unmapped, "right")), none(solo(missedWave, "wrong"))], [[false, false], [false, false]]);
  const bonus = byId.get("S11-R08-B21")!;
  assert.deepEqual([both(bonusAlone(bonus, false)), both(bonusAlone(bonus, true))], [[waves.id, waves.id], [null, null]]);
});

test("nothing about the concept is sent while the question can still be answered", () => {
  const s = match("custom");
  s.queue = [[missedWave.id, null]];
  const quiet = () => assert.ok(!JSON.stringify(view(s)).includes(waves.id) && !JSON.stringify(history([s], {})).includes(waves.id), s.phase);
  quiet();
  act(s, ...read);
  quiet();
  act(s, buzz("A-C"));
  quiet();
  act(s, answer("__no__")); // the other team may still answer
  assert.notEqual(s.phase, "result");
  quiet();
  act(s, { type: "timeout" });
  assert.equal(view(s).lastResult!.study?.id, waves.id, "now it is over, and the first answer was this player's miss");
});

test("a no buzz with a human teammate, or a miss by the other team, is not this player's to study", () => {
  const team = match("custom");
  team.queue = [[missedWave.id, null]];
  team.seats = [...team.seats, { code: "A-1", team: "A", type: "human", name: "Cy" }];
  act(team, ...read, { type: "timeout" });
  const shown = (s: MatchState) => [view(s).lastResult!, history([s], {}).items[0]!].flatMap((x) => [x.study, x.noStudy]);
  assert.deepEqual(shown(team), [null, false, null, false]);
  const other = match("custom");
  other.queue = [[missedWave.id, null]];
  act(other, ...read, buzz("B-C"), answer("__no__"), buzz("A-C"), answer(missedWave.answer));
  assert.equal(view(other).lastResult!.correct, true);
  assert.deepEqual(shown(other), [null, false, null, false]);
  const bare = match("custom");
  bare.queue = [[unmapped.id, null]];
  bare.seats = team.seats;
  act(bare, ...read, { type: "timeout" });
  assert.deepEqual(shown(bare), [null, false, null, false], "nor does a question without a card say so then");
});

test("room: the shared result names no concept, and each player's own review does", () => {
  const room = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  const m = match("custom"), seats = { host: "A-C", guest: "B-C" };
  m.queue = [[missedWave.id, null]];
  act(m, ...read, buzz("A-C"), answer("__no__"), buzz("B-C"), answer(missedWave.answer));
  assert.equal(view(m).lastResult!.study?.id, waves.id);
  for (const id of ["host", "guest"]) {
    const shared = roomView(room, m, id, 0).match!.lastResult!;
    assert.deepEqual([shared.study, shared.noStudy], [null, false]);
  }
  const own = (id: string) => history([perspective(m, seats, id).state], {}).items[0]!.study?.id ?? null;
  assert.deepEqual([own("host"), own("guest")], [waves.id, null]);
});

test("the count of new questions does not hint at the question being read", () => {
  const miss = solo(missedWave, "wrong"), next = byId.get("S11-R17-TU10")!, live = match("custom");
  live.id = "live";
  live.queue = [[next.id, null]];
  const shown = (now: number, ...more: MatchState[]) => history([miss, live, ...more], { matchId: miss.id }, {}, now).items[0]!.newOnConcept;
  const before = shown(1000);
  assert.equal(before, waves.ids.length - 1);
  act(live, { type: "start_reading" });
  assert.equal(shown(2000), before, "while it is read");
  act(live, { type: "reading_finished" }, buzz("A-C"), answer("__no__"));
  assert.notEqual(live.phase, "result");
  assert.equal(shown(2000), before, "while the other team may answer");
  assert.equal(shown(2000, { ...match("custom"), id: "old", heard: { [next.id]: "1969-01-01T00:00:00.000Z" } }), before - 1, "heard in another session already");
  assert.equal(shown(60 * 60_000), before - 1, "left an hour ago");
  act(live, { type: "timeout" });
  assert.equal(shown(2000), before - 1, "over");
});

test("a similar question is new, on the same concept, and from the sets of the session with the miss", () => {
  const ask = (sets: number[] | undefined, seen: string[], count = 100) => {
    const h = { ...none(), seen: new Set([missedWave.id, ...seen]) }, c: MatchConfig = { ...config, mode: "custom", sets, similarTo: { questionId: missedWave.id, concept: true } };
    const ids = buildQueue(c, h, "x", count).map(([t, b]) => (t ?? b)!);
    assert.equal(ids.length, Math.min(count, newOnConcept(missedWave.id, h.seen, sets).length));
    return ids.sort();
  };
  const others = waves.ids.filter((id) => id !== missedWave.id).sort(), of = (...sets: number[]) => others.filter((id) => sets.includes(byId.get(id)!.set));
  assert.deepEqual(ask(undefined, []), others);
  assert.deepEqual(ask([], []), others);
  assert.deepEqual([ask([11, 16], []), of(11, 16).length], [of(11, 16), 6]);
  assert.deepEqual(ask([15], []), [], "no question on it in this set, and none is borrowed");
  assert.deepEqual(ask(undefined, others.slice(1)), [others[0]]);
  assert.deepEqual(ask(undefined, others), [], "never one heard before");
  for (const seed of ["a", "b", "c", "d"]) {
    const [pair] = buildQueue({ ...config, mode: "custom", similarTo: { questionId: missedWave.id, concept: true } }, none(), seed, 1);
    assert.equal(byId.get(pair![0]!)!.kind, "tossup", "the same kind of question first");
  }
  assert.deepEqual(buildQueue({ ...config, mode: "custom", similarTo: { questionId: unmapped.id, concept: true } }, none(), "x", 1), []);
});

test("the card stays when no new question is left on its concept, and the count follows the session's sets", () => {
  const s = solo(missedWave, "wrong"), row = (all: MatchState[]) => history(all, { matchId: s.id }).items[0]!;
  assert.deepEqual([row([s]).sets, row([s]).newOnConcept], [[], waves.ids.length - 1]);
  s.config.sets = [12, 14];
  const inSets = waves.ids.filter((id) => id !== missedWave.id && [12, 14].includes(byId.get(id)!.set));
  assert.deepEqual([row([s]).sets, row([s]).newOnConcept], [[12, 14], inSets.length]);
  const later = match("custom");
  later.id = "later";
  later.heard = Object.fromEntries(inSets.map((id) => [id, "2027-01-01T00:00:00.000Z"]));
  assert.deepEqual([row([s, later]).newOnConcept, row([s, later]).study!.id], [0, waves.id]);
});

test("a similar question leaves the first try and the review list of the missed one alone", () => {
  const miss = solo(missedWave, "wrong"), next = solo(byId.get("S11-R17-TU10")!, "right");
  next.config.similarTo = { questionId: missedWave.id, concept: true };
  const pick = (all: MatchState[]) => { const { study, newOnConcept: _, ...rest } = history(all, { matchId: miss.id }).items[0]!; return { ...rest, study: study!.id }; };
  assert.deepEqual(pick([miss, next]), pick([miss]));
  assert.deepEqual([count([miss, next], { result: "toreview" }), count([miss, next], { result: "firstmissed" }), count([miss, next], { result: "firstright" })], [1, 1, 1]);
});

test("when the chosen sets have no new question on the concept, one from another set is offered and named", () => {
  const s = solo(missedWave, "wrong"), others = waves.ids.filter((id) => id !== missedWave.id);
  s.config.sets = [14];
  const later = (...ids: string[]) => ({ ...match("custom"), id: "later", heard: Object.fromEntries(ids.map((id) => [id, "2027-01-01T00:00:00.000Z"])) });
  const row = (...heard: string[]) => { const { newOnConcept: here, newInSet, sets } = history([s, later(...heard)], { matchId: s.id }).items[0]!; return { here, newInSet, sets }; };
  const inSet = others.filter((id) => byId.get(id)!.set === 14);
  assert.deepEqual(row(...inSet.slice(1)), { here: 1, newInSet: null, sets: [14] }, "the chosen sets come first");
  // One left at a time: what is named is what is played.
  for (const last of others.filter((id) => !inSet.includes(id))) {
    const heard = others.filter((id) => id !== last), set = byId.get(last)!.set;
    assert.deepEqual(row(...heard), { here: 0, newInSet: set, sets: [14] });
    const queue = buildQueue({ ...config, mode: "custom", sets: [set], similarTo: { questionId: missedWave.id, concept: true } }, { ...none(), seen: new Set([missedWave.id, ...heard]) }, "x", 1);
    assert.deepEqual(queue.flat().filter(Boolean), [last]);
  }
  const named = row(...inSet).newInSet!;
  assert.ok(others.some((id) => byId.get(id)!.set === named && byId.get(id)!.kind === "tossup"), "a toss-up first, like the one missed");
  assert.deepEqual(row(...others), { here: 0, newInSet: null, sets: [14] }, "nothing new in any set");
  s.config.sets = undefined;
  assert.equal(row(...inSet).newInSet, null, "all sets were chosen already");
  assert.equal(setWithNew(unmapped.id, new Set()), null);
  assert.equal(history([solo(missedWave, "right")], {}).items[0]!.newInSet, null, "not after a correct answer");
});

const marked = questions.filter((q) => q.caution && !q.skipScoring), idsOf = (pairs: [string | null, string | null][]) => pairs.flat().filter((x): x is string => !!x);
test("a question with a caution mark is never suggested, and the counts agree", () => {
  assert.ok(marked.length > 70);
  const onCards = marked.filter((q) => mapped.some((c) => c.ids.includes(q.id))).map((q) => q.id).sort();
  assert.deepEqual(onCards, ["S11-R04-B06", "S12-R10-TU07", "S16-R01-B16", "S16-R05-B12"]);
  for (const id of onCards) {
    const others = mapped.find((c) => c.ids.includes(id))!.ids.filter((x) => x !== id);
    for (const from of others) {
      assert.ok(!othersOnConcept(from).some((q) => q.caution) && !newOnConcept(from, new Set()).some((q) => q.id === id), from);
      const all = new Set(othersOnConcept(from).map((q) => q.id));
      assert.equal(setWithNew(from, all, [11]), null, "nor is its set named once it is the only one left");
      assert.deepEqual(buildQueue({ ...config, mode: "custom", similarTo: { questionId: from, concept: true } }, { ...none(), seen: new Set([from, ...all]) }, "x", 1), []);
    }
    assert.ok("tip" in studyCard(id)!, "a player who misses it still gets its card, with a note");
  }
  for (const q of marked) {
    const near = questions.find((x) => x.subject === q.subject && x.topic === q.topic && x.subtopic === q.subtopic && !x.caution && !x.skipScoring) ?? questions.find((x) => x.topic === q.topic && x.subject === q.subject && !x.caution)!;
    for (const heard of [false, true]) {
      const h = { ...none(), seen: new Set(heard ? questions.map((x) => x.id) : []) }, c: MatchConfig = { ...config, mode: "custom", similarTo: { questionId: near.id, heard } };
      const { pool } = candidates(c, h), plan = similarPlan(c, h, 500)!, got = idsOf(buildQueue(c, h, "x", 500));
      assert.ok(!got.some((id) => byId.get(id)!.caution), near.id);
      assert.deepEqual([got.length, plan.onSubtopic + plan.onTopic], [pool.length, pool.length], near.id);
    }
  }
});

test("practice started from My Progress leaves caution questions out, bonuses too, and a player's own choice keeps them", () => {
  for (const topic of new Set(marked.map((q) => q.topic))) {
    const own: MatchConfig = { ...config, mode: "custom", topics: [topic] }, from: MatchConfig = { ...own, suggested: true };
    const ids = (c: MatchConfig) => idsOf(buildQueue(c, none(), "x", 500)), inPool = (c: MatchConfig) => candidates(c, none()).pool;
    assert.ok(!ids(from).some((id) => byId.get(id)!.caution), topic);
    assert.equal(inPool(from).length, inPool(own).filter((q) => !q.caution).length, "the count is of what can be asked");
    assert.equal(buildQueue(from, none(), "x", 500).length, inPool(from).length);
    const tossups = marked.filter((q) => q.topic === topic && q.kind === "tossup").map((q) => q.id);
    assert.ok(tossups.every((id) => ids(own).includes(id)), topic);
  }
  const again = marked[0]!;
  assert.deepEqual(idsOf(buildQueue({ ...config, mode: "review", questionIds: [again.id] }, none(), "x", 1)), [again.id], "one that was missed can be tried again");
});

test("a concept with nothing new says whether it has other questions at all", () => {
  const row = (id: string, ...heard: string[]) => {
    const s = solo(byId.get(id)!, "wrong"), later = { ...match("custom"), id: "later", heard: Object.fromEntries(heard.map((x) => [x, "2027-01-01T00:00:00.000Z"])) };
    const { newOnConcept: here, newInSet, othersOnConcept: others, study } = history([s, later], { matchId: s.id }).items[0]!;
    assert.ok(study);
    return [here, newInSet, others];
  };
  const singles = mapped.filter((c) => c.ids.length === 1);
  assert.equal(singles.length, 87);
  for (const { ids: [id] } of singles) {
    assert.deepEqual(othersOnConcept(id!), [], id);
    assert.deepEqual(buildQueue({ ...config, mode: "custom", similarTo: { questionId: id!, concept: true } }, none(), "x", 1), [], "and nothing wider takes its place");
  }
  assert.deepEqual(row(singles.find((c) => byId.get(c.ids[0]!)!.kind === "tossup")!.ids[0]!), [0, null, 0]);
  const rest = waves.ids.filter((id) => id !== missedWave.id);
  assert.deepEqual(row(missedWave.id), [rest.length, null, rest.length]);
  assert.deepEqual(row(missedWave.id, ...rest), [0, null, rest.length]);
});

test("the match log says that time ran out, and still calls a wrong answer incorrect", () => {
  const play = (early: boolean, given: string | null) => {
    const s = match("custom");
    s.seats = s.seats.filter((x) => x.code === "A-C");
    s.queue = [[tossup.id, null]];
    act(s, { type: "start_reading" });
    if (!early) act(s, { type: "reading_finished" });
    act(s, buzz("A-C"), given === null ? { type: "timeout" } : answer(given));
    return [s.lastResult!.message, s.log.at(-1)!.text];
  };
  assert.deepEqual(play(true, null), ["Early buzz. Incorrect.", "Early buzz. Time ran out."]);
  assert.deepEqual(play(false, null), ["Incorrect.", "Time ran out."]);
  assert.deepEqual(play(true, wrong), ["Early buzz. Incorrect.", "Early buzz. Incorrect."]);
});

test("the tides card tells the Sun's pull from the Moon's tidal effect, and three circles give the epicenter", () => {
  const card = studyCard("S14-R03-B16") as unknown as { focus: string; tip: string };
  assert.match(card.focus, /Sun pulls on Earth more strongly, but the Moon raises bigger tides/);
  assert.doesNotMatch(JSON.stringify(card), /Moon's pull is stronger|Sun's smaller pull/);
  for (const id of ["S13-R12-TU02", "S14-R07-TU13", "S11-R12-TU19"]) assert.match((studyCard(id) as unknown as { tip: string }).tip, /epicenter.*focus/, id);
});

test("only a bonus with no toss-up before it is counted as a bonus of its own", () => {
  const s = match();
  assert.equal(view(s).bonusAlone, false);
  act(s, ...read, buzz("A-C"), answer(letter), { type: "next" });
  assert.deepEqual([view(s).question!.kind, view(s).bonusAlone], ["bonus", false], "a bonus after its toss-up");
  assert.equal(view(bonusAlone(byId.get("S11-R08-B21")!, false)).bonusAlone, true);
});

test("small raised or lowered digits are never read as ordinary digits", () => {
  gives([
    ["S11-R01-TU07", "167", "correct"], ["S11-R01-TU07", "16⁷", "incorrect"], ["S11-R01-TU07", "16^7", "incorrect"], ["S11-R01-TU07", "16₇", "incorrect"], ["S11-R01-TU07", "1⁶7", "incorrect"], ["S11-R13-B15", "Cl-, Na+, Mg²⁺", "correct"],
    ["S11-R01-B11", "15", "correct"], ["S11-R01-B11", "1⁵", "incorrect"], ["S11-R01-B11", "15°", "correct"], ["S11-R01-B11", "15!", "review"], ["S13-R01-B10", "Octahedron!", "correct"], ["S11-R12-TU22", "seven!", "correct"], ["S11-R05-TU14", "Carbon-¹³", "correct"], ["S14-R06-B06", "Uranium-²³⁸", "correct"], ["S11-R01-B03", "1, 3, 4!", "correct"],
    ["S12-R08-B14", "CO₂", "correct"], ["S12-R08-B14", "CO2", "correct"], ["S12-R08-B14", "CO²", "incorrect"], ["S12-R08-B14", "CO^2", "incorrect"], ["S12-R08-B14", "carbon dioxide", "correct"],
    ["S11-R01-B08", "1.5 m/s²", "correct"], ["S11-R01-B08", "1.5 m/s^2", "correct"], ["S16-R06-B17", "1s²2s²2p¹", "correct"], ["S16-R06-B17", "1s^2 2s^2 2p^1", "correct"], ["S16-R06-B17", "1s²2s²2p²", "incorrect"],
  ]);
  const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹", LOWERED = "₀₁₂₃₄₅₆₇₈₉";
  let numbers = 0;
  for (const q of questions.filter((q) => !q.skipScoring)) {
    const key = acceptedAnswers(q.validatedAnswer ?? q.answer);
    for (const k of key.raw) {
      assert.equal(evaluate(q, k), "correct", `${q.id}: ${k}`);
      if (!/^\d*\d{2}$/.test(k)) continue;
      numbers++;
      for (const signs of [RAISED, LOWERED]) for (const spoken of [false, true])
        assert.notEqual(evaluate(q, k.replace(/\d$/, (d) => signs[Number(d)]!), spoken), "correct", `${q.id}: ${k}`);
    }
  }
  assert.ok(numbers >= 436, String(numbers));
});

test("the one multiple-choice question without choices is played as short answer", () => {
  const q = byId.get("S12-R06-B12")!;
  assert.equal(q.format, "short");
  assert.ok(questions.every((x) => x.format === "short" || /^W\)/m.test(x.speech)));
  gives([[q.id, "30", "correct"], [q.id, "thirty", "correct"], [q.id, "30 campers", "review"]]);
  const s = match("custom");
  Object.assign(s, { seats: s.seats.filter((x) => x.team === "A"), queue: [[null, q.id]], current: "bonus", bonusTeam: "A", phase: "bonus" });
  assert.equal(view(s).question!.format, "short");
});

test("the reason why another answer may also be right is shown for that answer only", () => {
  const reason = (id: string, given: string) => otherAnswer(byId.get(id)!, given) !== null;
  for (const [id, given, verdict, shown] of [
    ["S12-R12-TU03", "Z", "review", true], ["S12-R12-TU03", "Force", "review", true], ["S12-R12-TU03", "Drag force", "review", true], ["S12-R12-TU03", "Z) drag force", "review", true],
    ["S12-R12-TU03", "Z) net force", "incorrect", false], ["S12-R12-TU03", "Z) Forces", "review", true], ["S12-R12-TU03", "W) Forces", "incorrect", false], ["S13-R17-TU20", "Y) Jawed with soft bodies", "incorrect", false], ["S11-R01-TU14", "X) Hyroelectric", "review", true], ["S11-R01-TU14", "Y) Hyroelectric", "incorrect", false], ["S11-R02-TU11", "X) 10", "review", true], ["S11-R02-TU11", "X) 11", "incorrect", false], ["S12-R12-TU03", "Z) banana", "incorrect", false], ["S12-R12-TU03", "Z) Velocity", "incorrect", false], ["S12-R12-TU03", "X", "correct", false],
    ["S11-R01-TU14", "X) Hydroelectric", "review", true], ["S11-R01-TU14", "X) hydropower", "review", true], ["S11-R01-TU14", "X", "review", true], ["S11-R01-TU14", "X) gas", "incorrect", false],
    // a minus sign is part of the number
    ["S13-R03-B13", "1800", "correct", false], ["S13-R03-B13", "1500", "review", true], ["S13-R03-B13", "1.5 kg", "review", true], ["S13-R03-B13", "1,500 grams", "review", true],
    ["S13-R03-B13", "-1500", "incorrect", false], ["S13-R03-B13", "−1500", "incorrect", false], ["S13-R03-B13", "negative 1500", "incorrect", false], ["S13-R03-B13", "-1.5 kg", "incorrect", false], ["S13-R03-B13", "15.00", "incorrect", false],
    ["S13-R04-B13", "-90.8", "incorrect", false], ["S14-R09-B06", "cosmic-rays", "review", true],
  ] as const) {
    assert.equal(evaluate(byId.get(id)!, given), verdict, `${id}: ${given}`);
    assert.equal(reason(id, given), shown, `${id}: ${given}`);
  }
  for (const [id, others] of Object.entries(OTHER_ANSWERS)) for (const { answer, also = [] } of others) {
    const letter = /^[WXYZ]\)/.exec(answer)?.[0];
    if (letter) for (const words of ["banana", "none of these"]) assert.equal(reason(id, `${letter} ${words}`), false, id);
    for (const given of [answer.replace(/ \(accept:.*/, ""), ...also]) if (/^\d/.test(given)) assert.equal(reason(id, `-${given}`), false, `${id}: -${given}`);
  }
});

test("an answer the official key says not to accept is wrong", () => {
  gives([
    ["S12-R03-TU09", "Type I supernova", "incorrect"], ["S12-R03-TU09", "Type 1 supernova", "incorrect"], ["S12-R03-TU09", "Type II supernova", "correct"], ["S12-R03-TU09", "supernova", "correct"],
    ["S12-R02-TU14", "Telophase", "incorrect"], ["S12-R02-TU14", "mitosis", "correct"], ["S12-R07-B18", "Chlorine", "incorrect"], ["S12-R07-B18", "chlorine and sodium", "review"],
    ["S11-R07-B23", "The sediment.", "incorrect"], ["S11-R07-B23", "glacial flour", "correct"], ["S12-R11-B01", "Fe³⁺", "correct"], ["S14-R16-TU09", "NADP⁺", "incorrect"],
  ]);
  let keys = 0, answers = 0;
  for (const q of questions.filter((q) => !q.skipScoring)) {
    const key = acceptedAnswers(q.validatedAnswer ?? q.answer);
    if (/do not accept/i.test(q.answer)) { keys++; assert.ok(key.banned.length, q.id); }
    for (const banned of key.banned) {
      answers++;
      assert.equal(evaluate(q, banned), "incorrect", `${q.id}: ${banned}`);
      assert.notEqual(evaluate(q, banned, true), "correct", `${q.id} spoken: ${banned}`);
    }
  }
  assert.deepEqual([keys, answers], [65, 75]);
  // a microphone can hear "fluoride" for "fluorine"
  assert.equal(evaluate(byId.get("S14-R04-B04")!, "fluoride", true), "review");
});

test("the words of a corrected answer count, and a wrong number of items does not", () => {
  gives([
    ["S16-R02-B17", "X", "correct"], ["S16-R02-B17", "Carbon dioxide", "correct"], ["S16-R02-B17", "X) Carbon dioxide", "correct"], ["S16-R02-B17", "W) Carbon dioxide", "review"], ["S16-R02-B17", "W", "incorrect"], ["S16-R02-B17", "Carbon monoxide", "incorrect"],
    ["S11-R03-TU22", "All", "correct"], ["S11-R03-TU22", "All three", "correct"], ["S11-R03-TU22", "All of the above", "correct"], ["S11-R03-TU22", "all of them", "correct"], ["S11-R03-TU22", "all three planets", "correct"], ["S11-R03-TU22", "all of the above ones", "correct"],
  ]);
  for (const q of questions.filter((q) => !q.skipScoring && q.format === "short" && /1\).*2\)/s.test(q.speech) && !orderMatters(q.speech)))
    for (const given of ["all one", "All one planet", "all of the one", "all two of the four", "all 1", "all six"]) assert.notEqual(evaluate(q, given), "correct", `${q.id}: ${given}`);
  // every corrected question: its new words are right, and the letter printed by mistake is never right
  for (const q of questions.filter((q) => q.validatedAnswer && !q.skipScoring)) {
    const now = acceptedAnswers(q.validatedAnswer!), before = acceptedAnswers(q.answer);
    assert.equal(evaluate(q, now.raw[0]!), "correct", q.id);
    if (before.letter && before.letter !== now.letter) assert.notEqual(evaluate(q, before.letter), "correct", q.id);
  }
});

test("the ruling screen gives the words of the chosen letter, and nobody else sees them", () => {
  const start = (id: string, presentation: MatchConfig["presentation"] = "voice") => {
    const s = match("custom");
    Object.assign(s, { seats: s.seats.filter((x) => x.code === "A-C"), queue: [[id, null]] });
    s.config.answerMethod = "typed"; s.config.presentation = presentation;
    return s;
  };
  const s = start("S11-R01-TU14"), scores = { ...s.scores };
  // reading and answering: nothing about the question
  for (const a of [...read, buzz("A-C")]) { act(s, a); assert.deepEqual([view(s).question!.id, view(s).question!.speechText, view(s).question!.imageUrl, view(s).pendingAnswer], [null, null, null, null]); }
  act(s, answer("x"));
  assert.equal(s.phase, "judging");
  assert.equal(view(s).pendingAnswer, "X) Hydroelectric");
  assert.doesNotMatch(JSON.stringify(view(s)), /Biomass|smallest annual/); // not the other choices, not the question
  assert.equal(s.pending!.answer, "x"); // kept as given
  // practicing alone, the question can be asked for now, and the answer is locked
  assert.equal(view(s).question!.id, "S11-R01-TU14");
  assert.deepEqual([view(s).question!.speechText, view(s).question!.imageUrl], [null, null]);
  assert.throws(() => act(s, answer("W")));
  assert.throws(() => act(s, buzz("A-C")));
  assert.deepEqual([s.pending!.answer, s.scores, s.events.length, view(s).lastResult], ["x", scores, 0, null]); // nothing counts yet
  act(s, { type: "judge", correct: true });
  assert.deepEqual([s.phase, s.events.length, s.events[0]!.correct, view(s).lastResult!.answerGiven], ["result", 1, true, "x"]);

  // another person at the same screen could still answer, so the question stays hidden
  const two = start("S11-R01-TU14");
  two.seats.push({ code: "B-C", team: "B", type: "human", name: "Other" });
  for (const a of [...read, buzz("A-C"), answer("X")]) act(two, a);
  assert.deepEqual([two.phase, view(two).question!.id], ["judging", null]);

  // in a room only the judge gets the words, and nobody the question
  const room = createRoom("ABCDEF", person("host"), undefined, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  const seen = (who: string) => roomView(room, s2, who, 0);
  const s2 = start("S11-R01-TU14");
  for (const a of [...read, buzz("A-C"), answer("X")]) act(s2, a);
  assert.equal(seen("host").match!.pendingAnswer, "X) Hydroelectric");
  assert.equal(seen("host").match!.question!.id, null);
  for (const who of ["guest", "stranger"]) {
    assert.deepEqual([seen(who).match!.pendingAnswer, seen(who).match!.officialAnswer, seen(who).match!.judgeNote, seen(who).match!.question!.id], [null, null, null, null]);
    assert.doesNotMatch(JSON.stringify(seen(who)), /Hydroelectric|S11-R01-TU14/);
  }

  const mc = byId.get("S11-R01-TU14")!;
  for (const [given, shown] of [["X", "X) Hydroelectric"], ["(x)", "X) Hydroelectric"], ["x.", "X) Hydroelectric"], ["X) hydro", "X) hydro"], ["W or X", "W or X"], ["hydro", "hydro"], ["", ""]] as const) assert.equal(withChoice(mc, given), shown);
  assert.equal(withChoice(byId.get("S13-R03-B13")!, "x"), "x");
  for (const q of questions.filter((q) => q.format === "mc")) for (const letter of "WXYZ") assert.match(withChoice(q, letter), new RegExp(`^${letter}\\) [^\\n[\\]]+$`), q.id);
});

test("no lesson is on a site that hides its pages behind a browser check", () => {
  for (const r of concepts.resources) assert.doesNotMatch(r.url, /\banl\.gov\b/, r.id);
  const card = concepts.concepts.find((c) => c.id === "lithium-ion-materials")!;
  const lesson = concepts.resources.find((r) => r.id === card.resourceId)!;
  assert.match(lesson.url, /^https:\/\/www\.cei\.washington\.edu\//);
  for (const word of ["graphite", "anode", "cobalt", "cathode", "rare"]) assert.ok(card.focus.includes(word), word);
  assert.doesNotMatch(JSON.stringify(card), /expensive|cost/); // the lesson does not say so
  assert.deepEqual([...card.tossups, ...card.bonuses].map((x) => x.id), ["S12-R10-TU07", "S15-R08-TU14", "S15-R06-B06"]);
});

test("raised and lowered signs in formulas and ions are never mixed up, and keyboard spellings still count", () => {
  const check = (id: string, verdict: string, given: string[]) => { for (const text of given) assert.equal(evaluate(byId.get(id)!, text), verdict, `${id}: ${text}`); };
  check("S15-R08-TU15", "correct", ["PO₄³⁻", "PO4^3-", "PO₄^3-", "PO₄3-", "PO4³⁻", "PO43-", "po43-", "phosphate"]);
  check("S12-R11-B01", "correct", ["Fe³⁺", "Fe^3+", "Fe3+", "fe3+", "ferric iron"]);
  check("S12-R16-TU05", "correct", ["H₃O⁺ and OH⁻", "H3O+ and OH-", "OH- and H3O+"]);
  check("S16-R09-TU13", "correct", ["HCO₃⁻", "HCO3-", "HCO3^-", "hco3-"]);
  check("S16-R06-B17", "correct", ["1s²2s²2p¹", "1s^2 2s^2 2p^1", "1s22s22p1"]);
  check("S14-R08-B07", "correct", ["C₆H₁₂O₆", "C6H12O6", "c6h12o6"]);
  const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻", DOWN = "₀₁₂₃₄₅₆₇₈₉₊₋";
  const other = (c: string) => (UP.includes(c) ? DOWN[UP.indexOf(c)]! : UP[DOWN.indexOf(c)]!);
  // every key: any of its signs swapped, alone or together, typed or spoken, in capitals or not
  let tried = 0;
  for (const q of questions.filter((q) => q.subject !== "Mathematics" && !q.skipScoring)) for (const key of acceptedAnswers(q.validatedAnswer ?? q.answer).raw.filter((k) => !/differs/.test(k))) {
    const chars = [...key], at = chars.flatMap((c, i) => ((UP + DOWN).includes(c) ? [i] : [])).slice(0, 7);
    for (let bits = 1; bits < 1 << at.length; bits++) {
      const swapped = chars.map((c, i) => (at.includes(i) && (bits >> at.indexOf(i)) & 1 ? other(c) : c)).join("");
      for (const text of [swapped, swapped.toLowerCase()]) for (const spoken of [false, true]) { tried++; assert.notEqual(evaluate(q, text, spoken), "correct", `${q.id}: ${text}`); }
    }
  }
  assert.ok(tried > 800);
});

test("the judge gets the reason for every natural way to say one half, and for the true formula of phosphate", () => {
  const triangle = byId.get("S11-R13-TU14")!;
  for (const given of ["1/2", "½", "1⁄2", "0.5", ".5", "2/4", "one half", "one-half", "half", "half a square unit", "half of a square unit", "a half square unit", "1/2 square units", "½ square units", "half a unit squared"]) for (const spoken of [false, true]) {
    assert.equal(evaluate(triangle, given, spoken), "review", given);
    assert.match(otherAnswer(triangle, given)?.reason ?? "", /corner of this rectangle/, given);
  }
  for (const given of ["2", "two"]) assert.equal(evaluate(triangle, given), "correct", given);
  for (const id of ["S14-R13-B23", "S14-R16-TU12"]) {
    for (const given of ["PO₄³⁻", "PO4^3-", "PO43-", "PO4 3-"]) { assert.equal(evaluate(byId.get(id)!, given), "review", `${id} ${given}`); assert.match(otherAnswer(byId.get(id)!, given)?.reason ?? "", /phosphate ion/, given); }
    for (const given of ["PO₄₃⁻", "PO₃⁴⁻", "SO₄²⁻"]) { assert.notEqual(evaluate(byId.get(id)!, given), "correct", given); assert.equal(otherAnswer(byId.get(id)!, given), null, given); }
  }
  assert.equal(evaluate(byId.get("S15-R04-TU10")!, "C-¹³"), "correct");
  assert.notEqual(evaluate(byId.get("S15-R04-TU10")!, "C-¹²"), "correct");
  assert.equal(evaluate(byId.get("S11-R07-TU11")!, "Z) Southest"), "incorrect"); // as near to Southeast
  assert.equal(evaluate(byId.get("S13-R17-TU20")!, "Y) Jawed with soft bodie"), "incorrect");
});

test("a minus sign counts wherever it is written, so the opposite of a reviewed answer is wrong", () => {
  for (const [id, amounts] of [["S13-R03-B13", ["1500", "1,500", "1500 g"]], ["S13-R04-B13", ["90.8", "90.8 L"]], ["S11-R13-TU14", ["0.5", ".5", "1/2", "½", "1⁄2", "1/2 square units"]]] as const) for (const x of amounts) {
    const q = byId.get(id)!, number = x.split(" ")[0]!, unit = x.slice(number.length);
    for (const given of [x, `(${x})`, `(${number})${unit}`]) { assert.equal(evaluate(q, given), "review", given); if (given === x) assert.ok(otherAnswer(q, given), given); }
    for (const minus of ["-", "−", "–", "－", "minus ", "negative "]) for (const given of [`${minus}${x}`, `(${minus}${x})`, `(${minus}${number})${unit}`, `${minus}(${number})${unit}`, `[${minus}${x}]`, `( ${minus} ${x} )`]) {
      assert.equal(evaluate(q, given), "incorrect", `${id}: ${given}`);
      assert.equal(otherAnswer(q, given), null, `${id}: ${given}`);
      assert.notEqual(evaluate(q, given, true), "correct", given);
    }
  }
  assert.deepEqual(["(-1/2)", "−(1500) g", "- 5", "3 - 5", "-3, 5", "(-1, 2)", "1500", "-x", "-(-5)"].map(negativeAmount), ["1/2", "1500 g", "5", null, null, null, null, null, null]);
  // where the key itself is negative, every such spelling is right
  const negative = questions.filter((q) => q.format !== "mc" && !q.skipScoring && /^[-−–]\d+(\.\d+)?$/.test(q.validatedAnswer ?? q.answer));
  assert.ok(negative.length > 10);
  for (const q of negative) { const n = (q.validatedAnswer ?? q.answer).slice(1); for (const given of [`-${n}`, `−${n}`, `(-${n})`, `minus ${n}`, `negative ${n}`]) assert.equal(evaluate(q, given), "correct", `${q.id}: ${given}`); assert.notEqual(evaluate(q, n), "correct", q.id); }
});

test("other names of phosphate count or go to a judge on their own question only, and π is not Pᵢ", () => {
  const q = byId.get("S14-R13-B23")!;
  for (const given of ["Inorganic phosphate", "phosphate ion", "the phosphate ion", "Phosphate", "PO4"]) for (const spoken of [false, true]) assert.equal(evaluate(q, given, spoken), "correct", given);
  for (const given of ["Pi", "pi", "Pᵢ", "P_i", "HPO₄²⁻", "HPO4^2-", "HPO42-", "HPO4 2-", "H₂PO₄⁻", "H2PO4-", "H2PO4^-", "PO₄³⁻"]) { assert.equal(evaluate(q, given), "review", given); assert.ok(otherAnswer(q, given), given); }
  for (const given of ["π", "3.14", "pie", "HPO₄₂⁻", "phosphorus", "ADP"]) { assert.notEqual(evaluate(q, given), "correct", given); assert.equal(otherAnswer(q, given), null, given); }
  assert.equal(evaluate(q, "π"), "incorrect");
  for (const id of ["S14-R16-TU12", "S15-R08-TU15"]) for (const given of ["Pi", "Pᵢ"]) assert.equal(otherAnswer(byId.get(id)!, given), null);
  const circles = questions.filter((q) => q.subject === "Mathematics" && /π/.test(q.answer));
  assert.ok(circles.length > 5);
  for (const c of circles) { assert.notEqual(evaluate(c, "Pᵢ"), "correct", c.id); assert.notEqual(evaluate(c, "inorganic phosphate"), "correct", c.id); }
});

test("a number that begins with a lowered digit goes to a judge", () => {
  const low = (s: string) => s.replace(/\d/g, (d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)]!);
  const whole = questions.filter((q) => q.format !== "mc" && !q.skipScoring && /^\d{2,}$/.test(q.answer) && !q.validatedAnswer);
  assert.ok(whole.length > 300);
  for (const q of whole) { assert.equal(evaluate(q, q.answer), "correct", q.id); for (const given of [low(q.answer), low(q.answer[0]!) + q.answer.slice(1)]) assert.equal(evaluate(q, given), "review", `${q.id}: ${given}`); }
  for (const [id, given] of [["S12-R08-B14", "CO₂"], ["S14-R10-B04", "Al(OH)₃"], ["S16-R06-TU17", "(NH₄)₂SO₄"], ["S13-R16-B02", "Y"]] as const) assert.equal(evaluate(byId.get(id)!, given), "correct", given);
  assert.equal(evaluate(byId.get("S16-R01-B01")!, "RNA polymerase 2"), "incorrect"); // the key: do not accept RNA polymerase II
});

/** A room up to the moment when team B's answer needs a ruling. "early": B buzzed during the reading. */
async function awaitingRuling({ seats = {} as Record<string, string>, settings = {} as Partial<RoomState["settings"]>, early = false } = {}) {
  const room = createRoom("ABCDEF", person("host"), settings, "m-host");
  joinRoom(room, person("guest"), "m-guest");
  for (const [id, seat] of Object.entries(seats)) {
    joinRoom(room, person(id), `m-${id}`);
    await applyAction(room, null, { playerId: id, type: "seat", seat }, 0, io);
  }
  for (const id of ["guest", ...Object.keys(seats)]) await applyAction(room, null, { playerId: id, type: "ready", ready: true }, 0, io);
  const m = (await applyAction(room, null, { playerId: "host", type: "start" }, 0, io))!;
  m.queue = [["S11-R01-TU14", null], ...m.queue.slice(1)];
  m.bots = {};
  const at = { now: 0 };
  const until = (done: () => boolean) => { for (let i = 0; !done(); i++) { assert.ok(i < 3000); advance(room, m, (at.now += 100), io.clipMs, rng("t")); } };
  const act = (playerId: string, type: string, more: { answer?: string; correct?: boolean; seat?: string } = {}) => applyAction(room, m, { playerId, type, ...more }, at.now, io);
  until(() => room.flow!.step === (early ? "reading" : "window"));
  if (early) at.now = room.flow!.clip!.startAt + 400;
  await act("guest", "buzz");
  await act("guest", "answer", { answer: "X" });
  assert.equal(m.phase, "judging");
  const shown = (id: string) => roomView(room, m, id, at.now);
  return { room, m, at, act, until, shown };
}

test("a host who ruled on the other team's answer cannot buzz again on that question, but a teammate can", async () => {
  const { room, m, at, act, until, shown } = await awaitingRuling({ seats: { mate: "A-1" } });
  assert.ok(roomView(room, m, "host", at.now).match!.officialAnswer);
  await act("host", "judge", { correct: false });
  assert.deepEqual([m.phase, roomView(room, m, "mate", at.now).match!.eligibleTeams], ["tossup", ["A"]]);
  for (const id of ["host", "mate", "guest"]) assert.deepEqual(shown(id).reviewer, { seat: "A-C", nobodyLeft: false });
  await assert.rejects(applyAction(room, m, { playerId: "host", type: "blurt", seat: "A-C" }, at.now, io), /reviewed the answer/);
  await assert.rejects(act("host", "buzz"), /reviewed the answer/);

  // it is kept with the match, so a reload, a reconnection or a server restart changes nothing
  const saved: [RoomState, MatchState] = JSON.parse(JSON.stringify([room, m]));
  joinRoom(saved[0], person("host"), "again");
  assert.equal(roomView(saved[0], saved[1], "host", at.now).reviewer!.seat, "A-C");
  await assert.rejects(applyAction(saved[0], saved[1], { playerId: "host", type: "buzz" }, at.now, io), /reviewed the answer/);

  await act("mate", "buzz");
  assert.equal(m.recognized, "A-1");
  // neither the first answer nor its ruling is shown while a second one is still to come
  for (const id of ["mate", "guest"]) assert.doesNotMatch(JSON.stringify(shown(id)), /Hydroelectric|Solar/);
  assert.deepEqual(shown("mate").rulings, []);
  await act("mate", "answer", { answer: "Z" });
  assert.equal(m.phase, "result");
  for (const id of ["host", "mate", "guest"]) {
    assert.deepEqual(shown(id).rulings, [
      { seat: "B-C", answer: "X) Hydroelectric", correct: false, blurt: false }, { seat: "A-1", answer: withChoice(byId.get("S11-R01-TU14")!, "Z"), correct: false, blurt: false }]);
    assert.deepEqual([shown(id).reviewer!.nobodyLeft, !!shown(id).match!.lastResult!.correctAnswer], [false, true]); // both teams had their turn
  }

  // the next question is open to everyone again
  await act("host", "next");
  assert.deepEqual([shown("host").reviewer, shown("host").rulings], [null, []]);
  until(() => room.flow!.step === "window");
  await act("host", "buzz");
  assert.equal(m.recognized, "A-C");
});

test("a host who has seen the answer stays blocked while the question is read again", async () => {
  const { room, m, at, act, until } = await awaitingRuling({ seats: { mate: "A-1" }, early: true });
  await act("host", "judge", { correct: false });
  assert.deepEqual([m.restartReading, m.scores], [true, { A: 4, B: 0 }]);
  until(() => room.flow!.step === "reading");
  at.now = room.flow!.clip!.startAt + 400;
  await assert.rejects(act("host", "buzz"), /reviewed the answer/);
  await act("mate", "buzz");
  assert.equal(m.recognized, "A-1");
});

test("with two players, a wrong ruling by the host ends the question with the usual scoring", async () => {
  for (const early of [false, true]) {
    const { room, m, at, act } = await awaitingRuling({ early });
    await act("host", "judge", { correct: false });
    assert.deepEqual([m.phase, m.scores], ["result", { A: early ? 4 : 0, B: 0 }]);
    for (const id of ["host", "guest"]) {
      const v = roomView(room, m, id, at.now);
      assert.ok(v.match!.lastResult!.correctAnswer);
      assert.deepEqual([v.reviewer, v.rulings], [{ seat: "A-C", nobodyLeft: true }, [{ seat: "B-C", answer: "X) Hydroelectric", correct: false, blurt: false }]]);
    }
    assert.deepEqual(m.events.map((e) => [e.seat, e.correct, e.penaltyTo, e.points]), [["B-C", false, early ? "A" : null, 0]]);
    await assert.rejects(act("host", "buzz"), RuleError);
    await act("host", "end");
    assert.equal(roomView(room, m, "host", at.now).reviewer, null);
  }
  const right = await awaitingRuling();
  await right.act("host", "judge", { correct: true });
  assert.deepEqual([right.m.phase, right.m.scores], ["result", { A: 0, B: 4 }]);
});

test("a computer teammate may still answer after the host has seen the answer", async () => {
  const { m, act, until } = await awaitingRuling({ settings: { fillBots: true } });
  m.bots = { "A-1": { knows: true, willBuzz: true, atFraction: null, afterReadMs: 500 } };
  await act("host", "judge", { correct: false });
  assert.equal(m.phase, "tossup");
  until(() => m.phase === "result");
  assert.deepEqual([m.scores.A, m.events.at(-1)!.seat], [4, "A-1"]);
});

test("a ruling blocks nobody when the host moderates, or rules on their own team", async () => {
  const room = createRoom("ABCDEF", person("host"), { moderator: "human" }, "m-host");
  for (const id of ["ann", "ben"]) {
    joinRoom(room, person(id), id);
    await applyAction(room, null, { playerId: id, type: "ready", ready: true }, 0, io);
  }
  const m = (await applyAction(room, null, { playerId: "host", type: "start" }, 0, io))!;
  m.queue = [["S11-R01-TU14", null], ...m.queue.slice(1)];
  let now = 0;
  while (room.flow!.step !== "window") advance(room, m, (now += 100), io.clipMs, rng("t"));
  await applyAction(room, m, { playerId: "ben", type: "buzz" }, now, io);
  await applyAction(room, m, { playerId: "ben", type: "answer", answer: "X" }, now, io);
  await applyAction(room, m, { playerId: "host", type: "judge", correct: false }, now, io);
  assert.deepEqual([m.phase, roomView(room, m, "ann", now).reviewer, "sawAnswer" in m.events[0]!], ["tossup", null, false]);
  await applyAction(room, m, { playerId: "ann", type: "buzz" }, now, io);
  assert.equal(m.recognized, "A-C");

  // a teammate's answer locks the team out as before, and the other team plays on
  const own = await awaitingRuling({ seats: { mate: "B-1" } });
  own.m.recognized = "A-C";
  await own.act("host", "judge", { correct: false });
  assert.deepEqual([own.m.phase, own.m.locked, own.shown("host").reviewer], ["tossup", ["A"], null]);
});

test("having to review an answer is no missed chance in the host's statistics, and the question still counts as seen", async () => {
  const mine = (r: { room: RoomState; m: MatchState }, id: string) => perspective(r.m, r.room.participants, id);
  const q = byId.get("S11-R01-TU14")!;
  // two players: the question ends with the ruling
  const two = await awaitingRuling();
  // only computer teammates remain, and none of them buzzes
  const bots = await awaitingRuling({ settings: { fillBots: true } });
  // a teammate remains and stays silent
  const mates = await awaitingRuling({ seats: { mate: "A-1" } });
  for (const r of [two, bots, mates]) {
    await r.act("host", "judge", { correct: false });
    if (r.m.phase !== "result") r.until(() => r.m.phase === "result");
    r.m.bots = {};
    const { state, record } = mine(r, "host");
    const s = stats([state]);
    assert.deepEqual(attempts([state]).map((a) => [a.result, a.own]), [["other", false]]);
    assert.deepEqual([s.attempts, s.noBuzz, s.missedCount, s.firstChances.tried, s.topics, s.weakSubtopics], [0, 0, 0, 0, [], []]);
    assert.deepEqual([studyAfter(state).study, numbersOf(attempts([state])).weak], [null, []]);
    assert.ok(numbersOf(attempts([state])).last[q.topic]); // met, so not a topic left alone for long
    assert.ok(seenIn([state]).has(q.id));
    assert.ok(!unlocks([record]).includes("Quick on the Buzzer"));
    // the next chance at it is the first one, but an early buzz then proves nothing: it was heard before
    const later = solo(q, "right");
    later.createdAt = new Date(Date.parse(state.createdAt) + 9e6).toISOString();
    for (const e of later.events) e.at = new Date(Date.parse(e.at) + 9e12).toISOString();
    assert.deepEqual(attempts([state, later]).map((a) => [a.first, a.heardBefore]), [[false, false], [true, true]]);
  }
  // the player who answered wrong has their miss as before
  assert.deepEqual(attempts([mine(two, "guest").state]).map((a) => a.result), ["missed"]);
  assert.equal(mine(two, "guest").state.events[0]!.sawAnswer, "B-C");
  // the teammate could have buzzed, so for the team it stays a question nobody buzzed on
  assert.deepEqual(attempts([mine(mates, "mate").state]).map((a) => a.result), ["nobuzz"]);
  const shared = (r: typeof mates) => ({ state: r.m, participants: r.room.participants! });
  assert.deepEqual(teamNoBuzz([shared(mates)], ["host", "mate"]).map((t) => t.noBuzz), [1]);
  for (const r of [two, bots]) assert.deepEqual(teamNoBuzz([shared(r)], ["host", "guest"]), []);
});

test("a match saved before rulings kept their reviewer plays on and counts as it did", async () => {
  const r = await awaitingRuling({ seats: { mate: "A-1" } });
  await r.act("host", "judge", { correct: false });
  for (const e of r.m.events) delete e.sawAnswer;
  assert.equal(r.shown("host").reviewer, null);
  r.until(() => r.m.phase === "result");
  assert.deepEqual(attempts([perspective(r.m, r.room.participants, "host").state]).map((a) => a.result), ["nobuzz"]);
});

test("skipping the question, or ending the match, ends the block as well", async () => {
  const r = await awaitingRuling({ seats: { mate: "A-1" } });
  await r.act("host", "judge", { correct: false });
  await r.act("host", "skip_question");
  assert.deepEqual([r.shown("host").reviewer, r.shown("host").rulings], [null, []]);
  r.until(() => r.room.flow!.step === "window");
  await r.act("host", "buzz");
  assert.equal(r.m.recognized, "A-C");
  await r.act("host", "end");
  assert.deepEqual([r.shown("host").reviewer, r.shown("host").rulings], [null, []]);
});

const BALANCED = [3, 4, 5, 7, 8, 9];
const bySkill = (skills: number[], more: Partial<MatchConfig> = {}): MatchConfig => ({ ...config, mode: "custom", skills, ...more });
const queued = (c: MatchConfig, past = none(), n = 10, seed = "x") => buildQueue(c, past, seed, n).map(([t, b]) => { assert.ok(!t !== !b, "one question at a time"); return byId.get((t ?? b)!)!; });
const withSkill = (id: number) => questions.filter((q) => mainSkill(q) === id);

test("239 questions carry skills, each once under a main skill, and keep their subject and printed category", () => {
  const ids = Object.keys(skillTags.questions), known = SKILLS.map((s) => s.id);
  assert.equal(ids.length, 239);
  assert.deepEqual(known.map((id) => withSkill(id).length), [4, 0, 76, 9, 61, 1, 15, 8, 21, 44]);
  assert.equal(questions.filter((q) => q.skills).length, 239, "every tag is on a question in the bank");
  for (const q of questions.filter((x) => x.skills)) {
    assert.ok(!q.skipScoring && q.skills!.every((id) => known.includes(id)) && new Set(q.skills).size === q.skills!.length, q.id);
    assert.ok(SUBJECTS.includes(q.subject) && q.printedCategory, q.id);
  }
  assert.equal(SUBJECTS.length, 6);
});
test("skill practice holds only questions with that main skill, toss-ups and bonuses by themselves, from several subjects", () => {
  for (const id of [1, 3, 5, 10]) {
    const all = queued(bySkill([id]), none(), 100);
    assert.deepEqual(new Set(all.map((q) => q.id)), new Set(withSkill(id).map((q) => q.id)), String(id));
    assert.equal(all.length, withSkill(id).length, "no question twice");
  }
  const units = queued(bySkill([3]), none(), 100);
  assert.ok(new Set(units.map((q) => q.subject)).size >= 3 && new Set(units.map((q) => q.kind)).size === 2);
  assert.ok(queued(bySkill([3], { mode: "tossups" }), none(), 100).every((q) => q.kind === "tossup"));
  assert.ok(queued(bySkill([3], { mode: "bonuses" }), none(), 100).every((q) => q.kind === "bonus"));
  // A bonus by itself goes to Team A, so with a Team B there are none.
  const seat = (code: string) => ({ code, type: "computer" as const, name: code });
  assert.ok(queued(bySkill([3], { seats: [seat("A-C"), seat("B-C")] }), none(), 100).every((q) => q.kind === "tossup"));
  assert.ok(queued(bySkill([3], { seats: [seat("A-C"), seat("A-1")] }), none(), 100).some((q) => q.kind === "bonus"));
  // Subjects and topics left over in a request do not narrow it.
  assert.equal(queued(bySkill([3], { subjects: [{ name: "Energy", percent: 1 }], topics: ["Mechanics"] }), none(), 100).length, units.length);
});
test("balanced practice takes turns between the skills, and the others fill in for a short one", () => {
  const per = (list: Question[]) => BALANCED.map((id) => list.filter((q) => mainSkill(q) === id).length);
  assert.deepEqual(per(queued(bySkill(BALANCED), none(), 12)), [2, 2, 2, 2, 2, 2]);
  const many = queued(bySkill(BALANCED), none(), 60);
  assert.deepEqual([many.length, per(many)], [60, [11, 9, 11, 11, 8, 10]]);
  assert.ok(many.every((q) => mainSkill(q) !== 10), "history only when chosen");
  const plan = skillPlan(bySkill(BALANCED), candidates(bySkill(BALANCED), none()).pool, 60);
  assert.deepEqual(plan.map((p) => p.selected), per(many), "the player is told what the session will hold");
  assert.equal(plan.reduce((n, p) => n + p.selected, 0), 60);
  assert.deepEqual([plan[1]!.tossups + plan[1]!.bonuses, plan[1]!.selected], [9, 9]);
  assert.equal(queued(bySkill([...BALANCED, 10]), none(), 14).filter((q) => mainSkill(q) === 10).length, 2);
  assert.equal(queued(bySkill([3, 3, 3]), none(), 100).length, withSkill(3).length, "a skill repeated in a request counts once");
});
test("skill practice follows sets, rounds, formats, unseen and missed, and asks new questions first", () => {
  const some = queued(bySkill([3, 5], { sets: [12, 14], formats: ["mc"] }), none(), 200);
  assert.ok(some.length > 5 && some.every((q) => [12, 14].includes(q.set) && q.format === "mc"));
  assert.ok(queued(bySkill([3], { rounds: [12] }), none(), 200).every((q) => q.round === 12));
  const own = withSkill(4), seen = new Set(own.slice(0, 6).map((q) => q.id)), past = { ...none(), seen, missed: new Set([own[0]!.id, tossup.id]) };
  assert.deepEqual(queued(bySkill([4], { status: "unseen" }), past, 20).length, 3);
  assert.deepEqual(queued(bySkill([4], { status: "heard" }), past, 20).length, 6);
  assert.deepEqual(queued(bySkill([4], { status: "missed" }), past, 20).map((q) => q.id), [own[0]!.id]);
  assert.ok(queued(bySkill([4]), past, 3).every((q) => !seen.has(q.id)));
  assert.deepEqual(buildQueue(bySkill([99]), none(), "x", 5), []);
  const s = solo(own[0]!, "wrong");
  assert.deepEqual(candidates(bySkill([4], { status: "missed" }), { ...none(), missed: new Set(attempts([s]).map((a) => a.question.id)) }).pool.map((q) => q.id), [own[0]!.id]);
});
test("matches and older choices never look at skills", () => {
  for (const mode of ["regional", "national", "solo", "computer", "quick", "daily", "review"] as const) {
    const past = { ...none(), missed: new Set(questions.slice(0, 50).map((q) => q.id)) };
    assert.deepEqual(buildQueue({ ...config, mode, skills: [3] }, past, "x", 20), buildQueue({ ...config, mode }, past, "x", 20), mode);
  }
  assert.deepEqual(buildQueue({ ...config, mode: "custom", skills: [] }, none(), "x", 20), buildQueue({ ...config, mode: "custom" }, none(), "x", 20));
  assert.deepEqual(skillPlan({ ...config, mode: "regional", skills: [3] }, [], 20), []);
});
test("the skills table counts each question once, from past answers too, and changes no subject", () => {
  const list = withSkill(3).filter((q) => q.kind === "tossup"), two = list.find((q) => q.skills!.length === 2)!, units = [two, ...list.filter((q) => q !== two).slice(0, 4)];
  const all = [...units.map((q, i) => solo(q, i < 2 ? "right" : i < 4 ? "wrong" : "silent")), solo(units[2]!, "right"), solo(tossup, "right")];
  const rows = skillProgress(all), row = rows.find((r) => r.skill === 3)!;
  assert.deepEqual([row.tried, row.right, row.wrong, row.noBuzz, row.toReview, row.status], [5, 2, 2, 1, 2, "weak"]);
  assert.deepEqual([row.total, row.left], [76, 71]);
  assert.equal(rows.find((r) => r.skill === two.skills![1])!.tried, 0, "the second skill is only for finding it");
  assert.equal(rows.reduce((n, r) => n + r.tried, 0), 5);
  const s = stats(all);
  assert.deepEqual([s.firstChances.tried, s.subjects.reduce((n, x) => n + x.tried, 0)], [6, 6]);
  assert.deepEqual(s.subjects, subjectProgress(attempts(all)));
  for (const [n, result] of [[row.tried, "first"], [row.wrong, "firstmissed"], [row.noBuzz, "firstnobuzz"], [row.toReview, "toreview"]] as const)
    assert.equal(history(all, { skill: 3, result }).total, n, "a number opens its own questions");
  assert.deepEqual(skillProgress([]).map((r) => r.tried + r.right), SKILLS.map(() => 0));
});
test("the skill button counts what a suggested practice can ask, also when only caution questions are unheard", () => {
  for (const { id } of SKILLS) {
    const c: MatchConfig = { ...config, mode: "custom", skills: [id], suggested: true }, all = withSkill(id).filter((q) => !q.skipScoring);
    const row = (heard: Question[]) => skillProgress([{ ...match("custom"), id: "old", phase: "finished", heard: Object.fromEntries(heard.map((q) => [q.id, "2026-01-01T00:00:00.000Z"])) }]).find((r) => r.skill === id)!;
    assert.equal(row([]).practiceTotal, candidates(c, none()).pool.length, `skill ${id}`);
    const plain = all.filter((q) => !q.caution);
    assert.deepEqual([row([]).practiceLeft, row(plain).practiceLeft, row(plain).left, row(plain).total], [plain.length, 0, all.length - plain.length, all.length], `skill ${id}`);
  }
});
test("the question being played does not change what is left of its skill", () => {
  const q = withSkill(4).find((x) => x.kind === "tossup")!, s = match("custom"), now = Date.now();
  Object.assign(s, { queue: [[q.id, null]], heard: { [q.id]: new Date(now).toISOString() }, events: [], phase: "tossup" });
  assert.equal(skillProgress([s], attempts([s]), now).find((r) => r.skill === 4)!.left, 9);
});
test("the team sees a skill two players are weak in, and one weak player is told to nobody", () => {
  const weak = withSkill(5).slice(0, 5).map((q) => solo(q, "wrong")), now = Date.now();
  const row = (mates: ReturnType<typeof mate>[]) => summaryOf(mates, now).skills.find((s) => s.skill === 5)!;
  assert.deepEqual(row([mate("a", weak), mate("b", weak), mate("c", [])]), { skill: 5, name: "Scientific tools and techniques", players: 2, tried: true });
  assert.equal(row([mate("a", weak), mate("b", [])]).players, 0);
  const r = summaryOf([mate("a", weak), mate("b", weak)], now);
  assert.deepEqual(r.skills.map((s) => s.skill), [3, 4, 5, 7, 8, 9, 10], "skills with too few questions are left out");
  assert.doesNotMatch(JSON.stringify(r.skills), /secret|"[AB]"|S1\d-R/);
  assert.deepEqual(summaryOf([mate("a", weak)], now).skills, []);
});
test("every skill has study cards that name no question, and none is built on a question under caution", () => {
  for (const s of SKILL_SHELF) assert.ok(s.cards.length && s.cards.every((c) => c?.lesson.url.startsWith("https://")), s.name);
  assert.doesNotMatch(JSON.stringify(SKILL_SHELF), /S1\d-R\d\d/);
  const cards = new Set(SKILL_SHELF.flatMap((s) => s.cards.map((c) => c.id)));
  for (const c of concepts.concepts) if (c.skill) {
    assert.ok(cards.has(c.id), c.id);
    for (const q of [...c.tossups, ...c.bonuses]) assert.ok(mainSkill(byId.get(q.id)!) && !byId.get(q.id)!.caution, q.id);
  }
  for (const id of ["S11-R03-B02", "S11-R09-B16", "S13-R17-B20", "S15-R05-TU01", "S16-R01-B04", "S16-R03-B02"]) assert.equal(studyCard(id), null, id);
  assert.equal(studyCard("S13-R12-TU11")!.id, "control-groups-and-placebos");
});

test("a reminder comes with its own question on scientific skill cards and on cards and questions marked for players, and with no other", () => {
  const all = concepts.concepts.flatMap((c) => [...c.tossups, ...c.bonuses].map((q) => ({ id: q.id, skill: "skill" in c, shown: "skill" in c || "showSteps" in c || "showStep" in q, step: "extraStep" in q ? q.extraStep : undefined })));
  for (const { id, shown, step } of all) assert.equal((studyCard(id) as { tip?: string }).tip, shown ? step : undefined, id);
  assert.equal(all.filter((q) => q.skill && q.step).length, 13);
  assert.ok(all.filter((q) => !q.shown && q.step).length > 200, "the older ones stay with the reviewers");
  assert.ok(SKILL_SHELF.every((s) => s.cards.every((c) => !("tip" in c))), "the shelf names no question");
});

test("a match goes on without a ruling when its host is gone", async () => {
  const { room, m, at, act, shown } = await awaitingRuling();
  assert.deepEqual([room.flow!.step, shown("guest").deadline!.label], ["judging", "Host ruling"]);
  const asked = at.now, index = m.index;
  const later = (ms: number) => { at.now = asked + ms; advance(room, m, at.now, io.clipMs, rng("t")); };
  await act("host", "violation", { seat: "A-C" });
  later(59_000);
  assert.equal(m.phase, "judging", "a host who does something else still has the same time");
  later(60_100);
  assert.deepEqual([m.index, m.current, m.scores, m.events.length, m.corrections], [index + 1, "tossup", { A: 0, B: 0 }, 0, 0], "nobody gains or loses, and the match still counts");
  assert.ok(m.log.some((l) => l.text.startsWith("No ruling was given")));
  await assert.rejects(act("host", "judge", { correct: true }), /nothing to judge/);
});

test("a match that was already waiting for its host gets the time limit too", async () => {
  const { room, m, at } = await awaitingRuling();
  room.flow = { ...room.flow!, step: "idle", at: null };
  advance(room, m, at.now, io.clipMs, rng("t"));
  assert.deepEqual([room.flow!.step, room.flow!.at], ["judging", at.now + 60_000]);
  advance(room, m, at.now + 60_000, io.clipMs, rng("t"));
  assert.equal(m.phase, "ready");
});

test("without a ruling a bonus is skipped, and the last question ends the match", async () => {
  const { m } = await awaitingRuling();
  const skip = (over: Partial<MatchState>) => { const s = structuredClone(m); Object.assign(s, over); apply(s, { type: "no_ruling" }, 0, rng("t")); return s; };
  const bonus = skip({ current: "bonus", bonusTeam: "A" });
  assert.deepEqual([bonus.phase, bonus.current, bonus.index, bonus.bonusTeam, bonus.scores], ["ready", "tossup", m.index + 1, null, m.scores]);
  const last = skip({ queue: m.queue.slice(0, m.index + 1) });
  assert.equal(last.phase, "finished");
});

test("a result moves on by itself, after a longer wait when a human moderator leads", async () => {
  for (const [moderator, waits] of [["auto", 7000], ["human", 180_000]] as const) {
    const { room, m, at, act } = await awaitingRuling(moderator === "human" ? { settings: { moderator }, seats: { ann: "B-C" } } : {});
    await act("host", "judge", { correct: true });
    assert.equal(m.phase, "result", moderator);
    const due = room.flow!.at!, index = m.index;
    assert.equal(due - room.flow!.clip!.startAt - room.flow!.clip!.ms, waits);
    advance(room, m, due - 100, io.clipMs, rng("t"));
    assert.equal(m.index, index, moderator);
    advance(room, m, (at.now = due), io.clipMs, rng("t"));
    assert.equal(m.index, index + 1, moderator);
  }
});
