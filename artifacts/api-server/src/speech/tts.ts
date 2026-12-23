import { fork, spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { logger } from "../lib/logger";
import { speechify } from "./normalize";

import { DEFAULT_VOICE, PHRASES } from "./voices";

const DIR = path.resolve(__dirname, "../.cache/tts");
const RATE = 24_000;

interface Job { key: string; voice: string; text: string; urgent: boolean; promise: Promise<Clip>; resolve: (c: Clip) => void; reject: (e: unknown) => void }
export interface Clip { file: string; ms: number }

const jobs = new Map<string, Job>();
const queue: Job[] = [];
let running = false;
let worker: ChildProcess | null = null;
let nextId = 0;
const waiting = new Map<number, { resolve: (pcm: Float32Array) => void; reject: (e: Error) => void }>();

function voiceProcess() {
  if (worker) return worker;
  const child = fork(path.resolve(__dirname, "../tts-worker.cjs"), [], { serialization: "advanced", execArgv: [] });
  child.on("message", (m: { id: number; pcm?: Float32Array; error?: string }) => {
    const w = waiting.get(m.id);
    waiting.delete(m.id);
    if (m.pcm) w?.resolve(m.pcm);
    else w?.reject(new Error(m.error));
  });
  const lost = (err: unknown) => {
    if (worker !== child) return;
    worker = null;
    logger.error({ err }, "Voice process stopped");
    waiting.forEach((w) => w.reject(new Error("Voice process stopped")));
    waiting.clear();
  };
  child.on("error", lost);
  child.on("exit", (code) => lost(`exit ${code}`));
  return (worker = child);
}

function infer(voice: string, segments: string[]) {
  return new Promise<Float32Array>((resolve, reject) => {
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    voiceProcess().send({ id, voice, segments });
  });
}

const keyOf = (voice: string, text: string) => createHash("sha1").update(`3|${voice}|${text}`).digest("hex");

/** The clip if it is already rendered; never waits. */
export function peek(voice: string, text: string): Clip | null {
  const base = path.join(DIR, keyOf(voice, text));
  if (!existsSync(`${base}.json`)) return null;
  return { file: `${base}.mp3`, ms: (JSON.parse(readFileSync(`${base}.json`, "utf8")) as { ms: number }).ms };
}

/** Renders (or reuses) a clip. Urgent requests are rendered before prefetches. */
export function synth(voice: string, text: string, urgent = true): Promise<Clip> {
  const ready = peek(voice, text);
  if (ready) return Promise.resolve(ready);
  const key = keyOf(voice, text);
  let job = jobs.get(key);
  if (job) {
    job.urgent ||= urgent;
    return job.promise;
  }
  job = { key, voice, text, urgent } as Job;
  job.promise = new Promise<Clip>((resolve, reject) => Object.assign(job!, { resolve, reject }));
  jobs.set(key, job);
  queue.push(job);
  void pump();
  return job.promise;
}

export function prefetch(voice: string, text: string, urgent = false) {
  synth(voice, text, urgent).catch((err) => logger.warn({ err }, "Speech prefetch failed"));
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const i = queue.findIndex((j) => j.urgent);
    const [job] = queue.splice(i < 0 ? 0 : i, 1);
    try {
      job!.resolve(await render(job!));
    } catch (err) {
      job!.reject(err);
    }
    jobs.delete(job!.key);
  }
  running = false;
}

async function render({ key, voice, text }: Job): Promise<Clip> {
  const pcm = await infer(voice, speechify(text));
  const length = pcm.length;
  // Consistent volume across clips and voices.
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < pcm.length; i++) pcm[i]! *= 0.9 / peak;

  await mkdir(DIR, { recursive: true });
  const base = path.join(DIR, key);
  await new Promise<void>((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-b:a", "64k", "-f", "mp3", `${base}.tmp`]);
    ff.on("error", reject);
    ff.on("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${signal ?? code}`))));
    ff.stdin.on("error", reject); // an encoder crash must fail this clip, not the server
    ff.stdin.end(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  });
  await rename(`${base}.tmp`, `${base}.mp3`);
  const ms = Math.round((length / RATE) * 1000);
  await writeFile(`${base}.json`, JSON.stringify({ ms }));
  return { file: `${base}.mp3`, ms };
}

/** Loads the model and renders the short calls every match uses, so recognition is immediate. */
export function warmUp() {
  for (const seat of ["A Captain", "A 1", "A 2", "A 3", "B Captain", "B 1", "B 2", "B 3"]) prefetch(DEFAULT_VOICE, `${seat}.`);
  for (const text of [...Object.values(PHRASES), "Correct.", "Incorrect."]) prefetch(DEFAULT_VOICE, text);
}
