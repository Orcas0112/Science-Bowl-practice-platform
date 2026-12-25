import { questions, byId } from "./bank";
import type { MatchConfig, Question } from "./types";

export function rng(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

export interface History { seen: Set<string>; missed: Set<string>; answered: Set<string> }

export function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const isOfficial = (mode: string) => mode === "regional" || mode === "national";

/** Returns [tossupId, bonusId] pairs. In bonuses-only mode the tossup is null. */
export function buildQueue(config: MatchConfig, history: History, seed: string, count: number): [string | null, string | null][] {
  const random = rng(seed);
  const daily = config.mode === "daily";
  const c: MatchConfig = daily ? { mode: "daily", presentation: config.presentation, answerMethod: config.answerMethod } : config;
  const primary = c.mode === "bonuses" ? "bonus" : "tossup";
  const status = c.mode === "review" ? "missed" : (c.status ?? "any");
  const pool = questions.filter((q) =>
    q.kind === primary && !q.skipScoring && !((isOfficial(c.mode) || daily) && q.caution) &&
    (!c.subjects?.length || c.subjects.some((s) => s.name === q.subject && s.percent > 0)) &&
    (!c.subtopics?.length || c.subtopics.includes(q.subtopic)) &&
    (!c.sets?.length || c.sets.includes(q.set)) &&
    (!c.rounds?.length || c.rounds.includes(q.round)) &&
    (!c.formats?.length || c.formats.includes(q.format)) &&
    // "missed" in review mode also covers missed bonuses, handled as their own questions below
    (status === "any" || (status === "unseen" && !history.seen.has(q.id)) ||
      (status === "missed" && history.missed.has(q.id)) || (status === "unanswered" && !history.answered.has(q.id))));

  const original = c.sets?.length === 1 && c.rounds?.length === 1;
  let ordered: Question[];
  if (original) ordered = [...pool].sort((a, b) => a.number - b.number);
  else {
    ordered = shuffle(pool, random);
    // Unseen first, so questions are not repeated unnecessarily. The daily set ignores personal history.
    if (!daily && status !== "missed") ordered.sort((a, b) => Number(history.seen.has(a.id)) - Number(history.seen.has(b.id)));
  }

  // One share per subject, however often a request repeats it.
  const weights = [...new Map((c.subjects ?? []).filter((s) => s.percent > 0).map((s) => [s.name, s])).values()];
  let picked: Question[];
  if (weights.length > 1 && !original) {
    const total = weights.reduce((n, s) => n + s.percent, 0);
    const exact = weights.map((s) => ({ name: s.name, x: (count * s.percent) / total }));
    const quota = new Map(exact.map((e) => [e.name, Math.floor(e.x)]));
    let left = count - [...quota.values()].reduce((a, b) => a + b, 0);
    for (const e of [...exact].sort((a, b) => (b.x % 1) - (a.x % 1))) if (left-- > 0) quota.set(e.name, quota.get(e.name)! + 1);
    picked = shuffle(exact.flatMap((e) => ordered.filter((q) => q.subject === e.name).slice(0, quota.get(e.name))), random).slice(0, count);
  } else picked = ordered.slice(0, count);

  return picked.map((q) => {
    if (primary === "bonus") return [null, q.id];
    if (c.mode === "tossups" || daily) return [q.id, null];
    const pair = q.pairId ? byId.get(q.pairId) : undefined;
    const usable = pair && pair.subject === q.subject && !pair.skipScoring && (!c.formats?.length || c.mode !== "custom" || c.formats.includes(pair.format));
    return [q.id, usable ? pair.id : null];
  });
}
