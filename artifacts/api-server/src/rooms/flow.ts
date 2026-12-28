import { apply, currentQuestion, eligibleTeams, RuleError, type Action } from "../game/engine";
import type { MatchState, Team } from "../game/types";

/** The server's timetable for an online match: what is playing, and what happens next without any click. */
export interface Flow {
  seq: number;
  step: "prepare" | "announce" | "reread" | "reading" | "window" | "bonus" | "answer" | "judging" | "result" | "halftime" | "idle";
  clip: { kind: "announce" | "question"; text: string; startAt: number; ms: number } | null;
  at: number | null;
  bot: { seat: string; at: number } | null;
}
export interface Timing {
  /** Playback length of a line, or null while it is still being rendered. */
  clipMs: (text: string) => number | null;
  answerSeconds: number;
  autoAdvance: boolean;
  random: () => number;
  moreTiebreakers?: () => [string, null][];
}
/** How long a match waits for its host: to rule on an answer, and for a human moderator to move on. Then it continues, in case the host is gone. */
export const RULING_MS = 60_000, HOST_AWAY_MS = 180_000;
export const idle = (seq: number): Flow => ({ seq, step: "idle", clip: null, at: null, bot: null });

const speechOf = (m: MatchState) => currentQuestion(m)?.speech ?? "";
const run = (m: MatchState, a: Action, now: number, t: Timing) => apply(m, a, now, t.random, t.moreTiebreakers);

function botDuringReading(m: MatchState, start: number, ms: number) {
  const bots = Object.entries(m.bots)
    .filter(([seat, p]) => p.willBuzz && p.atFraction !== null && eligibleTeams(m).includes(seat[0] as Team))
    .map(([seat, p]) => ({ seat, at: start + p.atFraction! * ms }));
  return bots.sort((a, b) => a.at - b.at)[0] ?? null;
}
function botAfterReading(m: MatchState, now: number) {
  const bots = Object.entries(m.bots)
    .filter(([seat, p]) => p.willBuzz && eligibleTeams(m).includes(seat[0] as Team))
    .map(([seat, p]) => ({ seat, at: now + (p.afterReadMs ?? 900) }));
  return bots.sort((a, b) => a.at - b.at)[0] ?? null;
}

function reading(m: MatchState, seq: number, now: number, ms: number): Flow {
  const start = now + 700; // time for every device to fetch the sound
  return { seq, step: "reading", clip: { kind: "question", text: speechOf(m), startAt: start, ms }, at: start + ms, bot: m.current === "tossup" ? botDuringReading(m, start, ms) : null };
}

/** Builds the timetable that follows from the match as it now stands. */
export function plan(m: MatchState, previous: Flow, now: number, t: Timing): Flow {
  const seq = previous.seq + 1;
  if (m.phase === "judging") return { ...idle(seq), step: "judging", at: now + RULING_MS };
  // The final score is still read out, unless its voice takes too long.
  if (m.phase === "finished" && now - Date.parse(m.finishedAt ?? "") > 30_000) return idle(seq);
  const line = m.announcement;
  const ms = t.clipMs(line);
  const questionMs = m.phase === "ready" || m.restartReading ? t.clipMs(speechOf(m)) : 0;
  if (ms === null || questionMs === null) return { seq, step: "prepare", clip: null, at: now + 400, bot: null };
  const startAt = now + 500;
  const clip = { kind: "announce" as const, text: line, startAt, ms };
  const end = startAt + ms;
  const flow: Flow = { seq, step: "idle", clip, at: null, bot: null };
  switch (m.phase) {
    case "ready": return { ...flow, step: "announce", at: end };
    case "tossup":
      if (m.restartReading) return { ...flow, step: "reread", at: end };
      return { ...flow, step: "window", at: end + 5000, bot: botAfterReading(m, end) };
    case "recognized": {
      const seat = m.seats.find((s) => s.code === m.recognized)!;
      if (seat.type === "computer") return { ...flow, step: "answer", at: end + 20_000, bot: { seat: seat.code, at: end + 1200 } };
      return { ...flow, step: "answer", at: end + 2000 + t.answerSeconds * 1000 };
    }
    case "result": return { ...flow, step: "result", at: end + (t.autoAdvance ? 7000 : HOST_AWAY_MS) };
    case "halftime": return { ...flow, step: "halftime", at: now + 120_000 };
    default: return flow;
  }
}

/** The match is over and its final score is still being prepared. */
export const closing = (status: string, f: Flow | null | undefined) => status === "finished" && f?.step === "prepare";

/** When the next automatic thing happens, or null if only a person can move the match on. */
export const nextAt = (f: Flow) => (f.bot && (f.at === null || f.bot.at < f.at) ? f.bot.at : f.at);

/** Carries out whatever has fallen due. Returns the new timetable, or null if nothing was due. */
export function advanceFlow(m: MatchState, f: Flow, now: number, t: Timing): Flow | null {
  const due = nextAt(f);
  if (due === null || now < due || (m.phase === "finished" && f.step !== "prepare")) return null;

  if (f.bot && now >= f.bot.at && (f.at === null || f.bot.at <= f.at)) {
    const seat = f.bot.seat;
    if (m.phase === "tossup" && (f.step === "reading" || f.step === "window")) {
      const fraction = f.step === "reading" ? (f.bot.at - f.clip!.startAt) / f.clip!.ms : 1;
      run(m, { type: "buzz", seat, readFraction: fraction }, now, t);
    } else run(m, { type: "bot_answer", seat }, now, t);
    return plan(m, f, now, t);
  }

  switch (f.step) {
    case "prepare": return plan(m, f, now, t);
    case "announce": {
      const ms = t.clipMs(speechOf(m));
      if (ms === null) return { ...f, step: "prepare", clip: null, at: now + 400 };
      run(m, { type: "start_reading" }, now, t);
      return reading(m, f.seq + 1, now, ms);
    }
    case "reread": {
      const ms = t.clipMs(speechOf(m));
      return ms === null ? { ...f, at: now + 400 } : reading(m, f.seq + 1, now, ms);
    }
    case "reading": {
      run(m, { type: "reading_finished" }, now, t);
      const seq = f.seq + 1;
      if (m.current === "bonus") {
        const captain = m.seats.find((s) => s.code === m.recognized);
        return { seq, step: "bonus", clip: null, at: now + 20_000, bot: captain?.type === "computer" ? { seat: captain.code, at: now + 2000 + t.random() * 6000 } : null };
      }
      return { seq, step: "window", clip: null, at: now + 5000, bot: botAfterReading(m, now) };
    }
    case "window":
    case "bonus":
    case "answer":
      run(m, { type: "timeout" }, now, t);
      return plan(m, f, now, t);
    case "judging":
      run(m, { type: "no_ruling" }, now, t);
      return plan(m, f, now, t);
    case "result":
    case "halftime":
      run(m, { type: "next" }, now, t);
      return plan(m, f, now, t);
    default:
      return null;
  }
}

/** A person's buzz: position in the reading comes from the server clock, never from the device. */
export function buzz(m: MatchState, f: Flow, seat: string, now: number, t: Timing): Flow {
  if (f.step === "reread" || (f.step === "reading" && now < f.clip!.startAt) || (f.step !== "reading" && f.step !== "window"))
    throw new RuleError("Buzzers are closed.");
  const fraction = f.step === "reading" ? (now - f.clip!.startAt) / f.clip!.ms : 1;
  run(m, { type: "buzz", seat, readFraction: fraction }, now, t);
  return plan(m, f, now, t);
}

