/** Naming the items of a question that prints "1) Mars; 2) Jupiter; 3) Neptune" instead of giving their numbers. */

export type Normalize = (s: string) => string;

/** Commas, brackets and hyphens between letters do not matter in a name. The "~" keeps `normalize` from dropping the item "A" as an article. */
export const loose = (s: string, normalize: Normalize) =>
  normalize(`~${s.trim()}`).slice(1)
    .replace(/[,;:"“”()]/g, " ").replace(/(?<=[a-z])-(?=[a-z])|(?<=[a-z]{3})-\s+(?=[a-z])/g, " ").replace(/\s+([+=])\s+/g, "$1").replace(/\bthe (?=.)/g, "").replace(/\s+/g, " ").trim();

/** "the Sun" is "Sun". A lone "a" stays, because it can be an item (blood type A). */
const bare = (s: string) => s.replace(/^(the|an?) (?=.)/, "");

/** The names of the printed items, in order. */
export function itemNames(speech: string, normalize: Normalize): string[] {
  // "[KEE-tohn]" in the question only says how to pronounce a word
  const parts = speech.replace(/\s*\[[^\]]*\]/g, "").split(/(?:^|[\s:;,])([1-9])\)\s*/), names: string[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    if (Number(parts[i]) !== names.length + 1) return [];
    names.push(loose(parts[i + 1]!.trim().replace(/[;,]?\s+and$/i, "").replace(/[;.,?]+$/, ""), normalize));
  }
  if (!names.includes("a")) names.forEach((name, i) => { names[i] = bare(name); });
  return names.length > 1 && new Set(names).size === names.length ? names : [];
}

const JOIN = /^(?:\s|\/|>|→|&|- |and\b|then\b)+/;

/** Every way to read the whole answer as a row of item names, each with or without its own number ("1) Mars"). */
function readings(text: string, names: string[]): number[][] {
  const found = new Map<string, number[]>();
  const walk = (rest: string, picked: number[]) => {
    if (picked.length && !rest) { found.set(picked.join(), picked); return; }
    if (picked.length > names.length || found.size > 1) return;
    const plain = (s: string) => (names.includes("a") ? s : bare(s));
    names.forEach((name, i) => {
      const unnumbered = rest.replace(new RegExp(`^${i + 1}\\.? (?=.)`), "");
      for (const start of new Set([rest, plain(rest), unnumbered, plain(unnumbered)])) {
        if (!start.startsWith(name)) continue;
        const after = start.slice(name.length);
        if (!after) walk("", [...picked, i + 1]);
        else if (JOIN.test(after)) walk(after.replace(JOIN, ""), [...picked, i + 1]);
      }
    });
  };
  walk(text, []);
  return [...found.values()];
}

/**
 * "right" or "wrong" when the answer is exactly a row of item names. "unclear" when it can be read in two ways, or when it is only
 * near the right names (a misspelling, or a part of a name). Null when it is something else.
 * `keys` are the right lists of numbers. When the order does not count, they are sorted.
 */
export function namedItems(given: string, names: string[], keys: number[][], ordered: boolean, close: (a: string, b: string) => boolean, normalize: Normalize): "right" | "wrong" | "unclear" | null {
  const text = loose(given, normalize);
  const same = (list: number[]) => { const l = ordered ? list : [...list].sort(); return keys.some((k) => k.join() === l.join()); };
  const read = readings(text, names);
  // "Mars > Earth" can be the right order written from the other end
  if (ordered && /[<>]/.test(given) && readings(text.replace(/\s*[<>]\s*/g, " "), names).some((l) => same([...l].reverse()))) return "unclear";
  if (read.length === 1) return same(read[0]!) ? "right" : "wrong";
  if (read.length) return read.some(same) ? "unclear" : "wrong";

  const parts = given.split(/[,;<>→&/]|\b\d\)|\band\b|\bthen\b/i).map((p) => (names.includes("a") ? loose(p, normalize) : bare(loose(p, normalize)))).filter(Boolean);
  const may = (part: string, i: number) => { const name = names[i - 1]!; return close(part, name) || (part.length > 2 && !/^(all|none|both)$/.test(part) && ` ${name} `.includes(` ${part} `)) || ` ${part} `.includes(` ${name} `); };
  const fits = (left: string[], key: number[]): boolean =>
    !left.length ? !key.length : key.some((k, at) => (!ordered || at === 0) && may(left[0]!, k) && fits(left.slice(1), key.filter((_, j) => j !== at)));
  const nearOne = keys.some((k) => k.length === 1 && close(bare(text), names[k[0]! - 1]!));
  return nearOne || keys.some((k) => k.length === parts.length && fits(parts, k)) ? "unclear" : null;
}
