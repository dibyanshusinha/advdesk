import { Router } from "express";
import { z } from "zod";
import { get, list, update, insert, tx, audit, HttpError } from "../../../database/index.js";
import { requireMatter } from "../domain/index.js";
export const operationsRouter = Router();
operationsRouter.get("/ops/unassigned", (req, res) => {
    if (req.user.role !== "ops" || !req.user.canClaimMatters)
        throw new HttpError(403, "Administrative queue claiming is not enabled for this account.");
    const matters = list("matter", req.user.sandbox)
        .filter((m) => !m.opsIds?.length)
        .map((m) => ({
        id: m.id,
        categories: m.categories,
        createdAt: m.createdAt,
        status: m.status,
    }));
    const reviews = [
        ...list("identity", req.user.sandbox),
        ...list("professionalReview", req.user.sandbox),
        ...list("support", req.user.sandbox),
    ]
        .filter((r) => !r.assignedOpsIds?.length)
        .map((r) => ({
        id: r.id,
        kind: r.kind,
        status: r.status,
        createdAt: r.createdAt,
    }));
    res.json({ matters, reviews });
});
operationsRouter.post("/ops/claim/:id", (req, res) => {
    if (req.user.role !== "ops" || !req.user.canClaimMatters)
        throw new HttpError(403, "Administrative queue claiming is not enabled for this account.");
    const { reason } = z
        .object({ reason: z.string().trim().min(10).max(500) })
        .parse(req.body);
    const row = get(req.params.id);
    if (!row ||
        row.sandbox !== req.user.sandbox ||
        !["matter", "identity", "professionalReview", "support"].includes(row.kind))
        throw new HttpError(404, "Queue record not found.");
    tx(() => {
        const key = row.kind === "matter" ? "opsIds" : "assignedOpsIds";
        update(row.id, { [key]: [...new Set([...(row[key] || []), req.user.id])] });
        audit(req.user, "operations.privileged_claim", row.kind === "matter" ? row.id : undefined, { recordId: row.id, reason });
    });
    res.json({ ok: true });
});
operationsRouter.post("/matters/:id/coordination", (req, res) => {
    if (req.user.role !== "ops")
        throw new HttpError(403, "Operations account required.");
    const m = requireMatter(req.user, req.params.id);
    const body = z
        .object({
        minutes: z.number().int().min(1).max(1440),
        activity: z.string().trim().min(3).max(500),
    })
        .parse(req.body);
    const record = insert("coordination", req.user.sandbox, body, {
        matterId: m.id,
        ownerId: req.user.id,
    });
    audit(req.user, "coordination.recorded", m.id, { minutes: body.minutes });
    res.json({ record });
});
operationsRouter.get("/ops/metrics", (req, res) => {
    if (req.user.role !== "ops")
        throw new HttpError(403, "Operations account required.");
    const matters = list("matter", req.user.sandbox).filter((m) => m.opsIds?.includes(req.user.id));
    const ids = new Set(matters.map((m) => m.id));
    const assignments = list("assignment", req.user.sandbox).filter((a) => ids.has(a.matterId));
    const accepts = list("invitation", req.user.sandbox).filter((i) => ids.has(i.matterId) && i.status === "ACCEPTED" && i.respondedAt);
    const acceptedHours = accepts
        .map((i) => (Date.parse(i.respondedAt) - Date.parse(i.createdAt)) / 3600000)
        .filter((h) => h >= 0);
    const actionHours = matters.flatMap((m) => {
        const first = list("assessment", m.sandbox, m.id)
            .filter((a) => a.published)
            .at(0);
        return first
            ? [(Date.parse(first.createdAt) - Date.parse(m.createdAt)) / 3600000]
            : [];
    });
    const avg = (values) => values.length
        ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 100) /
            100
        : null;
    const profiles = list("profile", req.user.sandbox).filter((p) => p.profileRole === "advocate");
    res.json({
        scope: "Assigned matters only; supply counts reflect this data partition",
        synthetic: req.user.sandbox !== "live",
        matterCount: matters.length,
        acceptedRequests: accepts.length,
        timeToAcceptanceHours: avg(acceptedHours),
        timeToFirstProfessionalActionHours: avg(actionHours),
        approvedAdvocates: profiles.filter((p) => p.professionalStatus === "VERIFIED" && p.identityStatus === "VERIFIED").length,
        activeAssignments: assignments.filter((a) => a.status === "ACTIVE").length,
        overdueTasks: list("task", req.user.sandbox).filter((t) => ids.has(t.matterId) &&
            t.status !== "DONE" &&
            t.dueDate &&
            Date.parse(t.dueDate) < Date.now()).length,
        closedMatters: matters.filter((m) => m.status === "CLOSED").length,
        verifiedCollections: list("payment", req.user.sandbox).filter((p) => ids.has(p.matterId) &&
            ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(p.status)).length,
    });
});
