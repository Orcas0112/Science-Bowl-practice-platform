// Checks a draft of new concepts for "Study this concept" and writes its pages for reviewers. The app does not read drafts.
// Needs docs/study-drafts/<name>.json, which is deleted once its concepts are in the app.
// Run from the repository root: node scripts/study-draft-review.mjs <name> [--links]
import { readFileSync, writeFileSync } from "node:fs";

const [name, links] = process.argv.slice(2);
if (!/^[a-z-]+$/.test(name ?? "")) throw new Error("Name a draft, such as physics");
const read = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const draft = read(`docs/study-drafts/${name}.json`), live = read("artifacts/api-server/data/study-concepts.json");
const bank = new Map(read("artifacts/api-server/data/questions.json").map((q) => [q.id, q]));
let byHand = 0;
const problems = [], want = (ok, text) => ok || problems.push(text);
const once = (ids, what) => ids.forEach((id, i) => want(ids.indexOf(id) === i, `${what} ${id} appears twice`));

const additions = draft.additions ?? [], asked = (c) => [...c.tossups, ...c.bonuses];
const resources = new Map(draft.resources.map((r) => [r.id, r])), mapped = draft.concepts.flatMap(asked).map((q) => q.id);
const liveIds = new Set(live.concepts.flatMap(asked).map((q) => q.id)), liveOut = new Set(live.heldOut.map((h) => h.questionId));
once([...live.resources, ...draft.resources].map((r) => r.id), "resource"); once([...live.resources, ...draft.resources].map((r) => r.url), "address");
once([...live.concepts, ...draft.concepts].map((c) => c.id), "concept"); once([...mapped, ...additions.map((a) => a.questionId), ...draft.heldOut.map((h) => h.questionId)], "question");
for (const r of draft.resources) {
  want(r.url.startsWith("https://"), `${r.id} has no https address`);
  want(draft.concepts.some((c) => c.resourceId === r.id), `${r.id} is not used`);
}
for (const c of draft.concepts) {
  want(resources.has(c.resourceId), `${c.id} names an unknown resource`);
  want(asked(c).length >= 3, `${c.id} has fewer than 3 questions`);
  want(/^(?:(?:[^.!?]|\d\.\d)+\.(?: |$)){1,2}$/.test(c.focus), `${c.id} needs one or two sentences of focus`);
  if (c.table) want(c.table.length >= 3 && c.table.every((r) => r.length === c.table[0].length && r.every((x) => x.trim())), `${c.id} has an uneven table`);
  for (const [list, kind] of [[c.tossups, "tossup"], [c.bonuses, "bonus"]])
    for (const { id } of list) {
      const q = bank.get(id);
      want(q, `${id} is not in the bank`);
      if (!q) continue;
      want(q.kind === kind, `${id} is a ${q.kind}`);
      want(q.subject === draft.subject, `${id} is from ${q.subject}`);
      want(!q.skipScoring && !q.caution, `${id} is not scored or carries a caution`);
      want(!liveIds.has(id), `${id} already has a concept in the app`);
    }
}
for (const h of draft.heldOut) {
  want(bank.has(h.questionId), `${h.questionId} is not in the bank`);
  want(draft.concepts.some((c) => c.id === h.nearestConcept), `${h.questionId} names an unknown concept`);
}
for (const a of additions) {
  const q = bank.get(a.questionId);
  want(q && q.subject === draft.subject && !q.skipScoring, `${a.questionId} cannot be added`);
  want(!liveIds.has(a.questionId), `${a.questionId} already has a concept in the app`);
  want(live.concepts.some((c) => c.id === a.conceptId), `${a.questionId} names a concept that is not in the app`);
}
if (links) {
  const tried = await Promise.all(draft.resources.map(async (r) => {
    const res = await fetch(r.url, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(40_000) }).catch((e) => ({ status: e.name }));
    return [r, res.status];
  }));
  // Some government sites refuse scripts with 403 but open in a browser, so those are listed to open by hand.
  for (const [r, status] of tried) if (status === 403) { byHand++; console.log(`Open by hand: ${r.url}`); } else want(status === 200, `${r.url} answers ${status}`);
}
if (problems.length) { console.error(problems.join("\n")); process.exit(1); }

