import { questions } from "./bank";
import { acceptedAnswers } from "./answers";
import { dailyScore, streaks } from "./daily";
import { VOICES } from "../speech/voices";
import type { GameEvent, MatchConfig, Question, Seat, Team } from "./types";

export const OWNER = "A-C";
export const CATALOG_VERSION = 1;

export interface MatchRecord {
  id: string; config: MatchConfig; date: string; finished: boolean; scores: Record<Team, number>;
  winner: Team | "tie" | null; events: GameEvent[]; seats: Seat[]; violations: number; corrections: number;
  /** Online matches only: identified people by seat, seen from the owner's side. */
  people?: Record<string, string>;
  /** When each question was first read in this match. Matches from before this was kept have none. */
  heard?: Record<string, string>;
  /** The owner's team seats in true captain, 1, 2, 3 order. */
  order?: string[];
}
export interface Facts {
  darkMode?: boolean; nicknameChanges?: number; voices?: string[]; voiceTotal?: number; calibrated?: boolean;
  versionPage?: boolean; secretFound?: boolean; categories?: string[];
  /** The unlocked achievement shown beside the player's name. */
  flair?: string;
  /** The name frame in use; see elements.ts. */
  frame?: string;
  /** The banner behind the name. Read both through worn(). */
  banner?: string;
  /** Results from before this moment no longer count; see resetFacts. */
  resetAt?: string;
  /** The buzzer sound and name color in use; see rewards.ts. */
  buzzer?: string;
  nameStyle?: string;
  /** Why questions were missed, in the player's own view; see attempts.ts. */
  missTags?: Record<string, "unknown" | "slip" | "early" | "misheard">;
}
/** A player starting over keeps everything they wear or have been given, and loses every count. */
export function resetFacts(f: Facts, resetAt: string): Facts {
  const { nicknameChanges: _n, voices: _v, voiceTotal: _t, categories: _c, ...kept } = f;
  return { ...kept, resetAt };
}
export interface Context { matches: MatchRecord[]; facts: Facts; unlocked: Set<string> }

type Category = "hidden" | "skill" | "mastery" | "team" | "exploration" | "legendary" | "milestone";
type Tier = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";
export interface Achievement {
  id: string; num: number; title: string; description: string; category: Category; hidden: boolean; tier: Tier;
  icon: string; hint: string | null; target: number; version: number; unavailable: string | null;
  progress: (c: Derived) => number;
}

// ---------------------------------------------------------------- derived history
interface Ev extends GameEvent { m: MatchRecord; day: string; isNew: boolean; missedOn: string | null }
export interface Derived extends Context {
  all: Ev[]; mine: Ev[]; finished: MatchRecord[]; clean: MatchRecord[]; qualifying: MatchRecord[]; team: MatchRecord[];
  /** Speed and early buzzes count only the first time a question is ever read to the player. */
  fresh: (m: MatchRecord, e: GameEvent) => boolean;
}

const opponents = (m: MatchRecord) => m.seats.some((s) => s.team === "B");
const tossups = (m: MatchRecord) => new Set(m.events.filter((e) => e.kind === "tossup").map((e) => e.tossIndex)).size;
const fourHumans = (m: MatchRecord) => m.seats.filter((s) => s.team === "A" && s.type === "human").length === 4;

// One shared formatter: building one per call dominated the cost of evaluating a long history.
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago" });
export const localDay = (at: string | number | Date) => DAY.format(new Date(at));

export function derive(c: Context): Derived {
  const seen = new Set<string>(), missed = new Map<string, string>();
  const all: Ev[] = [], firstHeard = new Map<string, { at: string; m: MatchRecord }>();
  const hear = (qid: string, at: string, m: MatchRecord) => { if (!firstHeard.has(qid) || at < firstHeard.get(qid)!.at) firstHeard.set(qid, { at, m }); };
  for (const m of c.matches) {
    for (const [qid, at] of Object.entries(m.heard ?? {})) hear(qid, at, m);
    for (const e of m.events) if (!m.heard?.[e.qid]) hear(e.qid, e.at, m);
  }
  for (const m of c.matches)
    for (const e of m.events) {
      const day = localDay(e.at);
      all.push({ ...e, m, day, isNew: !seen.has(e.qid), missedOn: missed.get(e.qid) ?? null });
      seen.add(e.qid);
      if (e.seat === OWNER && !e.correct) missed.set(e.qid, day);
    }
  const finished = c.matches.filter((m) => m.finished);
  const clean = finished.filter((m) => m.corrections === 0 && tossups(m) >= 5);
  const competitive = clean.filter((m) => opponents(m) && tossups(m) >= 10 && m.config.difficulty !== "rookie");
  return {
    // Old matches cannot say when a question was first read, so what they earned stands under the old rule.
    fresh: (m, e) => !m.heard?.[e.qid] || firstHeard.get(e.qid)!.m === m,
    ...c, all, mine: all.filter((e) => e.seat === OWNER), finished, clean,
    qualifying: competitive.filter((m) => m.config.answerMethod !== "judge"),
    team: competitive.filter(fourHumans),
  };
}

// ---------------------------------------------------------------- helpers
const distinct = (events: Ev[]) => new Set(events.map((e) => e.qid)).size;
const right = (c: Derived) => c.mine.filter((e) => e.correct);
const any = (b: boolean) => (b ? 1 : 0);
const max = (values: number[]) => values.reduce((a, b) => Math.max(a, b), 0);
const perMatch = (ms: MatchRecord[], f: (m: MatchRecord, mine: GameEvent[]) => number) =>
  max(ms.map((m) => f(m, m.events.filter((e) => e.seat === OWNER))));
/** Longest run of passing items; `key` stops repeats of one question from extending a run. */
function run<T>(items: T[], pass: (t: T) => boolean, key?: (t: T) => string): number {
  let best = 0, cur: (T | string)[] = [];
  for (const t of items) {
    if (!pass(t)) cur = [];
    else {
      const k = key ? key(t) : t;
      if (!key || !cur.includes(k)) cur.push(k);
    }
    best = Math.max(best, cur.length);
  }
  return best;
}
const window = <T>(items: T[], n: number, ok: (w: T[]) => boolean) =>
  items.some((_, i) => i + n <= items.length && ok(items.slice(i, i + n)));
const unique = (values: unknown[]) => new Set(values).size === values.length;
const won = (m: MatchRecord) => m.winner === "A";
const deficit = (m: MatchRecord) => max(m.events.map((e) => Math.max(e.before.B - e.before.A, e.after.B - e.after.A)));
const comeback = (c: Derived, n: number) => any(c.qualifying.some((m) => won(m) && deficit(m) >= n));
const score = (c: Derived, ok: (a: number, b: number) => boolean) => any(c.clean.some((m) => ok(m.scores.A, m.scores.B)));
const isSquare = (n: number) => n > 0 && Number.isInteger(Math.sqrt(n));
const FIB = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377];
const repeated = (n: number) => n >= 11 && new Set(String(n)).size === 1;
const answers = (q: Question) => acceptedAnswers(q.validatedAnswer ?? q.answer).all;
const byQid = new Map(questions.map((q) => [q.id, q]));
const SCIENTISTS = ["newton", "einstein", "darwin", "mendel", "curie", "bohr", "rutherford", "faraday", "maxwell", "kepler",
  "galileo", "copernicus", "hubble", "pasteur", "avogadro", "boyle", "charles", "hooke", "ohm", "coulomb", "planck",
  "heisenberg", "dalton", "thomson", "lewis", "pauli", "mendeleev", "euler", "gauss", "pythagoras", "fermi", "hawking",
  "archimedes", "bernoulli", "doppler", "pascal", "joule", "kelvin", "hertz", "ampere", "volta", "watson", "crick", "linnaeus"];
