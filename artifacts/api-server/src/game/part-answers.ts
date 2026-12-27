import { loose, type Normalize } from "./item-names";
import type { Question } from "./types";

/**
 * Questions whose answer has several parts, chosen by reading each question. "|" separates ways to write one part.
 * Here the question asks for a plain pair or set, so the parts count in any order.
 */
export const ANY_ORDER: Record<string, string[]> = {
  "S11-R03-B14": ["-8", "15"],
  "S11-R07-B16": ["zinc", "silver"],
  "S11-R08-B05": ["-1/2|-0.5|-.5", "2"],
  "S11-R08-B07": ["Venus", "Mercury"],
  "S11-R10-B12": ["mercury", "bromine"],
  "S11-R10-TU01": ["2", "5", "11"],
  "S11-R11-B11": ["Uranus", "Venus"],
  "S11-R14-TU10": ["sulfur", "nitrogen"],
  "S11-R15-B18": ["spiral|spirals|spiral galaxies", "elliptical|ellipticals|elliptical galaxies"],
  "S11-R16-TU11": ["xylem", "phloem"],
  "S11-R17-TU06": ["iron", "sulfur"],
  "S12-R01-TU05": ["Mars", "Jupiter"],
  "S12-R02-TU07": ["oil|petroleum", "natural gas|methane"],
  "S12-R02-TU15": ["Mercury", "Venus"],
  "S12-R03-B15": ["oxygen", "silicon"],
  "S12-R05-B20": ["hydrogen|H", "nitrogen|N"],
  "S12-R05-TU21": ["-8", "-1", "1"],
  "S12-R07-B18": ["chloride|Cl⁻", "sodium|Na⁺"],
  "S12-R08-B09": ["magnesium", "iron"],
  "S12-R08-B21": ["March", "September"],
  "S12-R08-TU12": ["carbon", "hydrogen"],
  "S12-R12-B14": ["32", "53"],
  "S12-R16-TU05": ["H₃O⁺", "OH⁻"],
  "S12-R16-TU18": ["-1", "13"],
  "S13-R01-TU10": ["carbon dioxide|CO₂", "water|steam|H₂O"],
  "S13-R01-TU14": ["1", "3"],
  "S13-R01-TU19": ["nickel", "iron"],
  "S13-R03-B14": ["-1/3", "5"],
  "S13-R03-TU04": ["proton|protons", "neutron|neutrons"],
  "S13-R03-TU23": ["iron", "magnesium"],
  "S13-R04-B05": ["-18", "12"],
  "S13-R07-TU06": ["nitrogen", "oxygen"],
  "S13-R08-B06": ["Venus", "Mars"],
  "S13-R10-B05": ["protons|proton", "electrons|electron"],
  "S13-R12-B14": ["5", "8"],
  "S13-R14-B03": ["44", "56"],
  "S13-R15-B06": ["-11", "14"],
  "S13-R15-B18": ["stratosphere", "mesosphere"],
  "S13-R16-B09": ["2", "0"],
  "S13-R16-TU09": ["2", "3", "5"],
  "S14-R01-B10": ["copper", "oxygen"],
  "S14-R03-TU17": ["genus", "species"],
  "S14-R04-TU18": ["Earth", "Mars"],
  "S14-R06-B17": ["red", "green"],
  "S14-R06-TU08": ["protons|proton", "neutrons|neutron"],
  "S14-R10-B07": ["44", "56"],
  "S14-R10-TU12": ["carbon dioxide|CO₂", "water|H₂O"],
  "S14-R13-TU10": ["-3", "13"],
  "S15-R01-B05": ["-2/7", "2"],
  "S15-R04-B02": ["-32", "15"],
  "S15-R05-B14": ["2", "0"],
  "S15-R06-B03": ["-7", "9"],
  "S15-R06-B07": ["Plantae|plants", "Fungi|funguses"],
  "S15-R08-TU13": ["sulfuric acid", "nitric acid"],
  "S16-R04-TU05": ["guanine|G", "adenine|A"],
  "S16-R07-B03": ["up", "down"],
};

const SMALLEST = "smallest|minimum|min|least|lowest", LARGEST = "largest|maximum|max|greatest|highest";

