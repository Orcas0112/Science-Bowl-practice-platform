// Checks the concepts and lessons behind "Study this concept" against the question bank, and writes the page for reviewers.
// Run from the repository root: node scripts/study-concepts-review.mjs
import { readFileSync, writeFileSync } from "node:fs";

const data = (name) => JSON.parse(readFileSync(new URL(`../artifacts/api-server/data/${name}`, import.meta.url), "utf8"));
const skills = data("skills.json"), draft = data("study-concepts.json"), bank = new Map(data("questions.json").map((q) => [q.id, q]));
const problems = [], want = (ok, text) => ok || problems.push(text);
const once = (ids, what) => ids.forEach((id, i) => want(ids.indexOf(id) === i, `${what} ${id} appears twice`));

const resources = new Map(draft.resources.map((r) => [r.id, r]));
const asked = (c) => [...c.tossups, ...c.bonuses];
const mapped = draft.concepts.flatMap(asked).map((q) => q.id);
once(draft.resources.map((r) => r.id), "resource"); once(draft.resources.map((r) => r.url), "address");
once(draft.concepts.map((c) => c.id), "concept"); once([...mapped, ...draft.heldOut.map((h) => h.questionId)], "question");
for (const r of draft.resources) {
  want(r.url.startsWith("https://"), `${r.id} has no https address`);
  want(draft.concepts.some((c) => c.resourceId === r.id), `${r.id} is not used`);
}
for (const c of draft.concepts) {
  want(resources.has(c.resourceId), `${c.id} names an unknown resource`);
  want(c.skill || asked(c).length, `${c.id} has no question`);
  want(/^(?:(?:[^.!?]|\d\.\d)+\.(?: |$)){1,2}$/.test(c.focus), `${c.id} needs one or two sentences of focus`);
  if (c.table) want(c.table.length >= 3 && c.table.every((r) => r.length === c.table[0].length && r.every((x) => x.trim())) && new Set(c.table[0]).size === c.table[0].length, `${c.id} has an uneven table`);
  for (const [list, kind] of [[c.tossups, "tossup"], [c.bonuses, "bonus"]])
    for (const { id } of list) {
      const q = bank.get(id);
      want(q, `${id} is not in the bank`);
      if (!q) continue;
      want(q.kind === kind, `${id} is a ${q.kind}`);
      want(q.level === "Middle School" && q.set >= 11 && q.set <= 16, `${id} is not from middle school sets 11 to 16`);
      want(["Physics", "Energy", "Chemistry", "Biology and Life Science", "Earth and Space Science"].includes(q.subject) || skills.questions[id], `${id} is from ${q.subject}`);
      want(!q.skipScoring, `${id} is not scored`);
    }
}
for (const s of skills.skills) for (const id of s.cards) want(draft.concepts.some((c) => c.id === id), `${s.name} names an unknown card ${id}`);
for (const h of draft.heldOut) {
  want(bank.has(h.questionId), `${h.questionId} is not in the bank`);
  want(draft.concepts.some((c) => c.id === h.nearestConcept), `${h.questionId} names an unknown concept`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

const cell = (s) => String(s).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
const rows = (c) => [["Toss-up", c.tossups], ["Bonus", c.bonuses]].flatMap(([kind, list]) => list.map(({ id, extraStep }) => {
  const q = bank.get(id);
  return `| ${id} | ${kind} | ${cell(q.speech)} | ${cell(q.answer)} | ${cell(`${q.topic} › ${q.subtopic}`)} | ${extraStep ? cell(extraStep) : "Direct"} |`;
}));
const ids = (list) => list.map((q) => q.id).join(", ") || "none";
const page = `# Study this concept: concepts and lessons

Status: ${draft.status}. The app reads the same file. Lessons opened and read on ${draft.checkedOn}.
This page is made from \`artifacts/api-server/data/study-concepts.json\` by \`node scripts/study-concepts-review.mjs\`. Change the JSON file, not this page.

${draft.concepts.length} concepts, ${draft.resources.length} lessons, ${mapped.length} questions (${draft.concepts.reduce((n, c) => n + c.tossups.length, 0)} toss-ups and ${draft.concepts.reduce((n, c) => n + c.bonuses.length, 0)} bonuses).

## Reviews so far

${draft.reviews.map((r) => `- **${r.by}:** ${r.result}`).join("\n")}

## Rules agreed for this and later batches

- Lessons are free, need no login, come from a school, university, open textbook or government source, and are opened and read before they are used.
- A short page on the one concept, with the formula the questions need, is better than a long chapter or an easy page without the formula.
- The card shows "Where to look" next to the lesson, and links to the section when the page has a stable link for it.
- Extra-step questions stay. Loose matches stay out of a card, or join it with a reminder that gives the missing fact. A concept is never widened to get more questions.
- A concept with no unseen question left still shows its card, and only hides "Try 1 new question on this concept".
- Batches go one subject at a time, and start with concepts that have 3 or more questions. In Physics, Energy, Chemistry, Biology, and Earth and Space every scored question without a caution mark has a card, so some cards there have one question, and each such question has a reminder for players.
- A card for a scientific skill may have one question or none, because the Scientific skills page shows it without a question.

## What to check

1. Does each question really test the concept it is under, and not only mention it?
2. Open the lesson. Does the named part teach that exact concept, for free, at a level a middle school student can follow?
3. Is the focus correct, and would it help a student who just missed one of these questions?
4. Questions marked with an extra step need something more than the concept. Should they stay?
5. Look at the questions left out. Should any of them be in?

Please answer per concept: agree, change (say what), or remove.

## Summary

| Concept | Lesson | Toss-ups | Bonuses |
|---|---|---|---|
${draft.concepts.map((c) => { const r = resources.get(c.resourceId); return `| ${cell(c.name)} | [${cell(r.title)}](${r.url}) (${cell(r.publisher)}) | ${ids(c.tossups)} | ${ids(c.bonuses)} |`; }).join("\n")}

${draft.concepts.map((c, i) => { const r = resources.get(c.resourceId); return `## ${i + 1}. ${c.name}

${c.skill ? `- **Scientific skill:** ${skills.skills.find((s) => s.id === c.skill).name}.\n` : ""}- **Focus:** ${c.focus}
${c.table ? `\n${c.table.map((r, k) => `| ${r.map(cell).join(" | ")} |${k ? "" : `\n|${"---|".repeat(r.length)}`}`).join("\n")}\n\n` : ""}- **Lesson:** [${r.title}](${r.url}), ${r.publisher}. Level: ${r.level.toLowerCase()}. Type: ${r.type}.
- **Where to look:** ${c.whereToLook}

| Question | Kind | Text | Answer | Tag in the app now | Match |
|---|---|---|---|---|---|
${rows(c).join("\n")}`; }).join("\n\n")}

## How the app uses this

- The card appears only for a question that is over and was the player's own miss: an incorrect answer, or a no buzz with no human teammate. The server decides this (\`missed\` and \`studyAfter\` in \`artifacts/api-server/src/game/attempts.ts\`).
- It shows on the answer screen of a session, in the review at its end, and in My Progress. A question that is not in this file has no card, and the place says that no study card is available yet. The card starts closed, showing the concept name and what is inside: the lesson, a comparison table, a note for this question.
- "Test this concept" asks one unseen question on the same concept, from the sets chosen for the session with the miss. When those have none left, it takes one from another set and says which. The review and My Progress show it only while there is one; after that they say why there is none. "Practice related questions" goes by subtopic, then by topic, and names both.
- A question with a caution mark is never suggested: not by these two, and not by practice started from My Progress or the skill cards. A player can still choose such questions on the Play page, and go over one they missed.

## Questions left out on purpose

| Question | Nearest concept | Text | Answer | Why it is out |
|---|---|---|---|---|
${draft.heldOut.map((h) => { const q = bank.get(h.questionId); return `| ${h.questionId} | ${cell(draft.concepts.find((c) => c.id === h.nearestConcept).name)} | ${cell(q.speech)} | ${cell(q.answer)} | ${cell(h.reason)} |`; }).join("\n")}
`;
writeFileSync(new URL("../docs/study-concepts.md", import.meta.url), page);
console.log(`${draft.concepts.length} concepts, ${draft.resources.length} lessons, ${mapped.length} questions: all checks passed`);
