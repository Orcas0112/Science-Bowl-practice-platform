// Downloads the recorded moderator lines named in recordings.json into recordings/. Used when the container is built.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const { url, sha256 } = JSON.parse(readFileSync("recordings.json", "utf8"));
mkdirSync("recordings", { recursive: true });
if (!url) {
  console.log("No recordings are published; the voice will be made during play.");
  process.exit(0);
}
const res = await fetch(url);
if (!res.ok) throw new Error(`Recordings: ${res.status} from ${url}`);
const body = Buffer.from(await res.arrayBuffer());
const found = createHash("sha256").update(body).digest("hex");
if (found !== sha256) throw new Error(`Recordings: expected ${sha256}, downloaded ${found}`);
writeFileSync("recordings.tar", body);
const tar = spawnSync("tar", ["-xf", "recordings.tar", "-C", "recordings"], { stdio: "inherit" });
rmSync("recordings.tar");
if (tar.status !== 0) throw new Error("Recordings: could not unpack");
const clips = readdirSync("recordings").filter((f) => f.endsWith(".json")).length;
if (!clips) throw new Error("Recordings: the archive holds no clips");
console.log(`Recordings ready: ${clips} clips, ${Math.round(body.length / 1e6)} MB`);
