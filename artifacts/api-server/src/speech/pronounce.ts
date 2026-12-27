import table from "../../data/pronunciations.json";

/** Words the voice would say wrong, with the sounds it should make instead. tts-worker.cjs applies them. */
const WORDS = new Map(Object.entries(table));

/** A number whose last part is 13 to 19 (15, 115, 18,000, $1.15). A year such as 1933 is said as a pair, so its first half does not count. */
const TEEN = /(?<![\d.,])(?:\d+(?:,\d{3})*,)?\d*1[3-9](?:,\d{3})*(?!\d)|1[3-9]\d{3}(?!\d)|\$[\d,]*\.1[3-9]|(?:thir|four|fif|six|seven|eigh|nine)teen/i;

/** The corrected sounds used in a text, so a recording made before a correction is not used after it. */
export const corrections = (text: string) =>
  [...(text.toLowerCase().match(/[a-z]+/g) ?? []).map((w) => WORDS.get(w)), TEEN.test(text) && "tˈiːn"].filter(Boolean).join(" ");
