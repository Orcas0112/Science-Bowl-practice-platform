import type { MatchConfig, MatchConfigMode, SeatInput } from "@workspace/api-client-react";
import { SEAT_CODES, type SeatCode } from "./prefs";

export const MODES: { value: MatchConfigMode; label: string; desc: string }[] = [
  { value: "quick", label: "Quick round", desc: "10 toss-ups, mixed subjects" },
  { value: "solo", label: "Solo drill", desc: "Toss-ups with bonuses, one seat" },
  { value: "computer", label: "Versus computer", desc: "Your seat against a bot team" },
  { value: "regional", label: "Regional match", desc: "Full teams, voice read" },
  { value: "national", label: "National match", desc: "Full teams, timed halves" },
  { value: "tossups", label: "Toss-ups only", desc: "Buzzer speed" },
  { value: "bonuses", label: "Bonuses only", desc: "Twenty-second answers" },
  { value: "review", label: "Missed-question review", desc: "Questions you got wrong" },
  { value: "custom", label: "Practice", desc: "Your own choice of questions" },
];

export const BOT_NAMES = ["Noether", "Curie", "Kepler", "Lovelace", "Hubble", "Franklin", "Faraday"];

export interface SeatRow {
  code: SeatCode;
  on: boolean;
  type: "human" | "computer";
  name: string;
}

export function defaultSeats(nickname: string, mode: MatchConfigMode): SeatRow[] {
  const full = mode === "regional" || mode === "national";
  const vs = mode === "computer" || full;
  return SEAT_CODES.map((code, i) => {
    if (code === "A-C") return { code, on: true, type: "human", name: nickname };
    const on = full || (vs && (code === "B-C" || code === "B-1"));
    return { code, on, type: "computer", name: BOT_NAMES[(i - 1) % BOT_NAMES.length] ?? "Bot" };
  });
}

export function defaultConfig(mode: MatchConfigMode, nickname: string): MatchConfig & { seatRows: SeatRow[] } {
  const full = mode === "regional" || mode === "national";
  return {
    mode,
    presentation: "voice",
    answerMethod: "typed",
    status: mode === "review" ? "missed" : "any",
    formats: ["mc", "short"],
    questionCount: mode === "quick" || mode === "custom" ? 10 : full ? 23 : 15,
    difficulty: "varsity",
    teamAName: nickname ? `${nickname}'s team` : "Team A",
    teamBName: full || mode === "computer" ? "Computer" : "Team B",
    answerSeconds: 8,
    audioEnabled: true,
    seatRows: defaultSeats(nickname, mode),
  };
}

export function toSeats(rows: SeatRow[]): SeatInput[] {
  return rows
    .filter((r) => r.on || r.code === "A-C")
    .map((r) => ({ code: r.code, type: r.code === "A-C" ? "human" : r.type, name: r.name.trim() || r.code }));
}

export const MODE_LABEL: Record<string, string> = Object.fromEntries(MODES.map((m) => [m.value, m.label]).concat([["daily", "Daily challenge"]]));