const scientistsIn = (qid: string) => {
  const q = byQid.get(qid)!;
  return SCIENTISTS.filter((n) => new RegExp(`\\b${n}(?:'s|’s)?\\b`, "i").test(`${q.speech} ${q.answer}`));
};
const owns = (seatEvents: GameEvent[], seat: string) => seatEvents.filter((e) => e.seat === seat && e.correct);
const SEATS = ["A-C", "A-1", "A-2", "A-3"];
const teamKey = (m: MatchRecord) => m.seats.filter((s) => s.team === "A").map((s) => s.name.trim().toLowerCase()).sort().join("|");
const teamTossups = (m: MatchRecord) => m.events.filter((e) => e.kind === "tossup" && e.team === "A" && e.correct);
const everyContributes = (m: MatchRecord) => SEATS.every((s) => owns(teamTossups(m), s).length > 0);
function distinctPick(options: string[][], used = new Set<string>()): boolean {
  if (!options.length) return true;
  return options[0]!.some((o) => !used.has(o) && distinctPick(options.slice(1), new Set([...used, o])));
}

// ---------------------------------------------------------------- registry
const registry: Achievement[] = [];
interface Extra { target?: number; hint?: string; unavailable?: string; needs?: (q: Question) => boolean; min?: number }
function add(num: number, title: string, description: string, tier: Tier, icon: string, progress: (c: Derived) => number, x: Extra = {}) {
  const category: Category = num <= 60 ? "hidden" : num <= 85 ? "skill" : num <= 105 ? "mastery" : num <= 125 ? "team" : num <= 140 ? "exploration" : num <= 150 ? "legendary" : "milestone";
  const target = x.target ?? 1;
  let unavailable = x.unavailable ?? null;
  if (!unavailable && x.needs && questions.filter((q) => !q.skipScoring && x.needs!(q)).length < (x.min ?? target))
    unavailable = "The question bank does not contain enough qualifying questions.";
  registry.push({
    id: `a${String(num).padStart(3, "0")}`, num, title, description, category, hidden: num <= 60, tier, icon,
    hint: x.hint ?? null, target, version: CATALOG_VERSION, unavailable, progress,
  });
}
const peopleOn = (m: MatchRecord, team: "A" | "B") => Object.entries(m.people ?? {}).filter(([seat]) => seat.startsWith(team) && seat !== OWNER).map(([, id]) => id);
const rivals = (m: MatchRecord) => peopleOn(m, "B");
const mates = (m: MatchRecord) => peopleOn(m, "A");
/** True if any finished match passes against the earlier meetings with one of its opponents. */
const vs = (c: Derived, ok: (m: MatchRecord, earlier: MatchRecord[]) => boolean) =>
  any(c.finished.some((m, i) => rivals(m).some((r) => ok(m, c.finished.slice(0, i).filter((p) => rivals(p).includes(r))))));
const SUBS = "Needs halftime substitutions, which are not built yet.";

// 1-12 coincidences
const mcRun = (c: Derived, letters: string[]) =>
  any(window(c.mine.filter((e) => e.format === "mc"), letters.length, (w) => unique(w.map((e) => e.qid)) && w.every((e, i) => e.correct && e.letter === letters[i])));
add(1, "Take the W", "Correctly answer W on three consecutive multiple-choice questions.", "Uncommon", "letter", (c) => mcRun(c, ["w", "w", "w"]), { hint: "Some letters are luckier than others." });
add(2, "WXYZ", "Correctly answer four consecutive multiple-choice questions in W, X, Y, Z order.", "Rare", "letter", (c) => mcRun(c, ["w", "x", "y", "z"]), { hint: "In order." });
add(3, "Backwards Compatibility", "Correctly answer four consecutive multiple-choice questions in Z, Y, X, W order.", "Rare", "letter", (c) => mcRun(c, ["z", "y", "x", "w"]));
add(4, "Copy and Paste", "Correctly give the same answer to two distinct questions during one match.", "Common", "copy",
  (c) => any(c.matches.some((m) => { const s = new Map<string, string>(); return m.events.some((e) => e.seat === OWNER && e.correct && (s.has(e.answer) && s.get(e.answer) !== e.qid ? true : (s.set(e.answer, e.qid), false))); })), { hint: "Haven't we heard that before?" });
add(5, "Glitch in the Matrix", "Correctly give the same answer to questions from two different subjects.", "Uncommon", "copy",
  (c) => any(right(c).some((a) => right(c).some((b) => a.answer === b.answer && a.subject !== b.subject))));
add(6, "Triple Trouble", "Correctly answer three distinct questions whose answers are the number 3.", "Uncommon", "number",
  (c) => distinct(right(c).filter((e) => e.answer === "3")), { target: 3, needs: (q) => answers(q).includes("3") });
add(7, "Small World", "Correctly answer two questions about the same scientist during one match.", "Rare", "atom",
  (c) => any(c.matches.some((m) => { const n = new Map<string, string>(); return m.events.some((e) => e.seat === OWNER && e.correct && scientistsIn(e.qid).some((s) => (n.has(s) && n.get(s) !== e.qid ? true : (n.set(s, e.qid), false)))); })));
add(8, "What Are the Odds?", "Win three consecutive matches by exactly the same score margin.", "Epic", "score",
  (c) => any(window(c.qualifying, 3, (w) => w.every(won) && new Set(w.map((m) => m.scores.A - m.scores.B)).size === 1)));
add(9, "Scientific Alphabet Soup", "Correctly answer five consecutive questions whose answers start with different letters.", "Uncommon", "letter",
  (c) => any(window(c.mine, 5, (w) => unique(w.map((e) => e.qid)) && w.every((e) => e.correct && /^[a-z]/.test(e.answer)) && unique(w.map((e) => e.answer[0])))));
add(10, "Everything Is Connected", "Correctly answer six consecutive questions from six different subjects.", "Epic", "network",
  (c) => any(window(c.mine, 6, (w) => w.every((e) => e.correct) && unique(w.map((e) => e.subject)))));
add(11, "Deja Vu", "Correctly answer a previously missed question on a different day.", "Common", "loop",
  (c) => any(right(c).some((e) => e.missedOn !== null && e.missedOn !== e.day)), { hint: "Second time, another day." });
add(12, "Perfectly Balanced", "Finish a qualifying match with an equal positive number of correctly answered toss-ups and bonuses.", "Uncommon", "balance",
  (c) => perMatch(c.qualifying, (_m, me) => { const t = me.filter((e) => e.correct && e.kind === "tossup").length; return any(t > 0 && t === me.filter((e) => e.correct && e.kind === "bonus").length); }));

// 13-24 scores
add(13, "The Answer to Everything", "Finish a match with exactly 42 points.", "Uncommon", "score", (c) => score(c, (a) => a === 42), { hint: "Don't panic." });
add(14, "One Hundred Percent-ish", "Finish a match with exactly 100 points.", "Rare", "score", (c) => score(c, (a) => a === 100));
add(15, "Double Trouble", "Finish with exactly twice the opposing team's positive score.", "Uncommon", "score", (c) => score(c, (a, b) => b > 0 && a === 2 * b));
add(16, "Mirror Match", "Finish with scores that reverse each other's digits.", "Rare", "mirror", (c) => score(c, (a, b) => a >= 10 && b >= 10 && a !== b && String(a) === [...String(b)].reverse().join("")));
add(17, "Ctrl+C, Ctrl+V", "Finish two consecutive matches with identical final scorelines.", "Rare", "copy",
  (c) => any(window(c.clean, 2, ([a, b]) => a!.scores.A === b!.scores.A && a!.scores.B === b!.scores.B)));
