/**
 * HTTP API of the advocate directory: sign-in, an advocate's own profile, the
 * administrator's review, and the client's search. A search receives only a kind of
 * case and a city; client conversations and matters never reach this server.
 */
import { randomBytes } from "node:crypto";
import express from "express";
import { z } from "zod";
import { createSignIn } from "./sign-in.js";
import { createRateLimit } from "./rate-limit.js";
import { shuffled, suggest, whoFits } from "./matching.js";
import { findPlace, placeNames } from "./places.js";
import {
  COUNCILS,
  MAX_CITIES,
  MAX_PRACTICES,
  PRACTICES,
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
const signUpSchema = z.strictObject({
  email,
  password: z
    .string()
    .min(10, "Choose a password with at least 10 characters.")
    .max(200),
});
const signInSchema = z.strictObject({ email, password: z.string().max(200) });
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
const reviewSchema = z.strictObject({
  decision: z.enum(["verify", "return"]),
  version: z.number().int(),
  note: z
    .string()
    .trim()
    .min(5, "Write how you checked, or what the advocate needs to fix.")
    .max(1000),
});

export function createDirectoryController(store, { adminKey, now, clientOf }) {
  const router = express.Router();
  const sessions = createSignIn(store, { adminKey, now });
  const signInsPerClient = createRateLimit({ limit: 20, windowMs: HOUR, now });
  const signInsPerEmail = createRateLimit({ limit: 20, windowMs: HOUR, now });
  const searches = createRateLimit({ limit: 120, windowMs: HOUR, now });

  const signedInAs = (wanted) => async (req, res, next) => {
    const session = await sessions.session(req);
    if (!session)
      return res.status(401).json({ error: "Sign in to continue." });
    if (!!session.admin !== (wanted === "admin"))
      return res
        .status(403)
        .json({ error: `Only an ${wanted} can do this. Sign out first.` });
    req.account = session;
    next();
  };
  const advocate = signedInAs("advocate");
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

  router.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  router.get("/options", (_req, res) =>
    res.json({
      practices: PRACTICES,
      councils: COUNCILS,
      places: placeNames,
      maxPractices: MAX_PRACTICES,
      maxCities: MAX_CITIES,
      years: YEARS,
    }),
  );

  router.post("/sign-up", async (req, res) => {
    const body = parse(signUpSchema, req, res);
    if (!body) return;
    if (!signInsPerClient(clientOf(req))) return tooMany(res);
    const token = await sessions.signUp(body);
    if (!token)
      return res.status(409).json({
        error: "This email already has an account. Sign in instead.",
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
  router.delete("/me", advocate, async (req, res) => {
    await store.deleteAccount(req.account.id);
    res.json({});
  });

  router.post("/search", async (req, res) => {
    const body = parse(searchSchema, req, res);
    if (!body) return;
    if (!searches(clientOf(req))) return tooMany(res);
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
      await store.markSuggested(cursor.suggested, now());
    }
    const others = shuffled(
      fitting.filter(({ id }) => !cursor.suggested.includes(id)),
      cursor.seed,
    );
    const end = cursor.start + PAGE;
    const card = ({ profile, city, km, verifiedAt }) => ({
      ...publicProfile(profile),
      years: yearsSince(profile.enrolmentDate, now()),
      near: { city, km },
      checkedOn: new Date(verifiedAt).toISOString().slice(0, 10),
    });
    res.json({
      total: fitting.length,
      suggested: suggested.map(card),
      others: others.slice(cursor.start, end).map(card),
      next: end < others.length ? writeCursor({ ...cursor, start: end }) : null,
    });
  });

  router.param("id", (req, res, next, value) => {
    req.profileId = Number(value);
    if (/^[1-9]\d{0,8}$/.test(value)) return next();
    res.status(404).json({ error: "Not found." });
  });
  router.get("/admin/profiles", admin, async (_req, res) =>
    res.json({ profiles: await store.profiles() }),
  );
  router.post("/admin/profiles/:id/review", admin, async (req, res) => {
    const body = parse(reviewSchema, req, res);
    if (!body) return;
    const outcome = await store.review(req.profileId, { ...body, now: now() });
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
    const boosted = await store.boost(req.profileId, {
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

function parse(schema, req, res) {
  const result = schema.safeParse(req.body);
  if (result.success) return result.data;
  const [issue] = result.error.issues;
  res
    .status(400)
    .json({ error: issue.message, field: issue.path.at(-1)?.toString() });
}
