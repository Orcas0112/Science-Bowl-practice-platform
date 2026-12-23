import data from "./art.data.json";

/** Original compositions plus glyphs from game-icons.net (CC BY 3.0). Built by scripts/achievement-art. */
const ART = data as Record<string, string>;
export const artFor = (id: string) => ART[id] ?? null;
