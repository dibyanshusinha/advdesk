import { z } from "zod";
import { r } from "./router.js";
import { get, list, insert, update, audit } from "../../../database/index.js";
import { now, fail, short, string, role } from "./core.js";
export function profileFor(user) {
  let p = list("profile", user.sandbox).find((p) => p.userId === user.id);
  if (!p)
    p = insert(
      "profile",
      user.sandbox,
      {
        userId: user.id,
        name: user.name,
        profileRole: user.role,
        categories: [],
        languages: ["English"],
        location: "",
        coverage: [],
        modes: ["remote"],
        services: ["Advice and review"],
        capacity: 3,
        paused: true,
        identityStatus: "NOT_REQUESTED",
        professionalStatus: "NOT_REQUESTED",
        synthetic: user.sandbox !== "live",
      },
      {
        ownerId: user.id,
      },
    );
  return p;
}
r.get("/profile", (req, res) => {
  const user = req.user;
  res.json({
    profile: profileFor(user),
    identity: list("identity", user.sandbox)
      .filter((i) => i.userId === user.id)
      .map(({ evidenceReference, ...i }) => i),
    reviews: list("professionalReview", user.sandbox).filter(
      (i) => i.userId === user.id,
    ),
  });
});
r.patch("/profile", (req, res) => {
  const user = req.user;
  const p = profileFor(user);
  const data = z
    .object({
      name: short.optional(),
      categories: z.array(short).max(30).optional(),
      languages: z.array(short).max(20).optional(),
      location: string.optional(),
      coverage: z.array(short).max(100).optional(),
      modes: z
        .array(z.enum(["remote", "in-person"]))
        .min(1)
        .optional(),
      services: z.array(short).min(1).optional(),
      fee: z.coerce.number().int().nonnegative().max(100000000).optional(),
      capacity: z.coerce.number().int().min(1).max(50).optional(),
      paused: z.boolean().optional(),
      barCouncil: string.optional(),
      enrolmentNumber: string.optional(),
      enrolmentYear: z.coerce.number().int().min(1900).max(2100).optional(),
      enrolmentEvidence: string.optional(),
      practiceEvidence: string.optional(),
      notificationOptIn: z.boolean().optional(),
    })
    .parse(req.body);
  const credentialsChanged = [
    "barCouncil",
    "enrolmentNumber",
    "enrolmentYear",
    "enrolmentEvidence",
    "practiceEvidence",
  ].some((k) => k in data && data[k] !== p[k]);
  update(p.id, {
    ...data,
    availabilityUpdatedAt: now(),
    ...(credentialsChanged
      ? {
          professionalStatus: "NEEDS_REVERIFICATION",
        }
      : {}),
  });
  if (data.notificationOptIn !== undefined) {
    update(user.id, {
      whatsappOptIn: data.notificationOptIn,
    });
    insert(
      "consent",
      user.sandbox,
      {
        purpose: "Transactional WhatsApp notifications",
        version: 1,
        enabled: data.notificationOptIn,
      },
      {
        ownerId: user.id,
      },
    );
  }
  audit(user, "profile.updated", undefined, {
    fields: Object.keys(data),
  });
  res.json({
    profile: get(p.id),
  });
});
r.post("/profile/submit", (req, res) => {
  const user = req.user;
  role(user, ["advocate"]);
  const p = profileFor(user);
  if (!p.barCouncil || !p.enrolmentNumber || !p.enrolmentEvidence)
    fail(
      "Provide council, enrolment reference and supporting evidence before submitting",
    );
  const duplicate = list("profile", user.sandbox).some(
    (x) =>
      x.userId !== user.id &&
      x.barCouncil === p.barCouncil &&
      x.enrolmentNumber === p.enrolmentNumber,
  );
  const review = insert(
    "professionalReview",
    user.sandbox,
    {
      userId: user.id,
      name: p.name,
      profileId: p.id,
      status: duplicate ? "NEEDS_CORRECTION" : "PENDING",
      reason: duplicate
        ? "Duplicate enrolment claim requires human review"
        : "Awaiting source-backed professional review",
      assignedOpsIds: list("user", user.sandbox)
        .filter((u) => u.role === "ops")
        .map((u) => u.id),
    },
    {
      ownerId: user.id,
    },
  );
  update(p.id, {
    professionalStatus: review.status,
  });
  audit(user, "professional.submitted");
  res.json({
    profile: get(p.id),
    review,
  });
});
r.post("/identity", (req, res) => {
  const user = req.user;
  const b = z
    .object({
      purpose: short,
      evidenceReference: short,
      consent: z.literal(true),
      authorityReference: string.optional(),
    })
    .parse(req.body);
  const identity = insert(
    "identity",
    user.sandbox,
    {
      ...b,
      userId: user.id,
      name: user.name,
      status: "PENDING",
      assignedOpsIds: list("user", user.sandbox)
        .filter((u) => u.role === "ops")
        .map((u) => u.id),
      retention:
        "Delete evidence reference after the approved retention period; stored separately from matters",
    },
    {
      ownerId: user.id,
    },
  );
  update(profileFor(user).id, {
    identityStatus: "PENDING",
  });
  audit(user, "identity.submitted");
  res.status(201).json({
    identity: {
      ...identity,
      evidenceReference: undefined,
    },
  });
});
