# One container for Google Cloud Run: the API, the moderator voice and the built website.

FROM node:24-bookworm-slim AS base
RUN npm install -g pnpm@10.34.10
ENV CI=true
WORKDIR /app

# ---- build the website and the server bundle
FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN PORT=8080 BASE_PATH=/ NODE_ENV=production pnpm --filter @workspace/science-bowl run build
RUN cd artifacts/api-server && node ./build.mjs

# ---- only what the running server needs, with the voice model already inside
FROM base AS runtime
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY lib/db/package.json lib/db/
COPY lib/api-zod/package.json lib/api-zod/
COPY artifacts/api-server/package.json artifacts/api-server/prefetch-voice.mjs artifacts/api-server/tts-worker.cjs artifacts/api-server/
RUN pnpm install --frozen-lockfile --prod --filter "@workspace/api-server..."
RUN cd artifacts/api-server && node ./prefetch-voice.mjs
COPY artifacts/api-server/recordings.json artifacts/api-server/fetch-recordings.mjs artifacts/api-server/
RUN cd artifacts/api-server && node ./fetch-recordings.mjs
COPY lib/db/migrations lib/db/migrations
COPY artifacts/api-server/data artifacts/api-server/data
COPY --from=build /app/artifacts/api-server/dist artifacts/api-server/dist
COPY --from=build /app/artifacts/science-bowl/dist/public artifacts/science-bowl/dist/public
# Rendered speech is written here while the server runs.
RUN mkdir -p artifacts/api-server/.cache/tts && chown -R node:node artifacts/api-server/.cache

USER node
ENV NODE_ENV=production PORT=8080 MIGRATE_ON_START=1
EXPOSE 8080
CMD ["node", "--enable-source-maps", "artifacts/api-server/dist/index.mjs"]
