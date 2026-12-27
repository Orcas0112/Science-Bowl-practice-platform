import { studyAfter } from "./attempts";
import { otherAnswer, parseChoices } from "./answers";
import { announcedSubject } from "./bank";
import { captain, clockMs, currentQuestion, eligibleTeams, tally } from "./engine";
import type { MatchState, Question } from "./types";

/** What the browser may see. Answer keys stay here until a question is resolved. */
export function view(s: MatchState, now = Date.now()) {
  const q = s.phase === "finished" || s.phase === "halftime" ? null : currentQuestion(s);
  const recognized = s.seats.find((x) => x.code === s.recognized);
  const botBuzzes = q && s.current === "tossup" && (s.phase === "ready" || s.phase === "tossup")
    ? Object.entries(s.bots)
        .filter(([code, p]) => p.willBuzz && eligibleTeams(s).includes(code[0] as "A" | "B"))
        .map(([seat, p]) => ({
          seat,
          atFraction: s.readingDone ? null : p.atFraction,
          afterReadMs: s.readingDone ? (p.afterReadMs ?? 900) : p.afterReadMs,
        }))
    : [];
  // Audio-only competition sends no written question to the device. A judge may still peek at the printed one.
  const written = s.config.presentation !== "voice";
  const peek = written || s.config.answerMethod === "judge";
  // Someone practicing alone rules on their own answer, which can no longer change, so they may see and hear the question again.
  const alone = s.seats.filter((x) => x.type === "human").length === 1;
  const responder = s.phase === "bonus" ? (s.bonusTeam ? captain(s, s.bonusTeam) : undefined) : recognized;
  return {
    id: s.id, version: s.version,
    // The chosen questions would tell which one is being read.
    config: s.phase === "finished" ? s.config : { ...s.config, questionIds: undefined }, phase: s.phase, teamNames: s.teamNames, scores: s.scores, tally: tally(s),
    seats: s.seats.map((x) => ({ ...x, ...seatTotals(s, x.code) })),
    questionNumber: s.index + 1, bonusAlone: !!s.queue[s.index] && s.queue[s.index]![0] === null, totalQuestions: s.queue.length, half: s.half, clockMs: clockMs(s, now),
    tiebreaker: s.tiebreakStart !== null,
    question: q ? { id: peek || (alone && s.phase === "judging") ? q.id : null, kind: q.kind, format: q.format, subject: announcedSubject(q), speechText: written ? q.speech : null, imageUrl: peek ? `/api/question-images/${q.id}.png` : null } : null,
    audioKey: `${s.index}-${s.current}-${s.version}`,
    eligibleTeams: s.current === "tossup" ? eligibleTeams(s) : [],
    recognizedSeat: s.recognized, bonusTeam: s.bonusTeam, restartReading: s.restartReading, botBuzzes,
    botWillAnswer: responder?.type === "computer" && (s.phase === "recognized" || s.phase === "bonus"),
    announcement: s.announcement, pendingAnswer: s.phase === "judging" ? (q ? withChoice(q, s.pending!.answer) : s.pending!.answer) : null,
    officialAnswer: s.phase === "judging" && q ? (q.validatedAnswer ?? q.answer) : null,
    judgeNote: s.phase === "judging" && q ? noteFor(q, s.pending!.answer) : null,
    lastResult: s.phase === "result" && s.lastResult ? { ...s.lastResult, tried: s.events.some((e) => e.qid === s.lastResult!.questionId && e.seat !== null), study: studyAfter(s) } : null, winner: s.winner,
    newAchievements: s.newAchievements, moments: s.moments, log: s.log.slice(-60),
  };
}

/** "X" as "X) Hydroelectric" for the person who rules: the question was read aloud, so the letter alone says little. The saved answer stays as it was given. */
export function withChoice(q: Question, given: string): string {
  const letter = q.format === "mc" ? /^\s*[([]?([wxyz])[)\].]?\s*$/i.exec(given)?.[1]?.toLowerCase() : undefined;
  const words = letter && parseChoices(q.speech, (s) => s.replace(/\s*\[[^\]]*$/, "").replace(/\s+/g, " ").trim())[letter];
  return words ? `${letter!.toUpperCase()}) ${words}` : given;
}

/** Why an answer other than the official one may also be right. */
function noteFor(q: Question, given: string) {
  const other = otherAnswer(q, given);
  return other && { reason: other.reason, source: other.source ?? null };
}

function seatTotals(s: MatchState, code: string) {
  const own = s.events.filter((e) => e.seat === code && e.correct);
  return { tossupsCorrect: own.filter((e) => e.kind === "tossup").length, points: own.reduce((n, e) => n + e.points, 0) };
}
