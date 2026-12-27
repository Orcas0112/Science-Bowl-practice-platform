import { questions, byId } from "./bank";
import type { MatchConfig, MatchState, Question } from "./types";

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
/** Everything read to a player, including a question left in the middle. */
export const seenIn = (all: MatchState[]) => new Set(all.flatMap((s) => [...s.events.map((e) => e.qid), ...Object.keys(s.heard ?? {})]));

export function shuffle<T>(items: T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export const isOfficial = (mode: string) => mode === "regional" || mode === "national";

/** These play like a real match, so a toss-up should come with its bonus. */
const wantsPairs = (mode: string) => isOfficial(mode) || mode === "solo" || mode === "computer";

type Pair = [string | null, string | null];

/** The questions a session may choose from, before any are picked. */
export function candidates(config: MatchConfig, history: History) {
  const daily = config.mode === "daily";
  const c: MatchConfig = daily ? { mode: "daily", presentation: config.presentation, answerMethod: config.answerMethod } : config;
  const primary = c.mode === "bonuses" ? "bonus" : "tossup";
  const status = c.mode === "review" ? "missed" : (c.status ?? "any");
  if (c.mode === "review" && c.questionIds?.length) {
    const pool = [...new Set(c.questionIds)].map((id) => byId.get(id)).filter((q): q is Question => !!q && !q.skipScoring);
    return { c, daily, primary, status, pool, bonuses: [] as Question[], chosen: true };
  }
  const fits = (q: Question) =>
    !q.skipScoring && !((isOfficial(c.mode) || daily) && q.caution) &&
    (!c.subjects?.length || c.subjects.some((s) => s.name === q.subject && s.percent > 0)) &&
    (!c.topics?.length || c.topics.includes(q.topic)) &&
    (!c.subtopics?.length || c.subtopics.includes(q.subtopic)) &&
    (!c.sets?.length || c.sets.includes(q.set)) &&
    (!c.rounds?.length || c.rounds.includes(q.round)) &&
    (!c.formats?.length || c.formats.includes(q.format)) &&
    (status === "any" || (status === "unseen" && !history.seen.has(q.id)) ||
      (status === "missed" && history.missed.has(q.id)) || (status === "unanswered" && !history.answered.has(q.id)));
  const pool = questions.filter((q) => q.kind === primary && fits(q));
  // A missed bonus returns by itself, because its toss-up may have been answered correctly.
  const alone = status === "missed" && primary === "tossup" && c.mode !== "tossups" && !isOfficial(c.mode);
  const bonuses = alone ? questions.filter((q) => q.kind === "bonus" && fits(q)) : [];
  return { c, daily, primary, status, pool: [...pool, ...bonuses], bonuses, chosen: false };
}

/** Returns [tossupId, bonusId] pairs. A bonus asked by itself has no toss-up. */
export function buildQueue(config: MatchConfig, history: History, seed: string, count: number): Pair[] {
  const random = rng(seed);
  const { c, daily, status, pool, bonuses, chosen } = candidates(config, history);
  if (chosen) return shuffle(pool, random).slice(0, count).map((q): Pair => (q.kind === "bonus" ? [null, q.id] : [q.id, null]));
  const separate = new Set(bonuses.map((q) => q.id));

  // A practice on chosen topics keeps its bonuses on them too.
  const onTopic = (q: Question) => (!c.topics?.length || c.topics.includes(q.topic)) && (!c.subtopics?.length || c.subtopics.includes(q.subtopic));
  /** The bonus printed with this toss-up, whatever its subject, unless it cannot be asked in this session. */
  const bonusOf = (q: Question) => {
    if (c.mode === "tossups" || daily) return null;
    const pair = q.pairId ? byId.get(q.pairId) : undefined;
    const usable = pair && !pair.skipScoring && !separate.has(pair.id) && onTopic(pair) &&
      (status !== "unseen" || !history.seen.has(pair.id)) && (status !== "unanswered" || !history.answered.has(pair.id)) &&
      (!c.formats?.length || c.mode !== "custom" || c.formats.includes(pair.format));
    return usable ? pair : null;
  };

  const original = c.sets?.length === 1 && c.rounds?.length === 1;
  let ordered: Question[];
  if (original) ordered = [...pool].sort((a, b) => a.number - b.number);
  else {
    ordered = shuffle(pool, random);
    // Unseen first, so questions are not repeated unnecessarily. The daily set ignores personal history.
    if (!daily && status !== "missed") {
      const rank = (q: Question) => {
        const bonus = q.kind === "tossup" ? bonusOf(q) : null;
        const whole = !!bonus && !(isOfficial(c.mode) && bonus.caution);
        return Number(history.seen.has(q.id)) * 4 + Number(wantsPairs(c.mode) && !whole) * 2 + Number(!!bonus && history.seen.has(bonus.id));
      };
      const ranks = new Map(ordered.map((q) => [q.id, rank(q)]));
      ordered.sort((a, b) => ranks.get(a.id)! - ranks.get(b.id)!);
    }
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
    const shares = exact.flatMap((e) => ordered.filter((q) => q.subject === e.name).slice(0, quota.get(e.name)));
    // A subject with too few questions is topped up from the others.
    const taken = new Set(shares);
    picked = shuffle([...shares, ...ordered.filter((q) => !taken.has(q)).slice(0, count - shares.length)], random);
  } else picked = ordered.slice(0, count);

  return picked.map((q): Pair => (q.kind === "bonus" ? [null, q.id] : [q.id, bonusOf(q)?.id ?? null]));
}
