import type { MatchConfig, MatchConfigMode } from "@workspace/api-client-react";

/** How a player likes to practice. Kept on this device from the last choices on the Play page. */
export type How = Required<Pick<MatchConfig, "presentation" | "answerMethod" | "answerSeconds" | "audioEnabled">>;
export const USUAL: How = { presentation: "voice", answerMethod: "typed", answerSeconds: 8, audioEnabled: true };

/** The sessions that may show a question in writing. The server turns every other one into listening only. */
export const mayShowText = (mode: MatchConfigMode) => mode === "custom" || mode === "review";
const byRules = (mode: MatchConfigMode) => mode === "regional" || mode === "national" || mode === "daily";

const one = <T,>(x: unknown, of: readonly T[], or: T) => (of.includes(x as T) ? (x as T) : or);
/** What was saved, with the usual choice in place of anything missing or spoiled. */
export function readHow(raw: string | null): How {
  let p: Partial<Record<keyof How, unknown>> = {};
  try { p = (JSON.parse(raw || "{}") as typeof p | null) ?? {}; } catch { /* spoiled: the usual choices */ }
  const n = Number(p.answerSeconds);
  return {
    presentation: one(p.presentation, ["voice", "text", "both"] as const, USUAL.presentation),
    answerMethod: one(p.answerMethod, ["typed", "spoken"] as const, USUAL.answerMethod),
    answerSeconds: Number.isInteger(n) && n >= 2 && n <= 60 ? n : USUAL.answerSeconds,
    audioEnabled: one(p.audioEnabled, [true, false], USUAL.audioEnabled),
  };
}
/** The saved choices as far as they fit this kind of session. Matches with rules of their own take none of them. */
export const howFor = (mode: MatchConfigMode, how: How): Partial<How> =>
  byRules(mode) ? {} : { ...how, ...(!mayShowText(mode) && { presentation: "voice" as const, audioEnabled: true }) };
/** What to save after a choice. A host who judges belongs to that one session, so it is not kept. */
export function nextHow(old: How, c: Pick<MatchConfig, "mode" | "answerMethod" | "answerSeconds" | "presentation" | "audioEnabled">): How {
  if (byRules(c.mode)) return old;
  return {
    answerMethod: c.answerMethod === "judge" ? old.answerMethod : c.answerMethod, answerSeconds: c.answerSeconds ?? old.answerSeconds,
    ...(mayShowText(c.mode) ? { presentation: c.presentation, audioEnabled: c.audioEnabled ?? true } : { presentation: old.presentation, audioEnabled: old.audioEnabled }),
  };
}

const KEY = "sb.how";
export const loadHow = () => readHow(localStorage.getItem(KEY));
export const saveHow = (c: Parameters<typeof nextHow>[1]) => localStorage.setItem(KEY, JSON.stringify(nextHow(loadHow(), c)));
