import { z } from "zod";
import { r } from "./router.js";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import { now, fail, short, string, own, role } from "./core.js";
import { settings } from "./matching.js";
r.get("/ops/reviews", (req, res) => {
  const user = req.user;
  role(user, ["ops"]);
  const reviews = [
    ...list("identity", user.sandbox),
    ...list("professionalReview", user.sandbox),
  ]
    .filter((v) => v.assignedOpsIds?.includes(user.id))
    .map((v) => ({
      ...v,
      profile: list("profile", user.sandbox).find((p) => p.userId === v.userId),
    }));
  audit(user, "verification.queue_accessed");
  res.json({
    reviews,
    profiles: list("profile", user.sandbox).filter((p) =>
      reviews.some((v) => v.userId === p.userId),
    ),
  });
});
r.post("/ops/reviews/:id", (req, res) => {
  const user = req.user;
  role(user, ["ops"]);
  const v = own(user, get(String(req.params.id)));
  if (
    !["identity", "professionalReview"].includes(v.kind) ||
    !v.assignedOpsIds?.includes(user.id)
  )
    fail("Review not assigned to you", 403);
  const b = z
    .object({
      decision: z.enum([
        "VERIFIED",
        "NEEDS_CORRECTION",
        "REJECTED",
        "SUSPENDED",
        "NEEDS_REVERIFICATION",
      ]),
      reason: short,
      source: short,
      evidence: short,
      practiceStatus: z.enum(["ACTIVE", "UNKNOWN", "INACTIVE"]).optional(),
    })
    .parse(req.body);
  if (
    v.kind === "professionalReview" &&
    b.decision === "VERIFIED" &&
    b.practiceStatus !== "ACTIVE"
  )
    fail("Active practice status must be explicitly established");
  const p = list("profile", user.sandbox).find((p) => p.userId === v.userId);
  if (
    v.kind === "professionalReview" &&
    b.decision === "VERIFIED" &&
    p.identityStatus !== "VERIFIED"
  )
    fail("Identity review must be completed first", 409);
  if (
    v.kind === "professionalReview" &&
    b.decision === "VERIFIED" &&
    list("profile", user.sandbox).some(
      (x) =>
        x.id !== p.id &&
        x.barCouncil === p.barCouncil &&
        x.enrolmentNumber === p.enrolmentNumber,
    )
  )
    fail("Resolve the duplicate enrolment claim before approval", 409);
  tx(() => {
    insert(
      "verificationDecision",
      user.sandbox,
      {
        ...b,
        reviewId: v.id,
        userId: v.userId,
        reviewerId: user.id,
        checkedAt: now(),
      },
      {
        ownerId: v.userId,
      },
    );
    update(v.id, {
      status: b.decision,
      reason: b.reason,
      source: b.source,
      evidence: b.evidence,
      reviewerId: user.id,
      checkedAt: now(),
    });
    update(p.id, {
      [v.kind === "identity" ? "identityStatus" : "professionalStatus"]:
        b.decision,
      verificationCheckedAt: now(),
    });
    if (b.decision !== "VERIFIED")
      for (const a of list("assignment", user.sandbox).filter(
        (a) => a.advocateId === v.userId && a.status === "ACTIVE",
      )) {
        const m = get(a.matterId);
        if (m.opsIds?.includes(user.id))
          insert(
            "support",
            user.sandbox,
            {
              subject: "Active engagement requires continuity review",
              text: "Professional approval changed; review access, client continuity and reassignment.",
              status: "OPEN",
              assignedOpsIds: m.opsIds,
            },
            {
              matterId: m.id,
              ownerId: m.clientId,
            },
          );
      }
    audit(user, "verification.decided", undefined, {
      reviewId: v.id,
      decision: b.decision,
    });
  });
  res.json({
    review: get(v.id),
    profile: get(p.id),
  });
});
r.get("/ops/settings", (req, res) => {
  role(req.user, ["ops"]);
  res.json({
    settings: settings(req.user.sandbox),
  });
});
r.post("/ops/settings", (req, res) => {
  const user = req.user;
  role(user, ["ops"]);
  const data = z
    .object({
      invitationHours: z.coerce.number().int().min(1).max(168).optional(),
      weights: z
        .object({
          issue: z.number().min(0).max(100),
          coverage: z.number().min(0).max(100),
          language: z.number().min(0).max(100),
          mode: z.number().min(0).max(100),
          capacity: z.number().min(0).max(100),
          budget: z.number().min(0).max(100),
        })
        .optional(),
      coverage: z.array(short).optional(),
      verificationPolicy: string.optional(),
      paymentIdentityServices: z.array(short).max(30).optional(),
      bookingIdentityServices: z.array(short).max(30).optional(),
      reason: short,
    })
    .parse(req.body);
  const old = list("settings", user.sandbox)[0];
  if (old)
    insert("settingsHistory", user.sandbox, {
      previous: old,
      actorId: user.id,
      reason: data.reason,
    });
  const value = old
    ? update(old.id, data)
    : insert("settings", user.sandbox, {
        ...settings(user.sandbox),
        ...data,
      });
  audit(user, "settings.updated", undefined, {
    reason: data.reason,
  });
  res.json({
    settings: value,
  });
});
r.post("/support", (req, res) => {
  const user = req.user;
  const b = z
    .object({
      subject: short,
      text: short.or(string.min(1)),
    })
    .parse(req.body);
  const support = insert(
    "support",
    user.sandbox,
    {
      ...b,
      status: "OPEN",
      assignedOpsIds: list("user", user.sandbox)
        .filter((u) => u.role === "ops")
        .map((u) => u.id),
    },
    {
      ownerId: user.id,
    },
  );
  audit(user, "support.created");
  res.status(201).json({
    support,
  });
});
r.post("/ops/support/:id", (req, res) => {
  const user = req.user;
  role(user, ["ops"]);
  const item = own(user, get(String(req.params.id)));
  if (item.kind !== "support" || !item.assignedOpsIds?.includes(user.id))
    fail("Support request not assigned", 403);
  const b = z
    .object({
      status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
      response: short,
    })
    .parse(req.body);
  update(item.id, {
    ...b,
    reviewerId: user.id,
  });
  audit(user, "support.updated", item.matterId || undefined);
  res.json({
    support: get(item.id),
  });
});
