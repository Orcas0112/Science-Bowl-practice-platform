import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { rename, writeFile } from "node:fs/promises";
import path from "node:path";

export const RATE = 24_000;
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
  await new Promise<void>((resolve, reject) => {
    const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "f32le", "-ar", String(RATE), "-ac", "1", "-i", "pipe:0", "-b:a", "64k", "-f", "mp3", `${base}.tmp`]);
    ff.on("error", reject);
    ff.on("close", (code, signal) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${signal ?? code}`))));
    ff.stdin.on("error", reject); // an encoder crash must fail this clip, not the server
    ff.stdin.end(Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  });
  await rename(`${base}.tmp`, `${base}.mp3`);
  const ms = Math.round((pcm.length / RATE) * 1000);
  await writeFile(`${base}.json`, JSON.stringify({ ms }));
  return { file: `${base}.mp3`, ms };
}
