import type { SkillInfo, SkillProgress } from "@workspace/api-client-react";

/** The skills with enough questions to take turns. The history of science is a choice of its own. */
export const BALANCED = [3, 4, 5, 7, 8, 9];
/** One button may stand for two skills. Laboratory safety has too few questions for a practice, so it is only on the study page. */
const CHOICES: { ids: number[]; name?: string }[] = [
  { ids: [1, 2], name: "Scientific method and variables" }, ...BALANCED.map((id) => ({ ids: [id] })), { ids: [10] },
];
export const HISTORY = 10;
/** A skill needs this many different questions before it is judged. */
export const ENOUGH = 5;
/** The modes that can be filled by skill. */
export const skillModes = ["custom", "tossups", "bonuses"];

const total = (by: Record<string, number>, sets: number[]) => Object.entries(by).reduce((n, [set, x]) => n + (!sets.length || sets.includes(Number(set)) ? x : 0), 0);

/** The buttons for choosing skills, each with its number of questions in the chosen sets. */
export function skillChoices(skills: SkillInfo[], sets: number[] = []) {
  return CHOICES.flatMap(({ ids, name }) => {
    const own = skills.filter((s) => ids.includes(s.id));
    const sum = (k: "tossups" | "bonuses") => own.reduce((n, s) => n + total(s[k], sets), 0);
    return own.length ? [{ ids, name: name ?? own[0]!.name, tossups: sum("tossups"), bonuses: sum("bonuses") }] : [];
  });
}
export const isBalanced = (chosen: number[]) => BALANCED.every((id) => chosen.includes(id));

/** What is chosen after a press on one of the buttons. */
export function pressSkill(chosen: number[], ids: number[]) {
  // The history of science is added to whatever is chosen, and taken off again.
  if (ids.includes(HISTORY)) return chosen.includes(HISTORY) && chosen.length > 1 ? chosen.filter((id) => id !== HISTORY) : [...new Set([...chosen, HISTORY])];
  // From Balanced practice, a press means only this skill.
  const from = isBalanced(chosen) ? chosen.filter((id) => !BALANCED.includes(id)) : chosen;
  const next = ids.every((id) => from.includes(id)) ? from.filter((id) => !ids.includes(id)) : [...new Set([...from, ...ids])];
  return next.length ? next : BALANCED;
}

/** The weakest skill first; with none, the one with the most to review. One with too few questions is never recommended. */
export function nextSkill(all: SkillProgress[]) {
  const skills = all.filter((s) => s.total >= ENOUGH);
  const weak = skills.filter((s) => s.status === "weak").sort((a, b) => a.right / a.tried - b.right / b.tried || b.tried - a.tried)[0];
  if (weak) return { skill: weak, why: "weak" as const };
  const review = [...skills].filter((s) => s.toReview).sort((a, b) => b.toReview - a.toReview)[0];
  return review ? { skill: review, why: "review" as const } : null;
}
