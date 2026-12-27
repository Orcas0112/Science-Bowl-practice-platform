import assert from "node:assert/strict";
import test from "node:test";
import { closeBracket, emptyPair, SYMBOLS, symbolEdit, type Edit, type SymbolId } from "./symbols.ts";

/** "|" is the cursor, "[...]" the selected text. Other steps are typed or are "<" for backspace. */
const show = (value: string, e: Edit) => { const v = value.slice(0, e.from) + e.text + value.slice(e.to); return `${v.slice(0, e.cursor)}|${v.slice(e.cursor)}`; };
function press(state: string, ...steps: string[]) {
  for (const step of steps) {
    const at = state.search(/[|[]/), end = state.indexOf("]"), value = state.replace(/[|[\]]/g, "");
    const from = at, to = end < 0 ? at : end - 1;
    const id = SYMBOLS.find((s) => s.id === step)?.id as SymbolId | undefined;
    if (id) state = show(value, symbolEdit(value, from, to, id));
    else if (step === "<") state = show(value, emptyPair(value, from) ?? { from: Math.max(0, from - 1), to: from, text: "", cursor: Math.max(0, from - 1) });
    else for (const c of step) { const a = state.indexOf("|"), v = state.replace("|", ""); state = show(v, (c === ")" && closeBracket(v, a)) || { from: a, to: a, text: c, cursor: a + 1 }); }
  }
  return state;
}

test("symbol buttons write at the cursor and leave it where typing goes on", () => {
  for (const [start, steps, end] of [
    ["|", ["x", "squared", "minus", "3x", "minus", "10"], "x²−3x−10|"],
    ["|", ["root", "110"], "√(110|)"],
    ["|", ["root", "110", "right"], "√(110)|"],
    ["|", ["5", "root", "2)"], "5√(2)|"],
    ["|", ["root", "x+1", "close"], "√(x+1)|"],
    ["|", ["root", "(x+1)", ")"], "√((x+1))|"],
    ["|", ["cube-root", "4"], "∛(4|)"],
    ["|", ["5", "pi"], "5π|"],
    ["|", ["10", "power", "minus", "16"], "10^(−16|)"],
    ["|", ["fraction", "3", "right", "10"], "(3)/(10|)"],
    ["|", ["fraction", "3", "right", "10", "right"], "(3)/(10)|"],
    ["|", ["2", "fraction", "3", "right", "4"], "2 (3)/(4|)"],
    ["|", ["minus", "fraction", "7", "right", "9"], "−(7)/(9|)"],
    ["|", ["7.5", "times", "10", "power", "minus", "14", "right"], "7.5×10^(−14)|"],
    ["|", ["open", "x+2", "close", "squared"], "(x+2)²|"],
    ["x|y", ["cubed"], "x³|y"],
    ["4|2", ["divide"], "4÷|2"], ["|", ["plus-minus", "8"], "±8|"],
    ["a|b", ["right", "right"], "ab|"],
  ] as [string, string[], string][]) assert.equal(press(start, ...steps), end);
});
test("selected text is wrapped, with brackets where the meaning needs them", () => {
  for (const [start, id, end] of [
    ["[x+2]", "squared", "(x+2)²|"], ["[x]", "squared", "x²|"], ["[12]", "cubed", "12³|"], ["[2x]", "squared", "(2x)²|"], ["[−3]", "squared", "(−3)²|"], ["[(x+2)]", "squared", "(x+2)²|"],
    ["[x+2]", "power", "(x+2)^(|)"], ["4+[10]", "root", "4+√(10)|"], ["[8]", "cube-root", "∛(8)|"], ["[x+1]", "fraction", "(x+1)/(|)"], ["[x+1]", "open", "(x+1)|"], ["1[23]4", "times", "1×|4"],
  ] as [string, SymbolId, string][]) assert.equal(press(start, id), end);
});
test("brackets stay in pairs while editing", () => {
  assert.equal(press("|", "root", "<"), "√|");
  assert.equal(press("|", "root", "9", "<", "<", "<"), "|");
  assert.equal(press("√(|x)", "<"), "√|x)");
  assert.equal(closeBracket("√((x+1)", 6), null, "the inner bracket is still open");
  assert.equal(press("(x|", ")"), "(x)|");
});
