import { SUBJECTS } from "../game/bank";
import { EARLY_BUZZ } from "../game/engine";
import { PHRASES } from "./voices";

const count = (n: number, line: (i: number) => string) => Array.from({ length: n }, (_, i) => line(i));
const SEATS = ["A Captain", "A 1", "A 2", "A 3", "B Captain", "B 1", "B 2", "B 3"];
const TEAMS = ["Team A", "Team B", "Computer"];

/** Everything the moderator says besides the questions, with the standard team names. Recorded ahead by record.ts. */
export const STANDARD_LINES = [
  ...Object.values(PHRASES), "Correct.", "Incorrect.", "Blurt.", "Interrupt.", EARLY_BUZZ,
  "The question will be read again.", "Halftime.", "Tiebreaker.", "Five toss-ups.", "Question replaced.", "Judge's ruling needed.",
  "Multiple choice.", "Short answer.", ...SUBJECTS.map((s) => `${s}.`),
  ...SEATS.flatMap((s) => [`${s}.`, `Communication violation recorded for ${s}.`]),
  ...count(100, (i) => `Toss-up ${i + 1}. Bonus ${i + 1}.`),
  ...count(50, (i) => `Tiebreaker ${i + 1}.`),
  ...TEAMS.map((t) => `Four points to ${t}.`),
  // Scores are even, because every award is 4 or 10 points.
  ...count(201, (i) => `Final score: tied at ${i * 2}.`),
  ...TEAMS.flatMap((t) => count(201, (i) => `Final score: ${t} ${i * 2}.`)),
  ...TEAMS.flatMap((t) => count(20, (i) => `Score correction: ${t} +${i + 1}. Score correction: ${t} -${i + 1}.`)),
];
