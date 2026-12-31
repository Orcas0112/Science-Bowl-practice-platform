import { ACHIEVEMENTS, type Facts } from "./achievements";

/**
 * The element card each badge gives, from a001 on; a minus sign marks a special edition.
 * Players keep these cards, so never change an entry. Rarer badges give rarer elements, and badges
 * nobody can earn yet give only special editions. A new badge goes at the end.
 */
const GIVES = [
  34, -13, -14, 26, 35, 36, -15, 107, 37, 108, // a001
  29, 38, 39, -16, 40, -17, -19, 109, -20, -26, // a011
  -29, 41, 42, -47, 48, -3, 110, -4, -5, 111, // a021
  50, 112, -9, 51, -10, -18, -1, 53, 55, -2, // a031
  -6, 56, 74, -7, -8, 80, 82, -11, 113, -21, // a041
  -22, 114, 83, 115, 116, -23, -24, 47, -25, -27, // a051
  84, 96, 77, 97, 98, 1, 3, 43, 100, 44, // a061
  101, 2, 4, 45, 46, 49, -31, 52, 5, 9, // a071
  54, 57, 10, 18, 58, 59, 60, 61, 62, 102, // a081
  63, 64, 65, 66, 67, 68, 69, 103, 70, 104, // a091
  71, 72, 105, 73, 21, 22, 23, 75, 76, 24, // a101
  81, 86, 89, 6, 7, -28, -30, 90, 91, 93, // a111
  95, 25, 27, -12, 28, 8, 11, 30, 12, 13, // a121
  14, 15, 31, 16, 17, 19, 20, 32, 106, 33, // a131
  78, 79, 85, 87, 88, 92, 94, 99, 117, 118, // a141
];
export interface Card { element: number; special: boolean }

export const CARDS: ReadonlyMap<string, Card> = new Map(GIVES.map((n, i) => [`a${String(i + 1).padStart(3, "0")}`, { element: Math.abs(n), special: n < 0 }]));
export const cardOf = (id: string) => CARDS.get(id) ?? null;

/** The last element of each row of the periodic table. */
const ROW_ENDS = [2, 10, 18, 36, 54, 86, 118];
export function rowComplete(row: number, unlocked: Iterable<string>) {
  const end = ROW_ENDS[row - 1];
  if (!end) return false;
  const have = new Set([...unlocked].map((id) => CARDS.get(id)?.element));
  for (let n = (ROW_ENDS[row - 2] ?? 0) + 1; n <= end; n++) if (!have.has(n)) return false;
  return true;
}

/**
 * Banners, by the badge that gives each one. The web app holds how each one looks.
 * Players keep these, so never change or remove an entry. Never use a hidden badge: everyone sees the banner.
 */
export const PLATES: ReadonlyMap<string, string> = new Map([
  ["a170", "wave"], ["a175", "seed"], ["a174", "ring"], ["a181", "moon"],
  ["a061", "line"], ["a100", "tour"], ["a143", "chaos"], ["a165", "echo"],
]);
export const plateOf = (id: string) => PLATES.get(id) ?? null;
const isBanner = (name: string | null | undefined): name is string => [...PLATES.values()].includes(name ?? "");
export const ownsBanner = (name: string, unlocked: string[]) => [...PLATES].some(([id, plate]) => plate === name && unlocked.includes(id));

/** What a player wears. Banners used to take the frame's place as "plate-moon", and are still saved that way for many players.
 * Changing anything saves the new way, so one saved the old way is always the latest choice. */
export function worn(f: Pick<Facts, "frame" | "banner"> | undefined): { frame?: string; banner?: string } {
  const old = f?.frame?.startsWith("plate-") ? f.frame.slice(6) : undefined;
  return { frame: old === undefined ? f?.frame : undefined, banner: old ?? f?.banner };
}
export const bannerView = (name: string | undefined) => (isBanner(name) ? name : null);

/** A name frame is named after the badge whose card gives it, or "row-3" for a completed row. */
const rowOf = (id: string) => Number(/^row-([1-7])$/.exec(id)?.[1] ?? 0);
export const ownsFrame = (id: string, unlocked: string[]) =>
  rowOf(id) ? rowComplete(rowOf(id), unlocked) : CARDS.has(id) && unlocked.includes(id);

/** Rooms leave the id out: it could tell others which hidden badge gives the card. */
export function frameView(id: string | null | undefined, withId = true) {
  const frame = frameOf(id);
  return frame && !withId ? { ...frame, id: "" } : frame;
}
function frameOf(id: string | null | undefined) {
  if (!id) return null;
  if (rowOf(id)) return { id, tier: "Row", element: null, row: rowOf(id) };
  const badge = ACHIEVEMENTS.find((a) => a.id === id), card = cardOf(id);
  return badge && card ? { id, tier: badge.tier as string, element: card.element, row: null } : null;
}
