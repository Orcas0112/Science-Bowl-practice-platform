import type { ErrorRequestHandler } from "express";
import { RuleError } from "../game/engine";
import { HttpError } from "../game/store";

export const errors: ErrorRequestHandler = (err: unknown, req, res, _next) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
  if (err instanceof RuleError) return void res.status(409).json({ error: err.message });
  if (err instanceof Error && err.name === "ZodError") return void res.status(400).json({ error: "Invalid request" });
  req.log.error({ err }, "Request failed");
  res.status(500).json({ error: "Something went wrong" });
};
