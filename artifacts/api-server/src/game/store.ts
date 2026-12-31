import { asc, eq, or, sql, and, isNull } from "drizzle-orm";
import { db, matchesTable, playersTable, unlocksTable } from "@workspace/db";
import { localDay, newlyUnlocked, type Achievement, type Facts, type MatchRecord } from "./achievements";
import { artFor } from "./art";
import { bannerView, cardOf, frameView, plateOf, worn } from "./elements";
import { rewardOf } from "./rewards";
import { perspective } from "./perspective";
import { flairView } from "./stats";
import type { MatchState, Unlock } from "./types";

export type Player = typeof playersTable.$inferSelect;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function findPlayer(id: string, conn: typeof db | Tx = db): Promise<Player> {
  const [p] = await conn.select().from(playersTable).where(eq(playersTable.id, id));
  if (!p) throw new HttpError(404, "Player not found");
  return p;
}

/**
 * A player's matches, each seen from their own seat (which is then treated as "A-C"). Those from before the player
 * reset their progress are left out, unless `all`. They stay stored, because online matches are other players' results too.
 */
export async function records(playerId: string, conn: typeof db | Tx = db, all = false): Promise<{ state: MatchState; record: MatchRecord }[]> {
  const since = sql`${matchesTable.createdAt} > coalesce((select (${playersTable.facts}->>'resetAt')::timestamptz from ${playersTable} where ${playersTable.id} = ${playerId}), '-infinity')`;
  const rows = await conn.select().from(matchesTable)
    .where(and(all ? undefined : since, or(and(eq(matchesTable.playerId, playerId), isNull(matchesTable.participants)), sql`jsonb_exists(${matchesTable.participants}, ${playerId})`)))
    .orderBy(asc(matchesTable.createdAt));
  return rows.map((r) => perspective(r.state as MatchState, r.participants, playerId));
}
export const states = async (playerId: string, conn: typeof db | Tx = db, all = false) => (await records(playerId, conn, all)).map((r) => r.state);

/** A profile as its own player sees it. The id in it works like a password, so it goes to nobody else. */
export async function playerView(p: Player) {
  const correct = new Set((await states(p.id)).flatMap((s) => s.events.filter((e) => e.seat === "A-C" && e.correct).map((e) => e.qid)));
  const xp = correct.size * 10;
  const { frame, banner } = worn(p.facts as Facts);
  return { id: p.id, nickname: p.nickname, initials: p.initials, color: p.color, pinnedAchievements: p.pinned, flair: flairView((p.facts as Facts).flair), frame: frameView(frame), banner: bannerView(banner), buzzer: (p.facts as Facts).buzzer ?? null, nameStyle: (p.facts as Facts).nameStyle ?? null, xp, level: 1 + Math.floor(Math.sqrt(xp / 100)) };
}

/** What a player is told about an award they just earned. */
export const notice = (a: Achievement): Unlock =>
  ({ id: a.id, title: a.title, description: a.description, tier: a.tier, icon: a.icon, art: artFor(a.id), card: cardOf(a.id), reward: rewardOf(a.id), plate: plateOf(a.id) });

/** Evaluates the catalog against recorded events and stores anything new. */
export async function award(tx: Tx, player: Player): Promise<Unlock[]> {
  const rows = await tx.select().from(unlocksTable).where(eq(unlocksTable.playerId, player.id));
  const matches = (await records(player.id, tx)).map((r) => r.record);
  const found = newlyUnlocked({ matches, facts: player.facts as Facts, unlocked: new Set(rows.map((r) => r.achievementId)) });
  if (found.length) await tx.insert(unlocksTable).values(found.map((a) => ({ playerId: player.id, achievementId: a.id }))).onConflictDoNothing();
  return found.map(notice);
}
export { localDay };
