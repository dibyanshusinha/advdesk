/** Which addresses may reach the app, on this computer and in a GitHub codespace. */
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { mountAdvocates } from "../routes/advocates.js";
import { localAccess } from "../middleware/local-access.js";
import { serverConfig } from "../config/server.js";

const forwarded = "demo-3002.app.github.dev";
async function status(forwardedHost, host, origin) {
  const app = express().use(localAccess(3002, forwardedHost));
  app.get("/", (_req, res) => res.sendStatus(200));
  const call = request(app).get("/").set("Host", host);
  return (await (origin ? call.set("Origin", origin) : call)).status;
}

test("outside a codespace only the loopback address is accepted", async () => {
  const local = "127.0.0.1:3002";
  assert.equal(await status(undefined, local, `http://${local}`), 200);
  assert.equal(await status(undefined, forwarded), 403);
  assert.equal(await status(undefined, "localhost:3002"), 403);
  assert.equal(await status(undefined, local, `https://${forwarded}`), 403);
});

test("a codespace also accepts its own forwarded address and no other", async () => {
  for (const host of [forwarded, "localhost:3002"])
    for (const origin of [
      undefined,
      `https://${forwarded}`,
      "http://localhost:3002",
    ])
      assert.equal(await status(forwarded, host, origin), 200);
  assert.equal(await status(forwarded, "other-3002.app.github.dev"), 403);
  assert.equal(
    await status(forwarded, forwarded, "https://other-3002.app.github.dev"),
    403,
  );
});

test("the forwarded address comes from the codespace environment", () => {
  const codespace = {
    CODESPACES: "true",
    CODESPACE_NAME: "demo",
    GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: "app.github.dev",
  };
  const before = { ...process.env };
  try {
    for (const name of Object.keys(codespace)) delete process.env[name];
    assert.equal(serverConfig().forwardedHost, undefined);
    Object.assign(process.env, codespace);
    const { port, host, forwardedHost } = serverConfig();
    assert.equal(host, "127.0.0.1");
    assert.equal(forwardedHost, `demo-${port}.app.github.dev`);
  } finally {
    for (const name of Object.keys(codespace)) {
      if (name in before) process.env[name] = before[name];
      else delete process.env[name];
    }
  }
});

test("the advocate pages are passed to their own server, without admin", async (t) => {
  const seen = [];
  const directory = express().use((req, res) => {
    seen.push(req.headers);
    req.pipe(res.status(201).type("json"));
  });
  const server = await new Promise((resolve) => {
    const value = directory.listen(0, "127.0.0.1", () => resolve(value));
  });
  t.after(() => server.close());
  const { port } = server.address();
  const app = express();
  mountAdvocates(app, port);
  const sent = await request(app)
    .post("/advocates/api/sign-in")
    .set("Origin", "http://127.0.0.1:3002")
    .set("Authorization", "Bearer token")
    .send({ email: "a@example.test" });
  assert.equal(sent.status, 201);
  assert.deepEqual(sent.body, { email: "a@example.test" });
  assert.equal(seen[0].host, `127.0.0.1:${port}`);
  assert.equal(seen[0].origin, undefined);
  assert.equal(seen[0].authorization, "Bearer token");
  for (const path of ["/advocates/admin/", "/advocates/api/admin/profiles"])
    assert.equal((await request(app).get(path)).status, 404);
  assert.equal(seen.length, 1);
});

test("the interview keeps working when the advocates' server is off", async () => {
  const app = express();
  mountAdvocates(app, 1);
  const { status, body } = await request(app).get("/advocates/");
  assert.equal(status, 502);
  assert.match(body.error, /not running/);
});
