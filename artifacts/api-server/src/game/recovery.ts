import { createHash, randomInt, scrypt } from "node:crypto";

/** The same nickname typed in another way: capitals and extra spaces do not matter. The hash gives every name one short length. */
export const nameKey = (nickname: string) => createHash("sha256").update(nickname.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase()).digest("hex");
export const newCode = () => String(randomInt(1_000_000)).padStart(6, "0");
/** Six digits, however they were spaced; null if it cannot be a code. */
export const readCode = (typed: string) => {
  const code = typed.replace(/[\s-]/g, "");
  return /^[0-9]{6}$/.test(code) ? code : null;
};
/** Slow on purpose. Salted with the nickname, so one lookup finds the code. */
export const hashCode = (key: string, code: string) => new Promise<string>((resolve, reject) =>
  scrypt(code, `recovery ${key}`, 32, (err, hash) => (err ? reject(err) : resolve(hash.toString("hex")))));

const MINUTE = 60_000;
export const GUESSES = { recent: 5, pause: 15 * MINUTE, today: 20, made: 200, day: 24 * 60 * MINUTE };
export interface Guesses { recent: number; today: number; made: number; dayEnds: Date; blockedUntil: Date | null }

export const newDay = (now: number): Guesses => ({ recent: 0, today: 0, made: 0, dayEnds: new Date(now + GUESSES.day), blockedUntil: null });
/** The count as it stands now. A new day clears the day's totals, but a pause that is still running goes on. */
export const current = (g: Guesses, now: number): Guesses => (g.dayEnds.getTime() > now ? g : { ...newDay(now), recent: g.recent, blockedUntil: g.blockedUntil });

/** Milliseconds until this nickname may be tried again, 0 if it may be now. */
export const waitFor = (g: Guesses, now: number) => Math.max(0, (g.blockedUntil?.getTime() ?? 0) - now);

/** A right guess changes nothing: someone with a profile of the same nickname could otherwise clear the count with their own code. */
export function wrongGuess(g: Guesses, now: number): Guesses {
  const recent = g.recent + 1, today = g.today + 1;
  if (today >= GUESSES.today) return { ...g, recent: 0, today, blockedUntil: g.dayEnds };
  return recent >= GUESSES.recent ? { ...g, recent: 0, today, blockedUntil: new Date(now + GUESSES.pause) } : { ...g, recent, today };
}
export const waitText = (ms: number) => {
  const minutes = Math.ceil(ms / MINUTE), n = minutes > 90 ? Math.ceil(minutes / 60) : minutes;
  return `${n} ${minutes > 90 ? "hour" : "minute"}${n === 1 ? "" : "s"}`;
};
