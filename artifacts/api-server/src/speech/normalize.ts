/** Turns printed question text into what a moderator would say aloud. The stored question is never changed. */
const SUB: [RegExp, string][] = [
  [/°\s*C\b/g, " degrees Celsius"], [/°\s*F\b/g, " degrees Fahrenheit"], [/°/g, " degrees"],
  [/[µμ]m\b/g, " micrometers"], [/[µμ]/g, "micro"], [/π/g, " pi "], [/√\s*/g, " the square root of "], [/\bsqrt\b/gi, " the square root of "],
  [/≥/g, " greater than or equal to "], [/≤/g, " less than or equal to "], [/≠/g, " not equal to "], [/≈/g, " approximately "],
  [/±/g, " plus or minus "], [/×\s*10\s*\^?\s*([-−]?\d+)/g, " times ten to the $1 "], [/×/g, " times "], [/÷/g, " divided by "], [/=/g, " equals "],
  [/(\d)\s*\+\s*(\w)/g, "$1 plus $2"], [/([\s(])[-−–](\d)/g, "$1negative $2"], [/(\d|\b[a-z]\b)\s+[-−–]\s+(\d|\b[a-z]\b)/g, "$1 minus $2"],
  [/Δ/g, " delta "], [/λ/g, " lambda "], [/Ω/g, " ohms "], [/θ/g, " theta "],
  [/²/g, " squared"], [/³/g, " cubed"], [/\^\s*2\b/g, " squared"], [/\^\s*3\b/g, " cubed"], [/\^\s*\(?([-−]?\w+)\)?/g, " to the power $1"],
  [/\b(\d+)\s+(\d+)\s*\/\s*(\d+)\b/g, "$1 and $2 over $3"], [/(\d)\s*\/\s*(\d)/g, "$1 over $2"],
  [/\bm\/s squared\b/g, "meters per second squared"], [/\bm\/s\b/g, "meters per second"], [/\bkm\/h\b/g, "kilometers per hour"],
  [/(\d)\s*kg\b/g, "$1 kilograms"], [/(\d)\s*km\b/g, "$1 kilometers"], [/(\d)\s*cm\b/g, "$1 centimeters"], [/(\d)\s*mm\b/g, "$1 millimeters"],
  [/₀/g, " 0"], [/₁/g, " 1"], [/₂/g, " 2"], [/₃/g, " 3"], [/₄/g, " 4"],
];

/**
 * Pronunciation notes such as "Chitin [KYE-tin]" are for a human reader and must not be read out.
 * Scanning often turned a bracket into "/", "f", "|", ";" or "J", so those forms are matched too.
 */
const NOTE = "[A-Za-z0-9é' –—-]";
const NOTES: [RegExp, string][] = [
  [/ \/ak-TIN-ee-umj(?=-225)/g, ""], [/ \[MAH-ree-ahf(?= are)/g, ""], [/ f(?=\[)/g, " "], [/(\d|\bn)™/g, "$1th"], [/£(?= of )/g, "f"], [/\s*\/D 3 D\]/g, ""],
  [/\b(copper|lead|tin|iron)\s*\([^)]*\)?\s*\/?\[?\1-(one|two|three|four)\]/gi, "$1 $2"],
  [/\s*\[(?:[A-Z]\.)+\]/g, ""],
  [new RegExp(`\\s*\\/?\\[+(?!f ?inverse|IUPAC|daho)\\/?\\s*[A-Za-z0-9]${NOTE}{1,60}?(?:\\/?\\]+\\|?|\\||\\/(?=[;,\\s])|\\[(?=[;:.?]|$)|(?=[;?]|$)|\\s?J(?=[a-z]))`, "g"), " "],
  // the same with a damaged opening or closing mark; these need a hyphen, so ordinary slashes are left alone
  [/\s*[/|]\s*[A-Za-z0-9][A-Za-z']*(?:[ -]+[A-Za-z']+)*(?:\]\|?|\||\[(?=[;:.?]|$)|\/(?=[;,\s]))/g, " "],
  [/\s*[/[][A-Za-z]+(?:-\s?[A-Za-z]+)+[fj](?=[;\s]|-\d|$)/g, " "],
  [/\sf[A-Za-z]?\s?[A-Za-z]*(?:-\s?[A-Za-z]+)+\]/g, " "],
  [/[[\]|]/g, " "],
];
/** Spelled out letter by letter; the voice would otherwise say them as words ("at-p", "doh"). */
const SPELL = /\b(?:AA|AB|ABO|ADMX|ADP|AMU|ATP|AU|COOH|DOE|EPA|FAD|HU|IPS|ITCZ|LED|NADP?H?|NH|OH|SI|TEM)\b/g;
const spell = (w: string) => w.split("").join("-");
const SHAPE = `(?:${["triangle", "quadrangle", "rectangle", "angle", "square", "segment", "side", "arc", "chord", "ray", "line", "diagonal", "quadrilateral", "trapezoid", "parallelogram", "rhombus", "kite", "polygon", "pentagon", "hexagon", "octagon", "circle", "plane", "point", "vertice", "base", "altitude", "median", "radiu", "diameter", "length"]
  .map((w) => `[${w[0]!.toUpperCase()}${w[0]}]${w.slice(1)}`).join("|")})s?`;
