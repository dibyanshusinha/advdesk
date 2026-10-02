import { list } from "../../../database/index.js";
import {
  now,
  activeAssignment,
  accepted,
  requireMatter,
  brief,
} from "./core.js";

export function visibleMatters(user) {
  return list("matter", user.sandbox).flatMap((m) => {
    try {
      requireMatter(user, m.id, false);
      return [user.role === "advocate" && !accepted(m, user.id) ? brief(m) : m];
    } catch {
      return [];
    }
  });
}

export function operationsQueues(user) {
  const matters = visibleMatters(user);
  const ids = new Set(matters.map((m) => m.id));
  return {
    unassigned: matters.filter(
      (m) => !activeAssignment(m) && m.status !== "CLOSED",
    ),
    classification: matters.filter((m) =>
      (m.categories || []).some((c) =>
        /other|unknown|unclear|unclassified|not sure/i.test(c),
      ),
    ),
    urgent: matters.filter((m) =>
      /urgent|immediate|safety|custody/i.test(m.urgency),
    ),
    overdue: list("task", user.sandbox).filter(
      (t) =>
        ids.has(t.matterId) &&
        t.status !== "DONE" &&
        t.dueDate &&
        t.dueDate < now(),
    ),
    verification: [
      ...list("identity", user.sandbox),
      ...list("professionalReview", user.sandbox),
    ]
      .filter(
        (i) => i.assignedOpsIds?.includes(user.id) && i.status === "PENDING",
      )
      .map(({ evidenceReference, ...v }) => v),
    support: list("support", user.sandbox).filter(
      (s) => s.assignedOpsIds?.includes(user.id) && s.status !== "RESOLVED",
    ),
    financial: ["payment", "refund", "settlement", "dispute", "paymentJob"]
      .flatMap((kind) => list(kind, user.sandbox))
      .filter(
        (p) =>
          ids.has(p.matterId) &&
          ([
            "PENDING",
            "FAILED",
            "REQUESTED",
            "UNKNOWN",
            "OPEN",
            "NEEDS_REVIEW",
          ].includes(p.status) ||
            p.reconciliationError),
      ),
    notifications: list("job", user.sandbox).filter(
      (j) =>
        ids.has(j.matterId) &&
        ["FAILED", "NEEDS_REVIEW", "WAITING_CONFIGURATION"].includes(j.status),
    ),
  };
}
