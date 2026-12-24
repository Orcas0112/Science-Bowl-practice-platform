# Science Bowl Arena

Unofficial Science Bowl practice on DOE Middle School Regional Sets 11-16: voice moderator, buzzing, official-style scoring, computer players, 150 achievements.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string
- Google Cloud Run: `Dockerfile` runs the site and API as one server; steps in `docs/google-cloud.md`. After a schema change also run `pnpm --filter @workspace/db run generate` and commit `lib/db/migrations`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (ESM bundle)

## Where things live

- Frontend `artifacts/science-bowl`; rules engine, achievements and tests `artifacts/api-server/src/game`
- Question bank `artifacts/api-server/data` (generated; rebuild with `python3 scripts/question-import/import.py` from `attached_assets/bank`, needs tesseract)
- Moderator voice `artifacts/api-server/src/speech` + `tts-worker.cjs` (Kokoro, free, runs on the server); rooms `src/rooms`
- Medal art: edit `scripts/achievement-art/build.cjs`, then run it with node
- Tests: `pnpm --filter @workspace/api-server test`

## Architecture decisions

- Answer keys and hidden achievement rules stay server-side; the client only gets what it may show
- The printed question crop is the authoritative wording; OCR text is used only for speech and search
- Rooms are server-authoritative: the client never runs match timers, and written questions are never sent in listen-only play
- No accounts: a random player id kept in the browser identifies the profile

## Product

Practice and competition modes, online multiplayer rooms, neural moderator voice, question bank, daily challenge, achievements, performance. Everything is listen-only except Custom practice. Not yet built: voice chat, substitutions, formal challenges.

## User preferences

- Use the user's question collection and their 150-achievement list; never substitute generated questions or silently change requirements
- No AI-generated images; no paid voice services without permission

## Gotchas

- Voice inference blocks its thread, so it must stay in the separate worker process
- Load kokoro-js with require; its ES build looks for voice files beside the server bundle

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
