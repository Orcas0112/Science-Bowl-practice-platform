import { announcedSubject, byId } from "./bank";
import { acceptedAnswers, evaluate } from "./answers";
import { keyText } from "./attempts";
import { isOfficial } from "./select";
import type { GameEvent, MatchState, Question, Seat, Team } from "./types";

export const BONUS_MS = 20_000;
const SEAT_NAMES: Record<string, string> = { C: "Captain", "1": "1", "2": "2", "3": "3" };
export const seatLabel = (code: string) => `${code[0]} ${SEAT_NAMES[code.slice(2)]}`;
const other = (t: Team): Team => (t === "A" ? "B" : "A");
export class RuleError extends Error {}

export interface Action {
  type: string; seat?: string; answer?: string; readFraction?: number; msAfterRead?: number;
  remainingMs?: number; correct?: boolean; team?: Team; points?: number;
  /** The judge's own seat, if the judge also plays. Only a room sets it. */
  judgeSeat?: string;
}

export function currentQuestion(s: MatchState): Question | null {
  const pair = s.queue[s.index];
  const id = pair?.[s.current === "tossup" ? 0 : 1];
  return id ? (byId.get(id) ?? null) : null;
}

export const teamSeats = (s: MatchState, t: Team) => s.seats.filter((x) => x.team === t);
export const captain = (s: MatchState, t: Team): Seat | undefined =>
  teamSeats(s, t).find((x) => x.code.endsWith("C")) ?? teamSeats(s, t)[0];
/** Practice with nobody on the other side: no points to win from anyone, only questions to get right. */
export const unopposed = (s: MatchState) => !teamSeats(s, "A").length || !teamSeats(s, "B").length;
/** Questions that are over, and how many of them were answered correctly. `team`: not by one player alone. */
export const tally = (s: MatchState) => ({ team: teamSeats(s, "A").length > 1, right: s.events.filter((e) => e.correct).length, done: new Set(s.events.map((e) => e.qid)).size });
/** Seat of the player who had to see the official answer of the open toss-up to rule on it. */
export const reviewer = (s: MatchState) =>
  (s.current === "tossup" && s.events.find((e) => e.kind === "tossup" && e.tossIndex === s.index && e.sawAnswer)?.sawAnswer) || null;
/** Teams with someone left who may buzz: not locked out, and not only the player who has seen the answer. */
export const eligibleTeams = (s: MatchState): Team[] =>
  (["A", "B"] as Team[]).filter((t) => !s.locked.includes(t) && teamSeats(s, t).some((x) => x.code !== reviewer(s)));

export function clockMs(s: MatchState, now: number): number | null {
  if (s.halfMs === null || s.tiebreakStart !== null) return null;
  return Math.max(0, s.halfMs - (s.clockStartedAt === null ? 0 : now - s.clockStartedAt));
}

/** The moderator says the same after a wrong answer and after none. The log tells them apart, as the screen does. */
const logged = (message: string, given: string | null) => (given === "" ? message.replace("Incorrect.", "Time ran out.") : message);
function say(s: MatchState, text: string, now: number, given: string | null = null) {
  s.announcement = text;
  s.log.push({ at: new Date(now).toISOString(), text: logged(text, given) });
  if (s.log.length > 300) s.log.shift();
}

/** Alone there is no penalty to announce, but the player should still hear that the buzz was early. */
export const EARLY_BUZZ = "Early buzz.";
const RATES = { rookie: { know: 0.35, interrupt: 0.1 }, varsity: { know: 0.55, interrupt: 0.2 }, champion: { know: 0.75, interrupt: 0.3 } };

/** Computer players decide from chance and difficulty only; never from the answer key or unread text. */
export function planBots(s: MatchState, random: () => number) {
  const rate = RATES[s.config.difficulty ?? "varsity"];
  s.bots = {};
  for (const seat of s.seats.filter((x) => x.type === "computer")) {
    const knows = random() < rate.know;
    const willBuzz = knows ? random() < 0.85 : random() < 0.08;
    const early = random() < rate.interrupt;
    s.bots[seat.code] = {
      knows, willBuzz,
      atFraction: early ? 0.45 + random() * 0.5 : null,
      afterReadMs: early ? null : Math.round(500 + random() * 4200),
    };
  }
}