add(18, "Parallel Universe", "Reverse the exact numerical scoreline of a previous loss against the same opponent.", "Epic", "mirror",
  (c) => vs(c, (m, past) => past.some((p) => p.winner === "B" && m.scores.A === p.scores.B && m.scores.B === p.scores.A)));
add(19, "Elevensies", "Finish with both teams having distinct repeated-digit scores.", "Rare", "score", (c) => score(c, (a, b) => a !== b && repeated(a) && repeated(b)));
add(20, "The Fibonacci Incident", "Finish with two distinct positive Fibonacci scores.", "Rare", "spiral", (c) => score(c, (a, b) => a !== b && FIB.includes(a) && FIB.includes(b)));
add(21, "Mathematical Coincidence", "Finish with two distinct positive perfect-square scores.", "Rare", "square", (c) => score(c, (a, b) => a !== b && isSquare(a) && isSquare(b)));
add(22, "Three's Company", "Finish with both positive scores divisible by three.", "Uncommon", "triangle", (c) => score(c, (a, b) => a > 0 && b > 0 && a % 3 === 0 && b % 3 === 0));
add(23, "Centurion", "Finish a match with a combined score of exactly 100.", "Uncommon", "score", (c) => score(c, (a, b) => a + b === 100));
const pairs = (m: MatchRecord, seat?: string) => m.events.filter((t) => t.kind === "tossup" && t.team === "A" && t.correct && (!seat || t.seat === seat) &&
  m.events.some((b) => b.kind === "bonus" && b.tossIndex === t.tossIndex && b.correct));
add(24, "The 18-Point Turn", "Receive four points from an opposing interruption penalty, correctly answer the toss-up, and correctly answer its bonus.", "Rare", "turn",
  (c) => any(c.matches.some((m) => pairs(m).some((t) => m.events.some((e) => e.tossIndex === t.tossIndex && e.penaltyTo === "A")))));

// 25-36 timing
const buzzed = (c: Derived, lo: number, hi: number) => right(c).filter((e) => c.fresh(e.m, e) && e.kind === "tossup" && e.msAfterRead !== null && e.msAfterRead >= lo && e.msAfterRead <= hi);
add(25, "Right on the Dot", "Correctly buzz approximately one second after complete question reading. Only the first time you hear a question.", "Uncommon", "clock", (c) => any(buzzed(c, 900, 1100).length > 0));
add(26, "Not Even Close, Actually", "Buzz during the final 0.2 seconds of the toss-up window and answer correctly. Only the first time you hear a question.", "Rare", "clock", (c) => any(buzzed(c, 4800, 5200).length > 0));
add(27, "Apparently I Knew That", "Correctly interrupt within the first 15% of question content. Only the first time you hear a question.", "Epic", "bolt", (c) => any(right(c).some((e) => c.fresh(e.m, e) && e.interrupted && e.fraction !== null && e.fraction <= 0.15)));
const lastSecond = (c: Derived, ms: number) => any(right(c).some((e) => e.kind === "bonus" && e.remainingMs !== null && e.remainingMs > 0 && e.remainingMs <= ms));
add(28, "I Was Still Thinking", "Begin a correct bonus response during its final second.", "Rare", "clock", (c) => lastSecond(c, 1000));
add(29, "Time Traveler", "Correctly answer a toss-up before the half expires and complete its associated bonus after the clock reaches zero.", "Rare", "clock",
  (c) => any(c.matches.some((m) => pairs(m).some((t) => !t.expired && m.events.some((b) => b.kind === "bonus" && b.tossIndex === t.tossIndex && b.expired && b.correct)))));
add(30, "Clockwork", "Record three correct buzzes in one match with reaction times that round to the same tenth of a second. Only the first time you hear a question.", "Epic", "gear",
  (c) => perMatch(c.matches, (m, me) => { const n: Record<number, number> = {}; for (const e of me) if (c.fresh(m, e) && e.correct && e.msAfterRead !== null) { const k = Math.round(e.msAfterRead / 100); n[k] = (n[k] ?? 0) + 1; } return max(Object.values(n)); }), { target: 3 });
add(31, "Hello?", "Correctly answer three toss-ups in one match in which the opposing team never buzzes.", "Uncommon", "wave",
  (c) => perMatch(c.matches.filter(opponents), (_m, me) => me.filter((e) => e.kind === "tossup" && e.correct && !e.otherTeamBuzzed).length), { target: 3 });
add(32, "Last Orders", "Secure a victory by correctly answering an earned bonus after the match clock expires.", "Epic", "flag",
  (c) => any(c.clean.some((m) => won(m) && m.events.some((e) => e.seat === OWNER && e.kind === "bonus" && e.correct && e.expired && e.before.A <= e.before.B && e.after.A > e.after.B))));
const firstToss = (m: MatchRecord) => m.events.some((e) => e.seat === OWNER && e.kind === "tossup" && e.tossIndex === 0 && e.correct);
add(33, "Early Bird", "Correctly answer the first toss-up in five consecutive qualifying matches.", "Rare", "sun", (c) => run(c.qualifying, firstToss), { target: 5 });
const bookends = (m: MatchRecord) => {
  const last = max(m.events.filter((e) => e.kind === "tossup" && !e.tiebreaker).map((e) => e.tossIndex));
  return last > 0 && firstToss(m) && m.events.some((e) => e.seat === OWNER && e.kind === "tossup" && e.tossIndex === last && e.correct);
};
add(34, "Bookends", "Correctly answer the first and final toss-ups of a match.", "Uncommon", "bracket", (c) => any(c.clean.some(bookends)));
add(35, "Photo Finish", "Begin a valid correct answer immediately before its response deadline.", "Rare", "flag", (c) => lastSecond(c, 500));
add(36, "Perfect Timing", "Correctly answer a bonus after the five-second warning but before time expires, three times in one match.", "Rare", "clock",
  (c) => perMatch(c.matches, (_m, me) => me.filter((e) => e.kind === "bonus" && e.correct && e.remainingMs !== null && e.remainingMs > 0 && e.remainingMs <= 5000).length), { target: 3 });

// 37-48 answers
const said = (num: number, title: string, description: string, icon: string, ok: (answer: string, q: Question) => boolean) =>
  add(num, title, description, "Uncommon", icon, (c) => any(right(c).some((e) => ok(e.answer, byQid.get(e.qid)!))), { needs: (q) => ok(answers(q)[0] ?? "", q) });
