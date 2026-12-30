/**
 * Accounts of advocates and clients, and advocates' profiles and reviews, in Postgres. This database is separate from
 * the conversation database, and must never hold a client's conversation or matter.
 * Clients' requests are in case-requests.js.
 * Times are milliseconds since 1970.
 */
import { createCaseStore } from "./case-requests.js";

const TABLES = [
  `CREATE TABLE IF NOT EXISTS accounts (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email TEXT NOT NULL,
     password_hash TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)`,
  // Added later: before clients had accounts, every account was an advocate's.
  `ALTER TABLE accounts ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'advocate'
     CHECK (role IN ('advocate', 'client'))`,
  // One person may be both, with separate accounts.
  `ALTER TABLE accounts DROP CONSTRAINT IF EXISTS accounts_email_key`,
  `CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_role ON accounts(email, role)`,
  // A session without an account is the administrator's.
  `CREATE TABLE IF NOT EXISTS sessions (
     token_hash TEXT PRIMARY KEY, account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE,
     expires DOUBLE PRECISION NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS profiles (
     account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
     status TEXT NOT NULL CHECK (status IN ('pending', 'verified', 'returned')),
     version INTEGER NOT NULL DEFAULT 1, data JSONB NOT NULL, enrolment_key TEXT NOT NULL,
     taking_cases BOOLEAN NOT NULL DEFAULT TRUE, last_shown DOUBLE PRECISION NOT NULL DEFAULT 0,
     declared_at DOUBLE PRECISION NOT NULL, verified_at DOUBLE PRECISION, note TEXT NOT NULL DEFAULT '')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS profiles_verified_enrolment
     ON profiles(enrolment_key) WHERE status = 'verified'`,
  // Added later, so databases made before it gain the column.
  `ALTER TABLE profiles ADD COLUMN IF NOT EXISTS boosted_until DOUBLE PRECISION NOT NULL DEFAULT 0`,
  `CREATE TABLE IF NOT EXISTS reviews (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     version INTEGER NOT NULL, decision TEXT NOT NULL, note TEXT NOT NULL, at DOUBLE PRECISION NOT NULL)`,
];
const UNIQUE_VIOLATION = "23505";

const read = (row) =>
  row && {
    id: row.account_id,
    status: row.status,
    version: row.version,
    data: row.data,
    takingCases: row.taking_cases,
    note: row.note,
  };

