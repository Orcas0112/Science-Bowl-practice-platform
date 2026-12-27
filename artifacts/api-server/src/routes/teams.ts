import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { asc, eq, sql } from "drizzle-orm";
import { db, matchesTable, playersTable, teamMembersTable, teamsTable } from "@workspace/db";
import { CreateTeamBody, JoinTeamBody, LeaveTeamBody, LookUpTeamBody, RemoveTeammateBody, ReplaceTeamCodeBody } from "@workspace/api-zod";
import { joinCode } from "../lib/codes";
import { leaderOf, numbersOf, TEAM_MAX, teamNoBuzz, teamSummary, teamView, type MemberRow, type NoBuzz, type Numbers, type SharedMatch } from "../game/team";
import { attempts } from "../game/attempts";
import { findPlayer, HttpError, states, type Tx } from "../game/store";

const router: IRouter = Router();
type Conn = Tx | typeof db;
type Team = typeof teamsTable.$inferSelect;

const membersOf = (conn: Conn, teamId: string): Promise<MemberRow[]> =>
  conn.select({
    id: teamMembersTable.id, playerId: teamMembersTable.playerId, joinedAt: teamMembersTable.joinedAt,
    nickname: playersTable.nickname, initials: playersTable.initials, color: playersTable.color, facts: playersTable.facts,
  }).from(teamMembersTable).innerJoin(playersTable, eq(playersTable.id, teamMembersTable.playerId)).where(eq(teamMembersTable.teamId, teamId));

const show = async (conn: Conn, team: Team, playerId: string) => teamView(team, await membersOf(conn, team.id), playerId);

/** Locks the player, so that joining or creating twice at the same moment gives one team. */
async function outsideTeams(tx: Tx, playerId: string) {
  const [p] = await tx.select({ id: playersTable.id }).from(playersTable).where(eq(playersTable.id, playerId)).for("update");
  if (!p) throw new HttpError(404, "Player not found");
  const [already] = await tx.select({ id: teamMembersTable.id }).from(teamMembersTable).where(eq(teamMembersTable.playerId, playerId));
  if (already) throw new HttpError(409, "You are already in a team. Leave it first.");
}

/** The player's team, locked, so that changes to one team happen one after another. The members are read after the lock. */
async function lockTeam(tx: Tx, playerId: string) {
  const [mine] = await tx.select({ teamId: teamMembersTable.teamId }).from(teamMembersTable).where(eq(teamMembersTable.playerId, playerId));
  const [team] = mine ? await tx.select().from(teamsTable).where(eq(teamsTable.id, mine.teamId)).for("update") : [];
  const members = team ? await membersOf(tx, team.id) : [];
  const me = members.find((m) => m.playerId === playerId);
  if (!team || !me) throw new HttpError(404, "You are not in a team.");
  return { team, members, me };
}
async function lockAsLeader(tx: Tx, playerId: string) {
  const found = await lockTeam(tx, playerId);
  if (leaderOf(found.members) !== found.me) throw new HttpError(403, "Only the team's leader can do this.");
  return found;
}

async function freeCode(tx: Tx) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = joinCode();
    const [taken] = await tx.select({ id: teamsTable.id }).from(teamsTable).where(eq(teamsTable.code, code));
    if (!taken) return code;
  }
  throw new HttpError(503, "Could not make a code. Try again.");
}
async function replaceCode(tx: Tx, team: Team): Promise<Team> {
  const [next] = await tx.update(teamsTable).set({ code: await freeCode(tx) }).where(eq(teamsTable.id, team.id)).returning();
  return next!;
}
const byCode = (code: string) => eq(teamsTable.code, code.trim().toUpperCase());
const NOT_FOUND = "No team has this code. Ask your teammate for the newest one.";
const FULL = `This team is full. A team can have ${TEAM_MAX} players.`;

router.get("/players/:playerId/team", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  const [row] = await db.select({ team: teamsTable }).from(teamMembersTable).innerJoin(teamsTable, eq(teamsTable.id, teamMembersTable.teamId)).where(eq(teamMembersTable.playerId, p.id));
  res.set("Cache-Control", "no-store").json({ team: row ? await show(db, row.team, p.id) : null });
});

/**
 * Counting a player's whole history takes a moment, and teammates tend to look at the same time, so each count is
 * kept for a moment. Pages ask every 30 seconds. Who is in the team is read every time.
 */
const KEPT_MS = 15_000;
function kept<T>(count: (key: string) => Promise<T>) {
  const known = new Map<string, { until: number; value: Promise<T> }>();
  return (key: string, fresh = false) => {
    const now = Date.now(), old = known.get(key);
    if (!fresh && old && old.until > now) return old.value;
    for (const [k, c] of known) if (c.until <= now) known.delete(k);
    const value = count(key);
    known.set(key, { until: now + KEPT_MS, value });
    value.catch(() => { if (known.get(key)?.value === value) known.delete(key); });
    return value;
  };
}
const numbersFor = kept<Numbers>(async (playerId) => numbersOf(attempts(await states(playerId))));

