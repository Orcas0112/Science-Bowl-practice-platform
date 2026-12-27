import { existsSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { errors } from "./routes/errors";
import { limits } from "./lib/limits";
import { logger } from "./lib/logger";

const app: Express = express();
// One proxy sits in front (Cloud Run, Replit); the address it adds is the visitor's, and anything before it could be made up.
app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          // A player id works like a password.
          url: req.url?.split("?")[0]?.replace(/(\/players\/)[^/]+|[0-9a-f]{8}-[0-9a-f-]{27}/gi, "$1…"),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors({ exposedHeaders: ["X-Answered-By", "Retry-After"] }));
// A busy host answers 429 by itself, and pages repeat that request. This tells them when the refusal is ours, which is final.
app.use("/api", (_req, res, next) => void (res.set("X-Answered-By", "science-bowl"), next()));
app.use("/api", limits());
app.use(express.json({ limit: "16kb" }));

app.use("/api", router);
app.use("/api", (_req, res) => void res.status(404).json({ error: "Not found" }));

// Where one server hosts everything (Cloud Run), it also serves the built website. Replit serves it separately.
const site = path.resolve(__dirname, "../../science-bowl/dist/public");
if (existsSync(path.join(site, "index.html"))) {
  // Built files carry a content hash in their name, so they never change.
  app.use("/assets", express.static(path.join(site, "assets"), { immutable: true, maxAge: "1y", fallthrough: false }));
  app.use(express.static(site, { index: false }));
  app.get("/{*page}", (_req, res) => res.sendFile(path.join(site, "index.html"), { headers: { "Cache-Control": "no-cache" } }));
}

// Also for what goes wrong before the routes are reached. Express itself would print the whole request body.
app.use(errors);

export default app;
