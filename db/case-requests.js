/**
 * Clients' requests to advocates, in the directory's Postgres. A case holds only what
 * the client typed to send a request: never a conversation or a matter. A client has one
 * case at a time. It is deleted when they end it or delete their account, or after KEEP_MS.
 *
 * A request goes from waiting to accepted, with the advocate's proposal, or declined, or
 * withdrawn by the client. The administrator adds AdvDesk's charge to each proposal, and
 * the client sees the two as one price. The client chooses one price and names the other
 * side; the advocate confirms that they do not act for them; then the client pays, which
 * connects the two: they see each other's details and the other requests close. Amounts
 * are in whole rupees.
 */
const DAY = 24 * 60 * 60_000;
export const ANSWER_MS = DAY;
const KEEP_MS = 90 * DAY;
export const MAX_OPEN = 3;
export const MAX_REQUESTS = 10;

const TABLES = [
  `CREATE TABLE IF NOT EXISTS cases (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     practice TEXT NOT NULL, place TEXT NOT NULL, note TEXT NOT NULL,
     name TEXT NOT NULL, phone TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)`,
  // Cases made before clients had accounts belong to nobody, and lapse with age.
  `ALTER TABLE cases ADD COLUMN IF NOT EXISTS client_id INTEGER UNIQUE REFERENCES accounts(id) ON DELETE CASCADE`,
  `ALTER TABLE cases DROP COLUMN IF EXISTS token_hash`,
  `ALTER TABLE cases ADD COLUMN IF NOT EXISTS avoid JSONB NOT NULL DEFAULT '[]'`,
  `CREATE TABLE IF NOT EXISTS requests (
     id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
     case_id INTEGER NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
     account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
     status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN
       ('waiting', 'accepted', 'declined', 'withdrawn', 'chosen', 'closed')),
     requested DOUBLE PRECISION NOT NULL, UNIQUE (case_id, account_id))`,
  `ALTER TABLE requests ADD COLUMN IF NOT EXISTS proposal JSONB`,
  `ALTER TABLE requests ADD COLUMN IF NOT EXISTS payment JSONB`,
  `ALTER TABLE requests ADD COLUMN IF NOT EXISTS charge JSONB`,
  `ALTER TABLE requests ADD COLUMN IF NOT EXISTS conflict JSONB`,
  // Held back from an advocate the client wants to avoid: only the client sees it.
  `ALTER TABLE requests ADD COLUMN IF NOT EXISTS held BOOLEAN NOT NULL DEFAULT false`,
  `ALTER TABLE requests DROP CONSTRAINT IF EXISTS requests_status_check`,
  `ALTER TABLE requests ADD CONSTRAINT requests_status_check CHECK (status IN
     ('waiting', 'accepted', 'declined', 'withdrawn', 'chosen', 'connected', 'closed'))`,
];

