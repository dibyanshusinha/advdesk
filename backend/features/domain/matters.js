import { createHash } from "node:crypto";
import { r } from "./router.js";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import {
  now,
  fail,
  string,
  activeAssignment,
  accepted,
  requireMatter,
  role,
  client,
  brief,
} from "./core.js";
import { intakeSchema } from "./schemas.js";
import { templates } from "./templates.js";
import { expireInvitations } from "./matching.js";
import { operationsQueues, visibleMatters } from "./queries.js";
export function createMatter(user, input) {
  role(user, ["client"]);
  const data = intakeSchema.parse(input);
  const opsIds = list("user", user.sandbox)
    .filter((u) => u.role === "ops" && u.active !== false)
    .map((u) => u.id);
  return tx(() => {
    const hash = createHash("sha256")
      .update(JSON.stringify(data))
      .digest("hex");
    if (data.submissionKey) {
      const previous = list("submission", user.sandbox).find(
        (s) => s.ownerId === user.id && s.key === data.submissionKey,
      );
      if (previous) {
        if (previous.hash !== hash)
          fail(
            "This submission was already saved with different details. Open the saved matter before correcting it.",
            409,
          );
        return get(previous.savedMatterId);
      }
    }
    const m = insert(
      "matter",
      user.sandbox,
      {
        ...data,
        clientId: user.id,
        opsIds,
        status: "RECORDED",
        nextAction: "Choose an advocate to request professional review",
        nextOwner: user.name,
        nextDue: null,
        matchingCycle: 1,
        reviewStale: false,
        synthetic: user.sandbox !== "live",
      },
      {
        ownerId: user.id,
      },
    );
    insert(
      "intakeRevision",
      user.sandbox,
      {
        data,
        actorId: user.id,
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    insert(
      "consent",
      user.sandbox,
      {
        purpose: "Share limited brief with explicitly selected advocate",
        actorId: user.id,
        version: 1,
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    insert(
      "workflow",
      user.sandbox,
      {
        template: "General/custom matters",
        milestones: templates[6].milestones,
        reason: "Initial universal workflow",
        actorId: user.id,
      },
      {
        matterId: m.id,
      },
    );
    if (data.submissionKey)
      insert(
        "submission",
        user.sandbox,
        {
          key: data.submissionKey,
          hash,
          savedMatterId: m.id,
        },
        {
          ownerId: user.id,
          matterId: m.id,
        },
      );
    audit(user, "matter.created", m.id);
    return m;
  });
}
r.post("/matters", (req, res) =>
  res.status(201).json({
    matter: createMatter(req.user, req.body),
  }),
);

r.get("/matters", (req, res) => {
  expireInvitations(req.user.sandbox);
  res.json({
    matters: visibleMatters(req.user),
  });
});
r.get("/dashboard", (req, res) => {
  const user = req.user;
  expireInvitations(user.sandbox);
  const matters = visibleMatters(user);
  const ids = new Set(matters.map((m) => m.id));
  const invitations = list("invitation", user.sandbox)
    .filter((i) =>
      user.role === "advocate" ? i.advocateId === user.id : ids.has(i.matterId),
    )
    .map((i) => ({
      ...i,
      reason: undefined,
      brief: i.brief,
    }));
  const notifications = list("notification", user.sandbox).filter(
    (n) => n.userId === user.id,
  );
  const queues = user.role === "ops" ? operationsQueues(user) : undefined;
  res.json({
    matters,
    invitations,
    notifications,
    advocates: list("profile", user.sandbox)
      .filter((p) => p.profileRole === "advocate")
      .map((p) => ({
        id: p.userId,
        name: p.name,
      })),
    metrics: {
      matters: matters.length,
      active: matters.filter((m) => m.status !== "CLOSED").length,
      needsAttention: matters.filter((m) =>
        ["AWAITING_AVAILABILITY", "AWAITING_CLIENT"].includes(m.status),
      ).length,
      overdue: list("task", user.sandbox).filter(
        (t) =>
          ids.has(t.matterId) &&
          t.status !== "DONE" &&
          t.dueDate &&
          t.dueDate < now(),
      ).length,
    },
    queues,
  });
});
r.get("/matters/:id", (req, res) => {
  const user = req.user;
  expireInvitations(user.sandbox);
  const m = requireMatter(user, String(req.params.id), false);
  const limited = user.role === "advocate" && !accepted(m, user.id);
  const data = {
    matter: limited ? brief(m) : m,
    limited,
    members: [m.clientId, activeAssignment(m)?.advocateId, ...(m.opsIds || [])]
      .filter(Boolean)
      .map((id) => ({
        id,
        name: get(id)?.name,
        role: get(id)?.role,
      })),
  };
  for (const [key, kind] of Object.entries({
    documents: "document",
    tasks: "task",
    updates: "update",
    events: "event",
    assessments: "assessment",
    engagements: "engagement",
    invitations: "invitation",
    assignments: "assignment",
    quotes: "quote",
    payments: "payment",
    refunds: "refund",
    settlements: "settlement",
    workflow: "workflow",
    bookings: "booking",
  })) {
    data[key] =
      limited &&
      !["engagements", "invitations", "assignments", "quotes"].includes(key)
        ? []
        : list(kind, user.sandbox, m.id)
            .filter(
              (x) =>
                key !== "invitations" ||
                user.role !== "advocate" ||
                x.advocateId === user.id,
            )
            .filter(
              (x) =>
                key !== "assessments" || x.published || x.ownerId === user.id,
            )
            .map((x) =>
              key === "documents"
                ? {
                    ...x,
                    storageKey: undefined,
                  }
                : key === "invitations" && user.role !== "ops"
                  ? {
                      ...x,
                      reason: undefined,
                    }
                  : x,
            );
  }
  data.notes = limited
    ? []
    : list("note", user.sandbox, m.id).filter((n) => n.ownerId === user.id);
  if (user.role === "ops") data.audit = list("audit", user.sandbox, m.id);
  res.json(data);
});
r.patch("/matters/:id", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  if (user.role === "client") client(user, m);
  else role(user, ["ops", "advocate"]);
  const patch = intakeSchema
    .partial()
    .omit({
      consent: true,
    })
    .extend({
      correctionReason: string.optional(),
    })
    .parse(req.body);
  if (user.role !== "client" && !patch.correctionReason?.trim())
    fail("Record a reason for this correction");
  tx(() => {
    insert(
      "intakeRevision",
      m.sandbox,
      {
        data: patch,
        previousVersion: m.version,
        actorId: user.id,
      },
      {
        matterId: m.id,
        ownerId: user.id,
      },
    );
    update(m.id, {
      ...patch,
      reviewStale: list("assessment", m.sandbox, m.id).some((a) => a.published),
    });
    audit(user, "intake.corrected", m.id, {
      fields: Object.keys(patch),
      reason: patch.correctionReason || "Client corrected their account",
    });
  });
  res.json({
    matter: get(m.id),
  });
});