said(37, "Thanks, Einstein", "Correctly answer a question whose answer is Einstein.", "atom", (a) => a === "einstein" || a === "albert einstein");
said(38, "Much Ado About Nothing", "Correctly answer a question whose answer is zero.", "number", (a) => a === "0");
said(39, "Easy as Pi", "Correctly answer a question whose exact answer is pi.", "pi", (a) => a === "pi");
said(40, "Euler? I Hardly Know Her", "Correctly answer a question whose answer is Euler or Euler's number.", "number", (a) => ["e", "euler", "euler's number"].includes(a));
said(41, "The Final Frontier", "Correctly answer a question whose answer is universe.", "orbit", (a) => a === "universe");
said(42, "Gold Rush", "Correctly answer gold or Au.", "atom", (a) => a === "gold" || a === "au");
said(43, "Absolutely Relative", "Correctly identify special or general relativity.", "orbit", (a) => a.includes("relativity"));
said(44, "For Science!", "Correctly answer the scientific method.", "flask", (a) => a === "scientific method");
said(45, "A Bit Weird", "Correctly answer zero or one on a binary-related question.", "number", (a, q) => (a === "0" || a === "1") && /binary/i.test(q.speech));
add(46, "Negative Attitude", "Correctly give three negative numerical answers in a session.", "Uncommon", "number",
  (c) => perMatch(c.matches, (_m, me) => new Set(me.filter((e) => e.correct && /^-\d/.test(e.answer)).map((e) => e.qid)).size), { target: 3, needs: (q) => /^-\d/.test(answers(q)[0] ?? "") });
said(47, "Here Comes the Sun", "Correctly answer the Sun on an astronomy question.", "sun", (a, q) => a === "sun" && q.topic.startsWith("Astronomy"));
said(48, "Technically Infinite", "Correctly answer infinity.", "loop", (a) => a === "infinity" || a === "infinite");

// 49-60 moments
add(49, "Call an Ambulance, But Not for Me", "Correctly answer three consecutive toss-ups after trailing by at least 30 points.", "Epic", "pulse",
  (c) => any(c.clean.some((m) => window(m.events.filter((e) => e.kind === "tossup"), 3, (w) => w[0]!.before.B - w[0]!.before.A >= 30 && w.every((e) => e.seat === OWNER && e.correct)))));
add(50, "It's Not Over Yet", "Enter the final minute behind and win the match.", "Rare", "flag",
  (c) => any(c.qualifying.some((m) => won(m) && m.events.some((e) => e.half === 2 && e.clockMs !== null && e.clockMs <= 60000 && e.before.A < e.before.B))));
add(51, "Uno Reverse", "Defeat someone immediately after they defeated you by at least 30 points.", "Rare", "turn",
  (c) => vs(c, (m, past) => won(m) && !!past.length && past.at(-1)!.scores.B - past.at(-1)!.scores.A >= 30));
add(52, "I Was Just Warming Up", "Score no individual points in the first half, then correctly answer five toss-ups in the second.", "Epic", "sun",
  (c) => any(c.clean.some((m) => m.events.some((e) => e.half === 2) && !m.events.some((e) => e.half === 1 && e.seat === OWNER && e.correct) && m.events.filter((e) => e.half === 2 && e.kind === "tossup" && e.seat === OWNER && e.correct).length >= 5)));
add(53, "The Main Character", "Correctly answer the first and final toss-ups of a winning match.", "Uncommon", "star", (c) => any(c.qualifying.some((m) => won(m) && bookends(m))));
add(54, "Nobody Expected That", "Win while earning most of your correct responses in your historically weakest subject.", "Epic", "star", (c) => {
  const qualifying = new Set(c.qualifying);
  // Running totals from earlier matches, so the history is walked once.
  const past = new Map<string, { n: number; right: number }>();
  for (const m of c.matches) {
    const own = m.events.filter((e) => e.seat === OWNER);
    if (qualifying.has(m) && won(m)) {
      const rates = [...past].filter(([, x]) => x.n >= 10).map(([s, x]) => ({ s, r: x.right / x.n })).sort((a, b) => a.r - b.r);
      const now = own.filter((e) => e.correct);
      if (rates.length >= 2 && now.filter((e) => e.subject === rates[0]!.s).length > now.length / 2) return 1;
    }
    for (const e of own) {
      const x = past.get(e.subject) ?? { n: 0, right: 0 };
      past.set(e.subject, { n: x.n + 1, right: x.right + (e.correct ? 1 : 0) });
    }
  }
  return 0;
});
add(55, "Almost Had Me", "Win after trailing at every scoring update except the last.", "Epic", "turn",
  (c) => any(c.qualifying.some((m) => { const u = m.events.filter((e) => e.points > 0 || e.penaltyTo); return won(m) && u.length >= 3 && u.slice(0, -1).every((e) => e.after.A < e.after.B) && u.at(-1)!.after.A > u.at(-1)!.after.B; })));
const tossPoints = (m: MatchRecord, t: Team) => m.events.filter((e) => e.kind === "tossup").reduce((n, e) => n + (e.team === t && e.correct ? 4 : 0) + (e.penaltyTo === t ? 4 : 0), 0);
add(56, "The Long Game", "Win despite earning fewer toss-up points than your opponent, through greater bonus scoring.", "Rare", "balance", (c) => any(c.qualifying.some((m) => won(m) && tossPoints(m, "A") < tossPoints(m, "B"))));
add(57, "The Rematch Nobody Asked For", "Play a fifth match against an opponent when your head-to-head record is 2-2.", "Rare", "turn",
  (c) => vs(c, (_m, past) => past.length === 4 && past.filter(won).length === 2 && past.filter((p) => p.winner === "B").length === 2));
add(58, "Perfectly Average", "Finish a qualifying match with exactly 50% personal answer accuracy.", "Common", "balance",
  (c) => perMatch(c.qualifying, (_m, me) => any(me.length >= 4 && me.filter((e) => e.correct).length * 2 === me.length)));
add(59, "Mutually Assured Confusion", "Naturally experience an official double-interrupt penalty situation.", "Rare", "bolt",
  (c) => any(c.matches.some((m) => m.events.some((a) => a.penaltyTo && m.events.some((b) => b.penaltyTo && b.tossIndex === a.tossIndex && b.team !== a.team)))));
add(60, "The Sequel Was Better", "Beat your previous score on a historical set while answering at least ten previously unseen questions.", "Rare", "loop", (c) =>
  any(c.clean.some((m, i) => m.config.sets?.length === 1 && c.clean.slice(0, i).some((p) => String(p.config.sets) === String(m.config.sets) && String(p.config.rounds) === String(m.config.rounds) && m.scores.A > p.scores.A) && c.mine.filter((e) => e.m === m && e.isNew).length >= 10)));

// 61-85 skill
add(61, "Lightning Reflexes", "Win ten valid buzzes within 0.5 seconds after complete reading and answer correctly. Only the first time you hear a question.", "Epic", "bolt", (c) => distinct(buzzed(c, 0, 500)), { target: 10 });
add(62, "Faster Than Light", "Record a correct buzz within 0.2 seconds after complete question reading. Only the first time you hear a question.", "Epic", "bolt", (c) => any(buzzed(c, 0, 200).length > 0));
const interrupts = (c: Derived) => c.mine.filter((e) => c.fresh(e.m, e) && e.kind === "tossup" && e.interrupted);
add(63, "Laser Precision", "Correctly answer ten consecutive interrupted toss-ups. Only the first time you hear a question.", "Legendary", "target", (c) => run(interrupts(c), (e) => e.correct, (e) => e.qid), { target: 10 });
add(64, "Worth the Risk", "Correctly interrupt five distinct toss-ups in one match. Only the first time you hear a question.", "Epic", "bolt", (c) => perMatch(c.matches, (m, me) => me.filter((e) => c.fresh(m, e) && e.kind === "tossup" && e.interrupted && e.correct).length), { target: 5 });
add(65, "Calculated Risk", "Maintain at least 90% accuracy across twenty distinct interruptions. Only the first time you hear a question.", "Epic", "target",
  (c) => { const x = interrupts(c), n = distinct(x); return x.filter((e) => e.correct).length >= 0.9 * x.length ? n : Math.min(n, 19); }, { target: 20 });
