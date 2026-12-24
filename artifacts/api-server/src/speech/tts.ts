import { fork, type ChildProcess } from "node:child_process";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { logger } from "../lib/logger";
import { SUBJECTS } from "../game/bank";
import { joinClips, keyOf, readClip, saveClip, type Clip } from "./clip";
import { speechify } from "./normalize";
import { DEFAULT_VOICE, PHRASES } from "./voices";

const DIR = path.resolve(__dirname, "../.cache/tts");
const RECORDED = path.resolve(__dirname, "../recordings");

/** What to render first: a clip someone is waiting to hear, the rest of a line being read, current questions, upcoming ones. */
export enum Rank { Later, Soon, Next, Now }
interface Job { key: string; voice: string; segments: string[]; rank: Rank; promise: Promise<Clip>; resolve: (c: Clip) => void; reject: (e: unknown) => void }
export type { Clip };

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

/** The clip if it is already rendered; never waits. */
export const peek = (voice: string, text: string) => ready(keyOf(voice, speechify(text)));

/** Recorded ahead of time (see record.ts), or rendered since the server started. */
const ready = (key: string) => readClip(RECORDED, key) ?? readClip(DIR, key);

/** Renders (or reuses) a whole text as one clip, for a listener who is waiting. */
export const synth = (voice: string, text: string) => render(voice, speechify(text), Rank.Now);

/** Renders (or reuses) one sentence, so playback can start before the rest of the text is ready. */
export const synthPart = (voice: string, sentence: string) => render(voice, [sentence], Rank.Now);

/** Speech is prepared ahead only while the line is short; beyond the second number even a waiting listener is refused. */
const MAX_AHEAD = 200, MAX_QUEUE = 500;

function render(voice: string, segments: string[], rank: Rank): Promise<Clip> {
  const key = keyOf(voice, segments);
  const clip = ready(key);
  if (clip) return Promise.resolve(clip);
  if (segments.length === 1) return queued(key, voice, segments, rank);
  // Only the sentences that do not exist yet need the voice.
  return Promise.all(segments.map((s) => render(voice, [s], rank))).then((parts) =>
    joined(key, parts).catch((err) => {
      logger.warn({ err }, "Could not join sentences");
      return queued(key, voice, segments, rank);
    }));
}

const joins = new Map<string, Promise<Clip>>();
function joined(key: string, parts: Clip[]) {
  const clip = ready(key);
  if (clip) return Promise.resolve(clip);
  let join = joins.get(key);
  if (!join) {
    join = mkdir(DIR, { recursive: true }).then(() => joinClips(DIR, key, parts)).finally(() => joins.delete(key));
    joins.set(key, join);
  }
  return join;
}

function queued(key: string, voice: string, segments: string[], rank: Rank): Promise<Clip> {
  let job = jobs.get(key);
  if (job) {
    job.rank = Math.max(job.rank, rank);
    return job.promise;
  }
  if (queue.length >= MAX_QUEUE) return Promise.reject(new Error("Too much speech is waiting"));
  job = { key, voice, segments, rank } as Job;
  job.promise = new Promise<Clip>((resolve, reject) => Object.assign(job!, { resolve, reject }));
  jobs.set(key, job);
  queue.push(job);
  void pump();
  return job.promise;
}

function ahead(voice: string, segments: string[], rank: Rank) {
  if (rank < Rank.Now && queue.length >= MAX_AHEAD) return;
  render(voice, segments, rank).catch((err) => logger.warn({ err }, "Speech prefetch failed"));
}

/** Queues a whole text as one clip. Urgent means a live room is waiting for it, so local matches must not overtake it. */
export const prefetch = (voice: string, text: string, urgent = false) => ahead(voice, speechify(text), urgent ? Rank.Now : Rank.Later);

/** Queues every sentence of a text, in order. */
export function prefetchParts(voice: string, text: string, rank = Rank.Later) {
  for (const s of speechify(text)) ahead(voice, [s], rank);
}

async function pump() {
  if (running) return;
  running = true;
  while (queue.length) {
    const top = queue.reduce((max, j) => Math.max(max, j.rank), 0);
    const [job] = queue.splice(queue.findIndex((j) => j.rank === top), 1);
    try {
      job!.resolve(await encode(job!));
    } catch (err) {
      job!.reject(err);
    }
    jobs.delete(job!.key);
  }
  running = false;
}

async function encode({ key, voice, segments }: Job): Promise<Clip> {
  const pcm = await infer(voice, segments);
  await mkdir(DIR, { recursive: true });
  return saveClip(DIR, key, pcm);
}

/** Loads the model and renders the short calls every match uses, so recognition is immediate. */
export function warmUp() {
  // The recordings cover almost everything, so ask for one word to load the model for the lines they cannot, such as scores.
  infer(DEFAULT_VOICE, ["Ready."]).catch((err) => logger.warn({ err }, "The voice model did not load"));
  for (const seat of ["A Captain", "A 1", "A 2", "A 3", "B Captain", "B 1", "B 2", "B 3"]) prefetch(DEFAULT_VOICE, `${seat}.`);
  for (const text of [...Object.values(PHRASES), "Correct.", "Incorrect."]) prefetch(DEFAULT_VOICE, text);
  // The sentences that introduce questions, so a match can begin speaking at once.
  for (const text of ["Multiple choice.", "Short answer.", ...SUBJECTS.map((s) => `${s}.`)]) prefetch(DEFAULT_VOICE, text);
  for (let n = 1; n <= 10; n++) for (const kind of ["Toss-up", "Bonus"]) prefetch(DEFAULT_VOICE, `${kind} ${n}.`);
}