export function loadQuestion(s: MatchState, kind: "tossup" | "bonus", now: number, random: () => number) {
  s.current = kind;
  s.phase = "ready";
  s.readingStarted = s.readingDone = s.restartReading = false;
  s.recognized = null; s.buzz = null; s.pending = null; s.lastResult = null;
  if (kind === "tossup") { s.locked = []; s.buzzedTeams = []; s.bonusTeam = null; }
  planBots(s, random);
  const q = currentQuestion(s)!;
  const n = s.tiebreakStart !== null ? `Tiebreaker ${s.index - s.tiebreakStart + 1}` : `${kind === "tossup" ? "Toss-up" : "Bonus"} ${s.index + 1}`;
  say(s, `${n}. ${announcedSubject(q)}. ${q.format === "mc" ? "Multiple choice" : "Short answer"}.`, now);
}

function record(s: MatchState, q: Question, now: number, e: Partial<GameEvent> & { before: Record<Team, number> }) {
  const key = acceptedAnswers(q.validatedAnswer ?? q.answer);
  const c = clockMs(s, now);
  s.events.push({
    n: s.events.length, at: new Date(now).toISOString(), kind: q.kind, qid: q.id, subject: q.subject, topic: q.topic,
    subtopic: q.subtopic, format: q.format, answer: key.main, letter: key.letter,
    seat: null, team: null, correct: false, interrupted: false, blurt: false, msAfterRead: null, fraction: null,
    remainingMs: null, half: s.half, expired: c === 0, clockMs: c, penaltyTo: null, points: 0, tossIndex: s.index,
    otherTeamBuzzed: false, tiebreaker: s.tiebreakStart !== null, after: { ...s.scores }, ...e,
  });
}

function resolved(s: MatchState, q: Question, correct: boolean, seat: string | null, points: number, pointsTeam: Team | null, message: string, given: string | null, now: number) {
  s.phase = "result";
  s.lastResult = {
    questionId: q.id, kind: q.kind, correct, seat, points, pointsTeam, message, answerGiven: given,
    correctAnswer: keyText(q),
    explanation: q.explanation, note: q.note,
  };
  say(s, message, now, given);
}

function trustedReaction(s: MatchState, claimed: number | undefined, now: number): number | null {
  const server = now - (s.readingDoneAt ?? now);
  // Unmeasurable or implausible claims earn no timing credit.
  return claimed !== undefined && claimed >= 0 && claimed <= server + 250 && server - claimed <= 1500 ? Math.round(claimed) : null;
}

/** Applies a ruling on the recognized player's toss-up or bonus response. */
function rule(s: MatchState, correct: boolean, given: string | null, now: number, remainingMs: number | null, blurt = false, judgeSeat?: string) {
  const q = currentQuestion(s)!;
  const seat = s.seats.find((x) => x.code === s.recognized)!;
  const before = { ...s.scores };
  const team = seat.team;
  if (q.kind === "bonus") {
    if (correct) s.scores[team] += 10;
    record(s, q, now, { before, seat: seat.code, team, correct, remainingMs, points: correct ? 10 : 0, given });
    resolved(s, q, correct, seat.code, correct ? 10 : 0, correct ? team : null, correct ? "Correct." : "Incorrect.", given, now);
    return;
  }
  const interrupted = s.buzz?.interrupted ?? false;
  const otherTeamBuzzed = s.buzzedTeams.includes(other(team));
  const base = { before, seat: seat.code, team, interrupted, blurt, msAfterRead: s.buzz?.msAfterRead ?? null, fraction: s.buzz?.fraction ?? null, otherTeamBuzzed, given };
  if (correct) {
    s.scores[team] += 4;
    s.bonusTeam = team;
    record(s, q, now, { ...base, correct: true, points: 4 });
    resolved(s, q, true, seat.code, 4, team, "Correct.", given, now);
    return;
  }
  const penalty = interrupted && teamSeats(s, other(team)).length ? other(team) : null;
  if (penalty) s.scores[penalty] += 4;
  s.locked.push(team);
  record(s, q, now, { ...base, penaltyTo: penalty, ...(judgeSeat && judgeSeat[0] !== team ? { sawAnswer: judgeSeat } : {}) });
  const what = blurt ? "Blurt." : "Incorrect.";
  const message = penalty ? `${what} Interrupt. Four points to ${s.teamNames[penalty]}.` : interrupted && !blurt && unopposed(s) ? `${EARLY_BUZZ} ${what}` : what;
  s.recognized = null; s.buzz = null; s.pending = null;
  if (eligibleTeams(s).length) {
    s.phase = "tossup";
    s.restartReading = !s.readingDone;
    say(s, message + (s.restartReading ? " The question will be read again." : ""), now, given);
  } else resolved(s, q, false, seat.code, penalty ? 4 : 0, penalty, message, given, now);
}

