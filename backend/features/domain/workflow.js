import { z } from "zod";
import { r } from "./router.js";
import { get, list, insert, update, tx, audit } from "../../../database/index.js";
import {
  now,
  fail,
  short,
  string,
  requireKind,
  requireMatter,
  role,
  client,
  professional,
  activeAssignment,
  notify,
} from "./core.js";

r.post("/engagements/:id/accept", (req, res) => {
  const user = req.user,
    e = requireKind(user, String(req.params.id), "engagement"),
    m = requireMatter(user, e.matterId);
  client(user, m);
  const result = tx(() => {
    if (get(e.id)?.status !== "PROPOSED")
      fail("This scope is no longer awaiting acceptance", 409);
    if (activeAssignment(m)?.advocateId !== e.advocateId)
      fail("This advocate assignment is no longer active", 409);
    const engagement = update(e.id, {
      status: "ACCEPTED",
      clientAcceptedAt: now(),
      clientAcceptedVersion: e.scopeVersion,
    });
    const quote = list("quote", m.sandbox, m.id).find(
      (q) => q.engagementId === e.id,
    );
    for (const q of list("quote", m.sandbox, m.id).filter(
      (q) => q.engagementId === e.id,
    ))
      update(q.id, { status: "ACCEPTED", acceptedAt: now() });
    insert(
      "consent",
      m.sandbox,
      {
        purpose: "Professional scope and fee acceptance",
        engagementId: e.id,
        scopeVersion: e.scopeVersion,
        actorId: user.id,
      },
      { matterId: m.id, ownerId: user.id },
    );
    update(m.id, {
      status: "REVIEW",
      nextAction: "Complete the agreed payment or await professional review",
      nextOwner: user.name,
      nextDue: new Date(Date.now() + e.responseDays * 86400000).toISOString(),
    });
    notify(
      m,
      e.advocateId,
      "The client accepted your scope. Full matter access is now available.",
      "engagement.accepted",
    );
    audit(user, "engagement.accepted", m.id, { engagementId: e.id });
    return { engagement, quote: get(quote.id) };
  });
  res.json(result);
});

r.post("/engagements/:id/respond", (req, res) => {
  const user = req.user,
    e = requireKind(user, String(req.params.id), "engagement"),
    m = requireMatter(user, e.matterId);
  client(user, m);
  const b = z
    .object({ action: z.enum(["decline", "clarify"]), reason: short })
    .parse(req.body);
  if (e.status !== "PROPOSED")
    fail("This scope is no longer awaiting a response", 409);
  update(e.id, {
    status: b.action === "decline" ? "DECLINED" : "PROPOSED",
    clientResponse: b.reason,
  });
  audit(user, "engagement.responded", m.id, {
    engagementId: e.id,
    action: b.action,
  });
  res.json({ engagement: get(e.id) });
});

r.post("/engagements/:id/complete", (req, res) => {
  const user = req.user,
    e = requireKind(user, String(req.params.id), "engagement"),
    m = requireMatter(user, e.matterId);
  professional(user, m);
  if (e.advocateId !== user.id || e.status !== "ACCEPTED")
    fail("Only an accepted engagement can be completed", 409);
  update(e.id, { status: "COMPLETED", completedAt: now() });
  update(m.id, {
    status: "ACTIVE",
    nextAction: "Review completed scope and agree any further work",
    nextOwner: get(m.clientId)?.name,
  });
  audit(user, "engagement.completed", m.id);
  res.json({ engagement: get(e.id) });
});

r.post("/matters/:id/assessments", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  professional(user, m);
  const b = z
    .object({
      text: short.or(string.min(5)),
      nextAction: short,
      dueDate: z.string().optional(),
      publish: z.boolean().default(false),
    })
    .parse(req.body);
  const result = tx(() => {
    const assessment = insert(
      "assessment",
      m.sandbox,
      {
        ...b,
        published: b.publish,
        status: b.publish ? "PUBLISHED" : "DRAFT",
        reviewedBy: user.name,
        intakeVersion: m.version,
        assessmentVersion: list("assessment", m.sandbox, m.id).length + 1,
        provenance: "ADVOCATE_REVIEWED",
        synthetic: m.sandbox !== "live",
      },
      { matterId: m.id, ownerId: user.id },
    );
    if (b.publish) {
      update(m.id, {
        reviewStale: false,
        status: "ACTIVE",
        nextAction: b.nextAction,
        nextOwner: get(m.clientId)?.name,
        nextDue: b.dueDate || null,
      });
      notify(
        m,
        m.clientId,
        "Your advocate published a reviewed assessment and next action.",
        "assessment.published",
      );
    }
    audit(
      user,
      b.publish ? "assessment.published" : "assessment.drafted",
      m.id,
      { assessmentId: assessment.id },
    );
    return assessment;
  });
  res.status(201).json({ assessment: result });
});

