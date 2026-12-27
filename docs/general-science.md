# General Science and scientific skills

Some questions, whatever their subject, need a general science skill: changing units, reading a graph, choosing a tool. The Department of Energy sets 11 to 16 have no printed General Science category, so these are our own tags, not an official category.

## The data

`artifacts/api-server/data/skills.json` holds the 10 skills and the tags of 239 questions. The first number of a question is its **main skill**, the only one that is ever counted. A second number only helps to find the question in the Question Bank. Nothing else about a question changes: its ID, subject, topic, printed category, wording and answer stay as they are.

The study cards on these skills are in `study-concepts.json`, with a `skill` number. `docs/study-concepts.md` lists them for review. After a miss, a card with a `skill` also shows the `extraStep` of that question, as "For this question". On the older cards an `extraStep` is only a note for reviewers and is never sent to players.

## The rules

- Practice by skill works in Custom, Toss-ups and Bonuses. It takes the place of subjects and topics. Matches, the Daily Challenge and rooms ignore skills, so their mix of subjects is unchanged.
- Each question is asked by itself, because the bonus printed with a toss-up is rarely on the same skill. When Team B has players only toss-ups are asked, because a bonus by itself always goes to Team A.
- Balanced practice takes turns between skills 3, 4, 5, 7, 8 and 9. When one runs out, the others fill in, and the page says so before the start.
- The history of science (10) joins only when the player adds it. Laboratory safety (6) has 1 question, so it has a card and no practice.
- My Progress shows skills in a table of their own, which is never added to the subjects. It is worked out from saved answers, so older practice counts and nothing is stored twice.
- A skill is judged after 5 different questions. A skill with fewer than 5 questions in the bank shows only how many were tried.
- The Team page says how many players find a skill weak, only from 2 players up, and never who.

## Adding older question sets

1. Keep the category printed on the sheet in `printed-categories.json`, "General Science" included. It is a record of the original and is never replaced.
2. Give each question one of the six learning subjects by what it really asks. "General Science" is not a seventh subject.
3. Add skill tags only to questions that need the skill. A question printed as General Science gets no tag because of that alone.
4. Update the counts in the tests ("239 questions carry skills", "every question carries its printed category") on purpose, never to make a test pass.