function finish(s: MatchState, now: number) {
  s.phase = "finished";
  s.finishedAt = new Date(now).toISOString();
  s.winner = s.scores.A === s.scores.B ? "tie" : s.scores.A > s.scores.B ? "A" : "B";
  const { right, done } = tally(s);
  if (unopposed(s)) return say(s, `${right} of ${done} correct.`, now);
  say(s, s.winner === "tie" ? `Final score: tied at ${s.scores.A}.` : `Final score: ${s.teamNames.A} ${s.scores.A}. ${s.teamNames.B} ${s.scores.B}.`, now);
}

/** Moves to the next question, halftime, tiebreaker or the end. */
function advance(s: MatchState, now: number, random: () => number, moreTiebreakers: () => [string, null][]) {
  if (s.current === "tossup" && s.bonusTeam && s.queue[s.index]![1] && s.tiebreakStart === null) {
    s.recognized = captain(s, s.bonusTeam)!.code;
    const team = s.bonusTeam;
    loadQuestion(s, "bonus", now, random);
    s.bonusTeam = team; s.recognized = captain(s, team)!.code;
    return;
  }
  const next = () => {
    s.index++;
    if (s.queue[s.index]![0] === null) {
      loadQuestion(s, "bonus", now, random);
      s.bonusTeam = "A"; s.recognized = captain(s, "A")!.code;
    } else loadQuestion(s, "tossup", now, random);
  };
  // With nobody on the other side there is no tie to break.
  const tied = s.scores.A === s.scores.B && !unopposed(s);
  const startTiebreak = () => {
    const extra = moreTiebreakers();
    if (!extra.length) return finish(s, now);
    s.queue = s.queue.slice(0, s.index + 1).concat(extra);
    s.tiebreakStart = s.index + 1;
    say(s, "Tiebreaker. Five toss-ups.", now);
    next();
  };
  if (s.tiebreakStart !== null) {
    if (s.index - s.tiebreakStart + 1 < 5 && s.index + 1 < s.queue.length) return next();
    return tied ? startTiebreak() : finish(s, now);
  }
  const exhausted = s.index + 1 >= s.queue.length;
  if (s.halfMs !== null) {
    if (clockMs(s, now) === 0 && s.half === 1 && !exhausted) {
      s.phase = "halftime";
      return say(s, "Halftime.", now);
    }
    if (clockMs(s, now) === 0 || exhausted) return tied && isOfficial(s.config.mode) ? startTiebreak() : finish(s, now);
  } else if (exhausted) return finish(s, now);
  next();
}

