import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export const playersTable = pgTable("players", {
  id: text("id").primaryKey(),
  nickname: text("nickname").notNull(),
  initials: text("initials").notNull(),
  color: text("color").notNull().default("#1f5f8b"),
  pinned: jsonb("pinned").$type<string[]>().notNull().default([]),
  facts: jsonb("facts").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const matchesTable = pgTable("matches", {
  id: text("id").primaryKey(),
  playerId: text("player_id").notNull().references(() => playersTable.id),
  finished: boolean("finished").notNull().default(false),
  /** Online matches: player id to seat code. Null for single-device matches. */
  participants: jsonb("participants").$type<Record<string, string>>(),
  state: jsonb("state").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("matches_player_idx").on(t.playerId)]);

export const unlocksTable = pgTable("unlocks", {
  playerId: text("player_id").notNull().references(() => playersTable.id),
  achievementId: text("achievement_id").notNull(),
  times: integer("times").notNull().default(1),
  unlockedAt: timestamp("unlocked_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.playerId, t.achievementId] })]);
