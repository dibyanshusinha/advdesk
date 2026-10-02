import { Router } from "express";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { get, list, insert, update, tx, audit, HttpError, } from "../../../database/index.js";
import { requireMatter, requireServiceIdentity } from "../domain/index.js";
import { createPhonePeCheckout, getPhonePeOrder, createPhonePeRefund, getPhonePeRefund, verifyPhonePeCallback, phonePeHealth, ProviderError, validatePaise, } from "../../providers/phonepe.js";
export const paymentRouter = Router();
const now = () => new Date().toISOString();
const sha = (value) => createHash("sha256").update(value).digest("hex");
const capturedStates = ["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"];
const pendingRefundStates = ["REQUESTED", "SUBMITTING", "PENDING", "UNKNOWN"];
function fail(message, status = 400) {
    throw new HttpError(status, message);
}
function authorized(user, id, kind) {
    const row = get(id);
    if (!row ||
        row.kind !== kind ||
        row.sandbox !== user.sandbox ||
        !row.matterId)
        fail("Financial record not found", 404);
    requireMatter(user, row.matterId);
    return row;
}
function onlyOps(user) {
    if (user.role !== "ops")
        fail("Operations review is required", 403);
}
function simulation(row) {
    if (row.sandbox === "live" ||
        row.environment !== "simulation" ||
        process.env.NODE_ENV === "production")
        fail("Simulation is restricted to isolated demonstration records", 403);
}
function assertProviderRecord(row) {
    if (row.sandbox !== "live" || !["sandbox", "live"].includes(row.environment))
        throw new ProviderError("PROVIDER_RECORD_SCOPE_MISMATCH");
}
function providerEnv(row) {
    assertProviderRecord(row);
    return row.environment;
}
function providerReference(prefix, environment) {
    return `ADVDESK_${environment === "simulation" ? "DEMO" : environment === "live" ? "LIVE" : "UAT"}_${prefix}_${randomUUID().replaceAll("-", "")}`;
}
function schedule(row, type, afterMs = 0) {
    const id = `finance_job_${type}_${row.id}`;
    const previous = get(id);
    if (previous) {
        if (previous.status !== "RUNNING")
            update(id, {
                status: "QUEUED",
                runAt: new Date(Date.now() + afterMs).toISOString(),
            });
        return previous;
    }
    return insert("paymentJob", row.sandbox, {
        type,
        recordId: row.id,
        status: "QUEUED",
        attempts: 0,
        runAt: new Date(Date.now() + afterMs).toISOString(),
    }, { id, matterId: row.matterId });
}
function validateQuote(quote) {
    if (quote.status !== "ACCEPTED" || quote.currency !== "INR")
        fail("Accept the current scope and INR quote before checkout", 409);
    try {
        validatePaise(quote.amount);
    }
    catch {
        fail("The quote requires a valid integer amount in paise");
    }
    if (!Array.isArray(quote.items) ||
        !quote.items.length ||
        quote.items.some((i) => !Number.isSafeInteger(i.amount) ||
            i.amount < 0 ||
            typeof i.label !== "string" ||
            typeof i.payee !== "string") ||
        quote.items.reduce((sum, item) => sum + item.amount, 0) !==
            quote.amount)
        fail("Fee items must exactly match the accepted quote");
    const engagement = get(quote.engagementId);
    if (!engagement ||
        engagement.sandbox !== quote.sandbox ||
        engagement.matterId !== quote.matterId ||
        engagement.status !== "ACCEPTED")
        fail("An accepted professional engagement is required", 409);
    const assignment = list("assignment", quote.sandbox, quote.matterId).find((a) => a.status === "ACTIVE");
    if (!assignment ||
        assignment.advocateId !== engagement.advocateId ||
        assignment.conflictClear !== true)
        fail("An active, conflict-cleared advocate assignment is required", 409);
    return engagement;
}
export function createPayment(user, quoteId) {
    return tx(() => {
        const quote = authorized(user, quoteId, "quote");
        const matter = requireMatter(user, quote.matterId);
        if (user.role !== "client" || matter.clientId !== user.id)
            fail("Only the matter client can open checkout", 403);
        const engagement = validateQuote(quote);
        requireServiceIdentity(matter, "PAYMENT");
        const existing = list("payment", quote.sandbox, quote.matterId)
            .filter((p) => p.quoteId === quote.id)
            .find((p) => p.status !== "FAILED" && p.status !== "CANCELLED");
        if (existing)
            return { payment: existing, created: false };
        const environment = quote.sandbox !== "live" ? "simulation" : phonePeHealth().environment;
        if (environment !== "simulation" && !phonePeHealth().ready)
            fail("PhonePe is awaiting AdvDesk merchant configuration or activation. No payment has been started.", 503);
        const model = environment === "simulation"
            ? "simulation"
            : process.env.ADVDESK_COLLECTION_MODEL;
        if (environment !== "simulation") {
            if (!["platform_only", "approved_merchant_collection"].includes(model || "") ||
                process.env.ADVDESK_COLLECTION_MODEL_APPROVED !== "true")
                fail("The merchant collection model must be configured and approved before checkout", 503);
            if (model === "platform_only" &&
                quote.items.some((item) => item.amount > 0 && item.type !== "platform"))
                fail("This merchant collects platform fees only. Professional fees require a separate approved collection arrangement.", 409);
        }
        if (environment === "simulation" && process.env.NODE_ENV === "production")
            fail("Simulation is unavailable in production", 403);
        const quoteSnapshot = {
            quoteId: quote.id,
            version: quote.version,
            amount: quote.amount,
            currency: quote.currency,
            items: structuredClone(quote.items),
            engagementId: quote.engagementId,
            cancellationTerms: engagement.cancellationTerms || "",
            scope: engagement.scope,
        };
        const payment = insert("payment", user.sandbox, {
            quoteId: quote.id,
            engagementId: engagement.id,
            amount: quote.amount,
            currency: "INR",
            quoteSnapshot,
            quoteHash: sha(JSON.stringify(quoteSnapshot)),
            status: "PENDING",
            environment,
            collectionModel: model,
            providerOrderId: providerReference("P", environment),
            checkoutState: "CREATED",
            refundedAmount: 0,
        }, { matterId: quote.matterId, ownerId: user.id });
        insert("invoice", user.sandbox, {
            paymentId: payment.id,
            quoteId: quote.id,
            amount: quote.amount,
            currency: "INR",
            items: quoteSnapshot.items,
            status: "UNPAID",
            environment,
            number: `ADV-${payment.providerOrderId}`,
            disclaimer: environment === "simulation"
                ? "Fictional demo invoice; no money moves"
                : "Fee record; tax treatment requires merchant configuration",
        }, { matterId: quote.matterId, ownerId: user.id });
        audit(user, "payment.created", quote.matterId, {
            paymentId: payment.id,
            amount: payment.amount,
            environment,
        });
        return { payment, created: true };
    });
}
function ensureSettlements(payment) {
    const items = payment.quoteSnapshot?.items || get(payment.quoteId)?.items || [];
    items.forEach((item, index) => {
        const id = `allocation_${payment.id}_${index}`;
        if (!get(id))
            insert("settlement", payment.sandbox, {
                paymentId: payment.id,
                payee: item.payee,
                label: item.label,
                type: item.type || "professional",
                amount: item.amount,
                originalAmount: item.amount,
                refundedAmount: 0,
                currency: payment.currency,
                status: "PENDING",
                environment: payment.environment,
                note: "Captured collection. Payee transfer is not yet confirmed.",
            }, { id, matterId: payment.matterId });
    });
}
/** Only verified provider status or a sandbox simulation may call this function. */
export function applyPaymentStatus(paymentId, result, environment, source) {
    return tx(() => {
        const payment = get(paymentId);
        if (!payment ||
            payment.kind !== "payment" ||
            payment.environment !== environment)
            fail("Payment environment mismatch", 409);
        if (environment === "simulation")
            simulation(payment);
        else
            assertProviderRecord(payment);
        if (result.amount !== payment.amount ||
            (result.currency && result.currency !== "INR") ||
            (result.merchantOrderId &&
                result.merchantOrderId !== payment.providerOrderId) ||
            (payment.providerTransactionOrderId &&
                result.orderId !== payment.providerTransactionOrderId))
            fail("Provider amount, currency, or order does not match the frozen quote", 409);
        if (!["PENDING", "FAILED", "COMPLETED"].includes(result.state))
            fail("Unsupported provider payment state", 409);
        if (capturedStates.includes(payment.status))
            return payment; // terminal capture cannot be undone by delayed failure/pending
        if (result.state === "PENDING" && payment.status === "FAILED")
            return payment;
        const status = result.state === "COMPLETED" ? "CAPTURED" : result.state;
        const details = Array.isArray(result.paymentDetails)
            ? result.paymentDetails
            : [];
        const references = details
            .filter((d) => typeof d.transactionId === "string")
            .map((d) => ({
            transactionId: d.transactionId,
            state: d.state,
            amount: d.amount,
        }));
        const changed = update(payment.id, {
            status,
            ...(typeof result.orderId === "string"
                ? { providerTransactionOrderId: result.orderId }
                : {}),
            verifiedAt: now(),
            verifiedBy: source,
            providerAttempts: references,
            reconciliationError: null,
            ...(status === "CAPTURED" ? { capturedAt: now() } : {}),
        });
        if (status === "CAPTURED") {
            ensureSettlements(changed);
            for (const invoice of list("invoice", payment.sandbox, payment.matterId).filter((i) => i.paymentId === payment.id))
                update(invoice.id, {
                    status: "PAID",
                    paidAt: now(),
                    verifiedBy: source,
                });
            // A late capture of a failed attempt after a retry is real money too; raise an exception, never silently fulfil twice.
            const otherCapture = list("payment", payment.sandbox, payment.matterId).find((p) => p.id !== payment.id &&
                p.quoteId === payment.quoteId &&
                capturedStates.includes(p.status));
            if (otherCapture)
                update(payment.id, { exception: "MULTIPLE_CAPTURE_REVIEW_REQUIRED" });
        }
        audit({ id: source, sandbox: payment.sandbox }, "payment.reconciled", payment.matterId, { paymentId: payment.id, status });
        return get(payment.id);
    });
}
export function requestRefund(user, paymentId, amount, reason, idempotencyKey) {
    return tx(() => {
        const payment = authorized(user, paymentId, "payment");
        const matter = requireMatter(user, payment.matterId);
        if (user.role !== "ops" &&
            !(user.role === "client" && matter.clientId === user.id))
            fail("Only the client or authorized operations can request a refund", 403);
        try {
            validatePaise(amount);
        }
        catch {
            fail("Refund amount must be integer paise, at least ₹1");
        }
        const existing = list("refund", payment.sandbox, payment.matterId).find((r) => r.paymentId === payment.id && r.idempotencyKey === idempotencyKey);
        if (existing) {
            if (existing.amount !== amount || existing.reason !== reason)
                fail("This refund request key was already used with different details", 409);
            return existing;
        }
        if (!capturedStates.includes(payment.status))
            fail("A verified captured payment is required", 409);
        const reserved = list("refund", payment.sandbox, payment.matterId)
            .filter((r) => r.paymentId === payment.id &&
            [...pendingRefundStates, "COMPLETED"].includes(r.status))
            .reduce((sum, r) => sum + r.amount, 0);
        if (amount + reserved > payment.amount)
            fail("Refund exceeds the remaining captured balance after pending refunds", 409);
        const refund = insert("refund", payment.sandbox, {
            paymentId: payment.id,
            amount,
            currency: "INR",
            reason,
            idempotencyKey,
            providerRefundId: providerReference("R", payment.environment),
            originalMerchantOrderId: payment.providerOrderId,
            environment: payment.environment,
            status: "REQUESTED",
        }, { matterId: payment.matterId, ownerId: user.id });
        audit(user, "refund.requested", payment.matterId, {
            refundId: refund.id,
            amount,
        });
        return refund;
    });
}
export function applyRefundStatus(refundId, result, environment, source) {
    return tx(() => {
        const refund = get(refundId);
        if (!refund ||
            refund.kind !== "refund" ||
            refund.environment !== environment)
            fail("Refund environment mismatch", 409);
        if (environment === "simulation")
            simulation(refund);
        else
            assertProviderRecord(refund);
        if (!["SUBMITTING", "UNKNOWN", "PENDING", "FAILED", "COMPLETED"].includes(refund.status))
            fail("Refund has not been approved", 409);
        if (result.amount !== refund.amount ||
            (result.currency && result.currency !== "INR") ||
            (result.originalMerchantOrderId &&
                result.originalMerchantOrderId !== refund.originalMerchantOrderId) ||
            (refund.providerTransactionRefundId &&
                result.refundId !== refund.providerTransactionRefundId))
            fail("Provider refund details do not match", 409);
        if (!["COMPLETED", "PENDING", "FAILED"].includes(result.state))
            fail("Unsupported refund state", 409);
        if (refund.status === "COMPLETED" ||
            (refund.status === "FAILED" && result.state === "PENDING"))
            return refund;
        update(refund.id, {
            status: result.state,
            verifiedAt: now(),
            verifiedBy: source,
            reconciliationError: null,
            ...(result.refundId
                ? { providerTransactionRefundId: result.refundId }
                : {}),
        });
        const payment = get(refund.paymentId);
        const total = list("refund", payment.sandbox, payment.matterId)
            .filter((r) => r.paymentId === payment.id && r.status === "COMPLETED")
            .reduce((sum, r) => sum + r.amount, 0);
        if (total > payment.amount)
            fail("Refund reconciliation exceeds captured amount", 409);
        if (total > 0) {
            update(payment.id, {
                refundedAmount: total,
                status: total === payment.amount ? "REFUNDED" : "PARTIALLY_REFUNDED",
            });
            ensureSettlements(payment);
            const allocations = list("settlement", payment.sandbox, payment.matterId).filter((s) => s.paymentId === payment.id);
            const originalTotal = allocations.reduce((sum, s) => sum + (s.originalAmount ?? s.amount), 0);
            let remaining = total;
            allocations.forEach((s, index) => {
                const original = s.originalAmount ?? s.amount;
                const refunded = index === allocations.length - 1
                    ? remaining
                    : Math.floor((total * original) / Math.max(1, originalTotal));
                remaining -= refunded;
                update(s.id, {
                    originalAmount: original,
                    refundedAmount: refunded,
                    amount: original - refunded,
                    ...(s.status === "PAID" && refunded > (s.refundedAmount || 0)
                        ? { status: "RECOVERY_REQUIRED" }
                        : {}),
                });
            });
            for (const invoice of list("invoice", payment.sandbox, payment.matterId).filter((i) => i.paymentId === payment.id))
                update(invoice.id, {
                    refundedAmount: total,
                    status: total === payment.amount ? "REFUNDED" : "PARTIALLY_REFUNDED",
                });
        }
        audit({ id: source, sandbox: refund.sandbox }, "refund.reconciled", refund.matterId, { refundId: refund.id, status: result.state, amount: refund.amount });
        return get(refund.id);
    });
}
async function reconcilePayment(payment) {
    if (payment.environment === "simulation") {
        simulation(payment);
        return payment;
    }
    const result = await getPhonePeOrder(providerEnv(payment), payment.providerOrderId);
    return applyPaymentStatus(payment.id, result, payment.environment, "phonepe-status");
}
async function reconcileRefund(refund) {
    if (refund.environment === "simulation") {
        simulation(refund);
        return refund;
    }
    const result = await getPhonePeRefund(providerEnv(refund), refund.providerRefundId);
    return applyRefundStatus(refund.id, result, refund.environment, "phonepe-refund-status");
}
export const phonePeWebhook = (req, res) => {
    const health = phonePeHealth();
    if (health.missing.length || !verifyPhonePeCallback(req.get("Authorization")))
        fail("PhonePe callback authentication failed", 401);
    const raw = Buffer.isBuffer(req.body)
        ? req.body.toString("utf8")
        : JSON.stringify(req.body);
    let body;
    try {
        body = JSON.parse(raw);
    }
    catch {
        fail("Invalid JSON callback");
    }
    if (![
        "checkout.order.completed",
        "checkout.order.failed",
        "pg.refund.completed",
        "pg.refund.failed",
    ].includes(body.event))
        fail("Unsupported callback event");
    const payload = body.payload;
    if (!payload ||
        typeof payload !== "object" ||
        !["COMPLETED", "FAILED"].includes(payload.state) ||
        !Number.isSafeInteger(payload.amount))
        fail("Malformed V2 callback");
    const kind = body.event.startsWith("pg.refund") ? "refund" : "payment";
    const reference = kind === "payment" ? payload.merchantOrderId : payload.merchantRefundId;
    if (typeof reference !== "string" || !reference.startsWith("ADVDESK_"))
        fail("Unknown AdvDesk provider reference", 404);
    const row = list(kind, "live").find((row) => row[kind === "payment" ? "providerOrderId" : "providerRefundId"] ===
        reference);
    if (!row || row.environment !== health.environment)
        fail("Provider record not found in this environment", 404);
    if (payload.amount !== row.amount ||
        (payload.currency && payload.currency !== row.currency))
        fail("Callback amount or currency mismatch", 409);
    const id = `phonepe_event_${sha(raw)}`;
    tx(() => {
        if (get(id))
            return;
        // Store only the event fields needed for reconciliation; card/UPI/bank data is discarded.
        insert("webhook", "live", {
            event: body.event,
            state: payload.state,
            recordId: row.id,
            reference,
            amount: payload.amount,
            environment: row.environment,
            status: "QUEUED",
        }, { id, matterId: row.matterId });
        schedule(row, kind);
    });
    res.status(202).json({ accepted: true });
};
/** Durable leased jobs: restart-safe, bounded, and no provider traffic while disabled. */
export async function runPaymentJobs() {
    if (!phonePeHealth().networkEnabled || phonePeHealth().missing.length)
        return;
    for (const kind of ["payment", "refund"])
        for (const row of list(kind, "live")) {
            if (row.environment !== phonePeHealth().environment)
                continue;
            if ((kind === "payment" && ["PENDING", "UNKNOWN"].includes(row.status)) ||
                (kind === "refund" &&
                    ["SUBMITTING", "PENDING", "UNKNOWN"].includes(row.status))) {
                if (!get(`finance_job_${kind}_${row.id}`))
                    schedule(row, kind);
            }
        }
    const jobs = list("paymentJob", "live")
        .filter((j) => (j.status === "QUEUED" && j.runAt <= now()) ||
        (j.status === "RUNNING" && j.leaseUntil < now()))
        .slice(0, 4);
    for (const candidate of jobs) {
        const job = tx(() => {
            const fresh = get(candidate.id);
            if (!((fresh.status === "QUEUED" && fresh.runAt <= now()) ||
                (fresh.status === "RUNNING" && fresh.leaseUntil < now())))
                return null;
            return update(fresh.id, {
                status: "RUNNING",
                leaseUntil: new Date(Date.now() + 60_000).toISOString(),
                attempts: (fresh.attempts || 0) + 1,
            });
        });
        if (!job)
            continue;
        try {
            const row = get(job.recordId);
            if (!row || !get(row.matterId)) {
                update(job.id, { status: "CANCELLED" });
                continue;
            }
            // Financial reconciliation remains necessary after advocate revocation, but no professional access is granted.
            const result = job.type === "payment"
                ? await reconcilePayment(row)
                : await reconcileRefund(row);
            const pending = ["PENDING", "UNKNOWN", "SUBMITTING"].includes(result.status);
            update(job.id, {
                status: pending ? "QUEUED" : "COMPLETED",
                runAt: new Date(Date.now() + 60_000).toISOString(),
                error: null,
            });
            if (!pending)
                for (const event of list("webhook", "live").filter((e) => e.recordId === row.id && e.status === "QUEUED"))
                    update(event.id, { status: "PROCESSED" });
        }
        catch (error) {
            const code = error instanceof ProviderError
                ? error.code
                : "RECONCILIATION_REVIEW_REQUIRED";
            update(job.id, {
                status: job.attempts >= 20 ? "NEEDS_REVIEW" : "QUEUED",
                runAt: new Date(Date.now() +
                    Math.min(3600_000, 30_000 * 2 ** Math.min(job.attempts, 7))).toISOString(),
                error: code,
            });
            if (get(job.recordId))
                update(job.recordId, { reconciliationError: code });
        }
    }
}
paymentRouter.get("/matters/:id/finance", (req, res) => {
    const matter = requireMatter(req.user, String(req.params.id));
    if (req.user.role === "ops")
        audit(req.user, "finance.viewed", matter.id);
    res.json(Object.fromEntries([
        "quote",
        "payment",
        "refund",
        "settlement",
        "invoice",
        "dispute",
        "paymentReport",
    ].map((kind) => [
        kind === "paymentReport" ? "reports" : `${kind}s`,
        list(kind, matter.sandbox, matter.id),
    ])));
});
paymentRouter.post("/quotes/:id/checkout", async (req, res) => {
    z.object({})
        .strict()
        .parse(req.body || {});
    const { payment, created } = createPayment(req.user, String(req.params.id));
    if (created && payment.environment !== "simulation") {
        update(payment.id, { checkoutState: "SUBMITTING" });
        try {
            const publicUrl = process.env.PUBLIC_URL || "http://localhost:5173";
            const result = await createPhonePeCheckout(providerEnv(payment), payment.providerOrderId, payment.amount, `${publicUrl.replace(/\/$/, "")}/matters/${payment.matterId}?payment=${payment.id}`);
            update(payment.id, { ...result, checkoutState: "READY" });
        }
        catch (error) {
            update(payment.id, {
                checkoutState: "UNKNOWN",
                reconciliationError: error instanceof ProviderError
                    ? error.code
                    : "CHECKOUT_STATUS_UNKNOWN",
            });
        }
        schedule(get(payment.id), "payment", 15_000);
    }
    const current = get(payment.id);
    res.json({
        payment: current,
        checkoutUrl: current.checkoutUrl,
        environment: current.environment,
        message: current.checkoutState === "UNKNOWN"
            ? "The checkout response is uncertain. Reconcile this existing order before retrying."
            : undefined,
    });
});
paymentRouter.post("/payments/:id/simulate", (req, res) => {
    const payment = authorized(req.user, String(req.params.id), "payment");
    simulation(payment);
    if (!["client", "ops"].includes(req.user.role))
        fail("Client or operations role required", 403);
    const body = z
        .object({ outcome: z.enum(["captured", "failed", "pending"]) })
        .strict()
        .parse(req.body);
    res.json({
        payment: applyPaymentStatus(payment.id, {
            amount: payment.amount,
            state: { captured: "COMPLETED", failed: "FAILED", pending: "PENDING" }[body.outcome],
        }, "simulation", `demo:${req.user.id}`),
    });
});
paymentRouter.post("/payments/:id/reconcile", async (req, res) => {
    const payment = authorized(req.user, String(req.params.id), "payment");
    const reconciled = await reconcilePayment(payment);
    res.json({
        payment: reconciled,
        refunds: await Promise.all(list("refund", payment.sandbox, payment.matterId)
            .filter((r) => r.paymentId === payment.id &&
            ["PENDING", "UNKNOWN", "SUBMITTING"].includes(r.status))
            .map(reconcileRefund)),
    });
});
paymentRouter.post("/payments/:id/refunds", (req, res) => {
    const body = z
        .object({
        amount: z.number().int(),
        reason: z.string().trim().min(3).max(1000),
        idempotencyKey: z.string().min(8).max(150).optional(),
    })
        .strict()
        .parse(req.body);
    const idempotencyKey = req.get("Idempotency-Key") ||
        body.idempotencyKey ||
        sha(`${String(req.params.id)}:${body.amount}:${body.reason}`);
    res.json({
        refund: requestRefund(req.user, String(req.params.id), body.amount, body.reason, idempotencyKey),
    });
});
paymentRouter.post("/refunds/:id/approve", async (req, res) => {
    onlyOps(req.user);
    const original = authorized(req.user, String(req.params.id), "refund");
    if (original.environment !== "simulation" &&
        (phonePeHealth().missing.length ||
            !phonePeHealth().networkEnabled ||
            phonePeHealth().environment !== original.environment))
        fail("PhonePe refund processing is not configured for this environment", 503);
    if (original.environment !== "simulation" &&
        original.environment === "live" &&
        !phonePeHealth().liveRefunds)
        fail("Live refunds await explicit merchant activation", 503);
    const claimed = tx(() => {
        const refund = get(original.id);
        if (refund.status !== "REQUESTED")
            return null;
        update(refund.id, {
            status: "SUBMITTING",
            approvedBy: req.user.id,
            approvedAt: now(),
        });
        audit(req.user, "refund.approved", refund.matterId, {
            refundId: refund.id,
            amount: refund.amount,
        });
        return get(refund.id);
    });
    if (!claimed) {
        res.json({
            refund: get(original.id),
            message: "This request was already reviewed; use reconciliation for pending results.",
        });
        return;
    }
    if (claimed.environment === "simulation") {
        simulation(claimed);
        update(claimed.id, { status: "PENDING" });
    }
    else {
        try {
            const result = await createPhonePeRefund(providerEnv(claimed), claimed.providerRefundId, claimed.originalMerchantOrderId, claimed.amount);
            if (result.amount !== claimed.amount ||
                typeof result.refundId !== "string")
                throw new ProviderError("PHONEPE_INVALID_REFUND_RESPONSE", true);
            tx(() => {
                if (!["COMPLETED", "FAILED"].includes(get(claimed.id).status))
                    update(claimed.id, {
                        status: "PENDING",
                        providerTransactionRefundId: result.refundId,
                    });
            });
        }
        catch (error) {
            tx(() => {
                if (!["COMPLETED", "FAILED"].includes(get(claimed.id).status))
                    update(claimed.id, {
                        status: "UNKNOWN",
                        reconciliationError: error instanceof ProviderError
                            ? error.code
                            : "REFUND_STATUS_UNKNOWN",
                    });
            });
        }
        // Never resubmit an ambiguous refund. Retry status for this durable merchantRefundId.
        schedule(get(claimed.id), "refund");
    }
    res.json({ refund: get(claimed.id) });
});
paymentRouter.post("/refunds/:id/simulate", (req, res) => {
    onlyOps(req.user);
    const refund = authorized(req.user, String(req.params.id), "refund");
    simulation(refund);
    const body = z
        .object({ outcome: z.enum(["completed", "failed"]) })
        .strict()
        .parse(req.body);
    res.json({
        refund: applyRefundStatus(refund.id, { amount: refund.amount, state: body.outcome.toUpperCase() }, "simulation", `demo:${req.user.id}`),
    });
});
paymentRouter.post("/payments/:id/report", (req, res) => {
    const payment = authorized(req.user, String(req.params.id), "payment");
    const body = z
        .object({ reference: z.string().trim().min(3).max(300) })
        .strict()
        .parse(req.body);
    const report = insert("paymentReport", payment.sandbox, {
        paymentId: payment.id,
        reference: body.reference,
        status: "REPORTED",
        note: "Reported by user; not verified payment",
    }, { matterId: payment.matterId, ownerId: req.user.id });
    audit(req.user, "payment.reported", payment.matterId, {
        reportId: report.id,
    });
    res.json({ report, payment });
});
paymentRouter.post("/settlements/:id", (req, res) => {
    onlyOps(req.user);
    const settlement = authorized(req.user, String(req.params.id), "settlement");
    const body = z
        .object({
        status: z.enum(["PENDING", "ON_HOLD", "PAID", "FAILED"]),
        reference: z.string().trim().max(300).optional(),
        reason: z.string().trim().min(3).max(1000),
    })
        .strict()
        .parse(req.body);
    if (settlement.status === "PAID" || settlement.status === "RECOVERY_REQUIRED")
        fail("A confirmed payout is immutable. Record a recovery/dispute for corrections.", 409);
    const payment = get(settlement.paymentId);
    if (!capturedStates.includes(payment.status))
        fail("Verified collection required", 409);
    if (body.status === "PAID") {
        if (!body.reference)
            fail("An independently verified transfer reference is required");
        if (list("refund", settlement.sandbox, settlement.matterId).some((r) => r.paymentId === payment.id && pendingRefundStates.includes(r.status)))
            fail("Resolve pending refunds before confirming a payout", 409);
        if (list("dispute", settlement.sandbox, settlement.matterId).some((d) => d.paymentId === payment.id && d.status === "OPEN"))
            fail("Resolve the financial dispute first", 409);
    }
    const result = tx(() => {
        const updated = update(settlement.id, {
            ...body,
            recordedBy: req.user.id,
            recordedAt: now(),
            method: settlement.environment === "simulation"
                ? "SIMULATED_MANUAL_RECORD"
                : "MANUALLY_VERIFIED_EXTERNAL_TRANSFER",
        });
        audit(req.user, "settlement.recorded", settlement.matterId, {
            settlementId: settlement.id,
            status: body.status,
            reason: body.reason,
        });
        return updated;
    });
    res.json({
        settlement: result,
        message: "Settlement record saved. This action does not send money.",
    });
});
paymentRouter.post("/payments/:id/disputes", (req, res) => {
    const payment = authorized(req.user, String(req.params.id), "payment");
    const body = z
        .object({ reason: z.string().trim().min(3).max(1000) })
        .strict()
        .parse(req.body);
    const dispute = insert("dispute", payment.sandbox, { paymentId: payment.id, reason: body.reason, status: "OPEN" }, { matterId: payment.matterId, ownerId: req.user.id });
    audit(req.user, "dispute.opened", payment.matterId, {
        disputeId: dispute.id,
    });
    res.json({ dispute });
});
paymentRouter.post("/disputes/:id", (req, res) => {
    onlyOps(req.user);
    const dispute = authorized(req.user, String(req.params.id), "dispute");
    const body = z
        .object({ reason: z.string().trim().min(3).max(1000) })
        .strict()
        .parse(req.body);
    res.json({
        dispute: update(dispute.id, {
            status: "RESOLVED",
            resolution: body.reason,
            resolvedBy: req.user.id,
            resolvedAt: now(),
        }),
    });
    audit(req.user, "dispute.resolved", dispute.matterId, {
        disputeId: dispute.id,
    });
});
