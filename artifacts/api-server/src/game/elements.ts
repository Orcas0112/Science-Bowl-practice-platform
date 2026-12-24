import { ACHIEVEMENTS } from "./achievements";

/** Every badge gives one element card. Rarer badges give rarer elements, by atomic number. */
const BY_TIER: Record<string, number[]> = {
  Common: [1, 2, 6, 7, 8, 11, 12, 13, 14, 15, 16, 17, 19, 20, 26, 29, 47],
  Uncommon: [3, 4, 5, 9, 10, 18, 21, 22, 23, 24, 25, 27, 28, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 48, 50, 51, 53, 55, 56, 74, 80, 82, 83],
  Rare: [43, 44, 45, 46, 49, 52, 54, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 75, 76, 81, 86, 89, 90, 91, 93, 95],
  Epic: [84, 96, 97, 98, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116],
  Legendary: [77, 78, 79, 85, 87, 88, 92, 94, 99, 117, 118],
};
export interface Card { element: number; special: boolean }

export const CARDS: ReadonlyMap<string, Card> = (() => {
  const cards = new Map<string, Card>();
  const extra: string[] = [];
  for (const [tier, elements] of Object.entries(BY_TIER)) {
    // Badges nobody can earn yet never hold an element's only card. Visible badges get the first elements.
    const badges = ACHIEVEMENTS.filter((a) => a.tier === tier).sort((a, b) => Number(!!a.unavailable) - Number(!!b.unavailable) || Number(a.hidden) - Number(b.hidden) || a.num - b.num);
    badges.forEach((a, i) => (elements[i] ? cards.set(a.id, { element: elements[i], special: false }) : extra.push(a.id)));
  }
  // The badges left over give special editions of the best-known elements.
  const known = [...BY_TIER.Common!, ...BY_TIER.Uncommon!];
  extra.forEach((id, i) => cards.set(id, { element: known[i % known.length]!, special: true }));
  return cards;
})();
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

/** A name frame is named after the badge whose card gives it, or "row-3" for a completed row. */
const rowOf = (id: string) => Number(/^row-([1-7])$/.exec(id)?.[1] ?? 0);
export const ownsFrame = (id: string, unlocked: string[]) => (rowOf(id) ? rowComplete(rowOf(id), unlocked) : CARDS.has(id) && unlocked.includes(id));

export function frameView(id: string | null | undefined) {
  if (!id) return null;
  if (rowOf(id)) return { id, tier: "Row", element: null, row: rowOf(id) };
  const badge = ACHIEVEMENTS.find((a) => a.id === id), card = cardOf(id);
  return badge && card ? { id, tier: badge.tier as string, element: card.element, row: null } : null;
}
