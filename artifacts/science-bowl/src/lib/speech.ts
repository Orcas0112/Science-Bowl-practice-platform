import { hostIsBusy } from "@workspace/api-client-react";
import { unlockBuzzers } from "./buzzers";
import { savedId } from "./identity";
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

const RETRY_FOR_MS = 60_000;

/** Fetches audio, trying again while the server is busy or unreachable. Other failures are final. */
async function fetchAudio(url: string, signal: AbortSignal): Promise<Response> {
  const giveUpAt = Date.now() + RETRY_FOR_MS;
  for (let wait = 500; ; wait = Math.min(wait * 2, 4000)) {
    const id = savedId();
    const r = await fetch(url, { signal, headers: id ? { authorization: `Bearer ${id}` } : {} }).catch(() => null);
    signal.throwIfAborted();
    if (r?.ok) return r;
    if ((r && !hostIsBusy(r) && r.status < 500) || Date.now() + wait > giveUpAt) throw new Error(`Audio request failed: ${r?.status ?? "no connection"}`);
    await new Promise((resolve) => setTimeout(resolve, wait));
    signal.throwIfAborted();
  }
}

/**
 * Play a moderator line sentence by sentence, starting as soon as the first one is rendered.
 * onProgress covers the whole line, weighted by sentence length.
 */
export function playLine(url: string, opts: { onProgress?: (f: number) => void } = {}): PlayHandle {
  stopSpeech();
  const abort = new AbortController();
  let part: PlayHandle | null = null;
  const cancel = () => {
    abort.abort();
    part?.cancel();
  };
  const get = (u: string) => fetchAudio(u, abort.signal);
  const run = async (): Promise<PlayResult> => {
    const { parts } = (await (await get(url)).json()) as { parts: number[] };
    const total = parts.reduce((a, b) => a + b, 0);
    const [path, query] = url.split("?");
    const clips: Promise<Blob>[] = [];
    const load = (i: number) => {
      if (i >= parts.length || i in clips) return;
      clips[i] = get(`${path}/${i}?${query ?? ""}`).then((r) => r.blob());
      clips[i].catch(() => {}); // reported when its turn comes
    };
    let before = 0;
    for (let i = 0; i < parts.length; i++) {
      for (let k = i; k < i + 3; k++) load(k);
      const src = URL.createObjectURL(await clips[i]);
      try {
        if (abort.signal.aborted) return "ok";
        cancelCurrent = null; // playClip stops whatever is current, which here is this line
        part = playClip(src, { onProgress: (f) => opts.onProgress?.(Math.min(0.99, (before + f * parts[i]) / total)) });
        cancelCurrent = cancel; // stopping the sentence stops the line
        const r = await part.done;
        if (r !== "ok" || abort.signal.aborted) return r;
      } finally {
        URL.revokeObjectURL(src);
      }
      before += parts[i];
    }
    opts.onProgress?.(1);
    return "ok";
  };
  cancelCurrent = cancel;
  const done = run()
    .catch((): PlayResult => (abort.signal.aborted ? "ok" : "error"))
    .then((r) => {
      if (r !== "ok") abort.abort();
      return r;
    });
  return { done, cancel };
}

// 50 ms of silence with real samples; some browsers reject an empty file and stay locked.
const SILENCE = `data:audio/wav;base64,${btoa(
  "RIFF\xb4\x01\x00\x00WAVEfmt \x10\x00\x00\x00\x01\x00\x01\x00\x40\x1f\x00\x00\x80\x3e\x00\x00\x02\x00\x10\x00data\x90\x01\x00\x00" + "\x00".repeat(400),
)}`;

/** Call from a click or key press so later clips may start without one. */
export function unlockAudio() {
  unlockBuzzers();
  if (!player || !player.paused) return;
  player.src = SILENCE;
  void player.play().catch(() => {});
}

/** Pace for text-only practice, where the question is shown instead of read. */
export const WORD_MS = 180;
export function estimateMs(text: string) {
  return Math.max(600, text.split(/\s+/).filter(Boolean).length * WORD_MS);
}
