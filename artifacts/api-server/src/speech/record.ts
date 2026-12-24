/**
 * Records the default voice reading every question, so the server does not have to render speech during a match.
 * Run `node record-voice.mjs [workers] [threads] [limit]`. Stop it at any time; the next run continues where it left off.
 */
import { fork, type ChildProcess } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { questions, SUBJECTS } from "../game/bank";
import { keyOf, RATE, readClip, saveClip } from "./clip";
import { speechify } from "./normalize";
import { DEFAULT_VOICE, PHRASES } from "./voices";

const [workers = 1, threads = 0, limit = Infinity] = process.argv.slice(2).map(Number);
const DIR = path.resolve("recordings");
const RATE_MIN = RATE * 0.35; // shorter than any spoken word plus its pause
mkdirSync(DIR, { recursive: true });

const standard = [
  ...Object.values(PHRASES), "Correct.", "Incorrect.", "Blurt.", "Interrupt.", "Four points to Team A.", "Four points to Team B.",
  "The question will be read again.", "Halftime.", "Tiebreaker.", "Five toss-ups.", "Question replaced.", "Judge's ruling needed.",
  "Multiple choice.", "Short answer.", ...SUBJECTS.map((s) => `${s}.`),
  ...["A Captain", "A 1", "A 2", "A 3", "B Captain", "B 1", "B 2", "B 3"].map((s) => `${s}.`),
  ...Array.from({ length: 50 }, (_, i) => [`Toss-up ${i + 1}.`, `Bonus ${i + 1}.`, `Tiebreaker ${i + 1}.`]).flat(),
];
const sentences = [...new Set([...standard, ...questions.map((q) => q.speech)].flatMap(speechify))];
const todo = sentences.filter((s) => !readClip(DIR, keyOf(DEFAULT_VOICE, [s]))).slice(0, limit);
const total = todo.reduce((n, s) => n + s.length, 0);
console.log(`${sentences.length} sentences, ${sentences.length - todo.length} already recorded or left out, ${todo.length} to record`);

const started = Date.now();
let next = 0, done = 0, chars = 0, audioMs = 0, failed = 0;

const start = () => fork(path.resolve("tts-worker.cjs"), [], { serialization: "advanced", execArgv: [], env: { ...process.env, ...(threads ? { TTS_THREADS: String(threads) } : {}) } });
const render = (w: ChildProcess, segment: string) => new Promise<Float32Array>((resolve, reject) => {
  const finish = (fn: () => void) => { w.off("message", message); w.off("exit", exit); fn(); };
  const message = (m: { pcm?: Float32Array; error?: string }) => finish(() => (m.pcm ? resolve(m.pcm) : reject(new Error(m.error))));
  const exit = () => finish(() => reject(new Error("Voice process stopped")));
  w.on("message", message);
  w.on("exit", exit);
  w.send({ id: 0, voice: DEFAULT_VOICE, segments: [segment] });
});

async function run() {
  let w = start();
  while (next < todo.length) {
    const s = todo[next++]!;
    for (let attempt = 1; ; attempt++) {
      try {
        const pcm = await render(w, s);
        // A sentence the model could not say must not be saved as silence.
        if (pcm.length < RATE_MIN) throw new Error("No speech");
        audioMs += (await saveClip(DIR, keyOf(DEFAULT_VOICE, [s]), pcm)).ms;
        break;
      } catch (err) {
        w.kill();
        w = start();
        if (attempt < 3) continue;
        failed++;
        console.log(`FAILED ${JSON.stringify(s)}: ${(err as Error).message}`);
        break;
      }
    }
    done++;
    chars += s.length;
  }
  w.kill();
}

const report = () => {
  const min = (Date.now() - started) / 60_000;
  console.log(`${new Date().toLocaleTimeString()} ${done}/${todo.length} sentences, ${(audioMs / 60_000).toFixed(1)} min of speech in ${min.toFixed(1)} min, about ${((min * (total - chars)) / Math.max(1, chars) / 60).toFixed(1)} h left, ${failed} failed`);
};
const timer = setInterval(report, 60_000);
await Promise.all(Array.from({ length: workers }, run));
clearInterval(timer);
report();
console.log(failed ? "Finished with failures; run again to retry them." : "Finished.");
process.exit(failed ? 1 : 0);
