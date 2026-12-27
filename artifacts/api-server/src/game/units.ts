/** Units: the one a question asks for, and the one a player adds to a number. */

/** Full names, as questions print them, then short forms that only players type. */
const NAMES: Record<string, [string, string]> = {
  meter: ["meter meters metre metres", "m"], centimeter: ["centimeter centimeters", "cm"], millimeter: ["millimeter millimeters", "mm"], kilometer: ["kilometer kilometers", "km"], nanometer: ["nanometer nanometers", "nm"],
  foot: ["foot feet", "ft"], inch: ["inch inches", "in"], mile: ["mile miles", "mi"], yard: ["yard yards", "yd"], parsec: ["parsec parsecs", "pc"], au: ["au", ""],
  second: ["second seconds", "s sec secs"], minute: ["minute minutes", "min mins"], hour: ["hour hours", "h hr hrs"], day: ["day days", ""], year: ["year years", "yr yrs"], month: ["month months", ""],
  joule: ["joule joules", "j"], kilojoule: ["kilojoule kilojoules", "kj"], watt: ["watt watts", "w"], newton: ["newton newtons", "n"], pascal: ["pascal pascals", "pa"], atmosphere: ["atmosphere atmospheres", "atm"],
  liter: ["liter liters litre litres", "l"], milliliter: ["milliliter milliliters", "ml"], gram: ["gram grams", "g"], kilogram: ["kilogram kilograms", "kg"], mole: ["mole moles", "mol"], millimole: ["millimole millimoles", "mmol"], millimolar: ["millimolar", ""],
  kelvin: ["kelvin kelvins", "k"], degree: ["degree degrees", "° deg"], celsius: ["celsius", "c"], fahrenheit: ["fahrenheit", "f"], radian: ["radian radians", "rad"], revolution: ["revolution revolutions", "rev"],
  volt: ["volt volts", "v"], millivolt: ["millivolt millivolts", "mv"], ampere: ["ampere amperes amp amps", "a"], ohm: ["ohm ohms", "ω"], hertz: ["hertz", "hz"], decibel: ["decibel decibels", "db"],
  dollar: ["dollar dollars", "$"], cent: ["cent cents", "¢"], percent: ["percent percentage", "%"], pound: ["pound pounds", "lb lbs"], kilocalorie: ["kilocalorie kilocalories", "kcal"],
};
const FULL = new Map<string, string>(), ANY = new Map<string, string>();
for (const [unit, [full, short]] of Object.entries(NAMES)) for (const [list, isFull] of [[full, true], [short, false]] as const)
  for (const word of list.split(" ").filter(Boolean)) { ANY.set(word, unit); if (isFull) FULL.set(word, unit); }

/** One spelling for a unit: "m/s²", "meters per second squared" and "meters per second per second" are "meter per second^2". Null when it is not a unit. */
function unitName(text: string, words: Map<string, string>): string | null {
  const tokens = text.toLowerCase().replace(/²|\^ ?2\b/g, " squared ").replace(/³|\^ ?3\b/g, " cubed ").replace(/\bper cent\b/g, "percent").replace(/\bmph\b/g, "miles per hour").replace(/\b(kph|kmh|kmph)\b/g, "km per hour")
    .replace(/\bastronomical units?\b/g, "au").replace(/\//g, " per ").replace(/°(?=\S)/g, "° ").replace(/[-·*.]/g, " ").trim().split(/\s+/);
  const out: string[] = [];
  let power = "";
  for (const token of tokens) {
    if (/^(square|sq|cubic|cu)$/.test(token) && !power) { power = /^s/.test(token) ? "^2" : "^3"; continue; }
    if (/^(squared|cubed)$/.test(token)) { if (!out.length || /per$|\^/.test(out.at(-1)!)) return null; out.push(out.pop() + (token === "squared" ? "^2" : "^3")); continue; }
    if (token === "per") { if (!out.length || power || out.at(-1) === "per") return null; out.push(token); continue; }
    const unit = words.get(token);
    if (!unit) return null;
    out.push(unit + power);
    power = "";
  }
  if (!out.length || power || out.at(-1) === "per") return null;
  return out.join(" ").replace(/\bdegree (?=celsius|fahrenheit|kelvin)/g, "").replace(/ per (\w+) per \1$/, " per $1^2");
}

/** The units the question asks for: "In meters per second, what is...", "How many feet...", "To the nearest gram...", "what is the degree measure...". */
export function askedUnits(speech: string): Set<string> {
  const sentences = speech.replace(/\s*\[[^\]]*\]/g, "").replace(/\s+/g, " ").replace(/- (?=[a-z])/g, "-").split(/(?<=[.?!]) (?=[A-Z])/);
  const asking = sentences.filter((s, i) => i === sentences.length - 1 || /\?$/.test(s)).join(" ");
  const found = new Set<string>();
  if (/\bpower of (10|ten)\b|\braised to what power\b/i.test(asking)) return found; // the answer is the power, not a quantity
  const start = /(?<!measured )\b(?:in|how many(?: additional)?|number of|(?:nearest|significant figures? (?:and )?in)(?: whole)?(?: (?:tenth|hundredth) of an?)?(?: \d+| hundred)?|what|as an?)\s+/gi;
  for (const m of asking.matchAll(start)) {
    const words = asking.slice(m.index + m[0].length).split(/[,?;:]|\.(?= |$)/)[0]!.split(" ").slice(0, 7);
    for (let n = words.length; n > 0; n--) {
      const unit = unitName(words.slice(0, n).join(" "), FULL);
      if (unit) { found.add(unit); break; }
    }
  }
  if (/\bdegree measure\b/i.test(asking)) found.add("degree");
  if (/\bpercent(age)? (increase|discount|decrease)\b|\b(mole|mass) percent\b/i.test(asking)) found.add("percent");
  return found;
}

/** The answer without its unit, when that is the unit the question asks for. Null when there is no unit, or another one. */
export function withoutUnit(speech: string, given: string): string | null {
  const text = given.normalize("NFC").trim().replace(/[.!?]+$/, "");
  if (!/[a-z%°$¢Ω]/i.test(text)) return null;
  const asked = askedUnits(speech);
  if (!asked.size) return null;
  if (asked.has("dollar")) {
    const cents = text.match(/^(.*\S) dollars? (?:and )?(\S.*) cents?$/i);
    if (cents && /^\d+$/.test(cents[1]!) && /^\d\d$/.test(cents[2]!)) return `${cents[1]}.${cents[2]}`;
    if (/^\$ ?\d/.test(text)) return text.replace(/^\$ ?/, "").replace(/ ?dollars?$/i, "");
  }
  for (let i = 1; i < text.length; i++) {
    if (!/[\s\d)π½¼¾⅓⅔]/.test(text[i - 1]!) || !/[a-z%°¢Ω]/i.test(text[i]!)) continue;
    if (/^M(V|W|J|Pa|Hz)\b/.test(text.slice(i))) continue; // mega, not milli
    const unit = unitName(text.slice(i), ANY);
    if (unit && (asked.has(unit) || (unit === "degree" && (asked.has("celsius") || asked.has("fahrenheit"))))) return text.slice(0, i).trim() || null;
  }
  return null;
}
