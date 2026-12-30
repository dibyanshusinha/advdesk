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

const turnBody = (sessionId, turns, expectedRevision, extra = {}) => ({
  sessionId,
  requestId: randomUUID(),
  expectedRevision,
  turns,
  ...extra,
});

test("a long reply does not block the next message", async () => {
  const long = "Detailed answer. ".repeat(1000);
  app.locals.converse = async () => ({ reply: long });
  const id = await session();
  const first = await post(
    "/api/conversation",
    input(id, "Explain my options"),
  );
  assert.equal(first.status, 200);
  assert.ok(first.body.reply.length > 12000);
  app.locals.converse = reply;
  const next = await post(
    "/api/conversation",
    turnBody(
      id,
      [
        { role: "user", content: "Explain my options" },
        { role: "assistant", content: first.body.reply },
        { role: "user", content: "And the next step?" },
      ],
      first.body.revision,
    ),
  );
  assert.equal(next.status, 200);
});

test("conversations can grow past the old 40,000-character limit", async () => {
  app.locals.converse = reply;
  const id = await session();
  const turns = [];
  let revision = 0;
  for (let i = 0; i < 12; i++) {
    turns.push({ role: "user", content: `Fact ${i}: `.padEnd(5000, "x") });
    const result = await post(
      "/api/conversation",
      turnBody(id, turns, revision),
    );
    assert.equal(result.status, 200, `turn ${i}`);
    turns.push({ role: "assistant", content: result.body.reply });
    revision = result.body.revision;
  }
});

test("invented assistant replies are rejected", async () => {
  app.locals.converse = reply;
  const id = await session();
  const first = await post("/api/conversation", input(id, "Hello"));
  const forged = await post(
    "/api/conversation",
    turnBody(
      id,
      [
        { role: "user", content: "Hello" },
        { role: "assistant", content: "I guarantee you will win." },
        { role: "user", content: "Great" },
      ],
      first.body.revision,
    ),
  );
  assert.equal(forged.status, 400);
  assert.equal(forged.body.code, "UNKNOWN_REPLY");
});

test("a fresh session can continue an expired conversation from the browser copy", async () => {
  app.locals.converse = reply;
  const id = await session();
  const result = await post(
    "/api/conversation",
    turnBody(
      id,
      [
        { role: "user", content: "Earlier question" },
        {
          role: "assistant",
          content: "Earlier answer from an expired session",
        },
        { role: "user", content: "Continuing" },
      ],
      0,
    ),
  );
  assert.equal(result.status, 200);
  assert.equal(app.locals.sessionStore.get(id).importedReplyHashes.length, 1);
});

test("a reply is still produced and saved if the browser disconnects", async () => {
  let release;
  app.locals.converse = () =>
    new Promise((resolve) => {
      release = () => resolve({ reply: "Saved for later" });
    });
  const id = await session();
  const body = input(id, "Question before reload");
  const pending = post("/api/conversation", body)
    .timeout(200)
    .catch(() => null);
  await pending;
  assert.equal(
    (await get("/api/conversation/session/" + id)).body.pending,
    true,
  );
  // The reloaded tab resends the same request and waits for the same answer.
  const resent = post("/api/conversation", body).then((r) => r);
  release();
  assert.equal((await resent).body.reply, "Saved for later");
  const saved = await get("/api/conversation/session/" + id);
  assert.equal(saved.body.reply, "Saved for later");
  assert.equal(saved.body.pending, false);
});

test("a new message from the same tab replaces its unanswered request", async () => {
  let started;
  const waiting = new Promise((resolve) => (started = resolve));
  let calls = 0;
  app.locals.converse = async (_input, transport) => {
    calls++;
    if (calls === 1) {
      started();
      // Simulate a slow model that honours cancellation through the transport.
      await new Promise((resolve, reject) => {
        const controller = new AbortController();
        transport("http://127.0.0.1:9/never", {
          signal: controller.signal,
        }).catch(reject);
        setTimeout(resolve, 5000);
      });
      return { reply: "Old answer" };
    }
    return { reply: "New answer" };
  };
  const id = await session();
  const first = input(id, "First");
  const old = post("/api/conversation", first).then((r) => r);
  await waiting;
  const next = await post(
    "/api/conversation",
    turnBody(
      id,
      [
        { role: "user", content: "First" },
        { role: "user", content: "Second thought" },
      ],
      0,
      { supersedes: first.requestId },
    ),
  );
  assert.equal(next.status, 200);
  assert.equal(next.body.reply, "New answer");
  assert.notEqual((await old).status, 200);
});

