import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export const RATE = 24_000;
const KBPS = 64;
export interface Clip { file: string; ms: number }

export const keyOf = (voice: string, segments: string[]) => createHash("sha1").update(`4|${voice}|${segments.join("\n")}`).digest("hex");

/** The finished clip in this folder, if there is one. The .json file is written last, so it marks a complete clip. */
export function readClip(dir: string, key: string): Clip | null {
  const base = path.join(dir, key);
  if (!existsSync(`${base}.json`)) return null;
  return { file: `${base}.mp3`, ms: (JSON.parse(readFileSync(`${base}.json`, "utf8")) as { ms: number }).ms };
}

/** Evens out the volume and saves the clip as MP3. The folder must exist. */
export async function saveClip(dir: string, key: string, pcm: Float32Array): Promise<Clip> {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < pcm.length; i++) pcm[i]! *= 0.9 / peak;

  const base = path.join(dir, key);
  const input = ["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-b:a", `${KBPS}k`];
  await ffmpeg([...input, "-f", "mp3", `${base}.tmp`], Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  return finish(base, Math.round((pcm.length / RATE) * 1000));
}

/** Puts finished clips one after another in a new clip, without encoding them again. */
export async function joinClips(dir: string, key: string, clips: Clip[]): Promise<Clip> {
  const base = path.join(dir, key);
  await writeFile(`${base}.txt`, clips.map((c) => `file '${c.file.replaceAll("'", "'\\''")}'\n`).join(""));
  await ffmpeg(["-f", "concat", "-safe", "0", "-i", `${base}.txt`, "-c", "copy", "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", `${base}.tmp`]);
  await rm(`${base}.txt`);
  // Nothing but sound at a constant rate, so the size gives the exact length, including the tiny gaps at each join.
  return finish(base, Math.round(((await stat(`${base}.tmp`)).size * 8) / KBPS));
}

const ffmpeg = (args: string[], input?: Buffer) =>
  new Promise<void>((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-y", ...args]);
    ff.on("error", reject);
    ff.on("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${signal ?? code}`))));
    ff.stdin.on("error", reject); // an encoder crash must fail this clip, not the server
    ff.stdin.end(input);
  });

async function finish(base: string, ms: number): Promise<Clip> {
  await rename(`${base}.tmp`, `${base}.mp3`);
  await writeFile(`${base}.json`, JSON.stringify({ ms }));
  return { file: `${base}.mp3`, ms };
}
