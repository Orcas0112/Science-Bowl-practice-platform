import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ connectionString: process.env.DATABASE_URL });
// An idle connection can be closed by the database at any time. Without a listener that ends the process;
// the pool already discards the connection and opens another when it is next needed.
pool.on("error", (err) => console.error("Idle database connection lost:", err.message));
export const db = drizzle(pool, { schema });

/** Creates or updates the tables from the SQL files in `folder`. Safe to run on every start. */
export const migrateDb = (folder: string) => migrate(db, { migrationsFolder: folder });

export * from "./schema";
