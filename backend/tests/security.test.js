import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import supertest from "supertest";
const temp = mkdtempSync(join(tmpdir(), "advdesk-security-"));
process.env.DATA_DIR = temp;
process.env.NODE_ENV = "test";
process.env.APP_MODE = "demo";
const { createApp } = await import("../app/create-app.js");
const { get, list, insert, update, db } = await import("../../database/index.js");
const { validateConfig } = await import("../config/index.js");
const { validateSuggestions, aiInput } = await import("../features/ai/index.js");
const { PDFDocument } = await import("pdf-lib");
const app = createApp();
after(() => {
    db.close();
    rmSync(temp, { recursive: true, force: true });
});
async function sandbox() {
    const agent = supertest.agent(app);
    const r = await agent.post("/api/demo/start").send({}).expect(200);
    return { agent, session: r.body };
}
async function switchTo(ctx, userId) {
    const r = await ctx.agent
        .post("/api/demo/switch")
        .set("X-CSRF-Token", ctx.session.csrf)
        .send({ userId })
        .expect(200);
    ctx.session = r.body;
    return ctx;
}
const post = (ctx, path, body) => ctx.agent
    .post("/api" + path)
    .set("X-CSRF-Token", ctx.session.csrf)
    .send(body);
test("demo visitor isolation, scoped role switch, CSRF, reset and session revocation", async () => {
    const a = await sandbox(), b = await sandbox();
    assert.equal(a.session.personas.filter((u) => u.role === "advocate").length >= 15, true);
    const ma = (await a.agent.get("/api/matters").expect(200)).body.matters[0];
    assert.ok(ma);
    await b.agent.get("/api/matters/" + ma.id).expect(404);
    await post(b, "/demo/switch", { userId: a.session.user.id }).expect(404);
    await a.agent
        .post("/api/matters/" + ma.id + "/updates")
        .send({ text: "Forged request" })
        .expect(403);
    const oldSandbox = a.session.user.sandbox;
    const reset = await post(a, "/demo/reset", {}).expect(200);
    a.session = reset.body;
    assert.notEqual(a.session.user.sandbox, oldSandbox);
    assert.equal(list("matter", oldSandbox).length, 0);
    assert.ok(list("matter", b.session.user.sandbox).length >= 15);
    await post(a, "/auth/logout", {}).expect(200);
    await a.agent.get("/api/session").expect(401);
});
test("client choice, decline/rematch, scoped access, scope consent, review, export and revocation", async () => {
    const ctx = await sandbox();
    const clientId = ctx.session.user.id;
    const otherClient = ctx.session.personas.find((u) => u.role === "client" && u.id !== clientId);
    const ops = ctx.session.personas.find((u) => u.role === "ops");
    const created = await post(ctx, "/matters", {
        title: "Unfamiliar mixed legal issue",
        narrative: "A fictional customer has disputed an agreement and sent a notice.",
        objective: "Understand the next professional step",
        categories: ["unknown", "contract"],
        location: "Bengaluru",
        language: "English",
        mode: "remote",
        service: "Advice and review",
        consent: true,
    }).expect(201);
    const matter = created.body.matter;
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const bytes = Buffer.from(await pdf.save());
    const upload = await ctx.agent
        .post(`/api/matters/${matter.id}/documents`)
        .set("X-CSRF-Token", ctx.session.csrf)
        .attach("file", bytes, {
        filename: "sample.pdf",
        contentType: "application/pdf",
    })
        .expect(201);
    const doc = upload.body.document;
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(200);
    await ctx.agent
        .post(`/api/matters/${matter.id}/documents`)
        .set("X-CSRF-Token", ctx.session.csrf)
        .attach("file", Buffer.from("<script>evil</script>"), {
        filename: "bad.pdf",
        contentType: "application/pdf",
    })
        .expect(400);
    await switchTo(ctx, otherClient.id);
    await ctx.agent.get("/api/matters/" + matter.id).expect(403);
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    await ctx.agent.get(`/api/matters/${matter.id}/export`).expect(403);
    await switchTo(ctx, clientId);
    const firstMatches = (await ctx.agent.get(`/api/matters/${matter.id}/matches`).expect(200)).body;
    assert.ok(firstMatches.candidates.length >= 2, JSON.stringify(firstMatches));
    const a = firstMatches.candidates[0], b = firstMatches.candidates[1];
    const inv = (await post(ctx, `/matters/${matter.id}/invitations`, {
        advocateId: a.id,
    }).expect(201)).body.invitation;
    const duplicate = (await post(ctx, `/matters/${matter.id}/invitations`, {
        advocateId: a.id,
    }).expect(201)).body.invitation;
    assert.equal(inv.id, duplicate.id);
    await post(ctx, `/matters/${matter.id}/invitations`, {
        advocateId: b.id,
    }).expect(409);
    await switchTo(ctx, b.id);
    await ctx.agent.get(`/api/matters/${matter.id}`).expect(403);
    assert.equal((await ctx.agent.get("/api/dashboard")).body.invitations.filter((i) => i.id === inv.id).length, 0);
    await switchTo(ctx, a.id);
    const limited = (await ctx.agent.get(`/api/matters/${matter.id}`).expect(200))
        .body;
    assert.equal(limited.limited, true);
    assert.equal(limited.documents.length, 0);
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    await post(ctx, `/invitations/${inv.id}/respond`, {
        action: "decline",
        reason: "Fictional conflict for demo",
    }).expect(200);
    await switchTo(ctx, clientId);
    const fresh = (await ctx.agent.get(`/api/matters/${matter.id}/matches`)).body
        .candidates;
    assert.ok(!fresh.some((c) => c.id === a.id));
    const second = (await post(ctx, `/matters/${matter.id}/invitations`, {
        advocateId: b.id,
    }).expect(201)).body.invitation;
    await switchTo(ctx, b.id);
    await post(ctx, `/invitations/${second.id}/respond`, {
        action: "accept",
    }).expect(400);
    await post(ctx, `/invitations/${second.id}/respond`, {
        action: "accept",
        conflictClear: true,
    }).expect(200);
    await post(ctx, `/invitations/${second.id}/respond`, {
        action: "accept",
        conflictClear: true,
    }).expect(409);
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    const scope = (await post(ctx, `/matters/${matter.id}/engagements`, {
        scope: "Review this fictional matter and identify missing information",
        exclusions: "No representation or filing",
        responseDays: 3,
        professionalFee: 250000,
        platformFee: 25000,
        cancellationTerms: "Unperformed work subject to agreed refund review",
    }).expect(201)).body;
    await switchTo(ctx, clientId);
    await post(ctx, `/quotes/${scope.quote.id}/checkout`, {}).expect(409);
    await post(ctx, `/engagements/${scope.engagement.id}/accept`, {}).expect(200);
    await post(ctx, `/quotes/${scope.quote.id}/checkout`, { amount: 1 }).expect(400);
    const payment = (await post(ctx, `/quotes/${scope.quote.id}/checkout`, {}).expect(200)).body.payment;
    await post(ctx, `/payments/${payment.id}/simulate`, {
        outcome: "captured",
    }).expect(200);
    await switchTo(ctx, b.id);
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(200);
    await post(ctx, `/matters/${matter.id}/notes`, {
        text: "PRIVATE_CANARY never export this",
    }).expect(201);
    await post(ctx, `/matters/${matter.id}/assessments`, {
        text: "Fictional professional assessment based on supplied facts only.",
        nextAction: "Confirm the chronology",
        publish: true,
    }).expect(201);
    await switchTo(ctx, clientId);
    let detail = (await ctx.agent.get(`/api/matters/${matter.id}`).expect(200))
        .body;
    assert.equal(detail.assessments.length, 1);
    assert.equal(detail.notes.length, 0);
    assert.ok(!JSON.stringify(detail).includes("PRIVATE_CANARY"));
    await post(ctx, `/matters/${matter.id}/updates`, {
        text: "I confirm the sample chronology.",
    }).expect(201);
    const exported = await ctx.agent
        .get(`/api/matters/${matter.id}/export`)
        .expect(200);
    assert.match(exported.headers["content-type"], /zip/);
    await ctx.agent
        .patch(`/api/matters/${matter.id}`)
        .set("X-CSRF-Token", ctx.session.csrf)
        .send({ objective: "Corrected objective" })
        .expect(200);
    assert.equal(get(matter.id)?.reviewStale, true);
    await switchTo(ctx, ops.id);
    detail = (await ctx.agent.get(`/api/matters/${matter.id}`)).body;
    assert.equal(detail.notes.length, 0);
    await post(ctx, `/matters/${matter.id}/revoke`, {
        reason: "Client requested a new advocate",
    }).expect(200);
    await switchTo(ctx, b.id);
    await ctx.agent.get(`/api/documents/${doc.id}/download`).expect(403);
    await ctx.agent.get(`/api/matters/${matter.id}/export`).expect(403);
});
test("production rejects unsafe demo and provider shortcuts", () => {
    assert.throws(() => validateConfig({ NODE_ENV: "production", APP_MODE: "demo" }), /APP_MODE/);
    assert.throws(() => validateConfig({
        NODE_ENV: "production",
        APP_MODE: "live",
        PUBLIC_URL: "http://x",
    }), /HTTPS/);
    assert.throws(() => validateConfig({ ADVDESK_PHONEPE_ENV: "live" }), /activation/);
});
test("AI source validation rejects invented facts/dates and input excludes private material", () => {
    const baseline = {
        summary: "Client statements",
        categories: ["other"],
        questions: [],
        facts: [
            { text: "An event", source: "client_narrative", excerpt: "not present" },
        ],
        events: [],
    };
    assert.throws(() => validateSuggestions(baseline, "There was a notice."), /unsupported source/);
    assert.throws(() => validateSuggestions({
        ...baseline,
        facts: [],
        events: [
            {
                date: "2027-01-01",
                description: "Deadline",
                excerpt: "There was a notice.",
            },
        ],
    }, "There was a notice."), /date without supporting/);
    assert.ok(!JSON.stringify(aiInput({
        title: "Matter",
        narrative: "Narrative",
        privateNotes: "PRIVATE_CANARY",
        identity: "IDENTITY_CANARY",
    })).includes("CANARY"));
});
test("intake drafts persist privately and can resume after refresh", async () => {
    const ctx = await sandbox();
    const owner = ctx.session.user.id;
    const other = ctx.session.personas.find((u) => u.role === "client" && u.id !== owner);
    await ctx.agent
        .put("/api/intake-draft")
        .set("X-CSRF-Token", ctx.session.csrf)
        .send({
        title: "Unfinished private matter",
        narrative: "Saved draft can be resumed",
        categories: ["unknown"],
        extensions: { question: "Sample answer" },
    })
        .expect(200);
    assert.equal((await ctx.agent.get("/api/intake-draft")).body.draft.data.title, "Unfinished private matter");
    await switchTo(ctx, other.id);
    assert.equal((await ctx.agent.get("/api/intake-draft")).body.draft, null);
    await switchTo(ctx, owner);
    assert.equal((await ctx.agent.get("/api/intake-draft")).body.draft.data.narrative, "Saved draft can be resumed");
    await ctx.agent
        .delete("/api/intake-draft")
        .set("X-CSRF-Token", ctx.session.csrf)
        .expect(200);
    assert.equal((await ctx.agent.get("/api/intake-draft")).body.draft, null);
});
test("repeated intake submission is idempotent and a changed replay is rejected", async () => {
    const ctx = await sandbox();
    const body = {
        submissionKey: crypto.randomUUID(),
        title: "Idempotent sample",
        narrative: "The same submission retries safely.",
        categories: ["unknown"],
        consent: true,
    };
    const a = await post(ctx, "/matters", body).expect(201);
    const b = await post(ctx, "/matters", body).expect(201);
    assert.equal(a.body.matter.id, b.body.matter.id);
    await post(ctx, "/matters", { ...body, title: "Different input" }).expect(409);
});
test("local PDF extraction preserves page provenance, retries idempotently, and respects access", async () => {
    const ctx = await sandbox();
    const matter = (await ctx.agent.get("/api/matters")).body.matters[0];
    const document = list("document", ctx.session.user.sandbox, matter.id).find((d) => d.mime === "application/pdf");
    await post(ctx, `/documents/${document.id}/extract`, {}).expect(202);
    const { processExtractionJobs } = await import("../features/documents/index.js");
    await processExtractionJobs();
    const result = (await ctx.agent.get(`/api/documents/${document.id}/extraction`).expect(200)).body;
    assert.equal(result.status, "EXTRACTED");
    assert.equal(result.pages[0].page, 1);
    assert.match(result.pages[0].text, /FICTIONAL/);
    const count = result.pages.length;
    await post(ctx, `/documents/${document.id}/extract`, {}).expect(202);
    await processExtractionJobs();
    assert.equal((await ctx.agent.get(`/api/documents/${document.id}/extraction`)).body.pages
        .length, count);
    const stranger = ctx.session.personas.find((u) => u.role === "client" && u.id !== ctx.session.user.id);
    await switchTo(ctx, stranger.id);
    await ctx.agent.get(`/api/documents/${document.id}/extraction`).expect(403);
});
