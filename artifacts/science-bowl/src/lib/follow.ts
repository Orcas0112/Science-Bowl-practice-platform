/** The server says something every two seconds. Silence for this long means the connection is dead, even if the browser has not noticed. */
export const SILENT_MS = 6000;
/** A connection attempt that takes longer than this is started again. */
const OPENING_MS = 10_000;
const CONNECTING = 0, CLOSED = 2;

type Stream = Pick<EventSource, "readyState" | "close" | "onmessage" | "onerror"> & { addEventListener: (type: "ping", heard: (e: MessageEvent) => void) => void };
interface Hears { message: (data: string) => void; ping: (serverNow: number) => void; down: (down: boolean) => void }

/**
 * Follows a room and never gives up. The browser reconnects by itself after a clean break, but not after a refusal
 * (as during a deploy) and not when a phone's network vanishes without a word. `check` finds both; call it often.
 */
export function follow(url: string, hears: Hears, open: (url: string) => Stream = (u) => new EventSource(u), now: () => number = Date.now) {
  let stream: Stream, down = false, tries = 0, retryAt = 0, since = 0;
  /** When this connection last said something, or null if this server does not send regular signals. */
  let heard: number | null = null;
  const say = (d: boolean) => { if (d !== down) hears.down((down = d)); };
  const connect = () => {
    const mine = (stream = open(url));
    since = now();
    heard = null;
    const alive = () => { tries = 0; say(false); if (heard !== null) heard = now(); };
    mine.onmessage = (e) => { if (mine === stream) { alive(); hears.message(e.data as string); } };
    mine.addEventListener("ping", (e) => { if (mine === stream) { heard = now(); alive(); hears.ping(Number(e.data)); } });
    mine.onerror = () => {
      if (mine !== stream) return;
      since = now();
      heard = null;
      say(true);
      if (mine.readyState === CLOSED) retryAt = now() + Math.min(8000, 1000 * 2 ** tries++);
    };
  };
  connect();
  return {
    check() {
      const again = stream.readyState === CLOSED ? now() >= retryAt
        : stream.readyState === CONNECTING ? now() - since > OPENING_MS
        : heard !== null && now() - heard > SILENT_MS;
      if (!again) return;
      say(true);
      stream.close();
      connect();
    },
    close: () => stream.close(),
  };
}

/** The server's clock as this device best knows it. A message is only ever late, never early, so the least late one is right. */
export function serverClock(keepMs = 60_000) {
  let samples: { ahead: number; at: number }[] = [];
  let best = 0;
  return {
    heard(serverNow: number, at = Date.now()) {
      if (!Number.isFinite(serverNow)) return;
      samples = [...samples.filter((s) => at - s.at < keepMs && at >= s.at), { ahead: serverNow - at, at }];
      best = Math.max(...samples.map((s) => s.ahead));
    },
    now: (at = Date.now()) => at + best,
  };
}
export type ServerClock = ReturnType<typeof serverClock>;

/**
 * Keeps a voice clip in step with the room. A device whose sound arrived late speaks a little faster until it has caught up,
 * so that it does not miss the start. Somebody who joins in the middle, or is hopelessly late, moves to where the room is.
 */
export function pace(behindSec: number, speedUp: number, joining = false): { jump: boolean; speedUp: number } {
  if (behindSec > (joining ? 1 : 6)) return { jump: true, speedUp: 1 };
  if (behindSec > 0.3) return { jump: false, speedUp: 1.2 };
  return { jump: false, speedUp: behindSec <= 0.1 ? 1 : speedUp };
}
