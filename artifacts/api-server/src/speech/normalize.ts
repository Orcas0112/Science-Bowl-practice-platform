/** Turns printed question text into what a moderator would say aloud. The stored question is never changed. */
const SUB: [RegExp, string][] = [
  [/°\s*C\b/g, " degrees Celsius"], [/°\s*F\b/g, " degrees Fahrenheit"], [/°/g, " degrees"],
  [/[µμ]m\b/g, " micrometers"], [/[µμ]/g, "micro"], [/π/g, " pi "], [/√\s*/g, " the square root of "], [/\bsqrt\b/gi, " the square root of "],
  [/≥/g, " greater than or equal to "], [/≤/g, " less than or equal to "], [/≠/g, " not equal to "], [/≈/g, " approximately "],
  [/±/g, " plus or minus "], [/×\s*10\s*\^?\s*([-−]?\d+)/g, " times ten to the $1 "], [/×/g, " times "], [/÷/g, " divided by "], [/=/g, " equals "],
  [/(\d)\s*\+\s*(\w)/g, "$1 plus $2"], [/(\s)[-−–](\d)/g, "$1negative $2"], [/(\d|\b[a-z]\b)\s+[-−–]\s+(\d|\b[a-z]\b)/g, "$1 minus $2"],
  [/Δ/g, " delta "], [/λ/g, " lambda "], [/Ω/g, " ohms "], [/θ/g, " theta "],
  [/²/g, " squared"], [/³/g, " cubed"], [/\^\s*2\b/g, " squared"], [/\^\s*3\b/g, " cubed"], [/\^\s*\(?([-−]?\w+)\)?/g, " to the power $1"],
  [/\b(\d+)\s+(\d+)\s*\/\s*(\d+)\b/g, "$1 and $2 over $3"], [/(\d)\s*\/\s*(\d)/g, "$1 over $2"],
  [/\bm\/s squared\b/g, "meters per second squared"], [/\bm\/s\b/g, "meters per second"], [/\bkm\/h\b/g, "kilometers per hour"],
  [/(\d)\s*kg\b/g, "$1 kilograms"], [/(\d)\s*km\b/g, "$1 kilometers"], [/(\d)\s*cm\b/g, "$1 centimeters"], [/(\d)\s*mm\b/g, "$1 millimeters"],
  [/₀/g, " 0"], [/₁/g, " 1"], [/₂/g, " 2"], [/₃/g, " 3"], [/₄/g, " 4"],
];

export function speechify(text: string): string[] {
  let t = text.replace(/\n(?=\s*[WXYZ]\))/g, " ¶ ").replace(/\n(?=\s*\d\))/g, " ¶ ").replace(/\n/g, " ");
  for (const [re, rep] of SUB) t = t.replace(re, rep);
  t = t.replace(/(^|\s|¶)([WXYZ])\)\s*/g, "$1$2. ").replace(/(^|\s)(\d)\)\s+/g, "$1$2. ");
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
  }, []);
}