const violationFree = (m: MatchRecord) => m.violations === 0 && !m.events.some((e) => e.seat === OWNER && (e.blurt || (e.interrupted && !e.correct)));
add(66, "Ice in Your Veins", "Complete a qualifying match without an incorrect interruption, blurt, or invalid buzz.", "Common", "snow",
  (c) => any(c.qualifying.some((m) => violationFree(m) && m.events.some((e) => e.seat === OWNER))));
add(67, "Patience Is a Virtue", "Correctly answer five toss-ups in one match without interrupting.", "Uncommon", "clock",
  (c) => perMatch(c.matches, (_m, me) => (me.some((e) => e.interrupted) ? 0 : me.filter((e) => e.kind === "tossup" && e.correct).length)), { target: 5 });
add(68, "Unbreakable Streak", "Correctly answer ten consecutive distinct toss-ups.", "Rare", "chain", (c) => run(c.mine.filter((e) => e.kind === "tossup"), (e) => e.correct, (e) => e.qid), { target: 10 });
add(69, "On a Roll", "Correctly answer twenty consecutive distinct questions.", "Epic", "chain", (c) => run(c.mine, (e) => e.correct, (e) => e.qid), { target: 20 });
const flawless = (m: MatchRecord) => won(m) && m.events.some((e) => e.seat === OWNER) && !m.events.some((e) => e.seat === OWNER && !e.correct);
add(70, "Flawless Victory", "Win a qualifying match without giving an incorrect personal response.", "Rare", "shield", (c) => any(c.qualifying.some(flawless)));
const tiebreakWin = (c: Derived) => any(c.qualifying.some((m) => won(m) && (m.config.mode === "regional" || m.config.mode === "national") && m.events.some((e) => e.tiebreaker)));
add(71, "Tiebreak Triumph", "Win an official elimination tiebreaker.", "Epic", "trophy", tiebreakWin);
add(72, "Second Chance", "Correctly answer a toss-up after the opposing team receives an interruption penalty.", "Common", "turn",
  (c) => any(c.matches.some((m) => m.events.some((t) => t.seat === OWNER && t.kind === "tossup" && t.correct && m.events.some((e) => e.tossIndex === t.tossIndex && e.penaltyTo === "A")))));
add(73, "The Comeback", "Win after trailing by at least 20 points.", "Uncommon", "rise", (c) => comeback(c, 20));
add(74, "Plot Twist", "Win after trailing by at least 30 points.", "Rare", "rise", (c) => comeback(c, 30));
add(75, "By a Single Breath", "Win a match by exactly two points.", "Rare", "balance", (c) => any(c.qualifying.some((m) => m.scores.A - m.scores.B === 2)));
add(76, "Clutch Scientist", "Correctly answer a question in the final 30 seconds of a close match.", "Rare", "target",
  (c) => any(c.qualifying.some((m) => m.events.some((e) => e.seat === OWNER && e.correct && e.half === 2 && e.clockMs !== null && e.clockMs <= 30000 && Math.abs(e.before.A - e.before.B) <= 10))));
add(77, "David vs. Goliath", "Defeat a substantially higher-rated opponent in a qualifying match.", "Epic", "rise", () => 0, { unavailable: "Needs player ratings, which are not built yet." });
add(78, "Not Today", "Win a match without allowing the opposing team to score during an entire half.", "Rare", "shield",
  (c) => any(c.qualifying.some((m) => won(m) && (m.config.mode === "regional" || m.config.mode === "national") && [1, 2].some((h) => { const x = m.events.filter((e) => e.half === h); return x.length >= 3 && x.every((e) => e.after.B === e.before.B); }))));
add(79, "Dynamic Duo", "Correctly complete five toss-up and associated bonus pairs in one match.", "Uncommon", "chain", (c) => perMatch(c.matches, (m) => pairs(m, OWNER).length), { target: 5 });
add(80, "Redemption Arc", "Correctly answer ten distinct questions that you previously missed.", "Uncommon", "loop", (c) => distinct(right(c).filter((e) => e.missedOn !== null)), { target: 10 });
add(81, "From Weakness to Strength", "Raise accuracy in a weak subtopic by at least twenty points, comparing your first and latest ten answers.", "Rare", "rise", (c) =>
  any([...new Set(c.mine.map((e) => e.subtopic))].some((s) => { const x = c.mine.filter((e) => e.subtopic === s); const rate = (y: Ev[]) => y.filter((e) => e.correct).length / y.length; return x.length >= 20 && rate(x.slice(0, 10)) < 0.6 && rate(x.slice(-10)) - rate(x.slice(0, 10)) >= 0.2 - 1e-9; })));
add(82, "Under Pressure", "Correctly answer five toss-ups in one match while your team is trailing.", "Rare", "pulse", (c) => perMatch(c.matches, (_m, me) => me.filter((e) => e.kind === "tossup" && e.correct && e.before.A < e.before.B).length), { target: 5 });
add(83, "The Final Word", "Take the lead on the final question of a match.", "Uncommon", "flag",
  (c) => any(c.qualifying.some((m) => { const e = m.events.at(-1); return !!e && e.before.A <= e.before.B && e.after.A > e.after.B; })));
add(84, "Against All Odds", "Recover from three incorrect personal answers and win the match.", "Uncommon", "rise", (c) => any(c.qualifying.some((m) => won(m) && m.events.filter((e) => e.seat === OWNER && !e.correct).length >= 3)));
add(85, "Unshakable", "Win three consecutive qualifying matches without committing a recognition or buzzer violation.", "Rare", "shield", (c) => run(c.qualifying, (m) => won(m) && violationFree(m)), { target: 3 });

// 86-105 mastery
function mastery(num: number, title: string, description: string, icon: string, target: number, ok: (q: Question) => boolean, tier: Tier = "Rare") {
  add(num, title, description, tier, icon, (c) => distinct(right(c).filter((e) => ok(byQid.get(e.qid)!))), { target, needs: ok });
}
const topic = (...names: string[]) => (q: Question) => names.some((n) => q.topic.startsWith(n));
const subtopic = (...names: string[]) => (q: Question) => names.includes(q.subtopic);
const subject = (name: string) => (q: Question) => q.subject === name;
mastery(86, "Newton's Apprentice", "Correctly answer 25 distinct mechanics questions.", "gear", 25, topic("Mechanics"));
mastery(87, "Ohm My Goodness", "Correctly answer 25 distinct electricity and magnetism questions.", "circuit", 25, topic("Electricity and Magnetism"));
mastery(88, "A Bright Idea", "Correctly answer 20 distinct optics questions.", "sun", 20, subtopic("Light and Color Phenomena", "Reflection and Mirrors", "Refraction and Lenses"));
mastery(89, "Wave Goodbye", "Correctly answer 20 distinct waves and sound questions.", "wave", 20, subtopic("Wave Properties", "Sound"));
mastery(90, "Infinity and Beyond", "Correctly answer 100 distinct mathematics questions.", "loop", 100, subject("Mathematics"), "Epic");
mastery(91, "The X Factor", "Correctly answer 25 distinct algebra questions.", "letter", 25, topic("Algebra"));
mastery(92, "Going in Circles", "Correctly answer 25 distinct geometry questions.", "circle", 25, topic("Geometry"));
mastery(93, "Against Probability", "Correctly answer 25 distinct probability and counting questions.", "dice", 25, topic("Counting and Probability"));
mastery(94, "Breaking Bonds", "Correctly answer 25 distinct chemical bonding questions.", "network", 25, topic("Chemical Bonding"));
mastery(95, "Molecular Architect", "Correctly answer 50 distinct chemistry questions.", "flask", 50, subject("Chemistry"));
mastery(96, "Element of Surprise", "Correctly answer 25 distinct periodic-table and element questions.", "square", 25, topic("The Periodic Table"));
mastery(97, "Natural Selection", "Correctly answer 25 distinct genetics and evolution questions.", "helix", 25, topic("Genetics", "Evolution"));
add(98, "Life Detective", "Reach at least 85% accuracy across 30 distinct biology questions covering multiple subtopics.", "Epic", "helix", (c) => {
  const x = c.mine.filter((e) => e.subject === "Biology and Life Science"), n = distinct(x);
  return x.filter((e) => e.correct).length >= 0.85 * x.length && new Set(x.map((e) => e.subtopic)).size >= 3 ? n : Math.min(n, 29);
}, { target: 30 });
mastery(99, "Cell Service", "Correctly answer 25 distinct cell biology questions.", "circle", 25, topic("Cell Biology"));
const subjectStreak = (num: number, title: string, description: string, icon: string, name: string) =>
  add(num, title, description, "Epic", icon, (c) => run(c.mine.filter((e) => e.subject === name), (e) => e.correct, (e) => e.qid), { target: 20, needs: subject(name) });
