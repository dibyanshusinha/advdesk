import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import supertest from "supertest";
const temp = mkdtempSync(join(tmpdir(), "advdesk-auth-"));
process.env.DATA_DIR = temp;
process.env.NODE_ENV = "test";
process.env.APP_MODE = "demo";
process.env.OTP_PEPPER = "test-only-pepper-32-characters-for-fixtures";
Object.assign(process.env, {
    ADVDESK_WHATSAPP_TOKEN: "fixture-token",
    ADVDESK_WHATSAPP_PHONE_NUMBER_ID: "12345",
    ADVDESK_WHATSAPP_OTP_TEMPLATE: "advdesk_login",
    ADVDESK_WHATSAPP_LANGUAGE: "en",
    ADVDESK_WHATSAPP_API_VERSION: "v25.0",
    ADVDESK_WHATSAPP_ACCOUNT_SCOPE_CONFIRMED: "true",
    ADVDESK_WHATSAPP_SEND_ENABLED: "true",
});
const { createApp } = await import("../app/create-app.js");
const { get, list, update, db } = await import("../../database/index.js");
const app = createApp();
const originalFetch = globalThis.fetch;
let codes = [];
let failSend = false;
globalThis.fetch = async (_url, options) => {
    if (failSend)
        return new Response("{}", { status: 503 });
    const body = JSON.parse(String(options?.body));
    codes.push(body.template.components[0].parameters[0].text);
    return new Response(JSON.stringify({ messages: [{ id: "fixture-message" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
};
after(() => {
    globalThis.fetch = originalFetch;
    db.close();
    rmSync(temp, { recursive: true, force: true });
});
let phoneIndex = 10;
const request = (agent, phone = `+199900000${phoneIndex++}`) => agent.post("/api/auth/otp/request").send({
    phone,
    name: "Synthetic authentication test",
    role: "client",
    consent: true,
});
test("WhatsApp OTP challenge invalid, superseded, expired and replayed codes; concurrent consumption", async () => {
    const agent = supertest.agent(app);
    const first = await request(agent, "+19990000001").expect(200);
    const firstCode = codes.at(-1);
    assert.ok(!JSON.stringify(first.body).includes(firstCode));
    const second = await request(agent, "+19990000001").expect(200);
    const secondCode = codes.at(-1);
    await agent
        .post("/api/auth/otp/verify")
        .send({ challengeId: first.body.challengeId, code: firstCode })
        .expect(400);
    await agent
        .post("/api/auth/otp/verify")
        .send({
        challengeId: second.body.challengeId,
        code: secondCode === "000000" ? "000001" : "000000",
    })
        .expect(400);
    const outcomes = await Promise.all([
        agent
            .post("/api/auth/otp/verify")
            .send({ challengeId: second.body.challengeId, code: secondCode }),
        agent
            .post("/api/auth/otp/verify")
            .send({ challengeId: second.body.challengeId, code: secondCode }),
    ]);
    assert.deepEqual(outcomes.map((x) => x.status).sort(), [200, 400]);
    assert.equal(list("user", "live").filter((u) => u.phone === "+19990000001").length, 1);
    const verified = outcomes.find((x) => x.status === 200).body;
    assert.ok(!JSON.stringify(verified).includes("fixture-token"));
    const m = await agent
        .post("/api/matters")
        .set("X-CSRF-Token", verified.csrf)
        .send({
        title: "Persisted unknown issue",
        narrative: "A fictional issue needing review",
        categories: ["unfamiliar"],
        consent: true,
    })
        .expect(201);
    const matches = (await agent.get(`/api/matters/${m.body.matter.id}/matches`).expect(200)).body;
    assert.equal(matches.candidates.length, 0);
    assert.match(matches.message, /No eligible/);
    await agent
        .post("/api/auth/logout")
        .set("X-CSRF-Token", verified.csrf)
        .send({})
        .expect(200);
    await agent.get(`/api/matters/${m.body.matter.id}`).expect(401);
    const again = await request(agent, "+19990000001").expect(200);
    await agent
        .post("/api/auth/otp/verify")
        .send({ challengeId: again.body.challengeId, code: codes.at(-1) })
        .expect(200);
    await agent.get(`/api/matters/${m.body.matter.id}`).expect(200);
    const expired = await request(agent).expect(200);
    update(expired.body.challengeId, {
        expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    await agent
        .post("/api/auth/otp/verify")
        .send({ challengeId: expired.body.challengeId, code: codes.at(-1) })
        .expect(400);
});
test("provider send failure does not authenticate or leave usable challenge", async () => {
    failSend = true;
    const agent = supertest.agent(app);
    const response = await request(agent, "+19990000003").expect(503);
    assert.match(response.body.error.message, /unavailable/);
    const challenge = list("challenge", "live").find((c) => c.phone === "+19990000003");
    assert.equal(challenge?.superseded, true);
    await agent.get("/api/session").expect(401);
    failSend = false;
});
test("OTP resend limits aggregate by phone and do not reset attempts", async () => {
    const agent = supertest.agent(app); // isolate IP quota so this test measures the phone bucket
    db.prepare("DELETE FROM records WHERE kind='rate' AND json_extract(data,'$.key') LIKE 'otp-ip:%'").run();
    for (let i = 0; i < 5; i++)
        await request(agent, "+19990000004").expect(200);
    await request(agent, "+19990000004").expect(429);
    const final = list("challenge", "live")
        .filter((c) => c.phone === "+19990000004")
        .at(-1);
    for (let i = 0; i < 5; i++)
        await agent
            .post("/api/auth/otp/verify")
            .send({ challengeId: final.id, code: "000000" })
            .expect(400);
    await agent
        .post("/api/auth/otp/verify")
        .send({ challengeId: final.id, code: codes.at(-1) })
        .expect(400);
    assert.equal(get(final.id)?.attempts, 5);
});
test("live operations require authenticator MFA and reject replay", async () => {
    db.prepare("DELETE FROM records WHERE kind='rate'").run();
    const agent = supertest.agent(app);
    const request1 = await request(agent, "+19990000008").expect(200);
    const login = await agent
        .post("/api/auth/otp/verify")
        .send({ challengeId: request1.body.challengeId, code: codes.at(-1) })
        .expect(200);
    const userId = login.body.user.id;
    update(userId, { role: "ops" });
    const session = await agent.get("/api/session").expect(200);
    assert.equal(session.body.mfaRequired, true);
    await agent.get("/api/dashboard").expect(403);
    const { TOTP } = await import("otpauth");
    const totp = new TOTP({ secret: "JBSWY3DPEHPK3PXP", digits: 6, period: 30 });
    process.env.ADVDESK_OPS_MFA_SECRETS = JSON.stringify({
        [userId]: "JBSWY3DPEHPK3PXP",
    });
    await agent
        .post("/api/auth/mfa")
        .set("X-CSRF-Token", session.body.csrf)
        .send({ code: "000000" })
        .expect(400);
    const result = await agent
        .post("/api/auth/mfa")
        .set("X-CSRF-Token", session.body.csrf)
        .send({ code: totp.generate() })
        .expect(200);
    assert.equal(result.body.mfaRequired, false);
    await agent.get("/api/dashboard").expect(200);
    await agent
        .post("/api/auth/mfa")
        .set("X-CSRF-Token", session.body.csrf)
        .send({ code: totp.generate() })
        .expect(400);
});
