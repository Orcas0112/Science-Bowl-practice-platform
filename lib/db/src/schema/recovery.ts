import { index, integer, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";
import { playersTable } from "./game";

/** One recovery code for each player who asked for one. It goes with the nickname it was made for, also after a rename. */
export const recoveryCodesTable = pgTable("recovery_codes", {
  nameKey: text("name_key").notNull(),
  /** Never the code itself. */
  codeHash: text("code_hash").notNull(),
  playerId: text("player_id").notNull().unique().references(() => playersTable.id),
  nickname: text("nickname").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.nameKey, t.codeHash] })]); // so players sharing a nickname never share a code

/** What was tried with a nickname today: wrong guesses and new codes, whether or not anyone has it. Rows are removed when their day is over. */
export const recoveryGuessesTable = pgTable("recovery_guesses", {
  nameKey: text("name_key").primaryKey(),
  recent: integer("recent").notNull(),
  today: integer("today").notNull(),
  /** Codes made for it. Every one a stranger gets tells them a code that nobody else has, so they are counted too. */
  made: integer("made").notNull(),
  dayEnds: timestamp("day_ends", { withTimezone: true }).notNull(),
  blockedUntil: timestamp("blocked_until", { withTimezone: true }),
}, (t) => [index("recovery_guesses_day_idx").on(t.dayEnds)]);
