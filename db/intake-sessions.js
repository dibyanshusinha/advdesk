/**
 * SQLite storage for resumable working sessions and original transcript revisions.
 * Session JSON is private runtime data, never a static asset.
 * Legacy upload bytes remain readable for old stored sessions. Photos shared in a
 * conversation live in their own table so each turn does not rewrite them.
 * Each save writes state and, after an edit, a transcript snapshot in one transaction.
 */
import { DatabaseSync } from "node:sqlite";
import { mkdirSync, chmodSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Single-process local deployment. Never expose this database as a static asset.
export function createSessionStore(
  path = process.env.ADVDESK_INTAKE_DATABASE ||
    fileURLToPath(new URL("./data/intake.sqlite", import.meta.url)),
) {
  if (path !== ":memory:")
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ":memory:") chmodSync(path, 0o600);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS intake_sessions (id TEXT PRIMARY KEY, expires INTEGER NOT NULL, state TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS intake_history (id INTEGER PRIMARY KEY, session_id TEXT NOT NULL, revision INTEGER NOT NULL, recorded_at TEXT NOT NULL, turns TEXT NOT NULL, UNIQUE(session_id, revision));
    CREATE TABLE IF NOT EXISTS intake_files (id TEXT PRIMARY KEY, session_id TEXT NOT NULL, media_type TEXT NOT NULL, kind TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, bytes BLOB NOT NULL);
    CREATE INDEX IF NOT EXISTS intake_files_session ON intake_files(session_id);`);
  const addFile = db.prepare(
    "INSERT INTO intake_files VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const getFile = db.prepare(
    "SELECT id, media_type AS mediaType, kind, name, created, bytes FROM intake_files WHERE id = ? AND session_id = ?",
  );
  const countFiles = db.prepare(
    "SELECT COUNT(*) AS n FROM intake_files WHERE session_id = ?",
  );
  const get = db.prepare(
    "SELECT state FROM intake_sessions WHERE id = ? AND expires > ?",
  );
  const put = db.prepare(
    "INSERT INTO intake_sessions VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET expires=excluded.expires, state=excluded.state",
  );
  const history = db.prepare(
    "INSERT OR IGNORE INTO intake_history(session_id, revision, recorded_at, turns) VALUES (?, ?, ?, ?)",
  );
  const snapshot = db.prepare(
    "INSERT OR REPLACE INTO intake_history(session_id, revision, recorded_at, turns) VALUES (?, ?, ?, ?)",
  );
  const hasHistory = db.prepare(
    "SELECT 1 FROM intake_history WHERE session_id = ? LIMIT 1",
  );
  const stored = db.prepare("SELECT state FROM intake_sessions WHERE id = ?");
  // A transcript that only grew needs no new snapshot: the current state holds it.
  // Snapshots are kept when earlier text was edited or deleted.
  const extends_ = (previous, turns) =>
    previous.length <= turns.length &&
    previous.every(
      (turn, i) =>
        turn.role === turns[i].role && turn.content === turns[i].content,
    );
  return {
    get(id) {
      const row = get.get(id, Date.now());
      if (!row) return undefined;
      const s = JSON.parse(row.state);
      s.files = s.files.map(({ bytes, ...f }) => ({
        ...f,
        buffer: Buffer.from(bytes, "base64"),
      }));
      return s;
    },
    // Encode upload bytes for JSON storage; get() restores them to Buffers.
    save(s) {
      // Locks, timers and cache bookkeeping belong to this process only.
      const { cancellation, inFlight, running, lastUsed, ...state } = s;
      state.files = s.files.map(({ buffer, bytes, ...f }) => ({
        ...f,
        bytes: buffer.toString("base64"),
      }));
      db.exec("BEGIN IMMEDIATE");
      try {
        const now = new Date().toISOString();
        const before = stored.get(s.id);
        put.run(s.id, s.expires, JSON.stringify(state));
        const prior = before ? JSON.parse(before.state) : null;
        const edited =
          prior?.turns?.length && !extends_(prior.turns, s.turns || []);
        // Keep the full transcript as it stood before an edit or deletion.
        if (edited)
          snapshot.run(s.id, prior.revision, now, JSON.stringify(prior.turns));
        if (s.turns?.length && (edited || !hasHistory.get(s.id)))
          history.run(s.id, s.revision, now, JSON.stringify(s.turns));
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    delete(id) {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare("DELETE FROM intake_sessions WHERE id=?").run(id);
        db.prepare("DELETE FROM intake_history WHERE session_id=?").run(id);
        db.prepare("DELETE FROM intake_files WHERE session_id=?").run(id);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    /** Store a shared photo; `buffer` holds its bytes. */
    addFile({ id, sessionId, mediaType, kind, name, buffer }) {
      addFile.run(id, sessionId, mediaType, kind, name, Date.now(), buffer);
    },
    /** A photo belonging to this session, or undefined. */
    getFile(sessionId, id) {
      const row = getFile.get(id, sessionId);
      if (!row) return undefined;
      const { bytes, ...file } = row;
      return { ...file, buffer: Buffer.from(bytes) };
    },
    countFiles(sessionId) {
      return countFiles.get(sessionId).n;
    },
    history(id) {
      return db
        .prepare(
          "SELECT revision, recorded_at AS recordedAt, turns FROM intake_history WHERE session_id=? ORDER BY revision",
        )
        .all(id)
        .map((row) => ({ ...row, turns: JSON.parse(row.turns) }));
    },
    prune() {
      db.exec("BEGIN IMMEDIATE");
      try {
        db.prepare(
          "DELETE FROM intake_history WHERE session_id IN (SELECT id FROM intake_sessions WHERE expires <= ?)",
        ).run(Date.now());
        // Photos go with their conversation, including any left by a deleted one.
        db.prepare(
          "DELETE FROM intake_files WHERE session_id NOT IN (SELECT id FROM intake_sessions WHERE expires > ?)",
        ).run(Date.now());
        db.prepare("DELETE FROM intake_sessions WHERE expires <= ?").run(
          Date.now(),
        );
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    close() {
      db.close();
    },
  };
}