/** Here the question sets the order. The parts count in that order, or in any order when each has its label: [label, part]. */
export const SET_ORDER: Record<string, [string, string][]> = {
  "S11-R10-B10": [["anode", "zinc"], ["cathode", "manganese oxide"]],
  "S11-R11-B02": [["sum|sum of the roots", "3"], ["product|product of the roots", "-7/4|-1 3/4|-1.75"]],
  "S11-R11-TU02": [[SMALLEST, "0"], [LARGEST, "7"]],
  "S11-R14-B18": [["", "Mercury"], ["", "Mars"], ["", "Venus"], ["", "Earth"]],
  "S11-R16-TU09": [[SMALLEST, "3"], [LARGEST, "7"]],
  "S12-R06-B02": [["mean|average", "5.5|5 1/2|11/2"], ["median", "6"]],
  "S12-R14-B10": [["eon", "Phanerozoic"], ["era", "Paleozoic"]],
  "S13-R01-B14": [["slope|m", "5/2|2 1/2|2.5"], ["y-intercept|b", "28"]],
  "S13-R04-B15": [["high tides|high tide|high", "2"], ["low tides|low tide|low", "2"]],
  "S13-R13-TU08": [[LARGEST, "11"], [SMALLEST, "0"]],
  "S13-R14-B08": [["ethane", "alkane|alkanes"], ["ethylene|ethene", "alkene|alkenes"]],
  "S13-R14-B23": [["sigma|sigma bonds", "2"], ["pi|pi bonds", "2"]],
  "S13-R17-TU15": [[SMALLEST, "3"], [LARGEST, "9"]],
  "S14-R03-B01": [["mean|average", "6"], ["median", "6.5|6 1/2|13/2"]],
  "S14-R13-TU21": [["single|single bonds", "8"], ["double|double bonds", "0"]],
  "S15-R01-TU12": [["before", "first quarter"], ["after", "full|full moon"]],
  "S16-R07-B10": [["absolute value", "30"], ["angle", "61|61 degrees|61°"]],
  "S16-R07-B16": [["horizontal|horizontal asymptote", "1"], ["vertical|vertical asymptote", "1"]],
  "S16-R08-B17": [["radius", "2√10"], ["center", "(-5, 2)|x = -5 and y = 2|x = -5, y = 2"]],
};

/** What may stand between two parts. "¦" is a comma. "1/3" is a fraction, so a slash only separates words. */
const JOIN = /^(?:\s|¦|\/(?! ?-?\d)|&|and\b|then\b|- (?!\d))+/;
/** "x = 5 or x = -3" is how the roots of an equation, or possible values, are often given. */
const JOIN_OR = /^(?:\s|¦|\/(?! ?-?\d)|&|and\b|then\b|or\b|- (?!\d))+/;

/**
 * "right" when the answer names every part once, in an order that counts. "wrong" when the question sets the order and the parts
 * come in another one without labels. "unclear" when only some have labels ("6 median, 6.5"), or a name is misspelled. Null when it is something else.
 */
export function partAnswer({ id, speech }: Question, given: string, close: (a: string, b: string) => boolean, normalize: Normalize): "right" | "wrong" | "unclear" | null {
  const set = ANY_ORDER[id], labeled = SET_ORDER[id], join = set && /^solve\b|\bpossible\b/i.test(speech) ? JOIN_OR : JOIN;
  if (!set && !labeled) return null;
  const plain = (s: string) => {
    const whole = s.replace(/\s+/g, " ").replace(/ ?[,;] ?/g, "¦").replace(/(\d)\s*½/g, "$1 1/2").replace(/½/g, "1/2").replace(/(\d)\s*¾/g, "$1 3/4").replace(/±\s*(\d+)/g, "-$1¦$1")
      .replace(/(?: ?\* ?| )?(?:\bthe )?(?:sqrt|\bsquare root of) ?\(? ?(\d+)\)?/gi, "√$1");
    return loose(whole, normalize).replace(/\s*=\s*|\b(is|are|of)\b/g, " ").replace(/\s+/g, " ").trim();
  };
  const forms: { text: string; part: number; label: boolean }[] = [];
  (set ?? labeled!.map(([, value]) => value)).forEach((values, part) => values.split("|").map(plain).forEach((value) => {
    forms.push({ text: value, part, label: false });
    if (set && /^-?[\d.]/.test(value)) forms.push({ text: `x ${value}`, part, label: false });
    for (const label of labeled?.[part]![0] ? labeled[part]![0].split("|").map(plain) : [])
      forms.push({ text: `${label} ${value}`, part, label: true }, { text: `${value} ${label}`, part, label: true });
  }));

  const count = (set ?? labeled!).length, results = new Set<string>();
  const walk = (rest: string, used: number[], labels: number) => {
    if (!rest) {
      if (used.length < count) return;
      const inOrder = used.every((part, i) => part === i);
      results.add(set || labels === count || (inOrder && !labels) ? "right" : labels ? "unclear" : "wrong");
      return;
    }
    const start = rest.replace(/^an? (?=..)/, "");
    for (const { text, part, label } of forms) for (const from of new Set([rest, start])) {
      if (used.includes(part) || !from.startsWith(text)) continue;
      const after = from.slice(text.length);
      if (text === "a" && /^ (?!and\b)[a-z]{2}/.test(after)) continue; // "a guanine" does not name adenine
      if (!after || join.test(after)) walk(after.replace(join, ""), [...used, part], labels + Number(label));
    }
  };
  const text = plain(given);
  walk(text, [], 0);
  for (const result of ["right", "unclear", "wrong"] as const) if (results.has(result)) return result;
  if (!set) return null;

  const pieces = given.split(/[,;/&]|\band\b/i).map(plain).filter(Boolean);
  const fits = (left: string[], used: number[]): boolean =>
    !left.length || forms.some(({ text: name, part }) => !used.includes(part) && (left[0] === name || (/[a-z]/.test(name) && close(left[0]!, name))) && fits(left.slice(1), [...used, part]));
  return pieces.length === count && fits(pieces, []) ? "unclear" : null;
}
