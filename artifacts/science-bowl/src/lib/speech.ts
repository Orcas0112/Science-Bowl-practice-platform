import { getPrefs } from "./prefs";

export const WORD_MS = 180;

const SUB: [RegExp, string][] = [
  [/°\s*C\b/g, " degrees Celsius"],
  [/°\s*F\b/g, " degrees Fahrenheit"],
  [/°/g, " degrees"],
  [/[µμ]/g, "micro"],
  [/π/g, " pi "],
  [/√\s*\(/g, " square root of ("],
  [/√/g, " square root of "],
  [/\bsqrt\s*\(/gi, " square root of ("],
  [/≥/g, " greater than or equal to "],
  [/≤/g, " less than or equal to "],
  [/≠/g, " not equal to "],
  [/≈/g, " approximately "],
  [/±/g, " plus or minus "],
  [/×/g, " times "],
  [/÷/g, " divided by "],
  [/[−–]/g, " minus "],
  [/Δ/g, " delta "],
  [/λ/g, " lambda "],
  [/Ω/g, " ohms "],
  [/θ/g, " theta "],
  [/(\w)\s*\^\s*2\b/g, "$1 squared"],
  [/(\w)\s*\^\s*3\b/g, "$1 cubed"],
  [/(\w)\s*\^\s*\(?(-?\w+)\)?/g, "$1 to the power $2"],
  [/(\d)\s*\/\s*(\d)/g, "$1 over $2"],
  [/\b([a-zA-Z]{1,3})\/([a-zA-Z]{1,3})\b/g, "$1 per $2"],
  [/\b([WXYZ])\)/g, "$1,"],
];

export function normalizeSpeech(text: string): string {
  let t = text;
  for (const [re, rep] of SUB) t = t.replace(re, rep);
  // chemical formulas like H2O, CO2, C6H12O6
  t = t.replace(/\b(?:[A-Z][a-z]?\d*){1,6}\b/g, (tok) => {
    if (!/\d/.test(tok) || !/^[A-Z]/.test(tok)) return tok;
    const parts = tok.match(/[A-Z][a-z]?|\d+/g);
    return parts ? parts.join(" ") : tok;
  });
  return t.replace(/\s+/g, " ").trim();
}

export function speechAvailable() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function englishVoices(): SpeechSynthesisVoice[] {
  if (!speechAvailable()) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
}

export function pickVoice(): SpeechSynthesisVoice | null {
  const voices = englishVoices();
  if (!voices.length) return null;
  const uri = getPrefs().voiceURI;
  return voices.find((v) => v.voiceURI === uri) ?? voices.find((v) => v.default) ?? voices[0];
}

export function estimateMs(text: string) {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(600, words * WORD_MS);
}

export interface SpeakHandle {
  done: Promise<"ok" | "error">;
  cancel: () => void;
}

/** Speak text; onProgress receives 0..1 progress (boundary events, falls back to elapsed time). */
export function speak(raw: string, onProgress?: (f: number) => void): SpeakHandle {
  const text = normalizeSpeech(raw);
  const synth = window.speechSynthesis;
  const prefs = getPrefs();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.rate = prefs.rate;
  u.volume = prefs.volume;
  const est = estimateMs(text) / prefs.rate;
  let boundary: number | null = null;
  let settled = false;
  let interval = 0;
  let safety = 0;
  const start = Date.now();
  const done = new Promise<"ok" | "error">((resolve) => {
    const finish = (r: "ok" | "error") => {
      if (settled) return;
      settled = true;
      clearInterval(interval);
      clearTimeout(safety);
      resolve(r);
    };
    u.onboundary = (e) => {
      boundary = Math.min(1, e.charIndex / Math.max(1, text.length));
    };
    u.onend = () => finish("ok");
    u.onerror = (e) => finish(e.error === "interrupted" || e.error === "canceled" ? "ok" : "error");
    interval = window.setInterval(() => {
      const f = boundary ?? Math.min(0.97, (Date.now() - start) / est);
      onProgress?.(f);
    }, 80);
    safety = window.setTimeout(() => finish("ok"), est * 2.5 + 4000);
  });
  synth.cancel();
  synth.speak(u);
  return {
    done,
    cancel: () => {
      settled = true;
      clearInterval(interval);
      clearTimeout(safety);
      synth.cancel();
    },
  };
}

export function stopSpeech() {
  if (speechAvailable()) window.speechSynthesis.cancel();
}