r.post("/matters/:id/tasks", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  role(user, ["advocate", "ops"]);
  const b = z
    .object({
      title: short,
      ownerId: short,
      dueDate: z.string().optional(),
      dependsOn: z.array(short).max(30).default([]),
      documentRequest: z.boolean().optional(),
    })
    .parse(req.body);
  const members = [m.clientId, activeAssignment(m)?.advocateId, ...m.opsIds];
  if (!members.includes(b.ownerId)) fail("Task owner must be a matter member");
  for (const id of b.dependsOn) {
    const d = get(id);
    if (
      !d ||
      d.kind !== "task" ||
      d.matterId !== m.id ||
      d.sandbox !== m.sandbox
    )
      fail("Dependency must belong to this matter");
  }
  const task = insert(
    "task",
    m.sandbox,
    { ...b, status: "TODO", ownerName: get(b.ownerId)?.name },
    { matterId: m.id, ownerId: b.ownerId },
  );
  audit(user, "task.created", m.id);
  res.status(201).json({ task });
});

r.patch("/tasks/:id", (req, res) => {
  const user = req.user,
    task = requireKind(user, String(req.params.id), "task"),
    m = requireMatter(user, task.matterId);
  if (task.kind !== "task") fail("Task not found", 404);
  if (user.role === "client" && task.ownerId !== user.id)
    fail("Only the assigned owner can update this task", 403);
  const b = z
    .object({
      status: z.enum(["TODO", "IN_PROGRESS", "DONE", "SKIPPED"]),
      reason: string.optional(),
    })
    .parse(req.body);
  if (
    b.status === "DONE" &&
    (task.dependsOn || []).some((id) => get(id)?.status !== "DONE")
  )
    fail("Complete required dependencies first", 409);
  update(task.id, {
    status: b.status,
    reason: b.reason,
    completedAt: b.status === "DONE" ? now() : null,
  });
  audit(user, "task.updated", m.id, { taskId: task.id, status: b.status });
  res.json({ task: get(task.id) });
});

r.post("/matters/:id/updates", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  const b = z.object({ text: short.or(string.min(1)) }).parse(req.body);
  const shared = insert(
    "update",
    m.sandbox,
    { text: b.text, authorName: user.name, authorRole: user.role },
    { matterId: m.id, ownerId: user.id },
  );
  audit(user, "update.created", m.id);
  res.status(201).json({ update: shared });
});

r.post("/matters/:id/notes", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  role(user, ["advocate", "ops"]);
  const b = z.object({ text: short.or(string.min(1)) }).parse(req.body);
  const note = insert(
    "note",
    m.sandbox,
    { text: b.text, visibility: "PRIVATE", authorRole: user.role },
    { matterId: m.id, ownerId: user.id },
  );
  audit(user, "private_note.created", m.id);
  res.status(201).json({ note });
});

r.post("/matters/:id/events", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  const b = z
    .object({
      title: short,
      date: short,
      type: string.default("event"),
      forum: string.default(""),
      reference: string.default(""),
    })
    .parse(req.body);
  const event = insert(
    "event",
    m.sandbox,
    {
      ...b,
      reviewStatus:
        user.role === "advocate" ? "ADVOCATE_REVIEWED" : "UNVERIFIED",
      authorName: user.name,
    },
    { matterId: m.id, ownerId: user.id },
  );
  audit(user, "event.recorded", m.id);
  res.status(201).json({ event });
});

r.post("/matters/:id/workflow", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  professional(user, m);
  const b = z
    .object({
      template: short,
      milestones: z
        .array(
          z.object({
            title: short,
            status: z.enum(["TODO", "IN_PROGRESS", "DONE", "SKIPPED"]),
          }),
        )
        .min(1)
        .max(30),
      reason: short,
    })
    .parse(req.body);
  const past = list("workflow", m.sandbox, m.id).at(-1);
  const completed = past?.milestones?.filter((x) => x.status === "DONE") || [];
  for (const item of completed)
    if (
      !b.milestones.some((n) => n.title === item.title && n.status === "DONE")
    )
      b.milestones.push(item);
  const workflow = insert(
    "workflow",
    m.sandbox,
    { ...b, actorId: user.id, previousId: past?.id || null },
    { matterId: m.id },
  );
  audit(user, "workflow.revised", m.id, { reason: b.reason });
  res.status(201).json({ workflow });
});

r.post("/matters/:id/close", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  const b = z
    .object({ reason: short, outcome: short, unresolved: string.default("") })
    .parse(req.body);
  tx(() => {
    insert(
      "outcome",
      m.sandbox,
      { ...b, originalObjective: m.objective, actorId: user.id },
      { matterId: m.id },
    );
    update(m.id, {
      status: "CLOSED",
      closure: b,
      closedAt: now(),
      nextAction: "Review your record or reopen for further work",
      nextOwner: user.name,
    });
    audit(user, "matter.closed", m.id, { reason: b.reason });
  });
  res.json({ matter: get(m.id) });
});