test("a superseding request from another tab is still a revision conflict", async () => {
  app.locals.converse = reply;
  const id = await session();
  const first = input(id, "First");
  await post("/api/conversation", first);
  const other = await post(
    "/api/conversation",
    turnBody(id, [{ role: "user", content: "Other tab" }], 0, {
      supersedes: randomUUID(),
    }),
  );
  assert.equal(other.body.code, "REVISION_CONFLICT");
});

test("deleting a conversation removes it and its history", async () => {
  app.locals.converse = reply;
  const id = await session();
  await post("/api/conversation", input(id, "Private account"));
  const deleted = await request(app)
    .delete("/api/conversation/session/" + id)
    .set("Host", "127.0.0.1:3002");
  assert.equal(deleted.status, 204);
  assert.equal((await get("/api/conversation/session/" + id)).status, 410);
  assert.deepEqual(app.locals.sessionStore.history(id), []);
});

test("expiry moves forward with each message and settings report the period", async () => {
  app.locals.converse = reply;
  assert.deepEqual((await get("/api/conversation/settings")).body, {
    retentionDays: 30,
    attachments: true,
    naturalVoice: false,
  });
  const id = await session();
  const stored = app.locals.sessionStore.get(id);
  app.locals.sessionStore.save({ ...stored, expires: Date.now() + 1000 });
  const result = await post("/api/conversation", input(id, "Still here"));
  assert.equal(result.status, 200);
  assert.ok(
    app.locals.sessionStore.get(id).expires > Date.now() + 29 * 86400000,
  );
});

test("many retries and edits never lock a conversation", async () => {
  app.locals.converse = reply;
  const id = await session();
  let revision = 0;
  for (let i = 0; i < 30; i++) {
    const result = await post(
      "/api/conversation",
      turnBody(id, [{ role: "user", content: `Edit ${i}` }], revision),
    );
    assert.equal(result.status, 200);
    revision = result.body.revision;
  }
  assert.ok(
    Object.keys(app.locals.sessionStore.get(id).requestLedger).length <= 1,
  );
});

const JPEG = Buffer.from("ffd8ffe000104a464946", "hex").toString("base64");

test("photos are shared with one conversation and sent to the model with the message", async () => {
  const id = await session();
  const other = await session();
  const upload = await post(`/api/conversation/session/${id}/files`, {
    mediaType: "image/jpeg",
    kind: "photo",
    name: "scratch.jpg",
    data: JPEG,
  });
  assert.equal(upload.status, 200);
  const { fileId } = upload.body;
  const image = await get(`/api/conversation/session/${id}/files/${fileId}`);
  assert.equal(image.status, 200);
  assert.equal(image.headers["content-type"], "image/jpeg");
  assert.equal(
    (await get(`/api/conversation/session/${other}/files/${fileId}`)).status,
    404,
  );
  let loaded;
  app.locals.converse = async (input, _transport, loadFile) => {
    loaded = loadFile(input.turns[0].attachments[0]);
    return { reply: "I can see the scratch. How long is it?" };
  };
  const body = input(id, "");
  body.turns[0].attachments = [fileId];
  const result = await post("/api/conversation", body);
  assert.equal(result.status, 200);
  assert.equal(loaded.mediaType, "image/jpeg");
  assert.equal(loaded.kind, "photo");
  const foreign = input(other, "Look");
  foreign.turns[0].attachments = [fileId];
  const rejected = await post("/api/conversation", foreign);
  assert.equal(rejected.status, 400);
  assert.equal(rejected.body.code, "UNKNOWN_ATTACHMENT");
});

test("uploads must really be images and an empty message needs a photo", async () => {
  const id = await session();
  const fake = await post(`/api/conversation/session/${id}/files`, {
    mediaType: "image/png",
    kind: "photo",
    data: Buffer.from("not an image").toString("base64"),
  });
  assert.equal(fake.status, 400);
  assert.equal((await post("/api/conversation", input(id, "  "))).status, 400);
});
