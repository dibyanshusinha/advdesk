import test, { after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import request from "supertest";
import { verifyPhonePeCallback, validatePaise, createPhonePeCheckout, getPhonePeOrder, createPhonePeRefund, getPhonePeRefund, } from "../providers/phonepe.js";
import { otpTemplatePayload, sendWhatsAppOtp, } from "../providers/whatsapp.js";
const temp = mkdtempSync(join(tmpdir(), "advdesk-provider-test-"));
process.env.DATA_DIR = temp;
const { insert, update, list, get, db } = await import("../../database/index.js");
const { createPayment, applyPaymentStatus, requestRefund, applyRefundStatus, paymentRouter, phonePeWebhook, runPaymentJobs, } = await import("../features/payments/index.js");
const { runNotificationJobs } = await import("../providers/notifications.js");
after(() => {
    db.close();
    rmSync(temp, { recursive: true, force: true });
});
function fixture(sandbox = "demo-fixture") {
    const client = insert("user", sandbox, {
        role: "client",
        name: "Fictional client",
    });
    const advocate = insert("user", sandbox, {
        role: "advocate",
        name: "Fictional advocate",
    });
    const ops = insert("user", sandbox, {
        role: "ops",
        name: "Fictional operator",
    });
    const matter = insert("matter", sandbox, {
        clientId: client.id,
        opsIds: [ops.id],
        status: "REVIEW",
    });
    const assignment = insert("assignment", sandbox, { advocateId: advocate.id, status: "ACTIVE", conflictClear: true }, { matterId: matter.id });
    const engagement = insert("engagement", sandbox, {
        advocateId: advocate.id,
        clientId: client.id,
        status: "ACCEPTED",
        scope: "Review source materials",
        cancellationTerms: "Unused scope may be refunded after review",
    }, { matterId: matter.id });
    const quote = insert("quote", sandbox, {
        engagementId: engagement.id,
        status: "ACCEPTED",
        amount: 11000,
        currency: "INR",
        items: [
            {
                label: "Professional review",
                amount: 10000,
                payee: advocate.id,
                type: "professional",
            },
            {
                label: "Coordination",
                amount: 1000,
                payee: "AdvDesk",
                type: "platform",
            },
        ],
    }, { matterId: matter.id });
    return { client, advocate, ops, matter, assignment, engagement, quote };
}
function api(user) {
    const app = express();
    app.post("/api/webhooks/phonepe", express.raw({ type: "application/json" }), phonePeWebhook);
    app.use(express.json(), (req, _res, next) => {
        req.user = user;
        next();
    });
    app.use("/api", paymentRouter);
    app.use((error, _req, res, _next) => res
        .status(error.status || (error.name === "ZodError" ? 400 : 500))
        .json({ error: error.message }));
    return app;
}
const fixtureConfig = {
    ADVDESK_PHONEPE_ENV: "sandbox",
    ADVDESK_PHONEPE_CLIENT_ID: "fixture-client",
    ADVDESK_PHONEPE_CLIENT_SECRET: "fixture-secret",
    ADVDESK_PHONEPE_CLIENT_VERSION: "1",
    ADVDESK_PHONEPE_WEBHOOK_USERNAME: "fixture-user",
    ADVDESK_PHONEPE_WEBHOOK_PASSWORD: "fixture-password",
    ADVDESK_PHONEPE_ACCOUNT_SCOPE_CONFIRMED: "true",
    ADVDESK_PHONEPE_NETWORK_ENABLED: "true",
    ADVDESK_COLLECTION_MODEL: "approved_merchant_collection",
    ADVDESK_COLLECTION_MODEL_APPROVED: "true",
};
const authFixture = "63b6d5d592d1fd542abd368119b4955e43215985970e49632220669dc2af468c";
async function withConfig(fn) {
    const before = { ...process.env };
    Object.assign(process.env, fixtureConfig);
    try {
        await fn();
    }
    finally {
        for (const key of Object.keys(process.env))
            if (!(key in before))
                delete process.env[key];
        Object.assign(process.env, before);
    }
}
test("PhonePe V2 SHA callback authentication rejects missing config, malformed auth and legacy X-VERIFY", () => {
    assert.equal(verifyPhonePeCallback(authFixture, "fixture-user", "fixture-password"), true);
    assert.equal(verifyPhonePeCallback(authFixture, "", "fixture-password"), false);
    assert.equal(verifyPhonePeCallback(authFixture, "fixture-user", ""), false);
    assert.equal(verifyPhonePeCallback(undefined, "fixture-user", "fixture-password"), false);
    assert.equal(verifyPhonePeCallback(`${authFixture}###1`, "fixture-user", "fixture-password"), false);
    assert.equal(verifyPhonePeCallback(`Basic ${authFixture}`, "fixture-user", "fixture-password"), false);
    assert.equal(verifyPhonePeCallback("0".repeat(64), "fixture-user", "fixture-password"), false);
});
test("WhatsApp authentication payload uses one OTP body parameter and matching copy-code URL button", () => {
    const body = otpTemplatePayload("+919000000001", "083121", "advdesk_authentication", "en_US");
    assert.equal(body.to, "919000000001");
    assert.deepEqual(body.template.components[0].parameters, [
        { type: "text", text: "083121" },
    ]);
    assert.equal(body.template.components[1].parameters[0].text, "083121");
    assert.throws(() => otpTemplatePayload("+919000000001", "083121", "slabsutra_auth", "en_US"));
    assert.throws(() => otpTemplatePayload("9000000001", "123", "advdesk_auth", "en_US"));
});
test("provider disabled paths never call fetch or manufacture delivery", async () => {
    const original = globalThis.fetch;
    let calls = 0;
    globalThis.fetch = async () => {
        calls++;
        throw new Error("Must not be reached");
    };
    try {
        await assert.rejects(sendWhatsAppOtp("+919000000001", "083121"));
        await runPaymentJobs();
        assert.equal(calls, 0);
    }
    finally {
        globalThis.fetch = original;
    }
});
test("integer paise and limits reject floating point, strings, negative and unsafe numbers", () => {
    for (const amount of ["1000", 100.1, -100, 0, Number.MAX_SAFE_INTEGER])
        assert.throws(() => validatePaise(amount));
    assert.equal(validatePaise(11000), 11000);
});
test("checkout scope and frozen quote cannot be bypassed by a foreign client or mismatched assignment", () => {
    const f = fixture();
    const stranger = insert("user", f.client.sandbox, {
        role: "client",
        name: "Other",
    });
    assert.throws(() => createPayment(stranger, f.quote.id), /access/);
    update(f.engagement.id, { status: "PROPOSED" });
    assert.throws(() => createPayment(f.client, f.quote.id), /engagement/);
    update(f.engagement.id, { status: "ACCEPTED", advocateId: stranger.id });
    assert.throws(() => createPayment(f.client, f.quote.id), /assignment/);
    update(f.engagement.id, { advocateId: f.advocate.id });
    const { payment } = createPayment(f.client, f.quote.id);
    assert.equal(createPayment(f.client, f.quote.id).payment.id, payment.id);
    update(f.quote.id, { amount: 1, items: [] });
    assert.equal(get(payment.id)?.quoteSnapshot.amount, 11000);
    assert.throws(() => applyPaymentStatus(payment.id, { state: "COMPLETED", amount: 1 }, "simulation", "test"), /frozen quote/);
    assert.throws(() => applyPaymentStatus(payment.id, { state: "COMPLETED", amount: 11000, currency: "USD" }, "simulation", "test"), /frozen quote/);
});
test("capture is idempotent, failed attempts can be retried and delayed failures never erase capture", () => {
    const f = fixture();
    const first = createPayment(f.client, f.quote.id).payment;
    applyPaymentStatus(first.id, { state: "FAILED", amount: 11000 }, "simulation", "test");
    const second = createPayment(f.client, f.quote.id).payment;
    assert.notEqual(first.id, second.id);
    applyPaymentStatus(second.id, { state: "COMPLETED", amount: 11000 }, "simulation", "test");
    applyPaymentStatus(second.id, { state: "COMPLETED", amount: 11000 }, "simulation", "test");
    applyPaymentStatus(second.id, { state: "FAILED", amount: 11000 }, "simulation", "test");
    assert.equal(get(second.id)?.status, "CAPTURED");
    assert.equal(list("settlement", second.sandbox, f.matter.id).length, 2);
    assert.ok(list("settlement", second.sandbox, f.matter.id).every((s) => s.status === "PENDING"));
    applyPaymentStatus(first.id, { state: "COMPLETED", amount: 11000 }, "simulation", "test");
    assert.equal(get(first.id)?.exception, "MULTIPLE_CAPTURE_REVIEW_REQUIRED");
});
test("refund reservations, idempotency and partial/full reconciliation preserve integer balances", () => {
    const f = fixture();
    const payment = createPayment(f.client, f.quote.id).payment;
    applyPaymentStatus(payment.id, { state: "COMPLETED", amount: 11000 }, "simulation", "test");
    const refund = requestRefund(f.client, payment.id, 3000, "Scope unused", "fixture-refund-1");
    assert.equal(requestRefund(f.client, payment.id, 3000, "Scope unused", "fixture-refund-1").id, refund.id);
    assert.throws(() => requestRefund(f.client, payment.id, 3001, "Scope unused", "fixture-refund-1"), /different details/);
    assert.throws(() => requestRefund(f.client, payment.id, 9000, "Another refund", "fixture-refund-2"), /remaining/);
    assert.throws(() => applyRefundStatus(refund.id, { state: "COMPLETED", amount: 3000 }, "simulation", "test"), /approved/);
    update(refund.id, { status: "PENDING" });
    applyRefundStatus(refund.id, { state: "COMPLETED", amount: 3000 }, "simulation", "test");
    applyRefundStatus(refund.id, { state: "COMPLETED", amount: 3000 }, "simulation", "test");
    assert.equal(get(payment.id)?.refundedAmount, 3000);
    assert.equal(get(payment.id)?.status, "PARTIALLY_REFUNDED");
    assert.equal(list("settlement", payment.sandbox, f.matter.id).reduce((sum, s) => sum + s.amount, 0), 8000);
    const last = requestRefund(f.client, payment.id, 8000, "Scope cancelled", "fixture-refund-3");
    update(last.id, { status: "PENDING" });
    applyRefundStatus(last.id, { state: "COMPLETED", amount: 8000 }, "simulation", "test");
    assert.equal(get(payment.id)?.status, "REFUNDED");
    assert.equal(list("settlement", payment.sandbox, f.matter.id).reduce((sum, s) => sum + s.amount, 0), 0);
});
test("router rejects amount tampering and unauthorized refunds; reported receipt stays unverified", async () => {
    const f = fixture();
    const app = api(f.client);
    assert.equal((await request(app)
        .post(`/api/quotes/${f.quote.id}/checkout`)
        .send({ amount: 1 })).status, 400);
    const payment = createPayment(f.client, f.quote.id).payment;
    const report = await request(app)
        .post(`/api/payments/${payment.id}/report`)
        .send({ reference: "Fictional transfer" });
    assert.equal(report.body.report.status, "REPORTED");
    assert.equal(get(payment.id)?.status, "PENDING");
    assert.equal((await request(api(f.advocate))
        .post(`/api/payments/${payment.id}/refunds`)
        .send({ amount: 1000, reason: "unused scope" })).status, 403);
    update(f.assignment.id, { status: "REVOKED" });
    assert.equal((await request(api(f.advocate)).get(`/api/matters/${f.matter.id}/finance`))
        .status, 403);
});
test("live records cannot use simulation APIs even if a stored environment is tampered", async () => {
    const f = fixture("live");
    const payment = insert("payment", "live", {
        amount: 11000,
        currency: "INR",
        environment: "simulation",
        status: "PENDING",
    }, { matterId: f.matter.id });
    assert.equal((await request(api(f.client))
        .post(`/api/payments/${payment.id}/simulate`)
        .send({ outcome: "captured" })).status, 403);
    assert.throws(() => applyPaymentStatus(payment.id, { amount: 11000, state: "COMPLETED" }, "simulation", "test"), /isolated/);
});
test("documented OAuth, V2 checkout/order/refund paths use O-Bearer and stable merchant refund ID", async () => withConfig(async () => {
    const original = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url, init = {}) => {
        calls.push({ url: String(url), init });
        if (String(url).endsWith("/oauth/token"))
            return Response.json({
                access_token: "fixture-token",
                expires_at: Math.floor(Date.now() / 1000) + 600,
            });
        if (String(url).endsWith("/checkout/v2/pay"))
            return Response.json({
                orderId: "OMO-fixture",
                state: "PENDING",
                redirectUrl: "https://mercury-uat.phonepe.com/transact/fixture",
                expireAt: Date.now() + 1200000,
            });
        if (String(url).includes("/refund"))
            return Response.json({
                refundId: "OMR-fixture",
                amount: 1000,
                state: "PENDING",
            });
        return Response.json({
            orderId: "OMO-fixture",
            state: "PENDING",
            amount: 11000,
        });
    };
    try {
        await createPhonePeCheckout("sandbox", "ADVDESK_UAT_P_fixture", 11000, "http://localhost:5173/matters/fixture");
        await getPhonePeOrder("sandbox", "ADVDESK_UAT_P_fixture");
        await createPhonePeRefund("sandbox", "ADVDESK_UAT_R_fixture", "ADVDESK_UAT_P_fixture", 1000);
        await getPhonePeRefund("sandbox", "ADVDESK_UAT_R_fixture");
        assert.equal(calls.length, 5);
        assert.ok(calls[0].url.endsWith("/apis/pg-sandbox/v1/oauth/token"));
        assert.ok(String(calls[0].init.body).includes("grant_type=client_credentials"));
        assert.ok(calls
            .slice(1)
            .every((call) => call.init.headers.Authorization ===
            "O-Bearer fixture-token"));
        assert.deepEqual(JSON.parse(String(calls[3].init.body)), {
            merchantRefundId: "ADVDESK_UAT_R_fixture",
            originalMerchantOrderId: "ADVDESK_UAT_P_fixture",
            amount: 1000,
        });
    }
    finally {
        globalThis.fetch = original;
    }
}));
test("callbacks fail closed; valid duplicate V2 callbacks queue one durable event, never directly capture", async () => withConfig(async () => {
    const f = fixture("live");
    const payment = createPayment(f.client, f.quote.id).payment;
    const app = api(f.client);
    const event = {
        event: "checkout.order.completed",
        payload: {
            merchantOrderId: payment.providerOrderId,
            orderId: "OMO-callback",
            amount: 11000,
            state: "COMPLETED",
        },
    };
    assert.equal((await request(app).post("/api/webhooks/phonepe").send(event)).status, 401);
    assert.equal((await request(app)
        .post("/api/webhooks/phonepe")
        .set("Authorization", authFixture)
        .send(event)).status, 202);
    assert.equal((await request(app)
        .post("/api/webhooks/phonepe")
        .set("Authorization", authFixture)
        .send(event)).status, 202);
    assert.equal(list("webhook", "live", f.matter.id).length, 1);
    assert.equal(get(payment.id)?.status, "PENDING");
    assert.equal((await request(app)
        .post("/api/webhooks/phonepe")
        .set("Authorization", authFixture)
        .send({ ...event, payload: { ...event.payload, amount: 100 } })).status, 409);
    delete process.env.ADVDESK_PHONEPE_WEBHOOK_PASSWORD;
    assert.equal((await request(app)
        .post("/api/webhooks/phonepe")
        .set("Authorization", authFixture)
        .send(event)).status, 401);
}));
test("ambiguous refund submission reserves the same request and approve retry does not submit twice", async () => withConfig(async () => {
    const f = fixture("live");
    const payment = createPayment(f.client, f.quote.id).payment;
    applyPaymentStatus(payment.id, { state: "COMPLETED", amount: 11000, orderId: "OMO-refund-test" }, "sandbox", "fixture-status");
    const refund = requestRefund(f.client, payment.id, 2000, "Unused scope", "ambiguous-refund");
    const original = globalThis.fetch;
    let submissions = 0;
    globalThis.fetch = async (url) => {
        if (String(url).endsWith("/oauth/token"))
            return Response.json({
                access_token: "fixture-token",
                expires_at: Math.floor(Date.now() / 1000) + 600,
            });
        submissions++;
        throw new Error("fixture timeout");
    };
    try {
        const app = api(f.ops);
        assert.equal((await request(app).post(`/api/refunds/${refund.id}/approve`).send({}))
            .status, 200);
        assert.equal(get(refund.id)?.status, "UNKNOWN");
        assert.equal((await request(app).post(`/api/refunds/${refund.id}/approve`).send({}))
            .status, 200);
        assert.equal(submissions, 1);
        assert.throws(() => requestRefund(f.client, payment.id, 10000, "Too much refund", "ambiguous-other"), /remaining/);
    }
    finally {
        globalThis.fetch = original;
    }
}));
test("collection model approval prevents unintended professional fee collection", async () => withConfig(async () => {
    const f = fixture("live");
    process.env.ADVDESK_COLLECTION_MODEL = "platform_only";
    assert.throws(() => createPayment(f.client, f.quote.id), /platform fees only/);
    delete process.env.ADVDESK_COLLECTION_MODEL_APPROVED;
    assert.throws(() => createPayment(f.client, f.quote.id), /approved before checkout/);
}));
test("leased payment jobs recover authenticated status and finish queued callbacks exactly once", async () => withConfig(async () => {
    // Isolate this worker exercise from earlier intentionally unresolved live fixtures.
    for (const p of list("payment", "live"))
        if (p.status === "PENDING")
            update(p.id, { status: "FAILED" });
    for (const job of list("paymentJob", "live"))
        update(job.id, { status: "COMPLETED" });
    const f = fixture("live");
    const payment = createPayment(f.client, f.quote.id).payment;
    const event = {
        event: "checkout.order.completed",
        payload: {
            merchantOrderId: payment.providerOrderId,
            orderId: "OMO-job-fixture",
            amount: payment.amount,
            state: "COMPLETED",
        },
    };
    await request(api(f.client))
        .post("/api/webhooks/phonepe")
        .set("Authorization", authFixture)
        .send(event);
    const original = globalThis.fetch;
    let statusCalls = 0;
    globalThis.fetch = async (url) => {
        if (String(url).endsWith("/oauth/token"))
            return Response.json({
                access_token: "fixture-token",
                expires_at: Math.floor(Date.now() / 1000) + 600,
            });
        statusCalls++;
        return Response.json({
            orderId: "OMO-job-fixture",
            state: "COMPLETED",
            amount: payment.amount,
        });
    };
    try {
        await Promise.all([runPaymentJobs(), runPaymentJobs()]);
        assert.equal(get(payment.id)?.status, "CAPTURED");
        assert.equal(list("webhook", "live", f.matter.id)[0].status, "PROCESSED");
        assert.equal(list("settlement", "live", f.matter.id).length, 2);
        assert.equal(statusCalls, 1);
    }
    finally {
        globalThis.fetch = original;
    }
}));
test("notification delivery rechecks consent and access, stays minimal and never sends demo jobs", async () => {
    const before = { ...process.env };
    const original = globalThis.fetch;
    Object.assign(process.env, {
        ADVDESK_WHATSAPP_TOKEN: "fixture-token",
        ADVDESK_WHATSAPP_PHONE_NUMBER_ID: "12345",
        ADVDESK_WHATSAPP_OTP_TEMPLATE: "advdesk_auth",
        ADVDESK_WHATSAPP_LANGUAGE: "en_US",
        ADVDESK_WHATSAPP_API_VERSION: "v25.0",
        ADVDESK_WHATSAPP_ACCOUNT_SCOPE_CONFIRMED: "true",
        ADVDESK_WHATSAPP_SEND_ENABLED: "true",
        ADVDESK_WHATSAPP_SERVICE_TEMPLATE: "advdesk_update",
        ADVDESK_WHATSAPP_NOTIFICATIONS_ENABLED: "true",
    });
    const f = fixture("live");
    update(f.client.id, { phone: "+919000000005", whatsappOptIn: true });
    const notification = insert("notification", "live", { userId: f.client.id, text: "Sensitive legal narrative never sent" }, { matterId: f.matter.id, ownerId: f.client.id });
    const job = insert("job", "live", {
        type: "NOTIFICATION",
        notificationId: notification.id,
        userId: f.client.id,
        status: "QUEUED",
        attempts: 0,
        nextAttemptAt: new Date().toISOString(),
    }, { matterId: f.matter.id });
    const demoJob = insert("job", "demo-other", {
        type: "NOTIFICATION",
        status: "QUEUED",
        userId: f.client.id,
        nextAttemptAt: new Date().toISOString(),
    });
    let calls = 0;
    globalThis.fetch = async (_url, init) => {
        calls++;
        assert.ok(!String(init?.body).includes("Sensitive"));
        assert.ok(!String(init?.body).includes(f.matter.id));
        return Response.json({ messages: [{ id: "wamid.fixture" }] });
    };
    try {
        await Promise.all([runNotificationJobs(), runNotificationJobs()]);
        assert.equal(calls, 1);
        assert.equal(get(job.id)?.status, "ACCEPTED_BY_PROVIDER");
        assert.equal(get(demoJob.id)?.status, "QUEUED");
        update(job.id, {
            status: "QUEUED",
            nextAttemptAt: new Date().toISOString(),
        });
        update(f.client.id, { whatsappOptIn: false });
        await runNotificationJobs();
        assert.equal(calls, 1);
        assert.equal(get(job.id)?.status, "CANCELLED");
    }
    finally {
        globalThis.fetch = original;
        for (const key of Object.keys(process.env))
            if (!(key in before))
                delete process.env[key];
        Object.assign(process.env, before);
    }
});
