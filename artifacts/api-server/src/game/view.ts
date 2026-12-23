import { captain, clockMs, currentQuestion, eligibleTeams } from "./engine";
import type { MatchState } from "./types";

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
  const responder = s.phase === "bonus" ? (s.bonusTeam ? captain(s, s.bonusTeam) : undefined) : recognized;
  return {
    id: s.id, version: s.version, config: s.config, phase: s.phase, teamNames: s.teamNames, scores: s.scores,
    seats: s.seats.map((x) => ({ ...x, ...seatTotals(s, x.code) })),
    questionNumber: s.index + 1, totalQuestions: s.queue.length, half: s.half, clockMs: clockMs(s, now),
    tiebreaker: s.tiebreakStart !== null,
    question: q ? { id: q.id, kind: q.kind, format: q.format, subject: q.subject, speechText: q.speech, imageUrl: `/api/question-images/${q.id}.png` } : null,
    eligibleTeams: s.current === "tossup" ? eligibleTeams(s) : [],
    recognizedSeat: s.recognized, bonusTeam: s.bonusTeam, restartReading: s.restartReading, botBuzzes,
    botWillAnswer: responder?.type === "computer" && (s.phase === "recognized" || s.phase === "bonus"),
    announcement: s.announcement, pendingAnswer: s.phase === "judging" ? s.pending!.answer : null,
    officialAnswer: s.phase === "judging" && q ? (q.validatedAnswer ?? q.answer) : null,
    lastResult: s.phase === "result" ? s.lastResult : null, winner: s.winner,
    newAchievements: s.newAchievements, moments: s.moments, log: s.log.slice(-60),
  };
}

function seatTotals(s: MatchState, code: string) {
  const own = s.events.filter((e) => e.seat === code && e.correct);
  return { tossupsCorrect: own.filter((e) => e.kind === "tossup").length, points: own.reduce((n, e) => n + e.points, 0) };
}
