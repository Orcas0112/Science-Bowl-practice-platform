import pg from "pg";

/** Networks silently forget quiet connections, and a sleeping server cannot notice. Older ones are replaced, not reused. */
const STALE_MS = 5000;
/** A connection that says nothing for this long during a query is dead. */
const SILENT_MS = 10_000;
type Callback = (err: Error | undefined, client: pg.PoolClient | undefined, done: (release?: boolean | Error) => void) => void;

export function createPool(connectionString: string) {
  const pool = new pg.Pool({ connectionString, keepAlive: true, connectionTimeoutMillis: 10_000 });
  // An idle connection can be closed by the database at any time. Without a listener that ends the process;
  // the pool already discards the connection and opens another when it is next needed.
  pool.on("error", (err) => console.error("Idle database connection lost:", err.message));

  const lastUsed = new WeakMap<object, number>();
  pool.on("connect", (client) => {
    // The same loss in the middle of a query: the query fails, the process carries on.
    client.on("error", () => {});
    const socket = (client as unknown as { connection: { stream: import("node:net").Socket } }).connection.stream;
    socket.setTimeout(SILENT_MS, () => socket.destroy(new Error("The database stopped answering")));
  });
  pool.on("release", (_err, client) => lastUsed.set(client, Date.now()));

  const connect = pool.connect.bind(pool) as () => Promise<pg.PoolClient>;
  async function fresh() {
    for (;;) {
      const client = await connect();
      const used = lastUsed.get(client);
      if (used === undefined || Date.now() - used < STALE_MS) return client;
      client.release(true);
    }
  }
  // Pool.query uses the callback form.
  pool.connect = ((cb?: Callback) => {
    if (!cb) return fresh();
    fresh().then((client) => cb(undefined, client, client.release), (err: Error) => cb(err, undefined, () => {}));
    return undefined;
  }) as typeof pool.connect;
  return pool;
}
