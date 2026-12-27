import { Router, type IRouter } from "express";
import { and, eq, lt } from "drizzle-orm";
import { db, playersTable, recoveryCodesTable, recoveryGuessesTable } from "@workspace/db";
import { RecoverPlayerBody } from "@workspace/api-zod";
import { current, GUESSES, hashCode, nameKey, newCode, newDay, readCode, waitFor, waitText, wrongGuess, type Guesses } from "../game/recovery";
import { findPlayer, HttpError, playerView, type Tx } from "../game/store";

const router: IRouter = Router();

/** Today's count for a nickname. The row stays locked until the transaction ends, so requests for one nickname wait their turn. */
async function countFor(tx: Tx, key: string, now: number) {
  const [row] = await tx.insert(recoveryGuessesTable).values({ nameKey: key, ...newDay(now) })
    .onConflictDoUpdate({ target: recoveryGuessesTable.nameKey, set: { nameKey: key } }).returning();
  return current(row!, now);
}
const save = (tx: Tx, key: string, { recent, today, made, dayEnds, blockedUntil }: Guesses) =>
  tx.update(recoveryGuessesTable).set({ recent, today, made, dayEnds, blockedUntil }).where(eq(recoveryGuessesTable.nameKey, key));

/** Which nickname this player's code goes with. The code itself is never shown a second time. */
router.get("/players/:playerId/recovery-code", async (req, res) => {
  const p = await findPlayer(req.params.playerId);
  const [row] = await db.select().from(recoveryCodesTable).where(eq(recoveryCodesTable.playerId, p.id));
  res.set("Cache-Control", "no-store").json({ nickname: row?.nickname ?? null, createdAt: row?.createdAt.toISOString() ?? null });
});

/** Makes a code. The one before it stops working in the same moment. */
router.post("/players/:playerId/recovery-code", async (req, res) => {
  const { id, nickname } = await findPlayer(req.params.playerId);
  const key = nameKey(nickname);
  for (let attempt = 0; attempt < 6; attempt++) {
    const code = newCode(), codeHash = await hashCode(key, code);
    const made = await db.transaction(async (tx) => {
      const now = Date.now(), count = await countFor(tx, key, now);
      if (count.made >= GUESSES.made) throw new HttpError(429, `Too many codes were made for this nickname today. Try again in ${waitText(count.dayEnds.getTime() - now)}.`);
      await save(tx, key, { ...count, made: count.made + 1 });
      await tx.select({ id: playersTable.id }).from(playersTable).where(eq(playersTable.id, id)).for("update");
      const [taken] = await tx.select({ playerId: recoveryCodesTable.playerId }).from(recoveryCodesTable).where(and(eq(recoveryCodesTable.nameKey, key), eq(recoveryCodesTable.codeHash, codeHash)));
      if (taken) return false;
      await tx.delete(recoveryCodesTable).where(eq(recoveryCodesTable.playerId, id));
      await tx.insert(recoveryCodesTable).values({ nameKey: key, codeHash, playerId: id, nickname });
      return true;
    });
    if (made) return void res.status(201).set("Cache-Control", "no-store").json({ nickname, code });
  }
  throw new HttpError(503, "Could not make a code. Try again.");
});

const WRONG = "Nickname or code is wrong.";
router.post("/recovery", async (req, res) => {
  const body = RecoverPlayerBody.parse(req.body);
  const key = nameKey(body.nickname), code = readCode(body.code);
  if (!code) throw new HttpError(403, WRONG);
  const codeHash = await hashCode(key, code), now = Date.now();
  await db.delete(recoveryGuessesTable).where(lt(recoveryGuessesTable.dayEnds, new Date(now - GUESSES.pause))); // no pause can still be running
  const outcome = await db.transaction(async (tx) => {
    const guesses = await countFor(tx, key, now), wait = waitFor(guesses, now);
    if (wait) return { wait };
    const [row] = await tx.select().from(recoveryCodesTable).where(and(eq(recoveryCodesTable.nameKey, key), eq(recoveryCodesTable.codeHash, codeHash)));
    if (row) return { playerId: row.playerId };
    await save(tx, key, wrongGuess(guesses, now));
    return {};
  });
  if (outcome.wait) throw new HttpError(429, `Too many wrong tries for this nickname. Try again in ${waitText(outcome.wait)}.`);
  if (!outcome.playerId) throw new HttpError(403, WRONG);
  res.set("Cache-Control", "no-store").json(await playerView(await findPlayer(outcome.playerId)));
});

export default router;
