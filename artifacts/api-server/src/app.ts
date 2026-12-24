import { existsSync } from "node:fs";
import path from "node:path";
import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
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
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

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

export default app;