const cell = (s) => String(s).replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
const row = (id, ...more) => { const q = bank.get(id); return `| ${[id, q.kind === "tossup" ? "Toss-up" : "Bonus", q.speech, q.answer, ...more].map(cell).join(" | ")} |`; };
const parts = [...new Set(draft.concepts.map((c) => c.part))], file = (i) => `${name}-${i + 1}.md`;
const table = (c) => !c.table ? "" : `\n${c.table.map((r, i) => `| ${r.map(cell).join(" | ")} |${i ? "" : `\n|${"---|".repeat(r.length)}`}`).join("\n")}\n\n`;
let n = 0;
parts.forEach((part, i) => {
  const list = draft.concepts.filter((c) => c.part === part), ids = new Set(list.map((c) => c.id)), out = draft.heldOut.filter((h) => ids.has(h.nearestConcept));
  writeFileSync(new URL(`../docs/study-drafts/${file(i)}`, import.meta.url), `# ${draft.subject} draft, part ${i + 1} of ${parts.length}: ${part}

Draft for review. The app does not use it. Lessons read on ${draft.checkedOn}. Made from \`${name}.json\` by \`node scripts/study-draft-review.mjs ${name}\`.

${list.length} concepts, ${list.flatMap(asked).length} questions.

## What to check

1. Does each question really test the concept it is under, and not only mention it?
2. Open the lesson. Does the named part teach that concept, for free, at a level a middle school student can follow?
3. After reading the card and its extra step, could a student answer a different question on the same concept without opening the lesson?
4. Look at the questions left out at the end. Should any of them be in?

Answer with one line per card: number | KEEP, CHANGE or REMOVE | reason. Please report only, and do not edit the files.

${list.map((c) => { const r = resources.get(c.resourceId); return `## ${++n}. ${c.name}

- **Remember:** ${c.focus}
${table(c)}- **Lesson:** [${r.title}](${r.url}), ${r.publisher}. Level: ${r.level.toLowerCase()}. Type: ${r.type}.
- **Where to look:** ${c.whereToLook}

| Question | Kind | Text | Answer | Match |
|---|---|---|---|---|
${asked(c).map((q) => row(q.id, q.extraStep ?? "Direct")).join("\n")}`; }).join("\n\n")}

## Near misses left out

| Question | Kind | Text | Answer | Why it is out |
|---|---|---|---|---|
${out.map((h) => row(h.questionId, h.reason)).join("\n")}
`);
});
if (additions.length) writeFileSync(new URL(`../docs/study-drafts/${name}-additions.md`, import.meta.url), `# ${draft.subject} questions for cards already in the app

Draft for review. These questions fit a card that is already live, so they need no new card. The card itself does not change.

| Question | Kind | Text | Answer | Card | Its focus sentence | Its lesson | Why it fits |
|---|---|---|---|---|---|---|---|
${additions.map((a) => { const c = live.concepts.find((x) => x.id === a.conceptId), r = live.resources.find((x) => x.id === c.resourceId); return row(a.questionId, c.name, c.focus, `[${r.title}](${r.url})`, a.why); }).join("\n")}
`);
const named = new Set([...mapped, ...additions.map((a) => a.questionId), ...liveIds, ...liveOut, ...draft.heldOut.map((h) => h.questionId)]);
const rest = [...bank.values()].filter((q) => q.subject === draft.subject && !q.skipScoring && !named.has(q.id));
writeFileSync(new URL(`../docs/study-drafts/${name}-no-card.md`, import.meta.url), `# ${draft.subject} questions with no card

Most ask for one fact or name. The others share an idea with fewer than 3 questions. ${rest.length} questions.

| Question | Kind | Text | Answer | Subtopic |
|---|---|---|---|---|
${rest.sort((a, b) => `${a.topic}${a.subtopic}`.localeCompare(`${b.topic}${b.subtopic}`)).map((q) => row(q.id, q.subtopic)).join("\n")}
`);
const moved = mapped.filter((id) => liveOut.has(id));
console.log(`${draft.concepts.length} concepts, ${draft.resources.length} lessons, ${mapped.length} questions, ${draft.heldOut.length} near misses, ${rest.length} with no card: all checks passed${links ? `, ${draft.resources.length - byHand} lessons open, ${byHand} to open by hand` : ""}`);
console.log(parts.map((p, i) => `${file(i)}: ${p}, ${draft.concepts.filter((c) => c.part === p).length} concepts`).join("\n"));
console.log(`Left out of the first batch, now in: ${moved.join(", ") || "none"}`);
