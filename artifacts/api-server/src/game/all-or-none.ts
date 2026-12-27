/** "All of them", "all three", "none of the above": the many ways to say that every numbered item fits, or that no item does. */
const COUNTS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const GENERAL = ["item", "statement", "choice", "option", "answer", "one", "term"];
const singular = (word: string) => word.replace(/s$/, "");

/** The words that name the items: "rock types" in "identify all of the following three rock types that contain ...". */
function itemWords(speech: string): string[] {
  const named = /\bof\s+the\s+following\s+(?:two|three|four|five|six|seven|eight|nine)\s+([^:;.]*?)(?=\s+(?:that|which|who|whose|where|for|are|is|could|can|would|will|have|has)\b|\s*[:;.]|\s+1\))/i.exec(speech)?.[1];
  return named?.toLowerCase().match(/[a-z]+/g) ?? [];
}

/**
 * Reads an answer to a question that numbers its items. "maybe" (`sure: false`) means the words point that way but a person must rule:
 * "all are true" is the opposite answer when the question asks what is not true. Null for anything else, such as "all but 2".
 */
export function allOrNone(answer: string, speech: string, items: number): { means: "all" | "none"; sure: boolean } | null {
  if (items < 2) return null;
  const whole = Array.from({ length: items }, (_, i) => i + 1).join("(?: and)? "); // "all of them (1, 2, 3)" lists every item too
  const said = answer.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const words = said.replace(new RegExp(`^${whole} (?=all\\b)|(?<=^all\\b.*) ${whole}$`), "").split(" ");
  const first = words[0]!, two = items === 2;
  if (/\b(?:but|except|excluding|not|besides|only|just|minus|other|without|or|some|maybe)\b/.test(said)) {
    return /^not any(?: of (?:them|these|those|the above))?$/.test(said) ? { means: "none", sure: false } : null;
  }
  if (said === "everything" || (two && /^both(?: of (?:them|these|those))?$/.test(said))) return { means: "all", sure: true };
  const known = new Set([...GENERAL, ...itemWords(speech)].map(singular));
  const filler = /^(?:of|the|them|these|those|above|following|apply)$/;
  const rest = words.slice(1);
  // "all one planet" gives another number of items. "one" only names the items in "the above ones".
  if (first === "all" && rest.includes("one")) return null;
  if ((first === "all" || first === "none") && rest.every((w) => filler.test(w) || w === String(items) || w === COUNTS[items] || known.has(singular(w)))) return { means: first, sure: true };
  // Another number, as in "all are true, 2", says something more than all or none.
  if (rest.some((w) => /^\d$/.test(w) && w !== String(items)) || rest.some((w) => COUNTS.includes(w) && w !== "one" && w !== COUNTS[items])) return null;
  if (/^(?:they (?:are )?)?all (?:.* )?(?:are|is|were|can|could|do|have|apply|correct|true|right)\b|^(?:each|every one)(?: one)?(?: of (?:them|these|those|the above))?$/.test(said)) return { means: "all", sure: false };
  if (/^none .*\b(?:are|is|were|can|could|do|have|correct|true|right)\b|^(?:0|zero|neither|nothing)(?: of (?:them|these|those|the above))?$|^no (?:items?|statements?)$/.test(said)) return { means: "none", sure: false };
  return null;
}
