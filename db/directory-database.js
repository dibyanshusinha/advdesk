/**
 * Connect to the directory's Postgres. A hosted server uses the database named in
 * ADVDESK_DIRECTORY_DATABASE_URL. Without one, PGlite runs Postgres inside this process
 * and keeps it in db/data/directory/, so trying the site needs nothing installed.
 * Both give { query(sql, values) -> rows, transaction(work), close() }.
 */
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

export async function connectDirectoryDatabase({
  url = process.env.ADVDESK_DIRECTORY_DATABASE_URL,
  folder = fileURLToPath(new URL("./data/directory", import.meta.url)),
} = {}) {
  return url ? connectServer(url) : openLocal(folder);
}

async function connectServer(connectionString) {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 15_000,
  });
  // A free database sleeps and drops idle connections; the pool opens new ones.
  pool.on("error", (error) =>
    console.error("Idle database connection closed:", error.code || error.name),
  );
  const on = (client) => async (sql, values) =>
    (await client.query(sql, values)).rows;
  return {
    query: on(pool),
    async transaction(work) {
      const client = await pool.connect();
      let failed;
      try {
        await client.query("BEGIN");
        const result = await work(on(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK").catch(() => (failed = error));
        throw error;
      } finally {
        client.release(failed);
      }
    },
    close: () => pool.end(),
  };
}

/** Pass folder "memory://" for a database that disappears on close. */
export async function openLocal(folder) {
  const { PGlite } = await import("@electric-sql/pglite");
  if (!folder.startsWith("memory:"))
    mkdirSync(folder, { recursive: true, mode: 0o700 });
  const database = await PGlite.create(folder);
  const on = (client) => async (sql, values) =>
    (await client.query(sql, values)).rows;
  return {
    query: on(database),
    transaction: (work) => database.transaction((tx) => work(on(tx))),
    close: () => database.close(),
  };
}
