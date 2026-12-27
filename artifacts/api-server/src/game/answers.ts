import type { Question } from "./types";

export type Verdict = "correct" | "incorrect" | "review";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

export function normalize(s: string): string {
  let t = s.normalize("NFKC").toLowerCase().replace(/[−–—]/g, "-").replace(/π/g, "pi");
  t = t.replace(/\bnegative\s+/g, "-").replace(/(\d),(?=\d{3}\b)/g, "$1");
  t = t.replace(/[“”"'’.!?]+(?=\s|$)/g, "").replace(/^(the|a|an)\s+/, "");
  t = t.replace(new RegExp(`\\b(${WORDS.join("|")})\\b`, "g"), (w) => String(WORDS.indexOf(w)));
  return t.replace(/\s+/g, " ").trim();
}

/** The main answer plus accepted alternatives printed in the key. */
export function acceptedAnswers(key: string): { letter: string | null; main: string; all: string[] } {
  const alts: string[] = [];
  const stripped = key.replace(/\(\s*((?:also\s+)?accept|do not accept)\s*:?\s*((?:[^()]|\([^()]*\))*)\)/gi, (_m, verb: string, body: string) => {
    if (!/not/i.test(verb)) alts.push(...body.split(/;|\bor\b/i));
    return "";
  }).trim();
  const m = stripped.match(/^([WXYZ])\)\s*(.*)$/);
  const main = normalize(m ? m[2] : stripped);
  return { letter: m ? m[1].toLowerCase() : null, main, all: [main, ...alts.map(normalize)].filter(Boolean) };
}

export function parseChoices(speech: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of speech.matchAll(/(?:^|\n)\s*([WXYZ])\)\s*([^\n]+)/g)) out[m[1].toLowerCase()] = normalize(m[2]);
  return out;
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

/** Deterministic evaluation. "review" means a human must rule. */
export function evaluate(q: Question, given: string, spoken = false): Verdict {
  const disputed = Boolean(q.validatedAnswer);
  const key = acceptedAnswers(q.validatedAnswer ?? q.answer);
  let g = normalize(given);
  if (!g) return "incorrect";
  if (disputed && acceptedAnswers(q.answer).all.includes(g)) return "review";

  if (q.format === "mc" && key.letter) {
    const lm = g.match(/^([wxyz])(?:\)\s*(.*))?$/);
    if (lm) return lm[1] === key.letter ? "correct" : "incorrect";
    if (key.all.includes(g)) return "correct";
    const choices = parseChoices(q.speech);
    if (Object.entries(choices).some(([l, v]) => l !== key.letter && v === g)) return "incorrect";
    return "review";
  }
  g = g.replace(/^[wxyz]\)\s*/, "");
  if (key.all.includes(g)) return "correct";
  const ordered = orderMatters(q.speech), gl = numberList(g, ordered), kl = numberList(key.main, ordered);
  const gn = numeric(g), kn = numeric(key.main);
  if (kn !== null && gn !== null) {
    if (Math.abs(kn - gn) > 1e-9) return "incorrect";
    return "review"; // equal value in a different form (e.g. unsimplified fraction)
  }
  if (gl && kl) return gl === kl ? "correct" : "incorrect";
  if (kn !== null) return /\d/.test(g) ? "review" : "incorrect";
  if (spoken || q.caution) return "review";
  const close = key.all.some((k) => k.length > 3 && (distance(k, g) <= Math.max(1, Math.floor(k.length / 6)) || k.includes(g) || g.includes(k)));
  if (close || /[=^/()]/.test(key.main)) return "review";
  return "incorrect";
}
