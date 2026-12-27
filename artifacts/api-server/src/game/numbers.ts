/** Reads one number as typed or said: "seven hundred twenty-nine", "minus 64", "3 / 10", ".18", "3 ½", "two and two thirds", "8 percent". */

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };
const PARTS: Record<string, number> = { half: 2, halve: 2, third: 3, fourth: 4, quarter: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10, hundredth: 100, thousandth: 1000 };
const SIGNS: Record<string, string> = { "½": "1/2", "⅓": "1/3", "⅔": "2/3", "¼": "1/4", "¾": "3/4", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6", "⅚": "5/6", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8" };

/** A whole number in words, or digits with a scale ("7 hundred"). Two numbers side by side ("seven twenty-nine", "20 5") are never joined. */
function whole(text: string): string | null {
  if (/^\d+$/.test(text)) return text;
  if (/^\d{1,3}(,\d{3})+$/.test(text)) return text.replace(/,/g, "");
  let total = 0, group = 0, last = Infinity, scale = Infinity, used = false;
  for (const word of text.replace(/^an? (?=hundred|thousand|million|billion)/, "one ").replace(/ and (?=\S)/g, " & ").split(/[ -]/)) {
    if (word === "&" && last >= 100 && last !== Infinity) continue; // "seven hundred and two", not "twenty and five"
    const digits = /^\d{1,3}$/.test(word) ? Number(word) : -1, one = ONES.indexOf(word), ten = (TENS.indexOf(word) + 2) * 10;
    const value = digits >= 0 ? digits : one >= 0 ? one : ten >= 20 ? ten : -1;
    if (value >= 0) {
      // after "hundred" anything under 100 may follow, after "twenty" only one to nine
      if (used && (value === 0 || value >= last)) return null;
      group += value;
      last = ten >= 20 ? 10 : 1;
    } else if (word === "hundred" && group > 0 && group < 100 && last < 100) { group *= 100; last = 100; }
    else if (SCALES[word] && group > 0 && SCALES[word]! < scale) { scale = SCALES[word]!; total += group * scale; group = 0; last = 1000; }
    else return null;
    used = true;
  }
  return used ? String(total + group) : null;
}

function unsigned(text: string): string | null {
  const point = text.match(/^(\d{1,3}(?:,\d{3})+|\d*)\.(\d+)$/);
  if (point) return `${point[1]!.replace(/,/g, "") || "0"}.${point[2]}`;
  const spoken = text.match(/^(.*?) ?\bpoint ((?:\S+ ?)+)$/);
  if (spoken) {
    const before = spoken[1] ? whole(spoken[1]) : "0", after = spoken[2]!.split(" ").map((w) => (/^\d+$/.test(w) ? w : w === "oh" ? "0" : ONES.slice(0, 10).includes(w) ? String(ONES.indexOf(w)) : null));
    return before !== null && after.every((d) => d !== null) && (after.length === 1 || after.every((d) => d!.length === 1)) ? `${before}.${after.join("")}` : null;
  }
  const plain = whole(text);
  if (plain !== null) return plain;
  const over = text.match(/^(\S.*?) ?(?:\/| over ) ?(\S.*)$/);
  if (over) {
    const mixed = over[1]!.match(/^(\d+) (?:and )?(\d+)$/), top = mixed ? mixed[2]! : whole(over[1]!), bottom = whole(over[2]!);
    return top !== null && bottom !== null && Number(bottom) > 0 ? `${mixed ? `${mixed[1]} ` : ""}${top}/${bottom}` : null;
  }
  const words = text.match(/^(.*?)[ -]?\b([a-z]+?)(s?)$/), parts = words && PARTS[words[2]!];
  if (!parts) return null;
  // "two and two thirds" is 2 2/3. "two hundred and two thirds" could be more than one number, so it stays as it is.
  const and = words[1]!.match(/^(.*\S) and (\S+)$/), top = (s: string) => (s === "a" || s === "an" ? "1" : whole(s));
  const n = and ? top(and[2]!) : top(words[1]!.trim());
  if (n === null || (words[3] === "") !== (n === "1") || (and && /hundred|thousand|million|billion/.test(text))) return null;
  const before = and ? whole(and[1]!) : "";
  return before === null ? null : `${before ? `${before} ` : ""}${n}/${parts}`;
}

/** The number in digits: "729", "-64", "3/10", "0.18", "3 1/2", "8%". Never works anything out. Null when the text is more, or less, than one number. */
export function readNumber(raw: string): string | null {
  if (/[⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉]/.test(raw)) return null; // 10¹⁵ is not 1015
  let text = raw.replace(/(\d)? ?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_m, digit: string | undefined, sign: string) => `${digit ? `${digit} ` : ""}${SIGNS[sign]}`)
    .normalize("NFKC").toLowerCase().replace(/[−–—]/g, "-").replace(/\s+/g, " ").trim().replace(/[.!?]+$/, "");
  const percent = /(?: ?%| ?per ?cent)$/.test(text);
  text = text.replace(/(?: ?%| ?per ?cent)$/, "");
  const negative = /^(?:- ?|minus |negative )/.test(text);
  text = text.replace(/^(?:- ?|minus |negative )/, "");
  const value = unsigned(text);
  return value === null ? null : `${negative ? "-" : ""}${value}${percent ? "%" : ""}`;
}

/** The value of a number from `readNumber`. */
export function numberValue(text: string): number {
  const [, sign, mixed, top, bottom, percent] = text.match(/^(-?)(?:(\d+) (?=\d+\/))?([\d.]+)(?:\/(\d+))?(%?)$/)!;
  return (sign ? -1 : 1) * (Number(mixed ?? 0) + Number(top) / Number(bottom ?? 1)) / (percent ? 100 : 1);
}
