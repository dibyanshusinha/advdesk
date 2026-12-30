/**
 * A client's requests to advocates. A client needs an account only to send one, so that
 * they can see the answers on any device. The first request opens their case. The server
 * learns only what the client typed in the request form. An advocate sees the kind of
 * case, the city and the note; name and phone numbers are exchanged once the client
 * has chosen that advocate and paid. Until then the
 * client does not learn who the advocate is. The client gets one price, never its parts.
 */
import express from "express";
import { z } from "zod";
import { MAX_OPEN, MAX_REQUESTS } from "../../../db/case-requests.js";
import { maskContact } from "../../../frontend/src/shared/mask.js";
import { avoidSchema, isAvoided } from "./avoid.js";
import { whoFits } from "./matching.js";
import { parse } from "./parse.js";
import { contactDetails, hideIdentity, line, phoneNumber } from "./profile.js";
import { createRateLimit } from "./rate-limit.js";

const HOUR = 3_600_000;
export const MAX_NOTE = 1000;
export const STAGES = [
  "Not with the police or a court yet",
  "With the police",
  "In court",
  "In court, and I already have an advocate",
];
const REFUSED = {
  chosen: "You have already chosen an advocate for this case.",
  repeated: "You have already asked this advocate.",
  limit: `You can ask at most ${MAX_REQUESTS} advocates about one case.`,
  open: `You can ask ${MAX_OPEN} advocates at a time. Withdraw one request to ask someone else.`,
};

/**
 * caseSchema: { practice, place }. card(advocate, identified): how clients see an advocate.
 * Mount it where only a signed-in client can reach it, as req.account.
 */
export function createClientCase(store, { now, caseSchema, card, testMoney }) {
  const router = express.Router();
  const newCases = createRateLimit({ limit: 10, windowMs: HOUR, now });
  const detailsSchema = caseSchema.extend({
    note: line("A summary of the case", MAX_NOTE).transform(maskContact),
    name: line("Your name", 100),
    phone: phoneNumber("Your phone number"),
    avoid: avoidSchema,
    consent: z.literal(true, "Agree to sharing these details first."),
  });
  const chooseSchema = z.strictObject({
    at: z.number(),
    otherSide: line("Who the other side is", 300).transform(maskContact),
    stage: z.enum(STAGES, "Choose where the case stands."),
  });
  const requestSchema = z.strictObject({
    advocateId: z.number().int().min(1).max(2_000_000_000),
  });

  /** An advocate who signs a proposal stays anonymous until they are connected. */
  const anonymous = (proposal, profile) =>
    proposal && {
      ...proposal,
      ...Object.fromEntries(
        ["approach", "covers", "otherCosts", "time"].map((field) => [
          field,
          hideIdentity(proposal[field], profile),
        ]),
      ),
    };
  /** The proposal as the client sees it, once it has a price. `at` names this price. */
  const priced = (proposal, charge) => {
    if (!proposal || (testMoney && !charge)) return undefined;
    const { fee, terms: _terms, ...rest } = proposal;
    return testMoney
      ? { ...rest, price: fee + charge.amount, at: charge.at }
      : { ...rest, price: fee };
  };
  const send = async (clientId, res) => {
    const found = await store.cases.find(clientId, now());
    if (!found)
      return res.status(404).json({ error: "This case has ended or expired." });
    res.json({
      ...found,
      requests: found.requests.map(
        ({ profile, verified, verifiedAt, charge, payment, ...request }) => {
          const connected = request.status === "connected";
          return {
            ...request,
            proposal: priced(
              connected
                ? request.proposal
                : anonymous(request.proposal, profile),
              charge,
            ),
            payment: payment && {
              price: payment.price,
              paidAt: payment.paidAt,
              test: payment.test,
            },
            verified,
            advocate: card(
              { id: request.advocateId, profile, verifiedAt },
              connected,
            ),
            contact:
              verified && connected ? contactDetails(profile) : undefined,
          };
        },
      ),
    });
  };

  router.post("/", async (req, res) => {
    const body = parse(detailsSchema, req, res);
    if (!body) return;
    if (!newCases(req.account.id))
      return res
        .status(429)
        .json({ error: "Too many requests. Please try again in an hour." });
    const clientId = req.account.id;
    if (!(await store.cases.create({ ...body, clientId, now: now() })))
      return res
        .status(409)
        .json({ error: "You have another case open. End that one first." });
    await send(clientId, res);
  });

  router.get("/", (req, res) => send(req.account.id, res));
  router.delete("/", async (req, res) => {
    await store.cases.delete(req.account.id);
    res.json({});
  });
  router.put("/avoid", async (req, res) => {
    const body = parse(z.strictObject({ avoid: avoidSchema }), req, res);
    if (!body) return;
    await store.cases.setAvoid(req.account.id, body.avoid);
    await send(req.account.id, res);
  });
  router.post("/requests", async (req, res) => {
    const body = parse(requestSchema, req, res);
    if (!body) return;
    const found = await store.cases.find(req.account.id, now());
    if (!found) return send(req.account.id, res);
    const fitting = whoFits(
      await store.available(found.practice, now()),
      found.place,
    );
    const asked = fitting.find(({ id }) => id === body.advocateId);
    if (!asked)
      return res
        .status(409)
        .json({ error: "This advocate is not taking new cases now." });
    const outcome = await store.cases.request(req.account.id, body.advocateId, {
      now: now(),
      held: isAvoided(found.avoid, asked.profile),
    });
    if (REFUSED[outcome])
      return res.status(409).json({ error: REFUSED[outcome] });
    await send(req.account.id, res);
  });
  const change = (action, error) => async (req, res) => {
    if (!(await store.cases[action](req.account.id, req.recordId)))
      return res.status(409).json({ error });
    await send(req.account.id, res);
  };
  router.param("id", recordId);
  router.post("/requests/:id/choose", async (req, res) => {
    const body = parse(chooseSchema, req, res);
    if (!body) return;
    if (
      !(await store.cases.choose(req.account.id, req.recordId, {
        at: body.at,
        priced: testMoney,
        conflict: { otherSide: body.otherSide, stage: body.stage },
      }))
    )
      return res.status(409).json({
        error:
          "This proposal changed or was taken back. Read it again before you choose.",
      });
    await send(req.account.id, res);
  });
  // Only a test: no payment company is connected, so no money moves.
  router.post("/requests/:id/pay", async (req, res) => {
    if (!testMoney)
      return res.status(409).json({ error: "Online payment is not open yet." });
    const body = parse(z.strictObject({ price: z.number() }), req, res);
    if (!body) return;
    const found = await store.cases.find(req.account.id, now());
    const chosen = found?.requests.find(
      ({ id, status }) => id === req.recordId && status === "chosen",
    );
    // The client pays exactly what the page showed.
    if (!chosen || priced(chosen.proposal, chosen.charge).price !== body.price)
      return res
        .status(409)
        .json({ error: "The amount changed. Check it before you pay." });
    const payment = {
      price: body.price,
      fee: chosen.proposal.fee,
      charge: chosen.charge.amount,
      paidAt: now(),
      test: true,
    };
    if (!(await store.cases.pay(req.account.id, req.recordId, payment)))
      return res.status(409).json({
        error:
          "The advocate has to confirm first that they do not act for the other side.",
      });
    await send(req.account.id, res);
  });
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
