/**
 * HTTP API of the advocate directory: sign-in, an advocate's own account, the
 * administrator's side, and the list a client sees once their matter is ready. The list
 * needs only a kind of case and a city; client-case.js has the requests to advocates.
 * Client conversations and matters never reach this server.
 */
import { randomBytes } from "node:crypto";
import express from "express";
import { z } from "zod";
import { MAX_NOTE, STAGES, createClientCase, recordId } from "./client-case.js";
import { parse } from "./parse.js";
import { proposalSchema } from "./proposal.js";
import { createSignIn } from "./sign-in.js";
import { createRateLimit } from "./rate-limit.js";
import { shuffled, suggest, whoFits } from "./matching.js";
import { findPlace, placeNames } from "./places.js";
import {
  COUNCILS,
  MAX_CITIES,
  MAX_PRACTICES,
  PRACTICES,
  anonymousProfile,
  contactDetails,
  enrolmentKey,
  needsReview,
  profileSchema,
  publicProfile,
  yearsSince,
} from "./profile.js";

// The choices for "years since enrolment"; 0 means any.
const YEARS = [0, 5, 10, 15];
const BOOST_DAYS = [0, 7, 30, 90];
const PAGE = 20;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter your email address in full.").max(254));
const newPassword = z
  .string()
  .min(10, "Choose a password with at least 10 characters.")
  .max(200);
const role = z.enum(["advocate", "client"]);
const signUpSchema = z.strictObject({ email, role, password: newPassword });
const passwordSchema = z.strictObject({
  current: z.string().max(200),
  password: newPassword,
});
const signInSchema = z.strictObject({
  email,
  role,
  password: z.string().max(200),
});
const adminSchema = z.strictObject({ key: z.string().min(1).max(200) });
const submissionSchema = z.strictObject({
  profile: profileSchema,
  declaration: z.literal(
    true,
    "Confirm that the information is true and may be published.",
  ),
});
const caseSchema = z.strictObject({
  practice: z.enum(PRACTICES, "Choose the kind of case."),
  place: z
    .string({ error: "Choose the city." })
    .refine((name) => !!findPlace(name), "Choose a city from the list."),
});
const searchSchema = caseSchema.extend({
  minYears: z.union(YEARS.map((years) => z.literal(years))).default(0),
  // Returned as `next` by the previous page; see writeCursor.
  cursor: z.string().max(200).transform(readCursor).optional(),
});
const cursorSchema = z.strictObject({
  seed: z.string().max(20),
  start: z.number().int().min(0),
  suggested: z.array(z.number().int()).max(10),
});
const boostSchema = z.strictObject({
  // 0 ends the boost.
  days: z.union(BOOST_DAYS.map((days) => z.literal(days))),
  note: z.string().trim().min(5, "Write why, for your own record.").max(1000),
});
const chargeSchema = z.strictObject({
  proposalAt: z.number(),
  amount: z
    .number({ error: "Enter the amount in rupees." })
    .int("Enter whole rupees.")
    .min(0)
    .max(10_000_000, "Enter a smaller amount."),
});
const reviewSchema = z.strictObject({
  decision: z.enum(["verify", "return"]),
  version: z.number().int(),
  note: z
    .string()
    .trim()
    .min(5, "Write how you checked, or what the advocate needs to fix.")
    .max(1000),
});