subjectStreak(100, "Houston, No Problems", "Correctly answer 20 consecutive distinct Earth and Space Science questions.", "orbit", "Earth and Space Science");
mastery(101, "Cosmic Explorer", "Correctly answer 50 distinct astronomy questions.", "orbit", 50, topic("Astronomy"));
mastery(102, "Rock Solid", "Correctly answer 25 distinct geology questions.", "triangle", 25, topic("Geology"));
subjectStreak(103, "Unlimited Power", "Correctly answer 20 consecutive distinct energy questions.", "bolt", "Energy");
mastery(104, "Power Grid", "Correctly answer 25 distinct electricity-generation and energy-infrastructure questions.", "circuit", 25,
  (q) => q.subject === "Energy" && (q.topic.startsWith("Energy Sources") || q.subtopic === "Electricity Grid and Transmission"));
add(105, "Six-Subject Scholar", "Correctly answer at least one question from every subject during a single match.", "Uncommon", "network",
  (c) => perMatch(c.matches, (_m, me) => new Set(me.filter((e) => e.correct).map((e) => e.subject)).size), { target: 6 });

// 106-125 team (four human teammates on team A)
const teamAny = (c: Derived, ok: (m: MatchRecord) => boolean) => any(c.team.some(ok));
const order = (m: MatchRecord) => m.order ?? SEATS;
const isCaptain = (m: MatchRecord) => order(m)[0] === OWNER;
add(106, "The Fantastic Four", "All four active teammates correctly answer at least one toss-up.", "Uncommon", "team", (c) => teamAny(c, everyContributes));
add(107, "Four Different Brains", "Four teammates correctly answer questions in four different subjects.", "Uncommon", "team",
  (c) => teamAny(c, (m) => distinctPick(SEATS.map((s) => [...new Set(owns(m.events, s).map((e) => e.subject))]))));
const robin = (c: Derived, reverse: boolean) => teamAny(c, (m) => { const seats = reverse ? [...order(m)].reverse() : order(m); return window(teamTossups(m), 4, (w) => w.every((e, i) => e.seat === seats[i] && e.tossIndex === w[0]!.tossIndex + i)); });
add(108, "Round Robin", "Four teammates answer consecutive toss-ups correctly in seating order.", "Rare", "loop", (c) => robin(c, false));
add(109, "Reverse Round Robin", "Four teammates answer consecutive toss-ups correctly in reverse seating order.", "Rare", "loop", (c) => robin(c, true));
add(110, "The Captain Is Carrying", "Earn more than half of your team's points as captain in a winning match.", "Uncommon", "star",
  (c) => teamAny(c, (m) => won(m) && isCaptain(m) && m.events.filter((e) => e.seat === OWNER).reduce((n, e) => n + e.points, 0) * 2 > m.scores.A));
add(111, "The Captain Can Relax", "Win with all three non-captains answering at least three toss-ups correctly.", "Rare", "team", (c) => teamAny(c, (m) => won(m) && order(m).slice(1).every((s) => owns(teamTossups(m), s).length >= 3)));
add(112, "Divide and Conquer", "Each teammate has the highest individual score in a different subject.", "Rare", "team", (c) => teamAny(c, (m) => {
  const leaders = [...new Set(m.events.map((e) => e.subject))].map((sub) => {
    const n = SEATS.map((s) => owns(m.events, s).filter((e) => e.subject === sub).length);
    return n.filter((v) => v === max(n)).length === 1 ? SEATS[n.indexOf(max(n))] : null;
  });
  return SEATS.every((s) => leaders.includes(s));
}));
const nameOf = (m: MatchRecord, code: string) => m.seats.find((s) => s.code === code)?.name.trim().toLowerCase();
add(113, "We're All Specialists", "Every teammate correctly answers at least one question in their own strongest subject.", "Rare", "team", (c) => teamAny(c, (m) => {
  const earlier = c.matches.slice(0, c.matches.indexOf(m));
  return SEATS.every((code) => {
    const name = nameOf(m, code);
    const past = earlier.flatMap((p) => p.events.filter((e) => e.seat && nameOf(p, e.seat) === name && e.correct));
    const counts: Record<string, number> = {};
    for (const e of past) counts[e.subject] = (counts[e.subject] ?? 0) + 1;
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
    return !!best && owns(m.events, code).some((e) => e.subject === best);
  });
}));
add(114, "Unexpected Chemistry", "Win your first match with a newly formed team.", "Common", "flask",
  (c) => teamAny(c, (m) => won(m) && c.finished.find((x) => fourHumans(x) && teamKey(x) === teamKey(m)) === m));
add(115, "The Fellowship", "Complete a full team match, judged by a moderator, without any communication violations.", "Common", "shield",
  (c) => teamAny(c, (m) => m.config.answerMethod === "judge" && m.violations === 0));
add(116, "Welcome Aboard", "A halftime substitute scores a correct toss-up and the team wins.", "Rare", "team", () => 0, { unavailable: SUBS });
add(117, "Captain Promotion", "Become captain at halftime and correctly answer the first earned second-half bonus.", "Rare", "star", () => 0, { unavailable: SUBS });
add(118, "All for One", "Win with all four teammates recording equal positive numbers of correct toss-ups.", "Rare", "balance",
  (c) => teamAny(c, (m) => won(m) && everyContributes(m) && new Set(SEATS.map((s) => owns(teamTossups(m), s).length)).size === 1));
const sameTeamWins = (c: Derived, ok: (m: MatchRecord) => boolean) => { const n: Record<string, number> = {}; for (const m of c.team) if (won(m) && ok(m)) n[teamKey(m)] = (n[teamKey(m)] ?? 0) + 1; return max(Object.values(n)); };
add(119, "Perfect Chemistry", "Win five qualifying matches with the same teammates.", "Rare", "chain", (c) => sameTeamWins(c, () => true), { target: 5 });
add(120, "Oh Captain, My Captain", "Correctly submit ten bonuses as captain in one match.", "Rare", "star", (c) => max(c.team.filter(isCaptain).map((m) => owns(m.events, OWNER).filter((e) => e.kind === "bonus").length)), { target: 10 });
add(121, "Friendly Rivalry", "Complete ten qualifying matches against the same friend.", "Rare", "team",
  (c) => max(c.qualifying.flatMap(rivals).map((r) => c.qualifying.filter((m) => rivals(m).includes(r)).length)), { target: 10 });
