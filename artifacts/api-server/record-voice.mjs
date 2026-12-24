import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({ entryPoints: ["src/speech/record.ts"], bundle: true, platform: "node", format: "esm", outfile: "dist/record.mjs", logLevel: "warning" });
process.exit(spawnSync(process.execPath, ["dist/record.mjs", ...process.argv.slice(2)], { stdio: "inherit" }).status ?? 1);
