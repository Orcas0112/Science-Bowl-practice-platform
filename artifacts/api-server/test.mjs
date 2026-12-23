import { build } from "esbuild";
import { spawnSync } from "node:child_process";
await build({ entryPoints: ["src/game/game.test.ts"], bundle: true, platform: "node", format: "esm", outfile: "dist/game.test.mjs", logLevel: "warning" });
process.exit(spawnSync(process.execPath, ["--test", "dist/game.test.mjs"], { stdio: "inherit" }).status ?? 1);