export function createDirectoryController(
  store,
  { adminKey, now, clientOf, testMoney, testSite },
) {
  const router = express.Router();
  const sessions = createSignIn(store, { adminKey, now });
  const signInsPerClient = createRateLimit({ limit: 20, windowMs: HOUR, now });
  const signInsPerEmail = createRateLimit({ limit: 20, windowMs: HOUR, now });
  const searches = createRateLimit({ limit: 120, windowMs: HOUR, now });

  const signedInAs =
    (...wanted) =>
    async (req, res, next) => {
      const session = await sessions.session(req);
      if (!session)
        return res.status(401).json({ error: "Log in to continue." });
      if (!wanted.includes(session.admin ? "admin" : session.role))
        return res
          .status(403)
          .json({ error: "Your account cannot do this. Log out first." });
      req.account = session;
      next();
    };
  const advocate = signedInAs("advocate");
  const client = signedInAs("client");
  const anyone = signedInAs("advocate", "client");
  const admin = signedInAs("admin");
  const tooMany = (res) =>
    res
      .status(429)
      .json({ error: "Too many requests. Please try again in an hour." });
  const mine = async (account) => {
    const row = await store.profile(account.id);
    return {
      email: account.email,
      profile: row && {
        ...row.data,
        status: row.status,
        note: row.status === "returned" ? row.note : "",
        takingCases: row.takingCases,
      },
    };
  };

  const card = ({ id, profile, verifiedAt }, identified) => ({
    id,
    ...(identified ? publicProfile : anonymousProfile)(profile),
    years: yearsSince(profile.enrolmentDate, now()),
    checkedOn: verifiedAt && new Date(verifiedAt).toISOString().slice(0, 10),
  });

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.param("id", recordId);

  router.get("/options", (_req, res) =>
    res.json({
      practices: PRACTICES,
      councils: COUNCILS,
      places: placeNames,
      maxPractices: MAX_PRACTICES,
      maxCities: MAX_CITIES,
      years: YEARS,
      maxNote: MAX_NOTE,
      stages: STAGES,
      testMoney,
      testSite,
    }),
  );

  router.post("/sign-up", async (req, res) => {
    const body = parse(signUpSchema, req, res);
    if (!body) return;
    if (!signInsPerClient(clientOf(req))) return tooMany(res);
    const token = await sessions.signUp(body);
    if (!token)
      return res.status(409).json({
        error: "This email already has an account. Log in instead.",
      });
    res.json({ token });
  });
  router.post("/sign-in", async (req, res) => {
    const body = parse(signInSchema, req, res);
    if (!body) return;
    if (!signInsPerClient(clientOf(req)) || !signInsPerEmail(body.email))
      return tooMany(res);
    const token = await sessions.signIn(body);
    if (!token)
      return res
        .status(400)
        .json({ error: "That email and password do not match." });
    res.json({ token });
  });
  router.post("/admin/sign-in", async (req, res) => {
    const body = parse(adminSchema, req, res);
    if (!body) return;
    if (!signInsPerClient(clientOf(req))) return tooMany(res);
    const token = await sessions.signInAdmin(body.key);
    if (!token)
      return res.status(400).json({ error: "That admin key is not right." });
    res.json({ token });
  });
  router.post("/sign-out", async (req, res) => {
    await sessions.end(req);
    res.json({});
  });

  router.get("/me", advocate, async (req, res) =>
    res.json(await mine(req.account)),
  );
  router.put("/me/profile", advocate, async (req, res) => {
    const body = parse(submissionSchema, req, res);
    if (!body) return;
    await store.saveProfile(req.account.id, {
      data: body.profile,
      enrolmentKey: enrolmentKey(body.profile),
      needsReview,
      now: now(),
    });
    res.json(await mine(req.account));
  });
  router.put("/me/taking-cases", advocate, async (req, res) => {
    const body = parse(z.strictObject({ takingCases: z.boolean() }), req, res);
    if (!body) return;
    if (!(await store.setTakingCases(req.account.id, body.takingCases)))
      return res.status(404).json({ error: "Fill in your profile first." });
    res.json(await mine(req.account));
  });
  router.put("/me/password", anyone, async (req, res) => {
    const body = parse(passwordSchema, req, res);
    if (!body) return;
    if (!signInsPerEmail(req.account.email)) return tooMany(res);
    if (!(await sessions.changePassword(req, req.account.id, body)))
      return res.status(400).json({
        error: "Your current password is not right.",
        field: "current",
      });
    res.json({});
  });
  router.get("/me/requests", advocate, async (req, res) =>
    res.json({
      requests: await store.cases.forAdvocate(req.account.id, now()),
    }),
  );
  router.post("/me/requests/:id/answer", advocate, async (req, res) => {
    // Null declines.
    const answerSchema = z.strictObject({
      proposal: proposalSchema.nullable(),
    });
    const body = parse(answerSchema, req, res);
    if (!body) return;
    const { id } = req.account;
    if (!(await store.cases.answer(id, req.recordId, body.proposal, now())))
      return res
        .status(409)
        .json({ error: "This request can no longer be answered." });
    res.json({ requests: await store.cases.forAdvocate(id, now()) });
  });
  router.post("/me/requests/:id/no-conflict", advocate, async (req, res) => {
    const { id } = req.account;
    const cleared = { now: now(), connect: !testMoney };
    if (!(await store.cases.clearConflict(id, req.recordId, cleared)))
      return res.status(409).json({ error: "This request has already ended." });
    res.json({ requests: await store.cases.forAdvocate(id, now()) });
  });
  router.delete("/me", anyone, async (req, res) => {
    await store.deleteAccount(req.account.id);
    res.json({});
  });

  router.use(
    "/case",
    client,
    createClientCase(store, {
      ...{ now, caseSchema, card, testMoney },
    }),
  );
  router.post("/search", async (req, res) => {
    const body = parse(searchSchema, req, res);
    if (!body) return;
    if (!searches(clientOf(req))) return tooMany(res);
    const forAdmin = !!(await sessions.session(req))?.admin;
    const available = await store.available(body.practice, now());
    const fitting = whoFits(
      available.filter(
        ({ profile }) =>
          yearsSince(profile.enrolmentDate, now()) >= body.minYears,
      ),
      body.place,
    );
    let suggested = [];
    let { cursor } = body;
    if (!cursor) {
      suggested = suggest(fitting);
      cursor = {
        seed: randomBytes(9).toString("base64url"),
        start: 0,
        suggested: suggested.map(({ id }) => id),
      };
      if (!forAdmin) await store.markSuggested(cursor.suggested, now());
    }
    const others = shuffled(
      fitting.filter(({ id }) => !cursor.suggested.includes(id)),
      cursor.seed,
    );
    const end = cursor.start + PAGE;
    const nearCard = ({ city, km, ...advocate }) => ({
      ...card(advocate, forAdmin),
      near: { city, km },
      ...(forAdmin && { contact: contactDetails(advocate.profile) }),
    });
    res.json({
      total: fitting.length,
      suggested: suggested.map(nearCard),
      others: others.slice(cursor.start, end).map(nearCard),
      next: end < others.length ? writeCursor({ ...cursor, start: end }) : null,
    });
  });

  router.get("/admin/requests", admin, async (_req, res) =>
    res.json({ requests: await store.cases.latest(now()) }),
  );
  // Only a test: see "AdvDesk's charge" in docs/architecture/advocate-directory.md.
  router.put("/admin/requests/:id/charge", admin, async (req, res) => {
    const body = parse(chargeSchema, req, res);
    if (!body) return;
    if (
      !testMoney ||
      !(await store.cases.setCharge(req.recordId, { ...body, now: now() }))
    )
      return res
        .status(409)
        .json({ error: "This proposal changed or ended. Reload the page." });
    res.json({ requests: await store.cases.latest(now()) });
  });
  router.get("/admin/profiles", admin, async (_req, res) =>
    res.json({ profiles: await store.profiles() }),
  );
  router.post("/admin/profiles/:id/review", admin, async (req, res) => {
    const body = parse(reviewSchema, req, res);
    if (!body) return;
    const outcome = await store.review(req.recordId, { ...body, now: now() });
    if (outcome === "changed")
      return res.status(409).json({
        error:
          "This profile changed while you were reading it. Check it again.",
      });
    if (outcome === "duplicate")
      return res.status(409).json({
        error:
          "Another verified profile already has this enrolment number. Take that one down first if it is not genuine.",
      });
    res.json({ profiles: await store.profiles() });
  });
  // How a client's search would be scored now. Looking does not use up anyone's turn.
  router.post("/admin/scores", admin, async (req, res) => {
    const body = parse(caseSchema, req, res);
    if (!body) return;
    const fitting = whoFits(
      await store.available(body.practice, now()),
      body.place,
    );
    res.json({
      scores: fitting
        .toSorted((a, b) => b.score.total - a.score.total)
        .map(({ id, profile, city, km, score, lastSuggested }) => ({
          id,
          name: profile.name,
          city,
          km,
          score,
          lastSuggested,
        })),
    });
  });
  router.put("/admin/profiles/:id/boost", admin, async (req, res) => {
    const body = parse(boostSchema, req, res);
    if (!body) return;
    const boosted = await store.boost(req.recordId, {
      until: body.days && now() + body.days * DAY,
      note: body.note,
      now: now(),
    });
    if (!boosted)
      return res
        .status(409)
        .json({ error: "Only a verified advocate can be boosted." });
    res.json({ profiles: await store.profiles() });
  });
  return router;
}

/** Where the next page starts. It is not secret, and a changed one only reorders a list. */
const writeCursor = (cursor) =>
  Buffer.from(JSON.stringify(cursor)).toString("base64url");
function readCursor(text, context) {
  try {
    return cursorSchema.parse(
      JSON.parse(Buffer.from(text, "base64url").toString()),
    );
  } catch {
    context.addIssue("Search again to see more advocates.");
    return z.NEVER;
  }
}
