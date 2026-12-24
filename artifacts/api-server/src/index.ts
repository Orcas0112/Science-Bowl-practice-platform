import path from "node:path";
import { migrateDb } from "@workspace/db";
import app from "./app";
import { warmUp } from "./speech/tts";
import { logger } from "./lib/logger";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Hosts without a separate database step (Cloud Run) set this; Replit pushes the schema itself.
if (process.env["MIGRATE_ON_START"] === "1") {
  try {
    await migrateDb(path.resolve(__dirname, "../../../lib/db/migrations"));
    logger.info("Database tables are ready");
  } catch (err) {
    logger.error({ err }, "Could not prepare the database. Check DATABASE_URL.");
    process.exit(1);
  }
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");
  warmUp();
});
