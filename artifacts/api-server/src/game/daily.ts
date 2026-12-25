import type { GameEvent } from "./types";

/** Later questions of the daily challenge are worth more; together they make 1,000. */
export const DAILY_POINTS = [50, 50, 75, 75, 100, 100, 125, 125, 150, 150];

/** Whether each daily question was answered correctly, in order, as seen from the player's own seat. */
export function dailyResults(events: Pick<GameEvent, "kind" | "seat" | "correct" | "tossIndex">[]) {
  return DAILY_POINTS.map((_, i) => events.some((e) => e.kind === "tossup" && e.seat === "A-C" && e.correct && e.tossIndex === i));
}
export const dailyScore = (events: Parameters<typeof dailyResults>[0]) =>
  dailyResults(events).reduce((sum, ok, i) => sum + (ok ? DAILY_POINTS[i]! : 0), 0);

const DAY = 86_400_000;
/** Longest run of days in a row, and the run still going today (yesterday counts until today is over). Days are YYYY-MM-DD. */
export function streaks(days: Iterable<string>, today: string) {
  const at = [...new Set(days)].map((d) => Date.parse(d) / DAY).sort((a, b) => a - b), now = Date.parse(today) / DAY;
  let run = 0, best = 0;
  at.forEach((d, i) => { run = i && d === at[i - 1]! + 1 ? run + 1 : 1; best = Math.max(best, run); });
  return { best, current: at.length && now - at.at(-1)! <= 1 ? run : 0 };
}
