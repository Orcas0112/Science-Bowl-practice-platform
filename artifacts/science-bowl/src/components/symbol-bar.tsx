import { useEffect, type RefObject } from "react";
import { closeBracket, emptyPair, SYMBOLS, symbolEdit, type Edit } from "@/lib/symbols";

/** Changes the field the way typing does, so its own change handler runs and undo keeps working. */
function make(input: HTMLInputElement, e: Edit) {
  if (e.text || e.from !== e.to) {
    input.setSelectionRange(e.from, e.to);
    const done = e.text ? document.execCommand("insertText", false, e.text) : document.execCommand("delete");
    if (!done) {
      const next = input.value.slice(0, e.from) + e.text + input.value.slice(e.to);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, next);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  input.setSelectionRange(e.cursor, e.cursor);
}

/** Math symbols for an answer field. The same buttons on every question, so they say nothing about the answer. */
export function SymbolBar({ input }: { input: RefObject<HTMLInputElement | null> }) {
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    const before = (e: InputEvent) => {
      const at = el.selectionStart ?? 0;
      if (!e.cancelable || e.isComposing || at !== el.selectionEnd) return;
      const edit = e.inputType === "insertText" && e.data === ")" ? closeBracket(el.value, at) : e.inputType === "deleteContentBackward" ? emptyPair(el.value, at) : null;
      if (!edit) return;
      e.preventDefault();
      make(el, edit);
    };
    // Enter held down on a button moves on to the field with the focus. Only a new press may submit.
    const held = (e: KeyboardEvent) => { if (e.key === "Enter" && e.repeat) e.preventDefault(); };
    el.addEventListener("beforeinput", before);
    el.addEventListener("keydown", held);
    return () => { el.removeEventListener("beforeinput", before); el.removeEventListener("keydown", held); };
  }, [input]);

  return (
    // Keys pressed on a button stay here: Space must not reach the buzzer, nor Enter the next question.
    // A press anywhere here leaves the focus in the field, so a phone keeps its keyboard open.
    <div className="grid gap-1.5" onMouseDown={(e) => e.preventDefault()} onKeyDown={(e) => e.stopPropagation()} data-testid="symbol-bar">
      <div role="group" aria-label="Math symbols" className="grid grid-cols-7 sm:grid-cols-[repeat(14,minmax(0,1fr))] gap-1">
        {SYMBOLS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-label={s.name}
            title={s.name}
            data-testid={`symbol-${s.id}`}
            onClick={() => {
              const el = input.current;
              if (!el) return;
              el.focus();
              make(el, symbolEdit(el.value, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, s.id));
            }}
            className="h-11 min-w-0 border rounded-sm bg-background text-base hover:bg-muted touch-manipulation select-none"
          >
            {s.face}
          </button>
        ))}
      </div>
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer w-fit py-1">Typing works too</summary>
        <span className="font-mono">x^2, sqrt(110), cbrt(8), 3sqrt(5), pi, 1/2</span>
      </details>
    </div>
  );
}