r.post("/matters/:id/reopen", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  const b = z.object({ reason: short }).parse(req.body);
  if (m.status !== "CLOSED") fail("This matter is already open", 409);
  update(m.id, {
    status: "ACTIVE",
    nextAction: b.reason,
    nextOwner: user.name,
    closedAt: null,
  });
  audit(user, "matter.reopened", m.id, { reason: b.reason });
  res.json({ matter: get(m.id) });
});

r.post("/matters/:id/revoke", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id));
  role(user, ["ops"]);
  const b = z.object({ reason: short }).parse(req.body);
  tx(() => {
    for (const a of list("assignment", m.sandbox, m.id).filter(
      (a) => a.status === "ACTIVE",
    ))
      update(a.id, { status: "REVOKED", revokedAt: now(), reason: b.reason });
    for (const e of list("engagement", m.sandbox, m.id).filter(
      (e) => e.status === "ACCEPTED" || e.status === "PROPOSED",
    ))
      update(e.id, { status: "CANCELLED", reason: b.reason });
    update(m.id, {
      status: "AWAITING_MATCH",
      nextAction:
        "Choose a new advocate; prior fees and refunds remain in the ledger",
      nextOwner: get(m.clientId)?.name,
      matchingCycle: m.matchingCycle + 1,
    });
    audit(user, "access.revoked", m.id, { reason: b.reason });
  });
  res.json({ matter: get(m.id) });
});

r.post("/matters/:id/engagements", (req, res) => {
  const user = req.user,
    m = requireMatter(user, String(req.params.id), false);
  role(user, ["advocate"]);
  if (activeAssignment(m)?.advocateId !== user.id)
    fail("Accept the matter request first", 403);
  const data = z
    .object({
      scope: short,
      exclusions: string.default(""),
      responseDays: z.coerce.number().int().min(1).max(365),
      professionalFee: z.coerce.number().int().nonnegative().max(100000000),
      platformFee: z.coerce.number().int().nonnegative().max(10000000),
      cancellationTerms: short,
      milestones: z
        .array(
          z.object({
            label: short,
            professionalFee: z.number().int().nonnegative(),
            platformFee: z.number().int().nonnegative(),
            dueDate: z.string().optional(),
          }),
        )
        .min(2)
        .max(12)
        .optional(),
      feeItems: z
        .array(
          z.object({
            label: short,
            amount: z.number().int().nonnegative().max(100000000),
            payee: short,
            type: z.enum(["expense", "tax"]),
          }),
        )
        .max(20)
        .optional(),
    })
    .parse(req.body);
  if (
    data.milestones &&
    (data.feeItems?.length ||
      data.milestones.reduce((n, x) => n + x.professionalFee, 0) !==
        data.professionalFee ||
      data.milestones.reduce((n, x) => n + x.platformFee, 0) !==
        data.platformFee)
  )
    fail(
      "Milestone fees must add up to the agreed professional and platform totals; extra fee items need their own fixed scope.",
    );
  const result = tx(() => {
    for (const e of list("engagement", m.sandbox, m.id).filter(
      (e) => e.status === "PROPOSED",
    ))
      update(e.id, { status: "SUPERSEDED" });
    const engagement = insert(
      "engagement",
      m.sandbox,
      {
        ...data,
        advocateId: user.id,
        clientId: m.clientId,
        status: "PROPOSED",
        advocateAcceptedAt: now(),
        scopeVersion: list("engagement", m.sandbox, m.id).length + 1,
      },
      { matterId: m.id, ownerId: user.id },
    );
    const installments = data.milestones || [
      {
        label: "Professional scope",
        professionalFee: data.professionalFee,
        platformFee: data.platformFee,
        dueDate: undefined,
      },
    ];
    const quotes = installments.map((part, index) =>
      insert(
        "quote",
        m.sandbox,
        {
          engagementId: engagement.id,
          status: "PROPOSED",
          currency: "INR",
          amount:
            part.professionalFee +
            part.platformFee +
            (data.feeItems || []).reduce((n, item) => n + item.amount, 0),
          label: part.label,
          dueDate: part.dueDate || null,
          scheduleIndex: index + 1,
          scheduleCount: installments.length,
          items: [
            {
              label: "Professional review",
              amount: part.professionalFee,
              payee: user.name,
              type: "professional",
            },
            {
              label: "Platform coordination",
              amount: part.platformFee,
              payee: "AdvDesk",
              type: "platform",
            },
            ...(data.feeItems || []),
          ],
          environment: m.sandbox === "live" ? "configured" : "simulation",
          synthetic: m.sandbox !== "live",
        },
        { matterId: m.id, ownerId: m.clientId },
      ),
    );
    const quote = quotes[0];
    update(m.id, {
      nextAction: "Review and accept the proposed scope and fees",
      nextOwner: get(m.clientId)?.name,
      status: "ENGAGEMENT_PENDING",
    });
    notify(
      m,
      m.clientId,
      "A scope and quote are ready for your review.",
      "engagement.proposed",
    );
    audit(user, "engagement.proposed", m.id, { engagementId: engagement.id });
    return { engagement, quote, quotes };
  });
  res.status(201).json(result);
});
