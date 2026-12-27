import type { RequestHandler } from "express";

/** One allowance per network address. Whole schools often share one address, so these are far above what a class needs. */
export const LIMITS = {
  all: { max: 3000, seconds: 60 },
  newPlayers: { max: 90, seconds: 600 },
  newRooms: { max: 60, seconds: 600 },
  newMatches: { max: 200, seconds: 600 },
  newTeams: { max: 60, seconds: 600 },
  teamCodes: { max: 120, seconds: 600 },
  newCodes: { max: 90, seconds: 600 },
  // Every try counts here, right or wrong, whatever the nickname. These are only a brake: like all counts here they start
  // again with the server. The limits that protect a profile are kept in the database, see game/recovery.ts.
  recoveries: { max: 60, seconds: 600 },
  recoveriesToday: { max: 200, seconds: 86_400 },
};
export const MAX_STREAMS = 60;
type Limit = keyof typeof LIMITS;

/** IPv6 customers hold a whole /64 block, so its addresses count as one. */
export function network(ip = "") {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1]!;
  const [head = "", tail] = ip.toLowerCase().split("::");
  const start = head.split(":").filter(Boolean);
  const end = (tail ?? "").split(":").filter(Boolean);
  const full = tail === undefined ? start : [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return full.slice(0, 4).join(":");
}

/** Counts requests in fixed windows. Returns the seconds to wait when the allowance is used up, otherwise 0. */
export function counter() {
  const seen = new Map<string, { n: number; ends: number }>();
  let sweep = 0;
  return (limit: Limit, who: string, now: number) => {
    if (now >= sweep) {
      for (const [k, v] of seen) if (v.ends <= now) seen.delete(k);
      sweep = now + 60_000;
    }
    const { max, seconds } = LIMITS[limit], key = `${limit} ${who}`;
    let c = seen.get(key);
    if (!c || c.ends <= now) seen.set(key, (c = { n: 0, ends: now + seconds * 1000 }));
    return ++c.n > max ? Math.ceil((c.ends - now) / 1000) : 0;
  };
}

const NEW: Record<string, Limit[]> = { "/players": ["newPlayers"], "/rooms": ["newRooms"], "/matches": ["newMatches"], "/teams": ["newTeams"], "/teams/lookup": ["teamCodes"], "/teams/join": ["teamCodes"], "/recovery": ["recoveries", "recoveriesToday"] };
export const limitsFor = (method: string, path: string): Limit[] =>
  method !== "POST" ? [] : /^\/players\/[^/]+\/recovery-code$/.test(path) ? ["newCodes"] : (NEW[path] ?? []);

/** Refuses floods from one address before they reach the database or the voice. */
export function limits(): RequestHandler {
  const count = counter();
  const streams = new Map<string, number>();
  return (req, res, next) => {
    const who = network(req.ip), now = Date.now(), path = req.path.toLowerCase().replace(/\/+$/, "");
    const wait = count("all", who, now) || limitsFor(req.method, path).reduce((w, limit) => w || count(limit, who, now), 0);
    const refuse = (seconds: number) =>
      void res.status(429).set("Retry-After", String(seconds)).json({ error: "Too many requests from this network. Wait a little and try again." });
    if (wait) return refuse(wait);
    if (/^\/rooms\/[^/]+\/events$/.test(path)) {
      const open = streams.get(who) ?? 0;
      if (open >= MAX_STREAMS) return refuse(10);
      streams.set(who, open + 1);
      res.on("close", () => {
        const left = (streams.get(who) ?? 1) - 1;
        if (left > 0) streams.set(who, left);
        else streams.delete(who);
      });
    }
    next();
  };
}
