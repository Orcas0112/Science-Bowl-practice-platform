import type { ErrorRequestHandler } from "express";
import { RuleError } from "../game/engine";
import { HttpError } from "../game/store";
import { forLog } from "../lib/logger";

export const errors: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  if (err instanceof RuleError) return void res.status(409).json({ error: err.message });
  if (err instanceof Error && err.name === "ZodError") return void res.status(400).json({ error: "Invalid request" });
  // Requests that cannot be read: broken JSON, a bad address, too much data. Not logged, because the error repeats what was sent.
  const { status, cause } = (err ?? {}) as { status?: unknown; cause?: { code?: unknown } };
  if (cause?.code === "22021") return void res.status(400).json({ error: "Invalid request" }); // a character the database cannot store
  if (typeof status === "number" && status >= 400 && status < 500) return void res.status(status).json({ error: "Invalid request" });
  req.log.error({ problem: forLog(err) }, "Request failed");
  res.status(500).json({ error: "Something went wrong" });
};
