import { itemNames, namedItems } from "./item-names";
import { FULL_ANSWERS } from "./key-answers";
import { hasMathNotation, keepNotation, lostNotation, mathForm, plainBrackets, spellOut, withCarets } from "./math-notation";
import { numberValue, readNumber } from "./numbers";
import { allOrNone } from "./all-or-none";
import { ALSO_RIGHT, OTHER_ANSWERS, type OtherAnswer } from "./other-answers";
import { partAnswer } from "./part-answers";
import type { Question } from "./types";
import { askedUnits, withoutUnit } from "./units";

export type Verdict = "correct" | "incorrect" | "review";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

export function normalize(s: string): string {
  let t = s.normalize("NFKC").toLowerCase().replace(/[−–—]/g, "-").replace(/π/g, "pi");
  t = t.replace(/\bnegative\s+/g, "-").replace(/(\d),(?=\d{3}\b)/g, "$1");
  t = t.replace(/[“”"'’.!?]+(?=\s|$)/g, "").replace(/^(the|a|an)\s+/, "");
  t = t.replace(new RegExp(`\\b(${WORDS.join("|")})\\b`, "g"), (w) => String(WORDS.indexOf(w)));
  return t.replace(/\s+/g, " ").trim();
}

/** For comparing with "do not accept: Type I supernova": "Type 1 supernova" is the same answer. */
const asBanned = (s: string) => normalize(s).replace(/\bii?\b/g, (n) => String(n.length));

const GROUP = /\(\s*((?:[^()]|\([^()]*\))*)\)/g; // brackets, with one more pair inside
const REMARK = /^(must (give|say)\b|differs from the official key|(accept )?in (any|either) order|note:)/i;

/** "citric acid cycle, tricarboxylic acid cycle" is two answers. "x = 8, y = -3", "1, 2, 3" and "arkose, shale, quartz sandstone" for "2, 3, 4" are one. */
function eachAnswer(list: string, main: string): string[] {
  if (/=/.test(list) || /^[\d\s,]+(and\s+\d+)?$/.test(list) || /^\d(, \d)+$/.test(main)) return [list];
  return list.split(/,(?!\d{3}\b)(?![^()]*\))/); // not in "10,000" or "(0, 8/3)"
}

/**
 * The main answer plus accepted alternatives printed in the key. Remarks for the judge, such as "(must give both answers)", are left out.
 * `banned` holds the answers after "do not accept". `printed` is the text of those brackets as it stands: `evaluate` uses it to send a near miss to a judge.
 */
export function acceptedAnswers(key: string): { letter: string | null; main: string; all: string[]; raw: string[]; printed: string[]; banned: string[]; remark: boolean } {
  const alts: string[] = [], printed: string[] = [], banned: string[] = [];
  let anyOrder = false, both = false, one = false, remark = false;
  const stripped = key.replace(GROUP, (whole, body: string) => {
    const isRemark = REMARK.test(body);
    if (!isRemark && !/^(also\s+)?accept\b|^do not accept\b/i.test(body)) return whole;
    if (isRemark && !/^accept/i.test(body)) { remark = true; printed.push(key); }
    else if (!/^do/i.test(body)) printed.push(...body.replace(/^(also\s+)?accept\s*:?/i, "").split(/;|\bor\b/i));
    both ||= /must give both/i.test(body);
    one ||= /must give at least one/i.test(body);
    let accepting = false; // "accept: −6; x = −6 and y = 0" accepts both
    for (const part of body.split(";").map((x) => x.trim())) {
      const not = part.match(/^do not accept\s*:?\s*(.*)$/i);
      if (not) banned.push(...not[1]!.split(/,\s*|\s+or\s+/));
      anyOrder ||= /\bin (any|either) order\b/i.test(part);
      const m = part.match(/^(?:also\s+)?accept\s*:?\s*(.*)$/i);
      accepting = m ? true : accepting && !/^do not accept\b/i.test(part);
      const list = accepting && (m ? m[1] : part).replace(/,?\s*\bin (any|either|that) order\b/i, "").replace(/["“”]/g, "").trim();
      if (list && !/\bfor\b/i.test(list)) alts.push(list); // "for" names one part: see key-answers.ts
    }
    return "";
  }).trim();
  const m = stripped.match(/^([WXYZ])\)\s*(.*)$/), main = m ? m[2] : stripped;
  const all = [main];
  const parts = main.split(/,\s+|\s+(?:and|or)\s+/);
  if (one) all.push(...parts);
  if (both && parts.length === 2) all.push(parts.join(" and "), parts.join(", "));
  if (!Object.hasOwn(FULL_ANSWERS, key)) for (const a of alts) for (const b of a.split(/\bor\b/i)) all.push(...eachAnswer(b.trim(), main));
  if (anyOrder) for (const a of [...all]) if (a.split(" and ").length === 2) all.push(a.split(" and ").reverse().join(" and "));
  all.push(...(FULL_ANSWERS[key] ?? []));
  if (remark) all.push(key.replace(/^[WXYZ]\)\s*/, "")); // the key copied as it stands
  return { letter: m ? m[1].toLowerCase() : null, main: normalize(main), all: [...new Set(all.map(normalize))].filter(Boolean), raw: all, printed: printed.map(normalize).filter(Boolean), banned: banned.map(asBanned).filter(Boolean), remark };
}

export function parseChoices(speech: string, read = plainWords): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of speech.matchAll(/(?:^|\n)\s*([WXYZ])\)\s*([^\n]+(?:\n(?!\s*[WXYZ]\))[^\n]+)*)/g)) out[m[1].toLowerCase()] = read(withoutGuides(m[2]));
  return out;
}

