/**
 * A client's requests to advocates. There is no client account: sending the first
 * request opens a case, and the token returned then is kept in that browser. The server
 * learns only what the client typed in the request form. An advocate sees the kind of
 * case, the city and the note; name and phone numbers are exchanged once the client
 * chooses that advocate.
 */
import express from "express";
import { z } from "zod";
import { MAX_REQUESTS, MAX_WAITING } from "../../../db/case-requests.js";
import { whoFits } from "./matching.js";
import { parse } from "./parse.js";
import { contactDetails, line, phoneNumber } from "./profile.js";
import { createRateLimit } from "./rate-limit.js";
import { bearerHash, newToken } from "./sign-in.js";

const HOUR = 3_600_000;
export const MAX_NOTE = 500;
const REFUSED = {
  chosen: "You have already chosen an advocate for this case.",
  repeated: "You have already asked this advocate.",
  limit: `You can ask at most ${MAX_REQUESTS} advocates about one case.`,
  waiting: `You can wait for ${MAX_WAITING} replies at a time. Withdraw one, or wait for an answer.`,
};

/** caseSchema: { practice, place }. card: the public view of an advocate. */
export function createClientCase(store, { now, clientOf, caseSchema, card }) {
  const router = express.Router();
  const newCases = createRateLimit({ limit: 10, windowMs: HOUR, now });
  const detailsSchema = caseSchema.extend({
    note: line("A short note about the case", MAX_NOTE),
    name: line("Your name", 100),
    phone: phoneNumber("Your phone number"),
    consent: z.literal(true, "Agree to sharing these details first."),
  });
  const requestSchema = z.strictObject({
    advocateId: z.number().int().min(1).max(2_000_000_000),
  });

  const send = async (tokenHash, res) => {
    const found = await store.cases.find(tokenHash, now());
    if (!found)
      return res.status(404).json({ error: "This case has ended or expired." });
    res.json({
      ...found,
      requests: found.requests.map(
        ({ profile, verified, verifiedAt, ...request }) => ({
          ...request,
          verified,
          advocate: card({ id: request.advocateId, profile, verifiedAt }),
          contact:
            verified && request.status === "chosen"
              ? contactDetails(profile)
              : undefined,
        }),
      ),
    });
  };

  router.post("/", async (req, res) => {
    const body = parse(detailsSchema, req, res);
    if (!body) return;
    if (!newCases(clientOf(req)))
      return res
        .status(429)
        .json({ error: "Too many requests. Please try again in an hour." });
    const { token, tokenHash } = newToken();
    await store.cases.create({ ...body, tokenHash, now: now() });
    res.json({ token });
  });

  router.use((req, res, next) => {
    req.caseToken = bearerHash(req);
    if (req.caseToken) return next();
    res.status(404).json({ error: "This case has ended or expired." });
  });
  router.get("/", (req, res) => send(req.caseToken, res));
  router.delete("/", async (req, res) => {
    await store.cases.delete(req.caseToken);
    res.json({});
  });
  router.post("/requests", async (req, res) => {
    const body = parse(requestSchema, req, res);
    if (!body) return;
    const found = await store.cases.find(req.caseToken, now());
    if (!found) return send(req.caseToken, res);
    const fitting = whoFits(
      await store.available(found.practice, now()),
      found.place,
    );
    if (!fitting.some(({ id }) => id === body.advocateId))
      return res
        .status(409)
        .json({ error: "This advocate is not taking new cases now." });
    const outcome = await store.cases.request(
      req.caseToken,
      body.advocateId,
      now(),
    );
    if (REFUSED[outcome])
      return res.status(409).json({ error: REFUSED[outcome] });
    await send(req.caseToken, res);
  });
  const change = (action, error) => async (req, res) => {
    if (!(await store.cases[action](req.caseToken, req.recordId)))
      return res.status(409).json({ error });
    await send(req.caseToken, res);
  };
  router.param("id", recordId);
  router.post(
    "/requests/:id/choose",
    change("choose", "This advocate can no longer be chosen."),
  );
  router.post(
    "/requests/:id/withdraw",
    change("withdraw", "This request has already ended."),
  );
  return router;
}

/** Reads ":id" into req.recordId. */
export function recordId(req, res, next, value) {
  req.recordId = Number(value);
  if (/^[1-9]\d{0,8}$/.test(value)) return next();
  res.status(404).json({ error: "Not found." });
}
