import { index, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import { playersTable } from "./game";

/** Who may manage a team is the member who has been in it longest, so nothing about that is stored here. */
export const teamsTable = pgTable("teams", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  code: text("code").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teamMembersTable = pgTable("team_members", {
  /** What teammates know a member by, because the player's own id works like a password. */
  id: text("id").primaryKey(),
  teamId: text("team_id").notNull().references(() => teamsTable.id),
  playerId: text("player_id").notNull().unique().references(() => playersTable.id), // one team at a time
  joinedAt: timestamp("joined_at", { withTimezone: true, precision: 3 }).notNull(),
}, (t) => [index("team_members_team_idx").on(t.teamId)]);