/** The key and the choices print sound guides, such as "Solar [SOH-lar]". */
const withoutGuides = (s: string) => s.replace(/\s*\[[^\]]*\]/g, "");

/** Spaces around = and + never matter. Without digits, commas and hyphens between letters do not matter either. */
function plainWords(s: string): string {
  const t = normalize(s).replace(/\s*([=+])\s*/g, "$1");
  return /\d/.test(t) ? t : normalize(t.replace(/[,;:"“”()]/g, " ").replace(/(?<=[a-z])-(?=[a-z])/g, " "));
}

/**
 * Multiple choice: a letter, the words of a choice, or both. When both are given they must name the same choice.
 * The whole answer is compared with the choices before a leading W, X, Y or Z is read as a letter, for choices such as "X-ray" or "x + 3".
 */
function evaluateChoice(q: Question, key: { letter: string; all: string[] }, g: string, read = plainWords): Verdict {
  const choices = parseChoices(q.speech, read);
  // Only the guides this question prints: other words in brackets are part of the answer.
  for (const guide of q.speech.match(/\[[^[\]]{2,}\]/g) ?? []) g = g.replaceAll(` ${normalize(guide)}`, "").replaceAll(normalize(guide), "");
  const named = (text: string) => {
    const t = read(text), hits = Object.keys(choices).filter((l) => choices[l] === t);
    return key.all.some((k) => read(withoutGuides(k)) === t) ? [key.letter, ...hits] : hits;
  };
  const rule = (ok: boolean): Verdict => (ok ? "correct" : "incorrect");

  const marked = g.match(/^[([]?([wxyz])[)\]]\s*(.*)$/); // "W) ...", "(W) ..." or "[W] ..."
  if (!marked) {
    const whole = named(g);
    if (whole.length) return rule(whole.includes(key.letter));
    // "x-5" or "x - 5": a dash, or a minus sign that belongs to the number
    if (/^[wxyz](?:-|\s+-\s+)\.?\d/.test(g) || (/^[wxyz]\s*-/.test(g) && Object.values(choices).some((c) => c.startsWith("-")) && !named(g.slice(1)).length)) return "review";
  }
  // Without a parenthesis, the letter must stand alone: "W solar", "W: solar", but not "water".
  const m = marked ?? g.match(/^([wxyz])(?:$|[.:,]\s*|\s+(?:-\s+)?|-(?=[a-z]))(.*)$/);
  if (!m) return "review";
  const [, letter, rest] = m, right = letter === key.letter;
  if (!rest) return rule(right);
  const other = rest.match(/^(?:(?:or|and)\s+|[/&,]\s*)?\(?([wxyz])\)?$/); // "W or X"
  const words = named(rest);
  if (!words.length && other) return rule(right && other[1] === letter);
  if (words.length) return rule(right && words.includes(letter));
  // Words that match no choice, such as a part of one: a person rules, unless the marked letter is already wrong.
  return marked && !right ? "incorrect" : "review";
}

function numeric(s: string): number | null {
  const m = s.match(/^(-?\d+(?:\.\d+)?)(?:\s*\/\s*(\d+))?$/);
  if (!m) return null;
  return Number(m[1]) / (m[2] ? Number(m[2]) : 1);
}

/** "Rank these three", or values asked for one after the other: the order is the answer. In "Identify all", any order will do. */
export const orderMatters = (speech: string) =>
  /\b(rank|order|place|arrange)\s+(the|them|these)\b|\brespectively\b|\bfrom left to right\b/i.test(speech);

function numberList(s: string, ordered: boolean): string | null {
  if (!/^\d+(\s*(,|and|&)\s*(and\s+)?\d+)*$|^\d+( \d+)+$/.test(s)) return null;
  const n = s.match(/\d+/g) ?? [];
  return (ordered ? n : n.sort()).join(",");
}

/** The item numbers in an answer to a question that prints 1) 2) 3), with any separator or none ("132", "1-3-2", "1 > 3 > 2"). Null when it is anything else. */
function itemList(s: string, items: number, ordered: boolean): string | null {
  if (!/^\d(?:(?:[\s,;&>→-]|\band\b|\bthen\b)*\d)*$/.test(s)) return null;
  const n = s.match(/\d/g)!;
  if (n.some((d) => Number(d) < 1 || Number(d) > items)) return null;
  return (ordered ? n : n.sort()).join(",");
}

function printedItems(speech: string): number {
  let n = 0;
  while (new RegExp(`\\b${n + 1}\\)`).test(speech)) n++;
  return n;
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** No spaces, except between two digits: "11/3" is not "1 1/3". A times sign before pi says nothing more. */
const tight = (s: string) => normalize(`~${s}`).slice(1).replace(/(?<!\d)\s+|\s+(?!\d)/g, "").replace(/(\d)[*×·x]pi\b/g, "$1pi");

/** "(8, -3)", "8, -3" and "x = 8, y = -3" as "8,-3". Null when it is not a pair of numbers. */
function point(s: string): string | null {
  const text = s.replace(/\s+/g, " ").trim();
  const m = text.length <= 80 && text.match(/^\(? ?(?:x ?= ?)?([^,()=]+?) ?(?:, ?(?:and )?| and )(?:y ?= ?)?([^,()=]+?) ?\)?$/i);
  const x = m && readNumber(m[1]!), y = m && readNumber(m[2]!);
  return x && y ? `${x},${y}` : null;
}

/** An answer that is one number, a point or an expression, in another spelling than the key. Null when it is something else. */
function numberAnswer(q: Question, given: string, keys: string[], spoken: boolean): Verdict | null {
  const pairs = keys.filter((k) => /^\(.*,.*\)$/.test(k.trim())).map(point);
  if (pairs.some((k) => k !== null) && pairs.includes(point(given))) return "correct";

  const bare = withoutUnit(q.speech, given) ?? given, asksPercent = askedUnits(q.speech).has("percent");
  const clean = (k: string) => { const n = readNumber(k); return n && asksPercent ? n.replace("%", "") : n; };
  const numbers = keys.map((k) => clean(k.replace(/^\$/, "").replace(/\s*\((?:zero|\d+)\)$/, ""))).filter((k) => k !== null); // "$8.10", "One (1)"
  const read = clean(bare);
  if (numbers.length && read !== null) {
    if (numbers.includes(read)) return "correct";
    // The same number with a percent sign nobody asked for goes to a judge. So does another form of it, such as 2/4 for 1/2.
    // So does a fraction rounded to two or more decimals, such as 2.67 for 2 2/3.
    const places = read.match(/\.(\d{2,})$/)?.[1]!.length;
    if (places && numbers.some((k) => k.includes("/") && numberValue(k).toFixed(places) === read)) return "review";
    return numbers.includes(read.replace("%", "")) || numbers.some((k) => Math.abs(numberValue(k) - numberValue(read)) < 1e-9 || (asksPercent && Math.abs(numberValue(k) / 100 - numberValue(read)) < 1e-9)) ? "review" : "incorrect";
  }
  // "49 pi", "h+18", "y=4x+5", and "7.5 x 10^-14 seconds"
  if (q.subject === "Mathematics" || /π/.test(keys[0]!)) {
    const spelled = bare.replace(/^(.+?)\s+(?=pi$|π$)/i, (whole, n: string) => readNumber(n) ?? whole);
    if (keys.some((k) => /[-+=/()π−–]/.test(k) && tight(k) === tight(spelled))) return "correct";
  }
  return bare !== given && judged(q, bare, spoken) === "correct" ? "correct" : null;
}

/** Wording without capitals, punctuation or a leading "the"; numbers by their value. A minus sign becomes "~", so that it is not taken for a hyphen; "1 - 3" has no minus sign. */
const loose = (x: string) => {
  const t = x.toLowerCase().replace(/[’']/g, "").replace(/(?<!\d\s*)(^|\s)[-−–]\s?(?=\.?\d)/g, "$1~").replace(/[\s_()\[\],;:!?–-]+|\.(?!\d)/g, " ").trim().replace(/^(?:the|an?) /, "");
  return /^\d+(?:\.\d+)?$/.test(t) ? String(Number(t)) : t;
};

const HALVES: Record<string, string> = { "½": "1/2", "¼": "1/4", "¾": "3/4", "⅓": "1/3", "⅔": "2/3" };
/** The amount after the minus sign of one negative number, however it is written: "(-1/2)", "−(1500) g", "minus .5", "[-½]". Null for anything else. */
export function negativeAmount(given: string): string | null {
  const m = given.replace(/⁄/g, "/").match(/^[\s([{]*(?:[-−–﹣－]|(?:minus|negative)\s)[\s([{]*(\$?(?:\d[\d,]*(?:\.\d+)?|\.\d+)(?:\s?\/\s?\d+)?|[½¼¾⅓⅔])[)\]}\s]*?(\s?[a-z°%$][^\d()[\]{}]*)?[)\]}\s]*$/i);
  return m && `${HALVES[m[1]!] ?? m[1]!}${m[2] ?? ""}`.trim();
}

/** The reviewed answer, other than the official one, that the player gave. Null for any other answer. */
export function otherAnswer(q: Question, typed: string): OtherAnswer | null {
  const text = asMeant(q, typed);
  const amount = negativeAmount(text), given = amount === null ? text : `-${amount}`;
  const marked = q.format === "mc" ? /^\s*[([]?([wxyz])(?![a-z])[)\].:,-]*\s*(.+)$/is.exec(given) : null; // "Y) wind"
  return OTHER_ANSWERS[q.id]?.find((other) => {
    const names = [other.answer.replace(/ \(accept:.*/, ""), ...(other.also ?? [])].map(loose);
    // After the letter a small slip, such as "Z) Forces", still names the same choice. A number has to be the same.
    // It has to be nearer than every other choice: "Jawed with soft bodies" is another choice, not a slip for "jawless".
    const others = Object.entries(parseChoices(q.speech, loose)).filter(([letter]) => letter !== other.answer[0]!.toLowerCase()).map(([, words]) => words);
    const slip = (text: string) => names.map((x) => x.replace(/^[wxyz] /, "")).some((x) => {
      const off = distance(text, x);
      return x.length > 3 && !/\d/.test(x + text) && off <= Math.max(1, Math.floor(x.length / 6)) && others.every((o) => distance(text, o) > off);
    });
    const choice = marked?.[1]!.toUpperCase() === other.answer[0] ? loose(marked![2]!) : null;
    if (names.includes(loose(given)) || (choice !== null && (names.includes(choice) || slip(choice)))) return true;
    return judged({ ...q, id: "", answer: other.answer, validatedAnswer: null }, given, false) === "correct";
  }) ?? null;
}

/** Without the extra brackets of the symbol buttons. "(1) (3)" may be the numbers of printed items, so those stay. */
const asMeant = (q: Question, typed: string) => (printedItems(q.speech) > 1 ? typed : plainBrackets(typed));

/** Deterministic evaluation. "review" means a human must rule. */
export function evaluate(q: Question, typed: string, spoken = false): Verdict {
  const given = asMeant(q, typed);
  const amount = negativeAmount(given);
  let verdict = judged(q, amount === null || /^\s*[-−–]\s?[^\s(]+(\s[^()]*)?$/.test(given) ? given : `-${amount}`, spoken); // "(-3)" as "-3"
  if (verdict !== "correct" && ALSO_RIGHT[q.id]?.some((x) => loose(x) === loose(given))) return "correct";
  // "₁67" and "₁₆₇" are not how anyone writes 167. A lowered number belongs after a letter, as in "CO₂".
  if (verdict === "correct" && /(?:^|[^\p{L}\p{N})\]])[₀-₉]/u.test(given) && !(q.validatedAnswer ?? q.answer).includes(given.trim())) verdict = "review";
  // The opposite of a reviewed amount is not that amount, whatever the unit.
  if (verdict === "review" && !spoken && amount !== null && otherAnswer(q, amount)) verdict = "incorrect";
  // "15!" may be a factorial, which is another number than 15, or only an exclamation mark.
  if (verdict === "correct" && !spoken && q.subject === "Mathematics" && printedItems(q.speech) < 2 && /(?:\d|\)|\bn)\s*!/i.test(given) && !(q.validatedAnswer ?? q.answer).includes("!")) verdict = "review";
  return verdict === "incorrect" && otherAnswer(q, given) ? "review" : verdict;
}

function judged(q: Question, answer: string, spoken: boolean): Verdict {
  const disputed = Boolean(q.validatedAnswer);
  const key = acceptedAnswers(q.validatedAnswer ?? q.answer);
  // The key says "do not accept" this answer. A microphone can mishear one word for the other, as in "fluoride" and "fluorine", so a spoken one is checked as before.
  if (!spoken && !key.all.includes(normalize(answer)) && key.banned.includes(asBanned(answer))) return "incorrect";
  const given = keepNotation(answer, [...key.raw, ...(q.format === "mc" ? Object.values(parseChoices(q.speech, (s) => s)) : []), ...(printedItems(q.speech) > 1 ? [q.speech] : [])]);
  let g = normalize(given);
  if (!g) return "incorrect";
  // The printed official answer to a corrected question: its words, with or without its letter.
  if (disputed) {
    const printed = acceptedAnswers(q.answer), words = printed.letter ? g.replace(new RegExp(`^\\(?${printed.letter}(?:\\)\\s*|\\s+)`), "") : g;
    // "Carbon dioxide" is right when both keys say it and only the printed letter is wrong. "W) Carbon dioxide" still goes to a judge.
    if (!key.all.includes(g) && (printed.all.includes(g) || printed.all.includes(words))) return "review";
  }

  const math = hasMathNotation(q.subject, q.format === "mc" ? [...key.raw, ...Object.values(parseChoices(q.speech, (s) => s))] : key.raw);
  const xIsTimes = key.raw.some((k) => /[×·]/.test(k));
  const form = (s: string) => mathForm(s, normalize, xIsTimes);
  if (q.format === "mc" && key.letter) return math ? evaluateChoice(q, { letter: key.letter, all: key.raw }, normalize(spellOut(given)), form) : evaluateChoice(q, { letter: key.letter, all: key.all }, g);
  g = g.replace(/^[wxyz]\)\s*/, "");
  if (math) {
    const typed = form(given), forms = key.raw.map(form);
    if (forms.includes(typed)) return "correct";
    // "1015" is another number than 10^15. "x2" may be meant as x^2, and a microphone may have lost the power.
    const lost = forms.find((k) => lostNotation(typed, k));
    if (lost) return spoken || /[a-z]/.test(lost) ? "review" : "incorrect";
  }
  if (key.all.includes(g) || (/\^|\*\*/.test(g) && key.raw.some((k) => normalize(withCarets(k)) === g.replace(/\*\*/g, "^")))) return "correct";
  const near = (a: string, b: string) => b.length > 3 && distance(a, b) <= Math.max(1, Math.floor(b.length / 6));
  // "Mars and Venus" for "Venus and Mars", on questions checked by hand
  const parts = partAnswer(q, given, near, normalize);
  if (parts === "right") return "correct";
  if (parts === "unclear") return "review";
  if (parts === "wrong" && !spoken && !q.caution && !disputed) return "incorrect";
  const ordered = orderMatters(q.speech), items = printedItems(q.speech);
  if (items < 2) {
    const value = numberAnswer(q, given, key.raw, spoken);
    if (value === "correct" || value === "review" || (value === "incorrect" && !q.caution && !disputed)) return value;
  }
  // The lists the key accepts: "3, 1, 2", "All (accept: 1, 2, 3)", "3, 1, 2, 4 (commercial, ...)".
  const itemKeys = key.all.map((k) => itemList(k.replace(/\s*\([^()]*\)$/, ""), items, ordered)).filter((k) => k?.includes(","));
  // A key that says only "All" means every item. It adds that one right answer; any other answer is checked as before.
  const onlyAll = !itemKeys.length && items > 1 && /^all( of them)?( \([^()]*\))?$/.test(key.main);
  if (onlyAll) itemKeys.push(Array.from({ length: items }, (_, i) => i + 1).join(","));
  // "All three" for "All", "none of the above" for "None"
  const group = ordered ? null : allOrNone(given, q.speech, items);
  if (group && (group.means === "all" ? itemKeys.some((k) => k?.split(",").length === items) : /^none( of them)?$/.test(key.main))) return group.sure ? "correct" : "review";
  const picked = itemKeys.length ? itemList(g, items, ordered) : null;
  // "Mars, Neptune, Jupiter" for "1, 3, 2". Numbers are read as item numbers first: an item can itself be a number.
  const names = items > 1 ? itemNames(q.speech, normalize) : [];
  const nameKeys = names.length === items ? [...new Set([...itemKeys, ...key.all.map((k) => itemList(k, items, ordered))])].filter((k) => k !== null && k !== undefined).map((k) => k.split(",").map(Number)) : [];
  const named = nameKeys.length ? namedItems(given, names, nameKeys, ordered, near, normalize) : null;
  const asNumbers = itemList(g, items, ordered);
  if (named === "right" && (asNumbers === null || !nameKeys.some((k) => k.join() === asNumbers))) return asNumbers === null ? "correct" : "review";
  if (named === "unclear" && asNumbers === null) return "review";
  // A microphone can hear "irrational" as "rational", so wrong names go on to the judge as before.
  if (named === "wrong" && asNumbers === null && !spoken && !q.caution && !disputed) return "incorrect";
  if (picked) {
    // "1-3" can also mean 1 to 3, unless it is part of a chain such as "1-3-4".
    if (!ordered && g.includes("-") && !/^\d(\s*-\s*\d){2,}$/.test(g)) {
      const spread = g.replace(/(\d)\s*-\s*(\d)/g, (_m, a: string, b: string) => Array.from({ length: Math.max(0, Number(b) - Number(a)) + 1 }, (_, i) => Number(a) + i).join(",") + (b < a ? `,${b}` : ""));
      const range = itemList([...new Set(spread.match(/\d/g))].join(","), items, ordered);
      if (range !== picked && (itemKeys.includes(picked) || itemKeys.includes(range!))) return "review";
    }
    if (itemKeys.includes(picked)) return "correct";
    if (!onlyAll) return "incorrect";
  }
  const gl = numberList(g, ordered), kl = numberList(key.main, ordered);
  const gn = numeric(g), kn = numeric(key.main);
  if (kn !== null && gn !== null) {
    if (Math.abs(kn - gn) > 1e-9) return "incorrect";
    return "review"; // equal value in a different form (e.g. unsimplified fraction)
  }
  // With a remark such as "(must give both answers)", other numbers or another order go to a judge.
  if (gl && kl && !key.remark) return gl === kl ? "correct" : "incorrect";
  // "16^7" for 167, or "16_7", is another number. "2^5" for 32 is the same one, not worked out.
  const power = kn !== null && !spoken && !q.caution && !disputed ? g.match(/^(-?\d+)([\^_])(-?\d+)$/) : null;
  if (power && (power[2] === "_" || Math.abs(Number(power[1]) ** Number(power[3]) - kn!) > 1e-9)) return "incorrect";
  // "-1.5 kg" for 1800: a negative amount is never a positive one, whatever the unit.
  if (kn !== null && kn > 0 && !spoken && !q.caution && !disputed && /^-\s?[\d.,]+\s*[a-z°%$/ ]*$/.test(g)) return "incorrect";
  if (kn !== null) return /\d/.test(g) ? "review" : "incorrect";
  if (spoken || q.caution) return "review";
  const close = [...key.all, ...key.printed].some((k) => k.length > 3 && (distance(k, g) <= Math.max(1, Math.floor(k.length / 6)) || k.includes(g) || g.includes(k)));
  if (close || key.remark || /[=^/()]/.test(key.main)) return "review";
  return "incorrect";
}
