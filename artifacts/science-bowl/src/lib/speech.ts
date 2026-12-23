import { getPrefs } from "./prefs";

/** The moderator voice is rendered by the server; the browser only plays audio. There is no robotic device-voice fallback. */
export type PlayResult = "ok" | "error" | "blocked";
export interface PlayHandle {
  done: Promise<PlayResult>;
  cancel: () => void;
}

// One element, reused, so a single user gesture unlocks audio for the whole visit.
const player = typeof Audio === "undefined" ? null : new Audio();
let cancelCurrent: (() => void) | null = null;

export function voiceQuery() {
  const v = getPrefs().voiceURI;
  return v ? `voice=${encodeURIComponent(v)}` : "";
}

/** Append the listener's chosen voice to a server clip URL. */
export function withVoice(url: string) {
  const q = voiceQuery();
  return q ? `${url}${url.includes("?") ? "&" : "?"}${q}` : url;
}

export function stopSpeech() {
  cancelCurrent?.();
}

/**
 * Play a clip. onProgress receives 0..1. offsetSec joins a clip already in progress;
 * rate overrides the listener's speed (used to keep a multiplayer room in step).
 */
export function playClip(url: string, opts: { onProgress?: (f: number) => void; offsetSec?: number; rate?: number } = {}): PlayHandle {
  stopSpeech();
  if (!player) return { done: Promise.resolve("error"), cancel: () => {} };
  const { volume, rate } = getPrefs();
  let finish: (r: PlayResult) => void = () => {};
  let timer = 0;
  let settled = false;
  const done = new Promise<PlayResult>((resolve) => {
    finish = (r) => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      player.onended = player.onerror = player.onloadedmetadata = null;
      resolve(r);
    };
  });
  const cancel = () => {
    if (settled) return;
    player.pause();
    finish("ok");
  };
  cancelCurrent = cancel;
  player.src = url;
  player.volume = volume;
  player.defaultPlaybackRate = player.playbackRate = opts.rate ?? rate;
  player.preservesPitch = true;
  player.onended = () => {
    opts.onProgress?.(1);
    finish("ok");
  };
  player.onerror = () => finish("error");
  if (opts.offsetSec) player.onloadedmetadata = () => (player.currentTime = Math.min(opts.offsetSec!, player.duration));
  timer = window.setInterval(() => {
    if (player.duration > 0) opts.onProgress?.(Math.min(0.99, player.currentTime / player.duration));
  }, 80);
  player.play().catch((e: DOMException) => {
    if (!settled) finish(e.name === "NotAllowedError" ? "blocked" : "error");
  });
  return { done, cancel };
}

// 50 ms of silence with real samples; some browsers reject an empty file and stay locked.
const SILENCE = `data:audio/wav;base64,${btoa(
  "RIFF\xb4\x01\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x80\x3e\x00\x00\x02\x00\x10\x00data\x90\x01\x00\x00" + "\x00".repeat(400),
)}`;

/** Call from a click or key press so later clips may start without one. */
export function unlockAudio() {
  if (!player || !player.paused) return;
  player.src = SILENCE;
  void player.play().catch(() => {});
}

/** Pace for text-only practice, where the question is shown instead of read. */
export const WORD_MS = 180;
export function estimateMs(text: string) {
  return Math.max(600, text.split(/\s+/).filter(Boolean).length * WORD_MS);
}