const read = (row, now) => ({
  id: row.id,
  status:
    row.status === "waiting" && row.requested + ANSWER_MS <= now
      ? "expired"
      : row.status,
  requestedAt: row.requested,
  answerBy: row.requested + ANSWER_MS,
  proposal: row.proposal || undefined,
  payment: row.payment || undefined,
  charge: row.charge || undefined,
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
  const closeOthers = (query, caseId) =>
    query(
      "UPDATE requests SET status = 'closed' WHERE case_id = $1 AND status IN ('waiting', 'accepted')",
      [caseId],
    );
  return {
    /** False if the client already has a case. */
    async create({ clientId, practice, place, note, name, phone, avoid, now }) {
      await forget(now);
      const rows = await query(
        "INSERT INTO cases (client_id, practice, place, note, name, phone, created, avoid) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT (client_id) DO NOTHING RETURNING id",
        [
          clientId,
          practice,
          place,
          note,
          name,
          phone,
          now,
          JSON.stringify(avoid),
        ],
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
      const { practice, place, note, name, phone, avoid } = found;
      return {
        ...{ practice, place, note, name, phone, avoid },
        requests: rows.map((row) => ({
          ...read(row, now),
          conflict: row.conflict || undefined,
          advocateId: row.account_id,
          profile: row.data,
          verified: row.profile_status === "verified",
          verifiedAt: row.verified_at,
        })),
      };
    },
    /** False if there is no case. Counts for requests sent from now on. */
    async setAvoid(clientId, avoid) {
      const rows = await query(
        "UPDATE cases SET avoid = $1 WHERE client_id = $2 RETURNING id",
        [JSON.stringify(avoid), clientId],
      );
      return rows.length > 0;
    },
    async delete(clientId) {
      await query("DELETE FROM cases WHERE client_id = $1", [clientId]);
    },
    /** "sent", or why not: "chosen", "open", "limit" or "repeated". */
    request(clientId, advocateId, { now, held }) {
      return withCase(clientId, async (query, { id }) => {
        const sent = (
          await query("SELECT * FROM requests WHERE case_id = $1", [id])
        ).map((row) => ({ ...read(row, now), advocateId: row.account_id }));
        const count = (status) =>
          sent.filter((request) => request.status === status).length;
        if (count("chosen") + count("connected")) return "chosen";
        if (sent.some((request) => request.advocateId === advocateId))
          return "repeated";
        if (sent.length >= MAX_REQUESTS) return "limit";
        if (count("waiting") + count("accepted") >= MAX_OPEN) return "open";
        await query(
          "INSERT INTO requests (case_id, account_id, requested, held) VALUES ($1, $2, $3, $4)",
          [id, advocateId, now, held],
        );
        return "sent";
      });
    },
    /**
     * Choose one proposal, as the client read it: `at` is when its price was set or, if
     * not `priced`, when the proposal was sent. `conflict` is what the advocate needs to
     * check that they do not act for the other side. False if it is not possible any more,
     * also when the proposal or price has changed since.
     */
    choose(clientId, requestId, { at, priced, conflict }) {
      return withCase(clientId, async (query, { id }) => {
        const chosen = await query(
          `UPDATE requests SET status = 'chosen', conflict = $4 FROM profiles
           WHERE id = $1 AND case_id = $2 AND requests.status = 'accepted'
             AND (${priced ? "charge" : "proposal"}->>'at')::float8 = $3
             AND NOT EXISTS (SELECT 1 FROM requests other
               WHERE other.case_id = $2 AND other.status IN ('chosen', 'connected'))
             AND profiles.account_id = requests.account_id AND profiles.status = 'verified'
           RETURNING id`,
          [requestId, id, at, JSON.stringify(conflict)],
        );
        return chosen.length > 0;
      });
    },
    /**
     * The chosen advocate confirms that they do not act for the other side. With `connect`,
     * where there is no price to pay, this connects the two.
     */
    clearConflict(accountId, requestId, { now, connect }) {
      return transaction(async (query) => {
        const [cleared] = await query(
          `UPDATE requests SET status = $4,
             conflict = conflict || jsonb_build_object('clearedAt', $3::float8) FROM profiles
           WHERE id = $1 AND requests.account_id = $2 AND requests.status = 'chosen'
             AND conflict->'clearedAt' IS NULL
             AND profiles.account_id = $2 AND profiles.status = 'verified'
           RETURNING case_id`,
          [requestId, accountId, now, connect ? "connected" : "chosen"],
        );
        if (cleared && connect) await closeOthers(query, cleared.case_id);
        return !!cleared;
      });
    },
    /** AdvDesk's charge on top of the proposal sent at `proposalAt`, until it is chosen. */
    async setCharge(requestId, { amount, proposalAt, now }) {
      const rows = await query(
        `UPDATE requests SET charge = $1 WHERE id = $2 AND status = 'accepted'
           AND (proposal->>'at')::float8 = $3 RETURNING id`,
        [JSON.stringify({ amount, at: now }), requestId, proposalAt],
      );
      return rows.length > 0;
    },
    /** Record the payment, which connects the two. False if paid, or not chosen and checked. */
    pay(clientId, requestId, payment) {
      return withCase(clientId, async (query, { id }) => {
        const paid = await query(
          `UPDATE requests SET payment = $1, status = 'connected' FROM profiles
           WHERE id = $2 AND case_id = $3 AND requests.status = 'chosen'
             AND conflict->'clearedAt' IS NOT NULL
             AND profiles.account_id = requests.account_id AND profiles.status = 'verified'
           RETURNING id`,
          [JSON.stringify(payment), requestId, id],
        );
        if (paid.length) await closeOthers(query, id);
        return paid.length > 0;
      });
    },
    /** A paid request cannot be withdrawn. */
    withdraw(clientId, requestId) {
      return withCase(clientId, async (query, { id }) => {
        const rows = await query(
          "UPDATE requests SET status = 'withdrawn', conflict = NULL WHERE id = $1 AND case_id = $2 AND status IN ('waiting', 'accepted', 'chosen', 'connected') AND payment IS NULL RETURNING id",
          [requestId, id],
        );
        return rows.length > 0;
      });
    },
    /** An advocate's requests. Who the client is stays hidden until they are connected. */
    async forAdvocate(accountId, now) {
      await forget(now);
      const rows = await query(
        `SELECT requests.*, practice, place, cases.note, name, phone FROM requests
         JOIN cases ON cases.id = case_id JOIN profiles USING (account_id)
         WHERE account_id = $1 AND NOT held AND profiles.status = 'verified' ORDER BY requests.id DESC`,
        [accountId],
      );
      return rows.map(({ charge: _charge, payment, ...row }) => ({
        ...read(row, now),
        payment: payment
          ? { fee: payment.fee, paidAt: payment.paidAt, test: payment.test }
          : undefined,
        practice: row.practice,
        place: row.place,
        note: row.note,
        conflict: row.conflict || undefined,
        client:
          row.status === "connected"
            ? { name: row.name, phone: row.phone }
            : undefined,
      }));
    },
    /**
     * Send a proposal in time, or decline (no proposal). Until the client chooses, a
     * proposal can still be changed, which clears its price; it can be taken back until
     * they are connected.
     */
    async answer(accountId, requestId, proposal, now) {
      const rows = await query(
        `UPDATE requests SET status = $1, proposal = COALESCE($5::jsonb, proposal),
           conflict = NULL, charge = CASE WHEN $5::jsonb IS NULL THEN charge END FROM profiles
         WHERE id = $2 AND requests.account_id = $3 AND NOT held AND profiles.account_id = $3 AND profiles.status = 'verified'
           AND ((requests.status = 'waiting' AND requested > $4) OR requests.status = 'accepted'
             OR (requests.status = 'chosen' AND $5::jsonb IS NULL))
         RETURNING id`,
        [
          proposal ? "accepted" : "declined",
          requestId,
          accountId,
          now - ANSWER_MS,
          proposal ? JSON.stringify({ ...proposal, at: now }) : null,
        ],
      );
      return rows.length > 0;
    },
    /** The latest requests for the administrator, without anything about the client. */
    async latest(now) {
      const rows = await query(
        `SELECT requests.*, practice, place, data->>'name' AS advocate FROM requests
         JOIN cases ON cases.id = case_id JOIN profiles USING (account_id)
         WHERE NOT held
         ORDER BY (requests.status = 'accepted' AND charge IS NULL) DESC, requests.id DESC LIMIT 200`,
      );
      return rows.map((row) => ({
        ...read(row, now),
        // What was written to the client stays between the two of them.
        proposal: undefined,
        proposalAt: row.proposal?.at,
        fee: row.proposal?.fee,
        practice: row.practice,
        place: row.place,
        advocate: row.advocate,
      }));
    },
  };
}