export function apply(s: MatchState, a: Action, now: number, random: () => number, moreTiebreakers: () => [string, null][] = () => []) {
  const need = (ok: boolean, why: string) => { if (!ok) throw new RuleError(why); };
  need(s.phase !== "finished", "The match is over.");
  s.newAchievements = [];
  const q = currentQuestion(s)!;
  const seat = a.seat ? s.seats.find((x) => x.code === a.seat) : undefined;

  switch (a.type) {
    case "start_reading":
      need(s.phase === "ready", "No question is waiting to be read.");
      s.phase = s.current === "tossup" ? "tossup" : "bonus";
      s.readingStarted = true;
      if (!s.heard?.[q.id]) s.heard = { ...s.heard, [q.id]: new Date(now).toISOString() };
      if (s.halfMs !== null && s.clockStartedAt === null) s.clockStartedAt = now;
      return;
    case "reading_finished":
      need(s.readingStarted, "Reading has not started.");
      s.readingDone = true; s.restartReading = false;
      s.readingDoneAt = now;
      return;
    case "buzz":
      need(s.phase === "tossup" && !!seat, "Buzzers are closed.");
      need(eligibleTeams(s).includes(seat!.team), "That team is not eligible.");
      need(seat!.code !== reviewer(s), "You reviewed the answer, so you cannot buzz on this question.");
      s.phase = "recognized";
      s.recognized = seat!.code;
      s.buzz = {
        interrupted: !s.readingDone,
        fraction: s.readingDone ? 1 : Math.min(1, Math.max(0, a.readFraction ?? 0.5)),
        msAfterRead: s.readingDone ? trustedReaction(s, a.msAfterRead, now) : null,
      };
      if (!s.buzzedTeams.includes(seat!.team)) s.buzzedTeams.push(seat!.team);
      return say(s, `${seatLabel(seat!.code)}.`, now);
    case "blurt": {
      need(!!seat && (s.phase === "tossup" || s.phase === "recognized") && s.current === "tossup", "A blurt applies only to an open toss-up.");
      need(!s.locked.includes(seat!.team), "That team has already had its chance.");
      need(seat!.code !== reviewer(s), "That player reviewed the answer and has no turn on this question.");
      if (s.phase !== "recognized" || s.recognized === null) s.buzz = { interrupted: !s.readingDone, fraction: null, msAfterRead: null };
      s.recognized = seat!.code;
      return rule(s, false, null, now, null, true);
    }
    case "violation":
      need(!!seat, "Choose a player.");
      s.violations++;
      return say(s, `Communication violation recorded for ${seatLabel(seat!.code)}.`, now);
    case "answer":
    case "bot_answer": {
      need(s.phase === "recognized" || s.phase === "bonus", "No answer is expected now.");
      const who = s.seats.find((x) => x.code === s.recognized)!;
      need(!a.seat || a.seat === who.code, s.current === "bonus" ? "Only the captain answers a bonus." : "That player was not recognized.");
      if (a.type === "bot_answer") {
        need(who.type === "computer", "That is not a computer player.");
        const right = s.bots[who.code]?.knows ?? false;
        return rule(s, right, right ? (q.validatedAnswer ?? q.answer) : "(wrong answer)", now, s.current === "bonus" ? 8000 : null);
      }
      need(who.type === "human", "Computer players answer for themselves.");
      const given = (a.answer ?? "").slice(0, 200);
      // Bonus time is checked against the server's own clock; a claim is used only if it is close.
      let remaining: number | null = null;
      if (s.current === "bonus" && s.readingDone && s.readingDoneAt) {
        const server = BONUS_MS - (now - s.readingDoneAt);
        if (server < -3000) return rule(s, false, given, now, 0);
        remaining = a.remainingMs !== undefined && Math.abs(a.remainingMs - server) <= 2000 ? a.remainingMs : Math.max(0, Math.round(server));
      }
      if (s.config.answerMethod === "judge") {
        need(given === "__correct__" || given === "__incorrect__", "The judge must rule.");
        return rule(s, given === "__correct__", null, now, remaining);
      }
      const verdict = evaluate(q, given, s.config.answerMethod === "spoken");
      if (verdict === "review") {
        s.phase = "judging";
        s.pending = { answer: given, remainingMs: remaining };
        return say(s, "Judge's ruling needed.", now);
      }
      return rule(s, verdict === "correct", given, now, remaining);
    }
    case "judge":
      need(s.phase === "judging", "There is nothing to judge.");
      return rule(s, !!a.correct, s.pending!.answer, now, s.pending!.remainingMs, false, a.judgeSeat);
    case "no_ruling":
      // Nobody may be blamed for a missing judge: no points, no record, and the match still counts.
      need(s.phase === "judging", "There is nothing to judge.");
      say(s, "No ruling was given, so the question was skipped.", now);
      s.bonusTeam = null; s.current = "bonus"; s.phase = "result";
      return advance(s, now, random, moreTiebreakers);
    case "timeout":
      if (s.phase === "recognized" || s.phase === "bonus") return rule(s, false, "", now, 0);
      need(s.phase === "tossup" && s.readingDone, "Time has not started.");
      record(s, q, now, { before: { ...s.scores }, otherTeamBuzzed: false });
      return resolved(s, q, false, null, 0, null, "Time.", null, now);
    case "next":
      if (s.phase === "halftime") {
        s.half = 2; s.clockStartedAt = null;
        // a fresh clock for the second half
        s.phase = "result";
        s.bonusTeam = null; s.current = "bonus";
        return advance(s, now, random, moreTiebreakers);
      }
      need(s.phase === "result", "Finish the current question first.");
      return advance(s, now, random, moreTiebreakers);
    case "correct_score":
      need(!!a.team && Number.isInteger(a.points) && Math.abs(a.points!) <= 100, "Invalid correction.");
      s.scores[a.team!] += a.points!;
      s.corrections++;
      return say(s, `Score correction: ${s.teamNames[a.team!]} ${a.points! > 0 ? "+" : ""}${a.points}.`, now);
    case "skip_question":
      need(s.phase !== "halftime" && s.phase !== "result", "There is no open question.");
      say(s, "Question replaced.", now);
      s.corrections++;
      s.bonusTeam = null; s.current = "bonus"; s.phase = "result";
      return advance(s, now, random, moreTiebreakers);
    case "end":
      s.corrections++; // ended early: not a qualifying match
      return finish(s, now);
    default:
      throw new RuleError("Unknown action.");
  }
}
