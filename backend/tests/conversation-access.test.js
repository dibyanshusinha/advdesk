/** Which addresses may reach the app, on this computer and in a GitHub codespace. */
import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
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
