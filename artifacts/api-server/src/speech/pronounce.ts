import table from "../../data/pronunciations.json";

/** Words the voice would say wrong, with the sounds it should make instead. tts-worker.cjs applies them. */
const WORDS = new Map(Object.entries(table));

/** The corrected sounds used in a text, so a recording made before a correction is not used after it. */
export const corrections = (text: string) => (text.toLowerCase().match(/[a-z]+/g) ?? []).map((w) => WORDS.get(w)).filter(Boolean).join(" ");
