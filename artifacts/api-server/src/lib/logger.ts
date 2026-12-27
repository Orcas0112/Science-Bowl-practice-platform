import pino from "pino";

const isProduction = process.env.NODE_ENV === "production";

export const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: [
    "req.headers.authorization",
    "req.headers.cookie",
    "res.headers['set-cookie']",
  ],
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true },
        },
      }),
});

/** What went wrong and where. A failed query's own message repeats its values, player ids among them, so only its cause is kept. */
export function forLog(err: unknown) {
  if (!(err instanceof Error)) return { message: "Not an error object" };
  const cause = (err.cause instanceof Error ? err.cause : err) as Error & { code?: string };
  return { name: err.name, code: cause.code, message: cause.message.startsWith("Failed query") ? "Failed query" : cause.message, at: err.stack?.split("\n").filter((l) => /^\s+at /.test(l)).slice(0, 8) };
}