export async function createDirectoryStore(database) {
  const { query, transaction } = database;
  for (const table of TABLES) await query(table);
  return {
    cases: await createCaseStore(database),
    /** The new account's ID, or undefined if the email already has one in this role. */
    async createAccount({ email, role, passwordHash, now }) {
      const [row] = await query(
        "INSERT INTO accounts (email, role, password_hash, created) VALUES ($1, $2, $3, $4) ON CONFLICT (email, role) DO NOTHING RETURNING id",
        [email, role, passwordHash, now],
      );
      return row?.id;
    },
    async accountByEmail(email, role) {
      const [row] = await query(
        'SELECT id, password_hash AS "passwordHash" FROM accounts WHERE email = $1 AND role = $2',
        [email, role],
      );
      return row;
    },
    async passwordHash(id) {
      const [row] = await query(
        "SELECT password_hash FROM accounts WHERE id = $1",
        [id],
      );
      return row?.password_hash;
    },
    /** Also ends every session but the one given. */
    async setPassword(id, passwordHash, keepTokenHash) {
      await transaction(async (query) => {
        await query("UPDATE accounts SET password_hash = $1 WHERE id = $2", [
          passwordHash,
          id,
        ]);
        await query(
          "DELETE FROM sessions WHERE account_id = $1 AND token_hash <> $2",
          [id, keepTokenHash],
        );
      });
    },
    /** Removes everything that belongs to the account: a profile, or a client's case. */
    async deleteAccount(id) {
      await query("DELETE FROM accounts WHERE id = $1", [id]);
    },
    async createSession({ tokenHash, accountId, expires, now }) {
      await query("DELETE FROM sessions WHERE expires <= $1", [now]);
      await query("INSERT INTO sessions VALUES ($1, $2, $3)", [
        tokenHash,
        accountId,
        expires,
      ]);
    },
    async session(tokenHash, now) {
      const [row] = await query(
        "SELECT account_id, email, role FROM sessions LEFT JOIN accounts ON accounts.id = account_id WHERE token_hash = $1 AND expires > $2",
        [tokenHash, now],
      );
      if (!row) return undefined;
      return row.account_id === null
        ? { admin: true }
        : { id: row.account_id, email: row.email, role: row.role };
    },
    async deleteSession(tokenHash) {
      await query("DELETE FROM sessions WHERE token_hash = $1", [tokenHash]);
    },
    async profile(accountId) {
      const [row] = await query(
        "SELECT * FROM profiles WHERE account_id = $1",
        [accountId],
      );
      return read(row);
    },
    /**
     * Save an advocate's details. A verified profile stays verified only if
     * `needsReview(before, after)` is false; the row is locked so that a review
     * finishing at the same moment cannot be overwritten.
     */
    saveProfile(accountId, { data, enrolmentKey, needsReview, now }) {
      return transaction(async (query) => {
        const [before] = await query(
          "SELECT status, data FROM profiles WHERE account_id = $1 FOR UPDATE",
          [accountId],
        );
        const status =
          before?.status === "verified" && !needsReview(before.data, data)
            ? "verified"
            : "pending";
        await query(
          `INSERT INTO profiles (account_id, status, data, enrolment_key, declared_at) VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (account_id) DO UPDATE SET status = excluded.status, data = excluded.data,
             enrolment_key = excluded.enrolment_key, declared_at = excluded.declared_at, version = profiles.version + 1`,
          [accountId, status, JSON.stringify(data), enrolmentKey, now],
        );
      });
    },
    /** False if there is no profile yet. */
    async setTakingCases(accountId, takingCases) {
      const rows = await query(
        "UPDATE profiles SET taking_cases = $1 WHERE account_id = $2 RETURNING account_id",
        [takingCases, accountId],
      );
      return rows.length > 0;
    },
    /** Everyone a search for this kind of case may show. */
    async available(practice, now) {
      const rows = await query(
        "SELECT account_id, data, last_shown, verified_at, boosted_until > $2 AS boosted FROM profiles WHERE status = 'verified' AND taking_cases AND data->'practices' ? $1",
        [practice, now],
      );
      return rows.map((row) => ({
        id: row.account_id,
        lastSuggested: row.last_shown,
        boosted: row.boosted,
        verifiedAt: row.verified_at,
        profile: row.data,
      }));
    },
    /** Remember who was suggested, so that others go first next time. */
    async markSuggested(ids, now) {
      await query(
        "UPDATE profiles SET last_shown = $1 WHERE account_id = ANY($2::int[])",
        [now, ids],
      );
    },
    /** All profiles for the reviewer, those waiting longest first. */
    async profiles() {
      const rows = await query(
        `SELECT profiles.*, email,
           (SELECT COUNT(*)::int FROM profiles other WHERE other.enrolment_key = profiles.enrolment_key AND other.account_id <> profiles.account_id) AS same_enrolment
         FROM profiles JOIN accounts ON accounts.id = account_id ORDER BY (status = 'pending') DESC, declared_at`,
      );
      const reviews = await query(
        "SELECT account_id, decision, note, at FROM reviews ORDER BY id DESC",
      );
      return rows.map((row) => ({
        ...read(row),
        signInEmail: row.email,
        sameEnrolment: row.same_enrolment,
        boostedUntil: row.boosted_until,
        reviews: reviews
          .filter(({ account_id }) => account_id === row.account_id)
          .map(({ decision, note, at }) => ({ decision, note, at })),
      }));
    },
    /** "done", "changed" if the profile is not the version reviewed, or "duplicate". */
    async review(accountId, { decision, version, note, now }) {
      const verified = decision === "verify";
      try {
        return await transaction(async (query) => {
          const updated = await query(
            `UPDATE profiles SET status = $1, note = $2, verified_at = $3, version = version + 1, boosted_until = 0
             WHERE account_id = $4 AND version = $5 RETURNING account_id`,
            [
              verified ? "verified" : "returned",
              note,
              verified ? now : null,
              accountId,
              version,
            ],
          );
          if (!updated.length) return "changed";
          await query(
            "INSERT INTO reviews (account_id, version, decision, note, at) VALUES ($1, $2, $3, $4, $5)",
            [accountId, version, decision, note, now],
          );
          return "done";
        });
      } catch (error) {
        if (error.code === UNIQUE_VIOLATION) return "duplicate";
        throw error;
      }
    },
    /**
     * Show a verified advocate more often until a time, or stop (0). The reason joins
     * the private review history. False if the profile is not verified.
     */
    boost(accountId, { until, note, now }) {
      return transaction(async (query) => {
        const [row] = await query(
          "UPDATE profiles SET boosted_until = $1 WHERE account_id = $2 AND status = 'verified' RETURNING version",
          [until, accountId],
        );
        if (!row) return false;
        await query(
          "INSERT INTO reviews (account_id, version, decision, note, at) VALUES ($1, $2, $3, $4, $5)",
          [accountId, row.version, until ? "boost" : "unboost", note, now],
        );
        return true;
      });
    },
    close: () => database.close(),
  };
}
