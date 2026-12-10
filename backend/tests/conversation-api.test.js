/** HTTP regressions use mocked replies; no hosted inference is consumed. */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { randomUUID } from "node:crypto";
process.env.ADVDESK_CONVERSATION_PORT = "3002";
process.env.ADVDESK_INTAKE_DATABASE = ":memory:";
const { createApp } = await import("../app.js");
const app = await createApp();
after(() => app.locals.close());
const post = (path, body) =>
  request(app).post(path).set("Host", "127.0.0.1:3002").send(body);
const get = (path) => request(app).get(path).set("Host", "127.0.0.1:3002");
const session = async () =>
  (await post("/api/conversation/session", {})).body.sessionId;
const input = (
  sessionId,
  content = "I need help with a payment.",
  expectedRevision = 0,
) => ({
  sessionId,
  requestId: randomUUID(),
  expectedRevision,
  turns: [{ role: "user", content }],
});
const reply = async () => ({ reply: "What was agreed about delivery?" });

test("a conversation turn stays in chat and retries do not duplicate inference", async () => {
  let calls = 0;
  app.locals.converse = async () => {
    calls++;
    return reply();
  };
  const body = input(await session());
  const first = await post("/api/conversation", body);
  assert.equal(first.status, 200);
  assert.equal(first.body.stage, "conversation");
  assert.equal(first.body.ready, undefined);
  assert.deepEqual((await post("/api/conversation", body)).body, first.body);
  assert.equal(calls, 1);
  assert.equal(
    (
      await post("/api/conversation", {
        ...body,
        turns: [{ role: "user", content: "Changed" }],
      })
    ).status,
    409,
  );
});

test("a concurrent rejection cannot release the active request lock", async () => {
  let release, started;
  const waiting = new Promise((resolve) => {
    started = resolve;
  });
  app.locals.converse = async () => {
    started();
    await new Promise((resolve) => {
      release = resolve;
    });
    return reply();
  };
  const id = await session();
  const first = post("/api/conversation", input(id)).then((result) => result);
  await waiting;
  const second = await post("/api/conversation", input(id));
  assert.equal(second.body.code, "TURN_BUSY");
  assert.equal(
    (await post("/api/conversation", input(id))).body.code,
    "TURN_BUSY",
  );
  release();
  assert.equal((await first).status, 200);
});

test("stale edits are rejected and accepted corrections retain transcript history", async () => {
  app.locals.converse = reply;
  const id = await session();
  await post("/api/conversation", input(id, "I paid 80000."));
  assert.equal(
    (await post("/api/conversation", input(id, "I paid 8000."))).body.code,
    "REVISION_CONFLICT",
  );
  assert.equal(
    (await post("/api/conversation", input(id, "Correction: I paid 8000.", 1)))
      .status,
    200,
  );
  const history = app.locals.sessionStore.history(id);
  assert.ok(
    history.some((entry) => entry.turns[0]?.content === "I paid 80000."),
  );
  assert.ok(
    history.some(
      (entry) => entry.turns[0]?.content === "Correction: I paid 8000.",
    ),
  );
});

test("failed replies retain accepted text and the same request can recover", async () => {
  const body = input(await session());
  app.locals.converse = async () => {
    throw new SyntaxError("bad answer");
  };
  assert.equal((await post("/api/conversation", body)).status, 503);
  const saved = await get("/api/conversation/session/" + body.sessionId);
  assert.deepEqual(saved.body.turns, body.turns);
  assert.equal(saved.body.reply, null);
  assert.equal(saved.body.revision, 1);
  app.locals.converse = reply;
  assert.equal((await post("/api/conversation", body)).status, 200);
  assert.equal(
    (await get("/api/conversation/session/" + body.sessionId)).body.revision,
    1,
  );
});

test("uploads, examinations, review, saving and matter routes are absent", async () => {
  for (const path of [
    "evidence",
    "examine",
    "review",
    "save",
    "intake/confirm",
    "intake/export",
    "clarify",
  ])
    assert.equal(
      (await post("/api/conversation/" + path, {})).status,
      404,
      path,
    );
  assert.equal((await get("/api/conversation/matters")).status, 404);
});

test("old sessions retain original files privately while switching to conversation replies", async () => {
  const id = randomUUID();
  app.locals.sessionStore.save({
    id,
    expires: Date.now() + 86400000,
    revision: 3,
    engineVersion: "intake-memory-2",
    turns: [{ role: "user", content: "Original text" }],
    files: [{ id: "record", buffer: Buffer.from("original evidence") }],
    draft: { ready: true, reply: "Review your draft" },
  });
  const saved = await get("/api/conversation/session/" + id);
  assert.equal(saved.status, 200);
  assert.equal(saved.body.revision, 4);
  assert.equal(saved.body.turns[0].content, "Original text");
  assert.equal(saved.body.reply, null);
  assert.equal(saved.body.files, undefined);
  assert.equal(
    app.locals.sessionStore.get(id).files[0].buffer.toString(),
    "original evidence",
  );
});

test("foreign hosts and origins cannot reach private conversations", async () => {
  assert.equal(
    (
      await request(app)
        .post("/api/conversation/session")
        .set("Host", "example.com")
        .send({})
    ).status,
    403,
  );
  assert.equal(
    (
      await request(app)
        .post("/api/conversation/session")
        .set("Host", "127.0.0.1:3002")
        .set("Origin", "https://example.com")
        .send({})
    ).status,
    403,
  );
  for (const path of [
    "/backend/server.js",
    "/db/intake-sessions.js",
    "/env/.env",
  ])
    assert.ok([403, 404].includes((await get(path)).status));
});
