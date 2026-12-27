/** What the symbol buttons do to the text of an answer. The grading reads everything they write; see math-notation.ts on the server. */

export const SYMBOLS = [
  { id: "squared", face: "x²", name: "Squared" },
  { id: "cubed", face: "x³", name: "Cubed" },
  { id: "power", face: "xⁿ", name: "Power" },
  { id: "root", face: "√", name: "Square root" },
  { id: "cube-root", face: "∛", name: "Cube root" },
  { id: "fraction", face: "a/b", name: "Fraction" },
  { id: "pi", face: "π", name: "Pi" },
  { id: "times", face: "×", name: "Times" },
  { id: "divide", face: "÷", name: "Divided by" },
  { id: "minus", face: "−", name: "Minus" },
  { id: "plus-minus", face: "±", name: "Plus or minus" },
  { id: "open", face: "(", name: "Open bracket" },
  { id: "close", face: ")", name: "Close bracket" },
  { id: "right", face: "→", name: "Move right" },
] as const;
export type SymbolId = (typeof SYMBOLS)[number]["id"];

/** Put `text` in place of what is between `from` and `to`, then place the cursor. */
export interface Edit { from: number; to: number; text: string; cursor: number }

const count = (s: string, c: string) => s.split(c).length - 1;
const balanced = (s: string) => count(s, "(") === count(s, ")");

/** A ")" where one is already waiting steps over it, unless an open bracket still needs it. */
export function closeBracket(value: string, at: number): Edit | null {
  return value[at] === ")" && balanced(value) ? { from: at, to: at, text: "", cursor: at + 1 } : null;
}

/** Backspace inside an empty pair takes both brackets. */
export function emptyPair(value: string, at: number): Edit | null {
  return value.slice(at - 1, at + 1) === "()" ? { from: at - 1, to: at + 1, text: "", cursor: at - 1 } : null;
}

export function symbolEdit(value: string, from: number, to: number, id: SymbolId): Edit {
  const chosen = value.slice(from, to);
  const put = (text: string, back = 0): Edit => ({ from, to, text, cursor: from + text.length - back });
  // "x" or "12" may take a power as it is; "2x", "−3" and "x+2" need brackets
  const base = /^(?:|[\d.]+|[a-zπ])$/i.test(chosen) || (/^\([^()]*\)$/.test(chosen)) ? chosen : `(${chosen})`;
  switch (id) {
    case "squared": return put(`${base}²`);
    case "cubed": return put(`${base}³`);
    case "power": return put(`${base}^()`, 1);
    case "root": return put(`√(${chosen})`, chosen ? 0 : 1);
    case "cube-root": return put(`∛(${chosen})`, chosen ? 0 : 1);
    // "2" and then a fraction is 2 3/4. Without the space it would be 2 times 3/4.
    case "fraction": return chosen ? put(`(${chosen})/()`, 1) : put(`${/\d$/.test(value.slice(0, from)) ? " " : ""}()/()`, 4);
    case "pi": return put("π");
    case "times": return put("×");
    case "divide": return put("÷");
    case "minus": return put("−");
    case "plus-minus": return put("±");
    case "open": return put(chosen ? `(${chosen})` : "(");
    case "close": return (chosen ? null : closeBracket(value, from)) ?? put(")");
    // From the top of a fraction straight to the bottom
    case "right": return { from: to, to, text: "", cursor: value.startsWith(")/(", to) ? to + 3 : Math.min(value.length, to + 1) };
  }
}
