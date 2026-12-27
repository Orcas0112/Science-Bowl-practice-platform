/** Powers, roots and number bases as people type or say them: "x^8y", "x**8y", "sqrt(110)", "1.3 x 10^7", "1323 base 7". */

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹", LOWERED = "₀₁₂₃₄₅₆₇₈₉";
const LOWER_SIGNS = `${LOWERED}₊₋`;
const plain = (s: string) => [...s].map((c) => "0123456789+-"[LOWER_SIGNS.indexOf(c)]).join("");
const digits = (s: string, from: string) => [...s].map((c) => (c === "⁻" ? "-" : String(from.indexOf(c)))).join("");

const ORDINALS = ["third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth"];

/** Raised digits become ^7 and a lowered number base becomes _7, before anything flattens them to plain digits. */
export const spellOut = (s: string) =>
  s.replace(/⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${digits(m, RAISED)}`).replace(/(?<=\d)[₀₁₂₃₄₅₆₇₈₉]+/g, (m) => `_${digits(m, LOWERED)}`);

/** Chemistry with a typed power sign: "sp²" as "sp^2", "Fe³⁺" as "Fe^3+". Lowered digits get none, so "CO^2" is not "CO₂". */
export const withCarets = (s: string) => s.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+/g, "^$&");

/**
 * Raised and lowered digits that the key does not print, written out: "16⁷" for 167 becomes "16^7", "CO²" for CO₂ becomes "CO^2", "16₇" becomes "16_7".
 * The same for lowered digits and signs where the key has raised ones: "PO₄₃⁻" for PO₄³⁻ becomes "PO₄_3⁻", "Cl₋" becomes "Cl_-".
 * Without this, making the text plain would turn them into ordinary digits. A lowered digit after a letter stays, because "CO₂" and "CO2" are the same, and so does the mass number in "Carbon-¹³".
 */
export function keepNotation(given: string, printed: string[]): string {
  const keys = printed.map((k) => k.toLowerCase());
  return given.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+|[₀₁₂₃₄₅₆₇₈₉₊₋]+/g, (run, at: number) => {
    const before = given.slice(Math.max(0, at - 1), at).toLowerCase(), inKey = (piece: string) => keys.some((k) => k.includes(before + piece));
    // "Carbon-¹³", and "C-¹³" when the key has "C-13"
    const isotope = /[a-z]{1,2}-$/i.exec(given.slice(0, at))?.[0].toLowerCase();
    if (inKey(run) || (isotope && (isotope.length > 2 || keys.some((k) => k.includes(isotope + [...run].map((c) => RAISED.indexOf(c)).join("")))))) return run;
    if (RAISED.includes(run[0]!)) return `^${digits(run, RAISED)}`;
    if (/\d/.test(before)) return `_${plain(run)}`;
    // The part of the run, from some place on, that the key prints raised
    for (let i = 0; i < run.length; i++) if (inKey(run.slice(0, i) + [...run.slice(i)].map((c) => `${RAISED}⁺⁻`[LOWER_SIGNS.indexOf(c)]).join(""))) return `${run.slice(0, i)}_${plain(run.slice(i))}`;
    return run;
  });
}

/** Whether an answer or choice needs `mathForm`. Chemistry never does: "CO₂", "sp²" and "PO₄³⁻" stay as they are. */
export const hasMathNotation = (subject: string, texts: string[]) =>
  texts.some((t) => /[√∛]|10⁻?[⁰¹²³⁴⁵⁶⁷⁸⁹]/.test(t) || (subject === "Mathematics" && /[⁰¹²³⁴⁵⁶⁷⁸⁹]|\d[₀₁₂₃₄₅₆₇₈₉]/.test(t)));

/**
 * One way of writing for each expression, so that two of them can be compared. It never works anything out: "√300" is not "10√3".
 * `xIsTimes`: the key has a times sign, so "3 x 10" is a product. In "4x3y4" the x is a letter.
 * Brackets stay where they change the meaning: "√(x+1)", "x^(8y)", "√(2/2)". A space between two digits stays as well.
 */
export function mathForm(raw: string, normalize: (s: string) => string, xIsTimes: boolean): string {
  // The "~" keeps `normalize` from dropping the "a" of "a ^ 12" as an article
  const t = normalize(`~${spellOut(raw).trim()}`).slice(1)
    .replace(/\*\*/g, "^")
    .replace(new RegExp(`\\bto the (${ORDINALS.join("|")})\\b`, "g"), (_m, w: string) => `to the ${ORDINALS.indexOf(w) + 3}`)
    .replace(/\bto the ((?:power (?:of )?)?)minus (?=\d)/g, "to the $1-").replace(/\bminus\b/g, "-").replace(/\bplus\b/g, "+")
    .replace(/\s*\bto the (?:power (?:of )?)?(-?\d+)(?:st|nd|rd|th)?(?: power)?\b/g, "^$1")
    .replace(/\s*\bsquared\b/g, "^2").replace(/\s*\bcubed\b/g, "^3")
    .replace(/(?:\bthe )?\bcube root(?: of)?\b|cbrt/g, "∛")
    .replace(/(?:\bthe )?(?:\b|(?<=\d|pi))(?:square )?root(?: of)?\b|sqrt/g, "√")
    .replace(/,?\s*\(?(?:in )?\bbase (\d+)\)?$/, "_$1")
    .replace(/\btimes\b|[*·•⋅]/g, "×").replace(/÷/g, "/")
    .replace(xIsTimes ? /(\d)e\+?(?=-?\d+$)/ : /$^/, "$1×10^") // "1.3e7"
    .replace(xIsTimes ? /(\d)\s*x\s*(?=[\d√∛])/g : /(\d)\s*x\s*(?=[√∛])/g, "$1×")
    .replace(/(?<!\d)\s+|\s+(?!\d)/g, "")
    .replace(/\^\((-?\d+)\)(?![\d.])/g, "^$1")
    .replace(/([√∛])\((\d+(?:\.\d+)?|pi|[a-z])\)(?![\d.])/g, "$1$2");
  return t.replace(/(?<!\d)×(?!-)|×(?![\d-])/g, ""); // "2 × √3" is "2√3"; "2 × 3" keeps its sign
}

/** The same characters with the power or the base run together: "1015" for 10^15, "13237" for 1323_7, "x2" for x^2. */
export const lostNotation = (given: string, key: string) =>
  /[\^_]/.test(key) && given !== key && given.replace(/[\^_]/g, "") === key.replace(/[\^_]/g, "");