add(122, "Role Reversal", "Defeat someone who won your previous head-to-head match.", "Uncommon", "turn",
  (c) => vs(c, (m, past) => won(m) && past.at(-1)?.winner === "B"));
add(123, "You Again?", "Face the same opponent on three separate days.", "Uncommon", "turn",
  (c) => vs(c, (m, past) => new Set([...past, m].map((x) => x.date)).size >= 3));
add(124, "An Unexpected Alliance", "Win a team match with someone who previously defeated you individually.", "Rare", "team", (c) =>
  any(c.finished.some((m, i) => won(m) && mates(m).some((friend) => c.finished.slice(0, i).some((p) => p.winner === "B" && p.seats.length === 2 && rivals(p).includes(friend))))));
add(125, "Friendly Fire?", "Correctly answer a question in your opponent's strongest subject during a qualifying match.", "Uncommon", "target", (c) =>
  any(c.qualifying.some((m) => rivals(m).some((friend) => {
    const counts: Record<string, number> = {};
    for (const p of c.finished.slice(0, c.finished.indexOf(m)))
      for (const e of p.events) if (e.correct && e.seat && p.people?.[e.seat] === friend) counts[e.subject] = (counts[e.subject] ?? 0) + 1;
    const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    return !!best && best[1] >= 3 && m.events.some((e) => e.seat === OWNER && e.correct && e.subject === best[0]);
  }))));

// 126-140 exploration
add(126, "Who Turned Out the Lights?", "Activate dark mode.", "Common", "moon", (c) => any(!!c.facts.darkMode));
add(127, "Identity Crisis", "Change your player nickname five times.", "Common", "letter", (c) => c.facts.nicknameChanges ?? 0, { target: 5 });
add(128, "A Different Dimension", "Try every available moderator voice.", "Uncommon", "wave", (c) => any(VOICES.every((v) => c.facts.voices?.includes(v.id))));
add(129, "The Silent Scientist", "Complete a typed-answer practice session with audio disabled.", "Common", "mute",
  (c) => any(c.clean.some((m) => m.config.answerMethod === "typed" && m.config.audioEnabled === false && !opponents(m))));
add(130, "Testing, Testing", "Complete microphone and buzzer calibration.", "Common", "target", (c) => any(!!c.facts.calibrated));
add(131, "Control Freak", "Create a session with percentages set for all six subjects.", "Common", "gear", (c) => any(c.matches.some((m) => {
  const shares = m.config.subjects?.filter((s) => s.percent > 0) ?? [];
  return shares.length === 6 && shares.some((s) => s.percent !== 1); // 1 each is the even split nobody chose
})));
const sets = [...new Set(questions.map((q) => q.set))].sort((a, b) => a - b);
const roundDone = (c: Derived, set: number) => c.finished.some((m) => m.corrections === 0 && m.config.sets?.length === 1 && m.config.sets[0] === set && m.config.rounds?.length === 1 && m.events.length > 0);
add(132, "Time Capsule", "Complete a round from the oldest available question set.", "Common", "clock", (c) => any(roundDone(c, sets[0]!)));
add(133, "Back to the Future", "Complete rounds from the oldest and newest question sets.", "Uncommon", "loop", (c) => Number(roundDone(c, sets[0]!)) + Number(roundDone(c, sets.at(-1)!)), { target: 2 });
add(134, "The Archaeologist", "Correctly answer a previously unseen question from the oldest set.", "Common", "triangle", (c) => any(right(c).some((e) => e.isNew && byQid.get(e.qid)!.set === sets[0])));
add(135, "The Archivist", "Explore every subject category in the question bank.", "Common", "book", (c) => c.facts.categories?.length ?? 0, { target: 6 });
add(136, "The Secret Ingredient", "Discover the hidden version information page.", "Common", "flask", (c) => any(!!c.facts.versionPage));
add(137, "Curiosity Paid Off", "Discover a harmless secret interaction in the interface.", "Common", "star", (c) => any(!!c.facts.secretFound));
const MODES = ["quick", "solo", "computer", "regional", "national", "tossups", "bonuses", "custom", "review", "daily"];
add(138, "Jack of All Modes", "Complete at least one session in every practice mode.", "Uncommon", "network",
  (c) => MODES.filter((mode) => c.finished.some((m) => m.config.mode === mode && m.events.length > 0)).length, { target: MODES.length });
add(139, "Question Collector", "Correctly answer 500 distinct imported questions.", "Epic", "book", (c) => distinct(right(c)), { target: 500 });
add(140, "Scientific Method", "Complete a session, review your incorrect answers, and answer all of them correctly in a later review session.", "Uncommon", "flask", (c) =>
  any(c.finished.some((m, i) => { const miss = m.events.filter((e) => e.seat === OWNER && !e.correct).map((e) => e.qid); return miss.length > 0 && c.finished.slice(i + 1).some((r) => r.config.mode === "review" && miss.every((q) => r.events.some((e) => e.qid === q && e.seat === OWNER && e.correct))); })));

// 141-150 legendary
const unlockedShare = (c: Derived, ok: (a: Achievement) => boolean) => registry.filter((a) => !a.unavailable && ok(a) && c.unlocked.has(a.id)).length;
const countOf = (ok: (a: Achievement) => boolean) => registry.filter((a) => !a.unavailable && ok(a)).length;
const isMastery = (a: Achievement) => a.category === "mastery";
add(141, "The Grand Unified Theory", "Unlock every available subject-mastery achievement.", "Legendary", "atom", (c) => unlockedShare(c, isMastery), { target: countOf(isMastery) });
add(142, "Maximum Entropy", "Correctly answer 100 consecutive distinct randomly selected questions spanning all six subjects.", "Legendary", "dice", (c) => {
  const x = c.mine.filter((e) => e.m.config.mode !== "review" && !e.m.config.sets?.length && !e.m.config.subtopics?.length && !e.m.config.topics?.length && !e.m.config.similarTo);
  const n = run(x, (e) => e.correct, (e) => e.qid);
  return window(x, 100, (w) => w.every((e) => e.correct) && distinct(w) === 100 && new Set(w.map((e) => e.subject)).size === 6) ? 100 : Math.min(n, 99);
}, { target: 100 });
add(143, "The Impossible Comeback", "Recover from a 50-point deficit and win.", "Legendary", "rise", (c) => comeback(c, 50));
const eligible = questions.filter((q) => !q.skipScoring);
const mastered = (c: Derived) => new Set(right(c).map((e) => e.qid));
add(144, "The Omniscient", "Correctly answer every eligible question in the collection at least once.", "Legendary", "book", (c) => distinct(right(c)), { target: eligible.length });
add(145, "The True Champion", "Win an official-style competition, win a tiebreaker, achieve a perfect qualifying round, and unlock Six-Subject Scholar.", "Legendary", "trophy", (c) =>
  any(c.qualifying.some((m) => won(m) && (m.config.mode === "regional" || m.config.mode === "national"))) + tiebreakWin(c) + any(c.qualifying.some(flawless)) + any(c.unlocked.has("a105")), { target: 4 });
add(146, "The Complete Archive", "Master every eligible historical question set.", "Legendary", "book",
  (c) => { const done = mastered(c); return sets.filter((s) => eligible.every((q) => q.set !== s || done.has(q.id))).length; }, { target: sets.length });