/** The rooms at least two of these players sat in, oldest first, without what the count does not need. */
const noBuzzFor = kept<NoBuzz>(async (key) => {
  const ids = key.split(" "), s = matchesTable.state, p = matchesTable.participants;
  const rows = await db.select({
    participants: p,
    state: sql<SharedMatch["state"]>`jsonb_build_object('events', ${s}->'events', 'seats', ${s}->'seats', 'index', ${s}->'index', 'current', ${s}->'current', 'phase', ${s}->'phase')`,
  }).from(matchesTable)
    .where(sql`${p} is not null and (select count(*) from jsonb_object_keys(${p}) k where k in (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})) >= 2`)
    .orderBy(asc(matchesTable.createdAt), asc(matchesTable.id));
  return teamNoBuzz(rows.map((r) => ({ state: r.state, participants: r.participants! })), ids);
});

router.get("/players/:playerId/team/summary", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  const [mine] = await db.select({ teamId: teamMembersTable.teamId }).from(teamMembersTable).where(eq(teamMembersTable.playerId, p.id));
  if (!mine) throw new HttpError(404, "You are not in a team.");
  // One after another: fifteen long histories at once would fill the memory.
  const numbers = new Map<string, Numbers>();
  for (const m of await membersOf(db, mine.teamId)) numbers.set(m.playerId, await numbersFor(m.playerId, m.playerId === p.id)); // their own are always up to date
  // Someone may have left meanwhile, or this player may have.
  const members = await membersOf(db, mine.teamId);
  if (!members.some((m) => m.playerId === p.id)) throw new HttpError(404, "You are not in a team.");
  res.set("Cache-Control", "no-store").json(teamSummary(members, numbers, p.id, Date.now(), members.length > 1 ? await noBuzzFor(members.map((m) => m.playerId).sort().join(" ")) : []));
});

router.post("/teams", async (req, res) => {
  const body = CreateTeamBody.parse(req.body), name = body.name.trim().replace(/\s+/g, " ");
  if (!/[\p{L}\p{N}\p{P}\p{S}]/u.test(name)) throw new HttpError(400, "Give your team a name."); // something that can be seen
  res.status(201).json(await db.transaction(async (tx) => {
    await outsideTeams(tx, body.playerId);
    const [team] = await tx.insert(teamsTable).values({ id: randomUUID(), name, code: await freeCode(tx) }).returning();
    await tx.insert(teamMembersTable).values({ id: randomUUID(), teamId: team!.id, playerId: body.playerId, joinedAt: new Date() });
    return show(tx, team!, body.playerId);
  }));
});

/** Which team a code opens, so a player knows what they are about to join. Nothing about its members is told yet. */
router.post("/teams/lookup", async (req, res) => {
  const body = LookUpTeamBody.parse(req.body);
  await findPlayer(body.playerId);
  const [team] = await db.select().from(teamsTable).where(byCode(body.code));
  if (!team) throw new HttpError(404, NOT_FOUND);
  const size = await db.$count(teamMembersTable, eq(teamMembersTable.teamId, team.id));
  if (size >= TEAM_MAX) throw new HttpError(409, FULL);
  res.json({ name: team.name, size });
});

router.post("/teams/join", async (req, res) => {
  const body = JoinTeamBody.parse(req.body);
  res.json(await db.transaction(async (tx) => {
    await outsideTeams(tx, body.playerId);
    const [team] = await tx.select().from(teamsTable).where(byCode(body.code)).for("update");
    if (!team) throw new HttpError(404, NOT_FOUND);
    const members = await membersOf(tx, team.id);
    if (members.length >= TEAM_MAX) throw new HttpError(409, FULL);
    // Never earlier than a member already there, whatever this server's clock says.
    const joinedAt = new Date(Math.max(Date.now(), ...members.map((m) => +m.joinedAt + 1)));
    await tx.insert(teamMembersTable).values({ id: randomUUID(), teamId: team.id, playerId: body.playerId, joinedAt });
    return show(tx, team, body.playerId);
  }));
});

router.post("/teams/leave", async (req, res) => {
  const { playerId } = LeaveTeamBody.parse(req.body);
  await db.transaction(async (tx) => {
    const { team, members, me } = await lockTeam(tx, playerId);
    await tx.delete(teamMembersTable).where(eq(teamMembersTable.id, me.id));
    if (members.length === 1) await tx.delete(teamsTable).where(eq(teamsTable.id, team.id));
  });
  res.json({ team: null });
});

router.post("/teams/code", async (req, res) => {
  const { playerId } = ReplaceTeamCodeBody.parse(req.body);
  res.json(await db.transaction(async (tx) => {
    const { team } = await lockAsLeader(tx, playerId);
    return show(tx, await replaceCode(tx, team), playerId);
  }));
});

/** The code changes too, or the removed player could use it to come straight back. */
router.post("/teams/remove", async (req, res) => {
  const { playerId, memberId } = RemoveTeammateBody.parse(req.body);
  res.json(await db.transaction(async (tx) => {
    const { team, members, me } = await lockAsLeader(tx, playerId);
    const out = members.find((m) => m.id === memberId);
    if (!out) throw new HttpError(404, "This player is no longer in the team.");
    if (out === me) throw new HttpError(409, "To go yourself, leave the team.");
    await tx.delete(teamMembersTable).where(eq(teamMembersTable.id, out.id));
    return show(tx, await replaceCode(tx, team), playerId);
  }));
});

export default router;
