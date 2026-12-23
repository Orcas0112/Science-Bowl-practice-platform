import { integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const roomsTable = pgTable("rooms", {
  code: text("code").primaryKey(),
  version: integer("version").notNull().default(1),
  state: jsonb("state").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
