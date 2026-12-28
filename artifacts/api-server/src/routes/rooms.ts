import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Response } from "express";
import { eq, inArray } from "drizzle-orm";
import { db, matchesTable, roomsTable } from "@workspace/db";
import { CreateRoomBody, JoinRoomBody, RoomActionBody } from "@workspace/api-zod";
import { joinCode } from "../lib/codes";
import { forLog, logger } from "../lib/logger";
import { rng } from "../game/select";
import { award, findPlayer, HttpError, states, type Tx } from "../game/store";
import { advance, applyAction, clipsNeeded, createRoom, openingSettings, joinRoom, roomView, type RoomState } from "../rooms/room";
import { closing, nextAt } from "../rooms/flow";
import { peek, prefetch, synth } from "../speech/tts";
import { voiceId } from "../speech/voices";
import type { MatchState } from "../game/types";

const router: IRouter = Router();

const clipMs = (room: RoomState) => (text: string) => {
  const clip = peek(voiceId(room.settings.voice), text);
  return clip ? Math.round(clip.ms / room.settings.speed) : null;
};

async function load(tx: Tx | typeof db, code: string, lock: boolean) {
  const q = tx.select().from(roomsTable).where(eq(roomsTable.code, code.toUpperCase()));
  const [row] = await (lock ? q.for("update") : q);
  if (!row) throw new HttpError(404, "Room not found");
  const room = row.state as RoomState;
  let match: MatchState | null = null;
  if (room.matchId) {
    const [m] = await tx.select().from(matchesTable).where(eq(matchesTable.id, room.matchId));
    match = (m?.state as MatchState) ?? null;
  }
  return { room, match };
}

/**
 * The only way a room changes: lock it, carry out anything that has fallen due, apply the request, save.
 * The row lock is what makes the first buzz to reach the server the only one that counts.
 */
async function change(code: string, mutate?: (room: RoomState, match: MatchState | null, now: number, tx: Tx) => Promise<MatchState | null> | MatchState | null) {
  let ended: Ended | null = null;
  const result = await db.transaction(async (tx) => {
    let { room, match } = await load(tx, code, true);
    const before = JSON.stringify([room, match]);
    const now = Date.now();
    const wasPlaying = room.status === "playing";
    const random = rng(`${room.code}-${room.version}`);
    if (match) advance(room, match, now, clipMs(room), random);
    if (mutate) match = await mutate(room, match, now, tx);
    // A new match, or a change that left nothing scheduled, gets its timetable here.
    if (match) advance(room, match, now, clipMs(room), random);
    if (JSON.stringify([room, match]) === before) return { room, match };
    room.version++;
    if (match && room.matchId) {
      match.version++;
      const participants = room.participants ?? {};
      const finished = match.phase === "finished";
      await tx.insert(matchesTable).values({ id: match.id, playerId: room.hostPlayerId, state: match, finished, participants })
        .onConflictDoUpdate({ target: matchesTable.id, set: { state: match, finished } });
      if (finished && wasPlaying) ended = { matchId: match.id, playerIds: Object.keys(participants) };
    }
    await tx.update(roomsTable).set({ state: room, version: room.version }).where(eq(roomsTable.code, room.code));
    return { room, match };
  });
  for (const text of clipsNeeded(result.room, result.match)) prefetch(voiceId(result.room.settings.voice), text.text, text.urgent);
  void broadcast(result.room.code);
  if (ended) void giveAwards(result.room.code, ended);
  return result;
}

interface Ended { matchId: string; playerIds: string[] }
/**
 * Awards are shown when a match ends, so they are worked out then, and only after everyone has the final score.
 * It means reading every past match of every player, which must never hold up a room that is playing.
 */
async function giveAwards(code: string, { matchId, playerIds }: Ended) {
  const unlocks: RoomState["unlocks"] = {};
  for (const playerId of playerIds) {
    try {
      const found = await db.transaction(async (tx) => award(tx, await findPlayer(playerId, tx)));
      if (found.length) unlocks[playerId] = found.map((f) => ({ ...f, art: null })); // roomView adds the artwork
    } catch (err) {
      // Nothing is lost: opening My Achievements works them out as well.
      logger.error({ problem: forLog(err) }, "Room awards failed");
    }
  }
  if (!Object.keys(unlocks).length) return;
  await change(code, (room, match) => {
    if (room.matchId === matchId) Object.assign(room.unlocks, unlocks);
    return match;
  }).catch((err) => logger.error({ problem: forLog(err) }, "Room awards could not be shown"));
}

// ---------------------------------------------------------------- live updates
interface Listener { res: Response; playerId: string; sent: number }
const listeners = new Map<string, Set<Listener>>();
const timers = new Map<string, NodeJS.Timeout>();

function schedule(code: string, room: RoomState) {
  clearTimeout(timers.get(code));
  const at = room.flow && (room.status === "playing" || closing(room.status, room.flow)) ? nextAt(room.flow) : null;
  if (at === null || !listeners.get(code)?.size) return;
  // The timetable is stored in the database; this timer only wakes the server while somebody is watching.
  timers.set(code, setTimeout(() => void change(code).catch((err) => logger.error({ problem: forLog(err) }, "Room tick failed")), at < Date.now() - 1000 ? 1000 : Math.max(20, at - Date.now())));
}

