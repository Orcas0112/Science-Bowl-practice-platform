import { useSyncExternalStore } from "react";

export const SEAT_CODES = ["A-C", "A-1", "A-2", "A-3", "B-C", "B-1", "B-2", "B-3"] as const;
export type SeatCode = (typeof SEAT_CODES)[number];

export const SEAT_LABEL: Record<string, string> = {
  "A-C": "A Captain", "A-1": "A1", "A-2": "A2", "A-3": "A3",
  "B-C": "B Captain", "B-1": "B1", "B-2": "B2", "B-3": "B3",
};

export interface Prefs {
  theme: "light" | "dark";
  voiceURI: string | null;
  rate: number;
  volume: number;
  keys: Record<SeatCode, string>;
  calKey: boolean;
  calMic: boolean;
  calibratedSent: boolean;
}

const DEFAULT_KEYS: Record<SeatCode, string> = {
  "A-C": "Space", "A-1": "1", "A-2": "2", "A-3": "3",
  "B-C": "0", "B-1": "7", "B-2": "8", "B-3": "9",
};

const DEFAULTS: Prefs = {
  theme: "light",
  voiceURI: null,
  rate: 1,
  volume: 1,
  keys: DEFAULT_KEYS,
  calKey: false,
  calMic: false,
  calibratedSent: false,
};

const KEY = "sb.prefs";
let current: Prefs = load();
const listeners = new Set<() => void>();

function load(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const p = JSON.parse(raw) as Partial<Prefs>;
    return { ...DEFAULTS, ...p, keys: { ...DEFAULT_KEYS, ...(p.keys ?? {}) } };
  } catch {
    return DEFAULTS;
  }
}

export function getPrefs() {
  return current;
}

export function setPrefs(patch: Partial<Prefs>) {
  current = { ...current, ...patch };
  localStorage.setItem(KEY, JSON.stringify(current));
  listeners.forEach((l) => l());
}

export function resetKeys() {
  setPrefs({ keys: DEFAULT_KEYS });
}

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
  );
}

export function keyFromEvent(e: KeyboardEvent): string {
  if (e.code === "Space" || e.key === " ") return "Space";
  if (e.key.length === 1) return e.key.toLowerCase();
  return e.key;
}

export function keyLabel(k: string) {
  return k.length === 1 ? k.toUpperCase() : k;
}

export function applyTheme(theme: "light" | "dark") {
  document.documentElement.classList.toggle("dark", theme === "dark");
}
