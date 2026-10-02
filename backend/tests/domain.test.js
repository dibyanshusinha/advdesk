import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "advdesk-domain-"));
const { insert, list, update, get } = await import("../../database/index.js");
const { createMatter, matchMatter, invite, respond, requireMatter, expireInvitations, domainRouter, } = await import("../features/domain/index.js");
function fixture() {
    const sandbox = randomUUID();
    const client = insert("user", sandbox, {
        name: "Synthetic client",
        role: "client",
    }), other = insert("user", sandbox, { name: "Other client", role: "client" }), ops = insert("user", sandbox, { name: "Operations", role: "ops" });
    const advocates = Array.from({ length: 4 }, (_, i) => insert("user", sandbox, { name: `Advocate ${i}`, role: "advocate" }));
    const profiles = advocates.map((a, i) => insert("profile", sandbox, {
        userId: a.id,
        name: a.name,
        profileRole: "advocate",
        categories: i === 3 ? ["Criminal"] : ["Property", "General"],
        languages: ["English"],
        coverage: ["Bengaluru"],
        location: "Bengaluru",
        modes: ["remote", "in-person"],
        services: ["Advice and review"],
        capacity: 3,
        active: true,
        paused: false,
        identityStatus: "VERIFIED",
        professionalStatus: "VERIFIED",
        availabilityUpdatedAt: new Date().toISOString(),
        fee: 200000,
    }));
    const input = {
        title: "Synthetic property issue",
        narrative: "Synthetic narrative for testing only",
        objective: "Review the record",
        categories: ["Property"],
        location: "Bengaluru",
        language: "English",
        mode: "remote",
        service: "Advice and review",
        consent: true,
    };
    const matter = createMatter(client, input);
    return { sandbox, client, other, ops, advocates, profiles, matter, input };
}
function api(user) {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        req.user = user;
        next();
    });
    app.use(domainRouter);
    app.use((err, _req, res, _next) => res.status(err.status || 400).json({ error: err.message }));
    return request(app);
}
async function engagement(f) {
    const invitation = invite(f.client, f.matter.id, f.advocates[0].id);
    respond(f.advocates[0], invitation.id, {
        action: "accept",
        conflictClear: true,
    });
    const proposed = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/engagements`)
        .send({
        scope: "Review synthetic material",
        exclusions: "No representation",
        responseDays: 5,
        professionalFee: 200000,
        platformFee: 20000,
        cancellationTerms: "Unperformed work reviewed for refund",
    });
    assert.equal(proposed.status, 201);
    const accepted = await api(f.client)
        .post(`/engagements/${proposed.body.engagement.id}/accept`)
        .send({});
    assert.equal(accepted.status, 200);
    return proposed.body;
}
test("universal and overlapping intake persists while unrelated clients and sandboxes stay isolated", () => {
    const f = fixture();
    const unknown = createMatter(f.client, {
        ...f.input,
        categories: ["Unfamiliar area", "Unclassified", "Employment"],
        extensions: { customAnswer: "client supplied" },
    });
    assert.deepEqual(get(unknown.id)?.categories, [
        "Unfamiliar area",
        "Unclassified",
        "Employment",
    ]);
    assert.throws(() => requireMatter(f.other, unknown.id));
    assert.throws(() => requireMatter({ ...f.client, sandbox: randomUUID() }, unknown.id));
    assert.equal(list("intakeRevision", f.sandbox, unknown.id).length, 1);
});
test("matching uses stored profiles and excludes wrong practice, suspended, capacity and known conflicts", () => {
    const f = fixture();
    update(f.profiles[1].id, { professionalStatus: "SUSPENDED" });
    update(f.profiles[2].id, { conflictMatterIds: [f.matter.id] });
    const result = matchMatter(f.matter);
    assert.deepEqual(result.candidates.map((c) => c.id), [f.advocates[0].id]);
    assert.ok(result.candidates[0].missing.includes("Conflict clearance required before acceptance"));
    assert.equal(list("matching", f.sandbox, f.matter.id).length, 1);
    update(f.profiles[0].id, { capacity: 0 });
    assert.equal(matchMatter(f.matter).candidates.length, 0);
});
test("unknown requirements are provisional and there is no invented live supply", () => {
    const f = fixture();
    const m = update(f.matter.id, { categories: ["Unclassified"], location: "" });
    const matched = matchMatter(m);
    assert.ok(matched.candidates.length);
    assert.ok(matched.candidates.every((c) => c.provisional && c.missing.some((s) => s.includes("Classification"))));
    const empty = createMatter({ ...f.client, sandbox: randomUUID() }, f.input);
    assert.equal(matchMatter(empty).candidates.length, 0);
});
test("one selected advocate gets an idempotent invitation, no other advocate gains access", () => {
    const f = fixture();
    const invitation = invite(f.client, f.matter.id, f.advocates[0].id);
    assert.equal(invite(f.client, f.matter.id, f.advocates[0].id).id, invitation.id);
    assert.equal(list("invitation", f.sandbox, f.matter.id).length, 1);
    assert.equal(list("notification", f.sandbox, f.matter.id)[0].userId, f.advocates[0].id);
    assert.throws(() => invite(f.client, f.matter.id, f.advocates[1].id));
    assert.throws(() => requireMatter(f.advocates[1], f.matter.id, false));
    assert.throws(() => requireMatter(f.advocates[0], f.matter.id));
    assert.equal(requireMatter(f.advocates[0], f.matter.id, false).id, f.matter.id);
    assert.equal(list("quote", f.sandbox, f.matter.id).length, 0);
});
test("decline refreshes alternatives preserving intake; stale acceptance and missing conflict clearance fail", () => {
    const f = fixture();
    const i = invite(f.client, f.matter.id, f.advocates[0].id);
    respond(f.advocates[0], i.id, {
        action: "decline",
        reason: "Private conflict details",
    });
    assert.ok(!matchMatter(get(f.matter.id)).candidates.some((c) => c.id === f.advocates[0].id));
    assert.throws(() => respond(f.advocates[0], i.id, { action: "accept", conflictClear: true }));
    const next = invite(f.client, f.matter.id, f.advocates[1].id);
    assert.throws(() => respond(f.advocates[1], next.id, { action: "accept" }));
    respond(f.advocates[1], next.id, { action: "accept", conflictClear: true });
    assert.equal(list("assignment", f.sandbox, f.matter.id).filter((a) => a.status === "ACTIVE").length, 1);
    assert.equal(get(f.matter.id)?.narrative, f.input.narrative);
    assert.throws(() => invite(f.client, f.matter.id, f.advocates[2].id));
});
test("expiry releases capacity and excludes the expired choice; concurrent choices cannot double dispatch", async () => {
    const f = fixture();
    update(f.profiles[0].id, { capacity: 1 });
    const i = invite(f.client, f.matter.id, f.advocates[0].id);
    update(i.id, { deadline: new Date(Date.now() - 1000).toISOString() });
    expireInvitations(f.sandbox);
    assert.equal(get(i.id)?.status, "EXPIRED");
    assert.ok(!matchMatter(get(f.matter.id)).candidates.some((c) => c.id === f.advocates[0].id));
    const results = await Promise.all([
        api(f.client)
            .post(`/matters/${f.matter.id}/invitations`)
            .send({ advocateId: f.advocates[1].id }),
        api(f.client)
            .post(`/matters/${f.matter.id}/invitations`)
            .send({ advocateId: f.advocates[2].id }),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(list("invitation", f.sandbox, f.matter.id).filter((i) => i.status === "PENDING").length, 1);
});
test("capacity is reserved across different matters", () => {
    const f = fixture();
    update(f.profiles[0].id, { capacity: 1 });
    invite(f.client, f.matter.id, f.advocates[0].id);
    const second = createMatter(f.other, f.input);
    assert.throws(() => invite(f.other, second.id, f.advocates[0].id));
});
test("scope agreement unlocks documents; assessments publish, corrections invalidate review and notes stay private", async () => {
    const f = fixture();
    await engagement(f);
    assert.equal(requireMatter(f.advocates[0], f.matter.id).id, f.matter.id);
    const published = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/assessments`)
        .send({
        text: "Professional review of the synthetic record",
        nextAction: "Confirm the chronology",
        publish: true,
    });
    assert.equal(published.status, 201);
    assert.equal(published.body.assessment.status, "PUBLISHED");
    await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/notes`)
        .send({ text: "PRIVATE ADVOCATE NOTE" });
    const clientView = await api(f.client).get(`/matters/${f.matter.id}`);
    assert.equal(clientView.body.notes.length, 0);
    const opsView = await api(f.ops).get(`/matters/${f.matter.id}`);
    assert.equal(opsView.body.notes.length, 0);
    assert.ok(!JSON.stringify(clientView.body).includes("PRIVATE ADVOCATE NOTE"));
    const corrected = await api(f.client)
        .patch(`/matters/${f.matter.id}`)
        .send({ narrative: "Corrected client statement" });
    assert.equal(corrected.body.matter.reviewStale, true);
});
test("workflow versions retain completed work and tasks enforce dependencies", async () => {
    const f = fixture();
    await engagement(f);
    const first = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/workflow`)
        .send({
        template: "Custom",
        milestones: [
            { title: "Review record", status: "DONE" },
            { title: "Next step", status: "TODO" },
        ],
        reason: "Initial professional plan",
    });
    assert.equal(first.status, 201);
    const revised = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/workflow`)
        .send({
        template: "Custom",
        milestones: [{ title: "Replacement", status: "TODO" }],
        reason: "Client changed objective",
    });
    assert.ok(revised.body.workflow.milestones.some((m) => m.title === "Review record" && m.status === "DONE"));
    const a = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/tasks`)
        .send({ title: "First action", ownerId: f.client.id });
    const b = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/tasks`)
        .send({
        title: "Second action",
        ownerId: f.client.id,
        dependsOn: [a.body.task.id],
    });
    assert.equal((await api(f.client)
        .patch(`/tasks/${b.body.task.id}`)
        .send({ status: "DONE" })).status, 409);
    assert.equal((await api(f.client)
        .patch(`/tasks/${a.body.task.id}`)
        .send({ status: "DONE" })).status, 200);
    assert.equal((await api(f.client)
        .patch(`/tasks/${b.body.task.id}`)
        .send({ status: "DONE" })).status, 200);
});
test("booking concurrent requests cannot claim one slot twice; cancellation releases it", async () => {
    const f = fixture();
    await engagement(f);
    const slot = await api(f.advocates[0])
        .post("/availability")
        .send({
        start: new Date(Date.now() + 86400000).toISOString(),
        end: new Date(Date.now() + 90000000).toISOString(),
    });
    assert.equal(slot.status, 201);
    const responses = await Promise.all([
        api(f.client)
            .post(`/matters/${f.matter.id}/bookings`)
            .send({ slotId: slot.body.slot.id }),
        api(f.client)
            .post(`/matters/${f.matter.id}/bookings`)
            .send({ slotId: slot.body.slot.id }),
    ]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
    const booking = responses.find((r) => r.status === 201).body.booking;
    assert.equal((await api(f.client)
        .post(`/bookings/${booking.id}`)
        .send({ action: "cancel" })).status, 200);
    assert.equal(get(slot.body.slot.id)?.status, "AVAILABLE");
});
test("revocation blocks advocate access and retains financial history", async () => {
    const f = fixture();
    await engagement(f);
    const quote = list("quote", f.sandbox, f.matter.id)[0];
    const result = await api(f.ops)
        .post(`/matters/${f.matter.id}/revoke`)
        .send({ reason: "Client requested reassignment" });
    assert.equal(result.status, 200);
    assert.throws(() => requireMatter(f.advocates[0], f.matter.id));
    assert.equal(get(quote.id)?.status, "ACCEPTED");
    assert.equal(get(f.matter.id)?.status, "AWAITING_MATCH");
});
test("verification cannot self-approve or use missing practice confirmation", async () => {
    const f = fixture();
    const submitted = await api(f.advocates[0]).post("/identity").send({
        purpose: "Professional identity review",
        evidenceReference: "synthetic-evidence",
        consent: true,
    });
    const review = submitted.body.identity;
    assert.equal((await api(f.advocates[0]).post(`/ops/reviews/${review.id}`).send({
        decision: "VERIFIED",
        reason: "Checked",
        source: "Synthetic",
        evidence: "Synthetic",
    })).status, 403);
    assert.equal((await api(f.ops).post(`/ops/reviews/${review.id}`).send({
        decision: "VERIFIED",
        reason: "Checked",
        source: "Synthetic",
        evidence: "Synthetic",
    })).status, 200);
    const p = f.profiles[0];
    update(p.id, {
        barCouncil: "Demo council",
        enrolmentNumber: "DEMO-1",
        enrolmentEvidence: "Demo only",
    });
    const professional = await api(f.advocates[0])
        .post("/profile/submit")
        .send({});
    assert.equal((await api(f.ops)
        .post(`/ops/reviews/${professional.body.review.id}`)
        .send({
        decision: "VERIFIED",
        reason: "Checked",
        source: "Synthetic",
        evidence: "Synthetic",
    })).status, 400);
    assert.equal((await api(f.ops)
        .post(`/ops/reviews/${professional.body.review.id}`)
        .send({
        decision: "VERIFIED",
        reason: "Checked",
        source: "Synthetic",
        evidence: "Synthetic",
        practiceStatus: "ACTIVE",
    })).status, 200);
});
test("typed mutation routes cannot modify payments or other record kinds", async () => {
    const f = fixture();
    const payment = insert("payment", f.sandbox, { status: "PENDING", amount: 220000 }, { matterId: f.matter.id, ownerId: f.client.id });
    assert.equal((await api(f.client).post(`/invitations/${payment.id}/cancel`).send({}))
        .status, 404);
    assert.equal((await api(f.client).post(`/engagements/${payment.id}/accept`).send({}))
        .status, 404);
    assert.equal((await api(f.client)
        .post(`/engagements/${payment.id}/respond`)
        .send({ action: "decline", reason: "Test" })).status, 404);
    assert.equal((await api(f.client).patch(`/tasks/${payment.id}`).send({ status: "DONE" }))
        .status, 404);
    assert.equal(get(payment.id)?.status, "PENDING");
});
test("client accepts all server-priced milestone quotes for the exact scope", async () => {
    const f = fixture();
    const invitation = invite(f.client, f.matter.id, f.advocates[0].id);
    respond(f.advocates[0], invitation.id, {
        action: "accept",
        conflictClear: true,
    });
    const body = {
        scope: "Two review milestones",
        exclusions: "No representation",
        responseDays: 5,
        professionalFee: 200000,
        platformFee: 20000,
        cancellationTerms: "Review unperformed work",
        milestones: [
            { label: "First review", professionalFee: 100000, platformFee: 10000 },
            { label: "Follow-up", professionalFee: 100000, platformFee: 10000 },
        ],
    };
    const proposed = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/engagements`)
        .send(body);
    assert.equal(proposed.status, 201);
    assert.equal(proposed.body.quotes.length, 2);
    assert.equal(proposed.body.quotes[0].amount, 110000);
    assert.equal((await api(f.client)
        .post(`/engagements/${proposed.body.engagement.id}/accept`)
        .send({})).status, 200);
    assert.ok(list("quote", f.sandbox, f.matter.id).every((q) => q.status === "ACCEPTED"));
    const bad = await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/engagements`)
        .send({ ...body, professionalFee: 100000 });
    assert.equal(bad.status, 400);
});
test("populated sandbox seed keeps every payment, refund, invoice and allocation consistent", async () => {
    const { seedSandbox } = await import("../features/demo/seed.js");
    const sandbox = randomUUID();
    const seeded = await seedSandbox(sandbox);
    assert.equal(seeded.users.filter((u) => u.role === "advocate").length, 15);
    assert.equal(seeded.users.filter((u) => u.role === "client").length, 10);
    assert.equal(list("matter", sandbox).length, 18);
    assert.equal(list("document", sandbox).filter((d) => d.mime === "application/pdf")
        .length, 18);
    assert.equal(list("document", sandbox).filter((d) => d.mime === "image/png").length, 1);
    const states = new Set(list("payment", sandbox).map((p) => p.status));
    for (const expected of [
        "PENDING",
        "FAILED",
        "CAPTURED",
        "PARTIALLY_REFUNDED",
        "REFUNDED",
    ])
        assert.ok(states.has(expected));
    for (const payment of list("payment", sandbox)) {
        const refunded = list("refund", sandbox, payment.matterId)
            .filter((r) => r.paymentId === payment.id && r.status === "COMPLETED")
            .reduce((n, r) => n + r.amount, 0);
        assert.equal(payment.refundedAmount, refunded);
        const allocations = list("settlement", sandbox, payment.matterId).filter((s) => s.paymentId === payment.id);
        if (["CAPTURED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(payment.status)) {
            assert.equal(allocations.length, 2);
            assert.equal(allocations.reduce((n, s) => n + s.amount, 0), payment.amount - refunded);
            assert.equal(allocations.reduce((n, s) => n + s.refundedAmount, 0), refunded);
            assert.ok(allocations.every((s) => s.status === "PENDING"));
        }
        for (const invoice of list("invoice", sandbox, payment.matterId).filter((i) => i.paymentId === payment.id)) {
            assert.equal(invoice.amount, payment.amount);
            assert.equal(invoice.refundedAmount, refunded);
        }
    }
});
test("completed engagement retains existing record access but cannot authorize new professional work", async () => {
    const f = fixture();
    const { engagement: e } = await engagement(f);
    assert.equal((await api(f.advocates[0]).post(`/engagements/${e.id}/complete`).send({}))
        .status, 200);
    assert.equal(requireMatter(f.advocates[0], f.matter.id).id, f.matter.id);
    assert.equal((await api(f.advocates[0])
        .post(`/matters/${f.matter.id}/assessments`)
        .send({
        text: "New work outside completed scope",
        nextAction: "New action",
        publish: true,
    })).status, 409);
});
test("advocate-created existing matter requires one authenticated client claim before assignment and scope", async () => {
    const f = fixture();
    const created = await api(f.advocates[0])
        .post("/advocate/matters")
        .send({ ...f.input, existingCase: true });
    assert.equal(created.status, 201);
    assert.equal(created.body.matter.clientId, null);
    assert.throws(() => requireMatter(f.client, created.body.matter.id));
    const claim = await api(f.client)
        .post(`/client-invitations/${created.body.clientInvite.id}/accept`)
        .send({ consent: true });
    assert.equal(claim.status, 200);
    assert.equal(claim.body.matter.clientId, f.client.id);
    assert.equal((await api(f.other)
        .post(`/client-invitations/${created.body.clientInvite.id}/accept`)
        .send({ consent: true })).status, 409);
    assert.throws(() => requireMatter(f.advocates[0], created.body.matter.id));
    assert.equal(list("assignment", f.sandbox, created.body.matter.id).length, 0);
});