add(147, "Universal Constant", "Reach at least 90% accuracy across at least 50 distinct questions in each of the six subjects.", "Legendary", "circle",
  (c) => [...new Set(questions.map((q) => q.subject))].filter((s) => { const x = c.mine.filter((e) => e.subject === s); return distinct(x) >= 50 && x.filter((e) => e.correct).length >= 0.9 * x.length; }).length, { target: 6 });
add(148, "The Unthinkable", "Win a qualifying match while scoring every toss-up and associated bonus offered.", "Legendary", "trophy", (c) =>
  any(c.qualifying.some((m) => won(m) && m.events.filter((e) => e.kind === "tossup" && e.team === "A" && e.correct).length === tossups(m) && m.events.filter((e) => e.kind === "bonus").every((e) => e.correct))));
add(149, "Dream Team", "Win ten qualifying matches with the same four-person team while every teammate contributes a correct toss-up in each.", "Legendary", "team", (c) => sameTeamWins(c, everyContributes), { target: 10 });
add(150, "The Collector", "Unlock every other available achievement.", "Legendary", "trophy", (c) => unlockedShare(c, (a) => a.num < 150), { target: countOf((a) => a.num < 150) });

// 151-192 milestones: clear goals for everyone, easy ones first. Losing never stands in the way of the first ones.
const played = (c: Derived) => c.finished.filter((m) => m.events.some((e) => e.seat === OWNER));
const matchesPlayed = (num: number, title: string, n: number, tier: Tier, icon: string) =>
  add(num, title, n === 1 ? "Finish your first match." : `Finish ${n} matches.`, tier, icon, (c) => played(c).length, { target: n });
matchesPlayed(151, "First Steps", 1, "Common", "star");
matchesPlayed(152, "Warming Up", 5, "Common", "rise");
matchesPlayed(153, "Regular", 15, "Uncommon", "rise");
matchesPlayed(154, "Dedicated", 40, "Rare", "rise");
matchesPlayed(155, "Marathon", 100, "Epic", "rise");
const wins = (num: number, title: string, n: number, tier: Tier) =>
  add(num, title, n === 1 ? "Win your first match against another team." : `Win ${n} matches against another team.`, tier, "trophy", (c) => c.finished.filter((m) => opponents(m) && won(m)).length, { target: n });
wins(156, "First Win", 1, "Common");
wins(157, "Winning Habit", 5, "Uncommon");
wins(158, "Champion in Training", 20, "Rare");
wins(159, "Unstoppable", 50, "Epic");
const rights = (num: number, title: string, n: number, tier: Tier, icon = "book") =>
  add(num, title, n === 1 ? "Answer your first question correctly." : `Answer ${n.toLocaleString("en-US")} different questions correctly.`, tier, icon, (c) => distinct(right(c)), { target: n });
rights(160, "Got One!", 1, "Common", "star");
rights(161, "Ten Down", 10, "Common");
rights(162, "Half a Hundred", 50, "Uncommon");
rights(163, "Triple Digits", 100, "Uncommon");
rights(164, "Brainiac", 250, "Rare");
rights(165, "Walking Encyclopedia", 1000, "Legendary");
const SUBJECT_STEPS: [string, string, string, string][] = [
  ["Mathematics", "math", "Number Cruncher", "Math Whiz"], ["Physics", "physics", "Force of Nature", "Physics Pro"],
  ["Chemistry", "chemistry", "Good Chemistry", "Lab Partner"], ["Biology and Life Science", "biology", "Signs of Life", "Field Biologist"],
  ["Energy", "energy", "Powered Up", "Energy Expert"], ["Earth and Space Science", "Earth and space", "Down to Earth", "Space Cadet"],
];
SUBJECT_STEPS.forEach(([name, label, first, second], i) => {
  const done = (c: Derived) => distinct(right(c).filter((e) => e.subject === name));
  add(166 + i, first, `Answer 5 different ${label} questions correctly.`, "Common", "flask", done, { target: 5 });
  add(172 + i, second, `Answer 15 different ${label} questions correctly.`, "Uncommon", "flask", done, { target: 15 });
});
add(178, "All-Rounder", "Answer a question correctly in all six subjects.", "Common", "circle", (c) => new Set(right(c).map((e) => e.subject)).size, { target: 6 });
const dailies = (c: Derived) => {
  const first = new Map<string, MatchRecord>();
  for (const m of c.finished) if (m.config.mode === "daily" && !first.has(m.date)) first.set(m.date, m); // only the first try each day counts
  return [...first.values()];
};
const bestDaily = (c: Derived) => max(dailies(c).map((m) => dailyScore(m.events)));
add(179, "Daily Dose", "Finish a daily challenge.", "Common", "sun", (c) => any(dailies(c).length > 0));
const dailyStreak = (num: number, title: string, n: number, tier: Tier) =>
  add(num, title, `Finish the daily challenge ${n} days in a row.`, tier, "sun", (c) => { const d = dailies(c).map((m) => m.date); return streaks(d, d.at(-1) ?? "").best; }, { target: n });
dailyStreak(180, "On Fire", 3, "Uncommon");
dailyStreak(181, "Week Streak", 7, "Rare");
dailyStreak(182, "Two-Week Streak", 14, "Epic");
add(183, "Daily Ace", "Score 800 or more in a daily challenge.", "Uncommon", "target", (c) => any(bestDaily(c) >= 800));
add(184, "Perfect Day", "Score all 1,000 points in a daily challenge.", "Epic", "target", (c) => any(bestDaily(c) >= 1000));
const together = (c: Derived) => played(c).filter((m) => peopleOn(m, "A").length + peopleOn(m, "B").length > 0);
add(185, "Better Together", "Finish a multiplayer match with a friend.", "Common", "team", (c) => any(together(c).length > 0));
add(186, "Party Time", "Finish multiplayer matches with 3 different people.", "Uncommon", "team", (c) => new Set(together(c).flatMap((m) => [...rivals(m), ...mates(m)])).size, { target: 3 });
add(187, "Room Regular", "Finish 10 multiplayer matches.", "Rare", "team", (c) => together(c).length, { target: 10 });
const bonuses = (c: Derived) => right(c).filter((e) => e.kind === "bonus");
add(188, "Bonus Time", "Answer a bonus correctly.", "Common", "star", (c) => any(bonuses(c).length > 0));
add(189, "Bonus Hunter", "Answer 25 different bonuses correctly.", "Uncommon", "star", (c) => distinct(bonuses(c)), { target: 25 });
add(190, "Quick on the Buzzer", "Buzz in before the question ends and get it right. Only the first time you hear a question.", "Uncommon", "bolt", (c) => any(right(c).some((e) => c.fresh(e.m, e) && e.kind === "tossup" && e.interrupted)));
add(191, "Learned It", "Get a question right that you missed before.", "Common", "loop", (c) => any(right(c).some((e) => e.missedOn !== null)));
add(192, "Good Sport", "Finish a match to the end, even though the other team wins.", "Common", "balance", (c) => any(played(c).some((m) => opponents(m) && m.winner === "B")));

export const ACHIEVEMENTS = registry;

/** Returns achievements newly satisfied by this history. Already unlocked ones are never returned again. */
export function newlyUnlocked(context: Context): Achievement[] {
  const d = derive({ ...context, unlocked: new Set(context.unlocked) });
  const found: Achievement[] = [];
  for (const a of registry) // meta achievements come last, so they see earlier unlocks
    if (!a.unavailable && !d.unlocked.has(a.id) && a.progress(d) >= a.target) {
      d.unlocked.add(a.id);
      found.push(a);
    }
  return found;
}
