/**
 * Clients' requests to advocates, in the directory's Postgres. A case holds only what
 * the client typed to send a request: never a conversation or a matter. A client has one
 * case at a time. It is deleted when they end it or delete their account, or after KEEP_MS.
 *
 * A request goes from waiting to accepted or declined by the advocate, or withdrawn by
 * the client. The client then chooses one accepted request, which closes the others.
 */
const DAY = 24 * 60 * 60_000;
export const ANSWER_MS = DAY;
const KEEP_MS = 90 * DAY;
export const MAX_WAITING = 3;
export const MAX_REQUESTS = 10;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS cases (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     practice TEXT NOT NULL, place TEXT NOT NULL, note TEXT NOT NULL,
     name TEXT NOT NULL, phone TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)`,
  // Cases made before clients had accounts belong to nobody, and lapse with age.
  `ALTER TABLE cases ADD COLUMN IF NOT EXISTS client_id INTEGER UNIQUE REFERENCES accounts(id) ON DELETE CASCADE`,
  `ALTER TABLE cases DROP COLUMN IF EXISTS token_hash`,
  `CREATE TABLE IF NOT EXISTS requests (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
     account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN
       ('waiting', 'accepted', 'declined', 'withdrawn', 'chosen', 'closed')),
     requested DOUBLE PRECISION NOT NULL, UNIQUE (case_id, account_id))`,
];

const read = (row, now) => ({
  id: row.id,
  status:
    row.status === "waiting" && row.requested + ANSWER_MS <= now
      ? "expired"
      : row.status,
  requestedAt: row.requested,
  answerBy: row.requested + ANSWER_MS,
});

export async function createCaseStore({ query, transaction }) {
  for (const table of TABLES) await query(table);
  const forget = (now) =>
    query("DELETE FROM cases WHERE created <= $1", [now - KEEP_MS]);
  /** Run work(query, case) with the case locked; undefined if there is no such case. */
  const withCase = (clientId, work) =>
    transaction(async (query) => {
      const [found] = await query(
        "SELECT * FROM cases WHERE client_id = $1 FOR UPDATE",
        [clientId],
      );
      return found && work(query, found);
    });
  return {
    /** False if the client already has a case. */
    async create({ clientId, practice, place, note, name, phone, now }) {
      await forget(now);
      const rows = await query(
        "INSERT INTO cases (client_id, practice, place, note, name, phone, created) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (client_id) DO NOTHING RETURNING id",
        [clientId, practice, place, note, name, phone, now],
      );
      return rows.length > 0;
    },
    /** The client's case with its requests, or undefined. */
    async find(clientId, now) {
      await forget(now);
      const [found] = await query("SELECT * FROM cases WHERE client_id = $1", [
        clientId,
      ]);
      if (!found) return undefined;
      const rows = await query(
        `SELECT requests.*, profiles.data, profiles.status AS profile_status, verified_at
         FROM requests JOIN profiles USING (account_id) WHERE case_id = $1 ORDER BY requests.id DESC`,
        [found.id],
      );
      const { practice, place, note, name, phone } = found;
      return {
        ...{ practice, place, note, name, phone },
        requests: rows.map((row) => ({
          ...read(row, now),
          advocateId: row.account_id,
          profile: row.data,
          verified: row.profile_status === "verified",
          verifiedAt: row.verified_at,
        })),
      };
    },
    async delete(clientId) {
      await query("DELETE FROM cases WHERE client_id = $1", [clientId]);
    },
    /** "sent", or why not: "chosen", "waiting", "limit" or "repeated". */
    request(clientId, advocateId, now) {
      return withCase(clientId, async (query, { id }) => {
        const sent = (
          await query("SELECT * FROM requests WHERE case_id = $1", [id])
        ).map((row) => ({ ...read(row, now), advocateId: row.account_id }));
        const count = (status) =>
          sent.filter((request) => request.status === status).length;
        if (count("chosen")) return "chosen";
        if (sent.some((request) => request.advocateId === advocateId))
          return "repeated";
        if (sent.length >= MAX_REQUESTS) return "limit";
        if (count("waiting") >= MAX_WAITING) return "waiting";
        await query(
          "INSERT INTO requests (case_id, account_id, requested) VALUES ($1, $2, $3)",
          [id, advocateId, now],
        );
        return "sent";
      });
    },
    /** Pick one advocate who accepted. False if that is not possible any more. */
    choose(clientId, requestId) {
      return withCase(clientId, async (query, { id }) => {
        const chosen = await query(
          `UPDATE requests SET status = 'chosen' FROM profiles
           WHERE id = $1 AND case_id = $2 AND requests.status = 'accepted'
             AND profiles.account_id = requests.account_id AND profiles.status = 'verified'
           RETURNING id`,
          [requestId, id],
        );
        if (!chosen.length) return false;
        await query(
          "UPDATE requests SET status = 'closed' WHERE case_id = $1 AND status IN ('waiting', 'accepted')",
          [id],
        );
        return true;
      });
    },
    withdraw(clientId, requestId) {
      return withCase(clientId, async (query, { id }) => {
        const rows = await query(
          "UPDATE requests SET status = 'withdrawn' WHERE id = $1 AND case_id = $2 AND status IN ('waiting', 'accepted', 'chosen') RETURNING id",
          [requestId, id],
        );
        return rows.length > 0;
      });
    },
    /** An advocate's requests. Who the client is stays hidden until the client chooses. */
    async forAdvocate(accountId, now) {
      await forget(now);
      const rows = await query(
        `SELECT requests.*, practice, place, cases.note, name, phone FROM requests
         JOIN cases ON cases.id = case_id JOIN profiles USING (account_id)
         WHERE account_id = $1 AND profiles.status = 'verified' ORDER BY requests.id DESC`,
        [accountId],
      );
      return rows.map((row) => ({
        ...read(row, now),
        practice: row.practice,
        place: row.place,
        note: row.note,
        client:
          row.status === "chosen"
            ? { name: row.name, phone: row.phone }
            : undefined,
      }));
    },
    /** Accept or decline in time; an accepted request can still be declined until chosen. */
    async answer(accountId, requestId, accept, now) {
      const rows = await query(
        `UPDATE requests SET status = $1 FROM profiles
         WHERE id = $2 AND requests.account_id = $3 AND profiles.account_id = $3 AND profiles.status = 'verified'
           AND ((requests.status = 'waiting' AND requested > $4) OR (requests.status = 'accepted' AND $5))
         RETURNING id`,
        [
          accept ? "accepted" : "declined",
          requestId,
          accountId,
          now - ANSWER_MS,
          !accept,
        ],
      );
      return rows.length > 0;
    },
    /** The latest requests for the administrator, without anything about the client. */
    async latest(now) {
      const rows = await query(
        `SELECT requests.*, practice, place, data->>'name' AS advocate FROM requests
         JOIN cases ON cases.id = case_id JOIN profiles USING (account_id)
         ORDER BY requests.id DESC LIMIT 200`,
      );
      return rows.map((row) => ({
        ...read(row, now),
        practice: row.practice,
        place: row.place,
        advocate: row.advocate,
      }));
    },
  };
}
