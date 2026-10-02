import { z } from "zod";
import { get, list, insert, audit, HttpError } from "../../../database/index.js";

export const now = () => new Date().toISOString();

export function fail(message, status = 400) {
  throw new HttpError(status, message);
}

export const object = z.record(z.string(), z.unknown());

export const string = z.string().trim().max(12000);

export const short = z.string().trim().min(1).max(300);

export const activeAssignment = (m) =>
  list("assignment", m.sandbox, m.id).find((a) => a.status === "ACTIVE");

export const accepted = (m, advocateId) =>
  list("engagement", m.sandbox, m.id).some(
    (e) =>
      ["ACCEPTED", "COMPLETED"].includes(e.status) &&
      e.advocateId === advocateId,
  );

export const own = (user, row) => {
  if (!row || row.sandbox !== user.sandbox) fail("Record not found", 404);
  return row;
};

export function requireKind(user, id, kind) {
  const row = own(user, get(id));
  if (row.kind !== kind) fail("Record not found", 404);
  return row;
}

export const role = (user, roles) => {
  if (!roles.includes(user.role))
    fail("This action is not available for your role", 403);
};

export function requireMatter(user, id, full = true) {
  const m = own(user, get(id));
  if (m.kind !== "matter") fail("Matter not found", 404);
  if (m.clientId === user.id) return m;
  if (m.creatorAdvocateId === user.id && !m.clientId) return m;
  if (user.role === "ops" && m.opsIds?.includes(user.id)) {
    audit(user, "matter.privileged_access", m.id);
    return m;
  }
  if (user.role === "advocate") {
    const assignment = activeAssignment(m);
    if (assignment?.advocateId === user.id && (!full || accepted(m, user.id)))
      return m;
    if (
      !full &&
      list("invitation", m.sandbox, m.id).some(
        (i) =>
          i.advocateId === user.id &&
          i.status === "PENDING" &&
          i.deadline > now(),
      )
    )
      return m;
  }
  return fail("You do not have access to this matter", 403);
}

export function professional(user, m) {
  role(user, ["advocate"]);
  requireMatter(user, m.id);
  if (
    !list("engagement", m.sandbox, m.id).some(
      (e) => e.status === "ACCEPTED" && e.advocateId === user.id,
    )
  )
    fail("Agree an active professional scope before adding new work", 409);
  if (m.status === "CLOSED")
    fail("Reopen this matter before adding professional work", 409);
}

export function client(user, m) {
  if (user.id !== m.clientId || user.role !== "client")
    fail("The client must make this choice", 403);
}

export function notify(m, userId, text, event) {
  const n = insert(
    "notification",
    m.sandbox,
    {
      userId,
      text,
      event,
      status: "UNREAD",
      channel: "IN_APP",
      synthetic: m.sandbox !== "live",
    },
    { matterId: m.id, ownerId: userId },
  );
  const recipient = get(userId);
  if (recipient?.whatsappOptIn)
    insert(
      "job",
      m.sandbox,
      {
        type: "NOTIFICATION",
        notificationId: n.id,
        userId,
        event,
        status: m.sandbox === "live" ? "QUEUED" : "DEMO_OUTBOX",
        attempts: 0,
        nextAttemptAt: now(),
      },
      { matterId: m.id, ownerId: userId },
    );
  return n;
}

export function brief(m) {
  return {
    id: m.id,
    sandbox: m.sandbox,
    title: m.title,
    objective: m.objective,
    parties: m.parties,
    checks: {
      phone: get(m.clientId)?.phoneVerified ? "CONFIRMED" : "NOT_CONFIRMED",
      identity:
        list("profile", m.sandbox).find((p) => p.userId === m.clientId)
          ?.identityStatus || "NOT_REQUESTED",
      legalMerit: "NOT_VERIFIED",
    },
    categories: m.categories,
    location: m.location,
    language: m.language,
    mode: m.mode,
    service: m.service,
    urgency: m.urgency,
    status: m.status,
    nextAction: m.nextAction,
    existingCase: !!m.existingCase,
    documentInventory: list("document", m.sandbox, m.id).map((d) => ({
      type: d.type,
      name: d.name || d.originalName,
    })),
    intakeChecks:
      "Client supplied information; legal merit and dates not professionally verified",
    clientId: m.clientId,
    limited: true,
  };
}
