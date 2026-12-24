import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createPool } from "./pool";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = createPool(process.env.DATABASE_URL);
export const db = drizzle(pool, { schema });

/** Creates or updates the tables from the SQL files in `folder`. Safe to run on every start. */
export const migrateDb = (folder: string) => migrate(db, { migrationsFolder: folder });

export * from "./schema";
