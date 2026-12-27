import { localDay, type MatchRecord } from "./achievements";
import type { MatchState, Team } from "./types";

/**
 * Re-labels a match so the given participant sits in seat A-C on team A. The stored match is unchanged.
 * This lets history, statistics and achievements treat every online player the same way.
 */
export function perspective(s: MatchState, participants: Record<string, string> | null, playerId: string): { state: MatchState; record: MatchRecord } {
  const mine = participants?.[playerId] ?? "A-C";
  const flip = mine.startsWith("B");
  const team = <T extends Team | null>(t: T): T => (t && flip ? ((t === "A" ? "B" : "A") as T) : t);
  const turned = (code: string) => `${team(code[0] as Team)}${code.slice(1)}`;
  const me = turned(mine);
  const seat = (code: string) => {
    const c = turned(code);
    return c === me ? "A-C" : c === "A-C" ? me : c;
  };
  const scores = (x: Record<Team, number>) => (flip ? { A: x.B, B: x.A } : x);
  const state: MatchState = {
    ...s,
    scores: scores(s.scores),
    teamNames: flip ? { A: s.teamNames.B, B: s.teamNames.A } : s.teamNames,
    winner: s.winner === "tie" ? "tie" : team(s.winner),
    seats: s.seats.map((x) => ({ ...x, code: seat(x.code), team: team(x.team) })),
    events: s.events.map((e) => ({ ...e, seat: e.seat && seat(e.seat), team: team(e.team), penaltyTo: team(e.penaltyTo), ...(e.sawAnswer ? { sawAnswer: seat(e.sawAnswer) } : {}), before: scores(e.before), after: scores(e.after) })),
  };
  const people = participants
    ? Object.fromEntries(Object.entries(participants).map(([id, code]) => [seat(code), id]))
    : undefined;
  const record: MatchRecord = {
    id: s.id, config: s.config, date: localDay(s.createdAt), finished: s.phase === "finished", scores: state.scores,
    winner: state.winner, events: state.events, seats: state.seats, violations: s.violations, corrections: s.corrections,
    people, heard: s.heard, order: ["C", "1", "2", "3"].map((n) => seat(`${flip ? "B" : "A"}-${n}`)),
  };
  return { state, record };
}