const LETTERS: [RegExp, string | ((...m: string[]) => string)][] = [
  // "square ABCD", and further names in a list such as "sides AB, BC and CD"
  [new RegExp(`\\b(${SHAPE}(?: of)? )([A-Z]{2,6}(?:(?:,? and |, )[A-Z]{2,6})*)\\b`, "g"), (_, shape, names) => shape + names!.replace(/[A-Z]{2,}/g, spell)],
  [SPELL, spell],
  [/\bVSEPR\b/g, "vesper"], [/\bDIII-D\b/g, "D 3 D"], [/\bWWI[IL]\b/g, "World War Two"],
  [/\s*\(I\)/g, " one"], [/\s*\((?:II|Il|ll)\)/g, " two"], [/\s*\((?:III|Ill|lll)\)/g, " three"], [/\s*\(IV\)/g, " four"], [/\s*\(VI\)/g, " six"], [/\s*\(V\)/g, " five"],
  [/(?<=[a-z] )III\b/g, "three"], [/(?<=[a-z] )II\b/g, "two"], [/(?<=[a-z] )IV\b/g, "four"],
  // A letter A inside a sentence is a name ("angle A is"), not the word "a". "eh" is how the voice spells that sound.
  [/(?<=[a-z,]\s)A(?=\s)/g, "eh"], [/\ba(?= (?:equals|squared|cubed|plus|minus|times)\b)/g, "eh"],
];
/** Marks left behind by scanning. */
const SCAN: [RegExp, string][] = [
  [/^\s*1f(?=log\b)/, "If "], [/^\s*1f\b/, "If"], [/^\s*1(?=dentify\b)/, "I"], [/\bWhatis\b/g, "What is"], [/\bwhena\b/g, "when a"], [/-\n(?=[a-z])/g, "-"],
  [/^\s*~\s*/, ""], [/^\s*1(?=[A-Z][a-z])/, ""], [/\b([fg])(?=(?:of|inverse) )/g, "$1 "],
  [/((?:^|\n)\s*Y\)[^\n]*\n\s*)7\)/g, "$1Z)"],
  [/(\b(?:\d+[a-z]?|[a-z]|parenthesis|value|squared|cubed)[*>?”"’%°]*)\s*—\s*(?=\d|[a-z]\b)/g, "$1 minus "], [/(^|[\s(=])—\s?(?=\d|[a-z]\b)/g, "$1negative "],
];
const apply = (t: string, rules: [RegExp, string | ((...m: string[]) => string)][]) => rules.reduce((s, [re, rep]) => s.replace(re, rep as string), t);

export function speechify(text: string): string[] {
  // Each choice starts a new line; other line breaks are only where the printed page wrapped.
  const flat = apply(text, SCAN).replace(/\n(?=\s*(?:[WXYZ]|\d)\))/g, " ¶ ").replace(/\n/g, " ");
  let t = apply(flat.split("¶").map((line) => apply(line.trim(), NOTES)).join(" ¶ "), LETTERS).replace(/ {2,}/g, " ").replace(/ +(?=[,.;:?])/g, "");
  for (const [re, rep] of SUB) t = t.replace(re, rep);
  t = t.replace(/(^|\s|¶)([WXYZ])\)\s*/g, "$1$2. ").replace(/(^|¶\s*|[;:.?]\s+)(\d)\)\s+/g, "$1$2. ");
  // chemical formulas such as H2O or C6H12O6 are spelled out
  t = t.replace(/\b(?:[A-Z][a-z]?\d*){1,6}\b/g, (tok) => (/\d/.test(tok) ? (tok.match(/[A-Z][a-z]?|\d+/g) ?? [tok]).join(" ") : tok));
  // Short segments keep the voice model within its input limit and give natural pauses.
  return t.split(/¶|(?<=[.?!;:])\s+(?=[A-Z0-9])/).flatMap((s) => {
    const words = s.trim().split(/\s+/).filter(Boolean);
    const out: string[] = [];
    for (let i = 0; i < words.length; i += 35) out.push(words.slice(i, i + 35).join(" "));
    return out;
  }).reduce<string[]>((parts, p) => {
    // keep a bare choice letter with its choice
    const last = parts.at(-1);
    if (last && /^([WXYZ]|\d)\.$/.test(last)) parts[parts.length - 1] = `${last} ${p}`;
    else parts.push(p);
    return parts;
  }, [])
    // found by listening back: a choice that is one letter needs its full stop, and 88 a short pause before it
    .map((p) => p.replace(/^([WXYZ]\. (?:[A-Z]|.* eh))$/, "$1.").replace(/^(Team \w+) 88\.$/, "$1, 88."));
}
