const UP = "⁰¹²³⁴⁵⁶⁷⁸⁹", DOWN = "₀₁₂₃₄₅₆₇₈₉";
const plain = (t: string) => t.replace(/[⁰¹²³⁴-⁹]/g, (c) => String(UP.indexOf(c))).replace(/[₀-₉]/g, (c) => String(DOWN.indexOf(c)));
const NTH = ["zero", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
/** Raised and lowered characters: chemical formulas, charges, electron shells and powers. */
function raised(text: string): string {
  return text.replace(/ₓ/g, " x").replace(/\(OH\)₂/g, ", O H, taken twice").replace(/\bCa(?=,? O)|\bCa(?=O\b)/g, "C-A ")
    .replace(/\b(Na|Cl|K|H|Li|Ag|F|Br)([+-])(?=[.,;?)\s]|$)/g, (_, el, sign) => el + (sign === "+" ? "⁺" : "⁻"))
    .replace(/\b([A-Z])([a-z])(?=[⁰¹²³⁴-⁹]*[⁺⁻])/g, (_, a, b) => `${a}-${b.toUpperCase()}`)
    // a short pause keeps "e to the x, minus 2" and "x squared, y cubed" from running together
    .replace(/ˣ(?=\s*[–−+])/g, "ˣ,").replace(/([⁰¹²³⁴-⁹]) (?=[a-z][⁰¹²³⁴-⁹⁻])/g, "$1, ")
    .replace(/½/g, " one half").replace(/¾/g, " three fourths").replace(/(\d)√(?=\d)/g, "$1 root ").replace(/π(?=[.,?])/g, " pi")
    .replace(/\b(\d)([SPDF])([¹²³⁴-⁹])/g, (_, n, shell, k) => `${n} ${shell} ${plain(k)} `)
    .replace(/\bsp([²³])/g, (_, k) => `s-p ${plain(k)}`)
    .replace(/[₀-₉]+/g, plain)
    .replace(/(?<=[A-Za-z0-9)])([⁰¹²³⁴-⁹]*)([⁺⁻])(?![⁰¹²³⁴-⁹])/g, (_, n, sign, at, all) => `${/\d/.test(all[at - 1]) ? " " : ""}${plain(n)} ${sign === "⁺" ? "plus" : "minus"}`)
    .replace(/⁻([⁰¹²³⁴-⁹]+)/g, (_, n) => ` to the negative ${plain(n)}`)
    .replace(/([⁰¹²³⁴-⁹]+)/g, (m) => {
      if (m === "²" || m === "³") return m === "²" ? " squared " : " cubed ";
      const n = Number(plain(m));
      return ` to the ${NTH[n] ?? `${n}${n % 100 > 13 ? (["th", "st", "nd", "rd"][n % 10] ?? "th") : "th"}`} `;
    })
    .replace(/ˣ/g, " to the x").replace(/ +,/g, ",");
}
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
  [/\s*\[[^\]]+\](?=-\d)/g, ""],
  [/ \/ak-TIN-ee-umj(?=-225)/g, ""], [/ \[MAH-ree-ahf(?= are)/g, ""], [/ f(?=\[)/g, " "], [/(\d|\bn)™/g, "$1th"], [/£(?= of )/g, "f"], [/\s*\/D 3 D\]/g, ""],
  [/\b(copper|lead|tin|iron)\s*\([^)]*\)?\s*\/?\[?\1-(one|two|three|four)\]/gi, "$1 $2"],
  [/\s*\[(?:[A-Z]\.\s?)+(?:[A-Z][’']s)?\]/g, ""],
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
  // short forms the voice takes for words
  [/\bType IA\b/g, "Type one A"], [/\bHI(?= clouds)/g, "H one"], [/\bCRISPR\/Cas9\b/g, "CRISPR Cass 9"], [/\bSN 1987A\b/g, "S-N nineteen eighty-seven A"], [/\bNaCl\b/g, "N-A C-L"],
  [/\b(AD|AM|CO|EM|ER|REE|SIR|NAI|CME)(s?)\b/g, (_, w, s) => spell(w!) + (s ? "’s" : "")], [/\bamu\b/g, "A-M-U"], [/\bvs\b\.?/g, "versus"], [/\bab\b/g, "A-B"], [/\b3-4-5\b/g, "3, 4, 5"], [/\bReACT\b/g, "React"], [/\bRuBisCO\b/g, "Rubisco"], [/\bSNO\b/g, "Snow"], [/\bMAP(?= kinase)/g, "map"], [/\b1s\b/g, "1 S"], [/\b(\d+)00th\b/g, "$1 hundredth"],
  [/\bVSEPR\b/g, "vesper"], [/\bDIII-D\b/g, "D 3 D"], [/\bWWI[IL]\b/g, "World War Two"],
  [/\s*\(I\)/g, " one"], [/\s*\((?:II|Il|ll)\)/g, " two"], [/\s*\((?:III|Ill|lll)\)/g, " three"], [/\s*\(IV\)/g, " four"], [/\s*\(VI\)/g, " six"], [/\s*\(V\)/g, " five"],
  [/(?<=[a-z] )III\b/g, "three"], [/(?<=[a-z] )II\b/g, "two"], [/(?<=[a-z] )IV\b/g, "four"],
  // A letter A inside a sentence is a name ("angle A is"), not the word "a". "eh" is how the voice spells that sound.
  [/(?<=[a-z,]\s)A(?=\s)/g, "eh"], [/\ba(?= (?:equals|squared|cubed|plus|minus|times|to the (?:negative|[a-z]+th|\d+th)|be the number)\b)/g, "eh"], [/(?<=\b[fg] of )a(?= when\b)/g, "eh"], [/\ba(?= [=+] )/g, "eh"], [/(?<=square root of )a(?=\?)/g, "eh"],
  [/\b(?:(\d+)\/(?=[a-z]\b)|([a-z])\/(?=\d))/g, (_, a, b) => `${a ?? b} over `], [/(?<=\([-–−]?\d+),(?=[-–−]?\d+\))/g, ", "], [/\bNaH\b/g, "N-A H"],
  [/\bAuNPs\b/g, "A-U nanoparticles"], [/\bMt\. (?=[A-Z])/g, "Mount "], [/\b(\d)((?:[A-Z][a-z]?){2,})(?=[\s.,;?]|$)/g, (_, n, f) => `${n} ${f!.match(/[A-Z][a-z]?/g)!.map((p) => (p.length > 1 ? spell(p.toUpperCase()) : p)).join(" ")}`],
  [/(?<=phase )I\b/g, "one"],
];
/** Marks left behind by scanning. */
const SCAN: [RegExp, string][] = [
  [/^\s*1f(?=log\b)/, "If "], [/^\s*1f\b/, "If"], [/^\s*1(?=dentify\b)/, "I"], [/\bWhatis\b/g, "What is"], [/\bwhena\b/g, "when a"], [/-\n(?=[a-z])/g, "-"],
  // the minus signs of an equation; a dash without spaces, as in "10–20", is left alone
  [/(\b(?:\d+[a-z]?|[a-z]|parenthesis|squared|cubed|first|(?:four|fif|six|seven|eigh|nin|ten)th|half),?)\s+[–−]\s+(?=\d|[a-z]\b|√|one half)/g, "$1 minus "],
  [/(^|[\s(=])[–−]\s*(?=[a-z]\b|one half|√)/g, "$1negative "],
  [/^\s*~\s*/, ""], [/^\s*1(?=[A-Z][a-z])/, ""], [/\b([fg])(?=(?:of|inverse) )/g, "$1 "],
  [/((?:^|\n)\s*Y\)[^\n]*\n\s*)7\)/g, "$1Z)"],
  [/(\b(?:\d+[a-z]?|[a-z]|parenthesis|value|squared|cubed)[*>?”"’%°]*)\s*—\s*(?=\d|[a-z]\b)/g, "$1 minus "], [/(^|[\s(=])—\s?(?=\d|[a-z]\b)/g, "$1negative "],
];
const PARTS = ["", "", "half", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth", "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth", "eighteenth", "nineteenth", "twentieth"];
/** "5 over 6" is read "five sixths". A text with larger denominators keeps "over" throughout, so its numbers sound alike. */
function fractions(t: string): string {
  const FRACTION = /\b(\d+) over (\d+)\b(?![.,]?\d)/g;
  t = t.replace(/\b50 over 50\b/g, "50 50");
  if ([...t.matchAll(FRACTION)].some((m) => !PARTS[Number(m[2])])) return t;
  return t.replace(FRACTION, (_, a, b) => `${a === "1" ? "one" : a} ${a === "1" ? PARTS[Number(b)] : b === "2" ? "halves" : `${PARTS[Number(b)]}s`}`)
    .replace(/(\d and (?:one|\d+) [a-z]+) and (?=\d+ and (?:one|\d+) [a-z])/g, "$1, and "); // two mixed numbers
}
/** Words written alike but said two ways. The endings (useverb) are never heard: pronunciations.json gives their sounds. */
const TWO_WAYS: [RegExp, string][] = [
  [/\bclose(?= (?:parenthesis|absolute))/g, "closeverb"], [/(?<=temperature )increases(?= affect)/g, "increasesnoun"], [/^((?:[W-Z]|\d)\. )Lead\b(?=;?$)/, "$1Leadmetal"], [/\b([Ll])ead(?= two\b|['’]s atomic)/g, "$1eadmetal"],
  [/(?<!\b(?:energy|for|its|residential) )\buse\b(?! of\b)/g, "useverb"], [/(?<!\bnew )\buses\b/g, "usesverb"], [/\blive(?= simultaneously)/g, "liveverb"],
  [/\bseparate(?= them| during| independently)|(?<=chromatids )separate\b/g, "separateverb"],
  [/(?<!\b(?:[Aa]n|sudden|percent|percentage|kelvin) )\bincrease\b/g, "increaseverb"], [/(?<!\b(?:[Aa]|[Tt]his) )\bdecrease\b/g, "decreaseverb"],
  [/\btransport(?= electrons)/g, "transportverb"], [/(?<=system |circulation )transports\b/g, "transportsverb"], [/(?<=efficiently )conduct\b/g, "conductverb"], [/(?<=longer )conducts\b/g, "conductsverb"],
  [/(?<=brain )coordinates\b/g, "coordinatesverb"], [/^Aa(?= and pahoehoe)/, "Aalava"], [/(?<=lunar )maria\b/g, "mariaseas"], // the letter A, not the word "a"
  [/(?<=\b[A-Z]-)A\b/g, "eh"], [/\bA(?= B O 3)|(?<=“)A(?= is a subset)/g, "eh"],
  [/\bSIX\b/g, "six"], [/\btype I\b/g, "type one"], [/\bCu\b/g, "C-U"], [/\bAr\b/g, "A-R"], [/\bRAM\b/g, "ram"], [/\bBepiColombo\b/g, "Bepicolombo"],
  [/\b(?!20\d\d)([2-9])(\d{3})(?=%|\b(?!-))/g, "$1,$2"], // not a year: "4096" would be said "forty ninety-six"
  [/\bFermat’s/g, "Fermats"], [/\bMt\b\.?(?= [A-Z])/g, "Mount"],
];
/** Coordinates: "(2, negative 5)" is read "2 comma negative 5". */
const points = (t: string) => t.replace(/(\d\)) and (?=\((?:negative )?\d)/g, "$1, and ").replace(/\(((?:negative )?(?:\d+(?:\.\d+)?|[a-z])(?:, (?:negative )?(?:\d+(?:\.\d+)?|[a-z]))+)\)/g, (_, p) => p.replaceAll(",", " comma"));
const apply = (t: string, rules: [RegExp, string | ((...m: string[]) => string)][]) => rules.reduce((s, [re, rep]) => s.replace(re, rep as string), t);

export function speechify(text: string): string[] {
  // Each choice starts a new line; other line breaks are only where the printed page wrapped.
  const flat = apply(raised(text), SCAN).replace(/(?<!\([^()\n]*,)\n(?=\s*(?:[WXYZ]|\d)\))/g, " ¶ ").replace(/\n/g, " ");
  let t = apply(flat.split("¶").map((line) => apply(line.trim(), NOTES)).join(" ¶ "), LETTERS).replace(/ {2,}/g, " ").replace(/ +(?=[,.;:?])/g, "");
  for (const [re, rep] of SUB) t = t.replace(re, rep);
  t = points(fractions(t)).replace(/\b([fg])\(([a-z])\)/g, "$1 of $2");
  t = t.replace(/(^|\s|¶)([WXYZ])\)\s*/g, "$1$2. ").replace(/(^|¶\s*|[;:.?]\s+)(\d)\)\s+/g, "$1$2. ");
  // chemical formulas such as H2O or C6H12O6 are spelled out, two-letter elements too: "Fe" would be said "fee"
  t = t.replace(/\b(?:[A-Z][a-z]?\d*){1,6}\b/g, (tok) => (/\d/.test(tok) ? (tok.match(/[A-Z][a-z]?|\d+/g) ?? [tok]).map((p) => (/[a-z]/.test(p) ? p.toUpperCase().split("").join("-") : p)).join(" ") : tok));
  // Short segments keep the voice model within its input limit and give natural pauses.
  return t.split(/¶|(?<=[.?!;:])(?<!\b(?:Mrs?|Ms|Dr|St|vs|[A-Z]\.[A-Z])\.)\s+(?=[A-Z0-9])/).flatMap((s) => {
    const words = s.trim().split(/\s+/).filter(Boolean);
    const out: string[] = [];
    while (words.length) out.push(words.splice(0, words.length > 45 ? 35 : 45).join(" ")); // no stray last word or two
    return out;
  }).reduce<string[]>((parts, p) => {
    // keep a bare choice letter with its choice
    const last = parts.at(-1);
    if (last && /^([WXYZ]|\d)\.$/.test(last)) parts[parts.length - 1] = `${last} ${p}`;
    else parts.push(p);
    return parts;
  }, [])
    // found by listening back: a choice that is one letter needs its full stop, and 80 and 88 a short pause before it
    .map((p) => p.replace(/^([WXYZ]\. (?:[A-Z]|.* eh))$/, "$1.").replace(/^(Team \w+) (80|88)\.$/, "$1, $2.")).map((p) => apply(p, TWO_WAYS));
}