async function broadcast(code: string) {
  const set = listeners.get(code);
  if (!set?.size) return;
  try {
    const { room, match } = await load(db, code, false);
    for (const l of set) {
      if (!isIn(room, l.playerId)) {
        // They left the room. Closed at once: a polite end could wait for a stalled phone while the heartbeat still writes.
        set.delete(l);
        l.res.destroy();
        continue;
      }
      if (l.sent >= room.version) continue;
      l.sent = room.version;
      l.res.write(`data: ${JSON.stringify(roomView(room, match, l.playerId, Date.now()))}\n\n`);
    }
    schedule(code, room);
  } catch (err) {
    logger.error({ problem: forLog(err) }, "Room broadcast failed");
  }
}

// Picks up changes made through other server instances.
let watching: NodeJS.Timeout | null = null;
function watch() {
  watching ??= setInterval(async () => {
    const codes = [...listeners.keys()];
    if (!codes.length) {
      clearInterval(watching!);
      watching = null;
      return;
    }
    try {
      const rows = await db.select({ code: roomsTable.code, version: roomsTable.version, state: roomsTable.state }).from(roomsTable).where(inArray(roomsTable.code, codes));
      for (const row of rows) {
        const room = row.state as RoomState;
        if ([...(listeners.get(row.code) ?? [])].some((l) => l.sent < row.version)) await broadcast(row.code);
        else if (room.flow && (room.status === "playing" || closing(room.status, room.flow)) && (nextAt(room.flow) ?? Infinity) < Date.now() - 250) await change(row.code);
      }
    } catch (err) {
      logger.error({ problem: forLog(err) }, "Room watch failed");
    }
  }, 300);
}

/** A room is followed only by those in it, whom the others can see in its list. The page joins before it follows. */
const isIn = (room: RoomState, playerId: string) => room.members.some((m) => m.playerId === playerId);
const mustBeIn = (room: RoomState, playerId: string) => {
  if (!isIn(room, playerId)) throw new HttpError(403, "Join this room first.");
};

router.get("/rooms/:code/events", async (req, res) => {
  const code = req.params.code.toUpperCase(), playerId = String(req.query.playerId ?? "");
  mustBeIn((await load(db, code, false)).room, playerId);
  if (res.closed) return; // the visitor left meanwhile, so no "close" event would ever remove them
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
  res.flushHeaders();
  const listener: Listener = { res, playerId, sent: 0 };
  const set = listeners.get(code) ?? new Set();
  listeners.set(code, set.add(listener));
  // The page takes a longer silence for a dead connection, and sets its clock by this. After a clean break it returns in a second.
  const ping = () => res.write(`event: ping\ndata: ${Date.now()}\n\n`);
  res.write("retry: 1000\n\n");
  ping();
  const heartbeat = setInterval(ping, 2000);
  req.on("close", () => {
    clearInterval(heartbeat);
    set.delete(listener);
    if (!set.size) {
      listeners.delete(code);
      clearTimeout(timers.get(code));
    }
  });
  watch();
  await broadcast(code);
});

// ---------------------------------------------------------------- requests
router.post("/rooms", async (req, res) => {
  const body = CreateRoomBody.parse(req.body);
  const player = await findPlayer(body.playerId);
  for (let attempt = 0; ; attempt++) {
    const code = joinCode();
    const room = createRoom(code, player, openingSettings(body.settings, body.subject, body.topic), randomUUID());
    const made = await db.insert(roomsTable).values({ code, state: room }).onConflictDoNothing().returning();
    if (made.length) return void res.status(201).json(roomView(room, null, player.id, Date.now()));
    if (attempt > 5) throw new HttpError(503, "Could not create a room. Try again.");
  }
});

router.post("/rooms/:code/join", async (req, res) => {
  const player = await findPlayer(JoinRoomBody.parse(req.body).playerId);
  const { room, match } = await change(req.params.code, (room, match) => (joinRoom(room, player, randomUUID()), match));
  res.json(roomView(room, match, player.id, Date.now()));
});

router.post("/rooms/:code/sync", async (req, res) => {
  const { playerId } = JoinRoomBody.parse(req.body);
  const { room, match } = await change(req.params.code, (room, match) => (mustBeIn(room, playerId), match));
  res.json(roomView(room, match, playerId, Date.now()));
});

router.post("/rooms/:code/actions", async (req, res) => {
  const action = RoomActionBody.parse(req.body);
  // The first line of a match is rendered before the clock starts.
  if (action.type === "start") {
    const { room } = await load(db, req.params.code, false);
    await synth(voiceId(room.settings.voice), "Toss-up 1.").catch(() => {
      throw new HttpError(503, "The moderator voice is unavailable, so the match cannot start.");
    });
  }
  const { room, match } = await change(req.params.code, async (room, match, now, tx) => {
    const random = rng(`${room.code}-${room.version}-${action.type}`);
    const past = async () => states(room.hostPlayerId, tx);
    return applyAction(room, match, action, now, { clipMs: clipMs(room), random, past, id: () => randomUUID() });
  });
  res.json(roomView(room, match, action.playerId, Date.now()));
});

router.get("/rooms/:code/audio/:kind", async (req, res) => {
  const { room } = await load(db, req.params.code, false);
  const clip = room.flow?.clip;
  if (!clip || clip.kind !== req.params.kind) throw new HttpError(404, "Nothing is being read");
  let file: string;
  try {
    file = (await synth(voiceId(room.settings.voice), clip.text)).file;
  } catch (err) {
    req.log.error({ err }, "Speech rendering failed");
    throw new HttpError(503, "The moderator voice is unavailable right now.");
  }
  res.sendFile(file, { dotfiles: "allow", headers: { "Cache-Control": "no-store", "Content-Type": "audio/mpeg" } });
});

export default router;
