import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { corrections } from "./pronounce";

export const RATE = 24_000;
const KBPS = 64;
export interface Clip { file: string; ms: number }

export const keyOf = (voice: string, segments: string[]) => {
  const text = segments.join("\n"), fixed = corrections(text);
  return createHash("sha1").update(`4|${voice}|${text}${fixed && `|${fixed}`}`).digest("hex");
};

/** The finished clip in this folder, if there is one. The .json file is written last, so it marks a complete clip. */
export function readClip(dir: string, key: string): Clip | null {
  const base = path.join(dir, key);
  try {
    const { ms } = JSON.parse(readFileSync(`${base}.json`, "utf8")) as { ms: number };
    return { file: `${base}.mp3`, ms };
  } catch {
    return null; // missing or damaged: it is made again
  }
}

/** Evens out the volume and saves the clip as MP3. The folder must exist. */
export async function saveClip(dir: string, key: string, pcm: Float32Array): Promise<Clip> {
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < pcm.length; i++) pcm[i]! *= 0.9 / peak;
  const input = ["-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-b:a", `${KBPS}k`];
  return create(dir, key, async (tmp) => {
    await ffmpeg([...input, "-f", "mp3", tmp], Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
    return Math.round((pcm.length / RATE) * 1000);
  });
}

/** Puts finished clips one after another in a new clip, without encoding them again. */
export const joinClips = (dir: string, key: string, clips: Clip[]) =>
  create(dir, key, async (tmp) => {
    const list = `${tmp}.txt`;
    await writeFile(list, clips.map((c) => `file '${c.file.replaceAll("'", "'\\''")}'\n`).join(""));
    try {
      await ffmpeg(["-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-write_xing", "0", "-id3v2_version", "0", "-f", "mp3", tmp]);
    } finally {
      await rm(list, { force: true });
    }
    // Nothing but sound at a constant rate, so the size gives the exact length, including the tiny gaps at each join.
    const ms = Math.round(((await stat(tmp)).size * 8) / KBPS);
    // FFmpeg skips a missing or damaged part without failing.
    if (ms < clips.reduce((n, c) => n + c.ms, 0) - 50) throw new Error("A joined clip came out too short");
    return ms;
  });

const ffmpeg = (args: string[], input?: Buffer) =>
  new Promise<void>((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-y", ...args]);
    ff.on("error", reject);
    ff.on("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${signal ?? code}`))));
    ff.stdin.on("error", reject); // an encoder crash must fail this clip, not the server
    ff.stdin.end(input);
  });

/** Both files appear under their final names only when whole. `make` writes the sound and returns its length. */
async function create(dir: string, key: string, make: (tmp: string) => Promise<number>): Promise<Clip> {
  const base = path.join(dir, key), tmp = `${base}.${randomUUID()}.tmp`;
  try {
    const ms = await make(tmp);
    await rename(tmp, `${base}.mp3`);
    await writeFile(tmp, JSON.stringify({ ms }));
    await rename(tmp, `${base}.json`);
    return { file: `${base}.mp3`, ms };
  } catch (err) {
    await rm(tmp, { force: true });
    throw err;
  }
}
