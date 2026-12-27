import raw from "../../data/skills.json";
import { questions } from "./bank";
import { conceptCard } from "./study";
import type { MatchConfig, Question } from "./types";

/** The scientific skills behind cross-subject practice. A question keeps its own subject; its first skill is the main one, the only one that is ever counted. */
export const SKILLS = raw.skills;
export const mainSkill = (q: Question) => q.skills?.[0];
export const hasSkill = (q: Question, id: number) => !!q.skills?.includes(id);

/** Sessions a player may fill by skill. Matches never look at skills, so their mix of subjects stays as it is. */
const SKILL_MODES = ["custom", "tossups", "bonuses"];
export const skillsOf = (c: MatchConfig) => (SKILL_MODES.includes(c.mode) && !c.similarTo ? [...new Set(c.skills ?? [])] : []);

/** One question from each skill in turn. When a skill has none left, the others go on, so a short one is made up for. */
export function inTurns(groups: Question[][], count: number) {
  const out: Question[] = [];
  for (let i = 0; out.length < count && groups.some((g) => i < g.length); i++)
    for (const g of groups) if (i < g.length && out.length < count) out.push(g[i]!);
  return out;
}

/** What a session on these skills would hold, to tell the player before it starts. */
export function skillPlan(config: MatchConfig, pool: Question[], count: number) {
  const ids = skillsOf(config);
  const groups = ids.map((id) => pool.filter((q) => mainSkill(q) === id));
  const chosen = inTurns(groups, count);
  return ids.map((id, i) => ({
    id, name: SKILLS.find((s) => s.id === id)?.name ?? "", tossups: groups[i]!.filter((q) => q.kind === "tossup").length,
    bonuses: groups[i]!.filter((q) => q.kind === "bonus").length, selected: chosen.filter((q) => mainSkill(q) === id).length,
  }));
}

const perSet = (list: Question[]) => {
  const n: Record<string, number> = {};
  for (const q of list) n[q.set] = (n[q.set] ?? 0) + 1;
  return n;
};
/** Every skill with its number of questions, by set, and the study cards on it. */
export const SKILL_SHELF = SKILLS.map(({ cards, ...s }) => {
  const own = questions.filter((q) => !q.skipScoring && mainSkill(q) === s.id);
  return {
    ...s, tossups: perSet(own.filter((q) => q.kind === "tossup")), bonuses: perSet(own.filter((q) => q.kind === "bonus")),
    found: questions.filter((q) => hasSkill(q, s.id)).length, cards: cards.map((id) => conceptCard(id)!),
  };
});
/** The questions of each skill that can be asked, for counting what is still new to a player. */
export const skillQuestions = new Map(SKILLS.map((s) => [s.id, questions.filter((q) => !q.skipScoring && mainSkill(q) === s.id)]));
