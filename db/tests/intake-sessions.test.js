import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSessionStore } from "../intake-sessions.js";

test("working text and original evidence survive process restart without exposing stored bytes in metadata", async () => {
  const root = await mkdtemp(join(tmpdir(), "advdesk-intake-"));
  const path = join(root, "intake.sqlite");
  try {
    let store = createSessionStore(path);
    store.save({
      id: "test",
      expires: Date.now() + 10000,
      revision: 1,
      turns: [{ role: "user", content: "Original account" }],
      files: [{ id: "record", buffer: Buffer.from("original evidence") }],
      inFlight: true,
    });
    store.close();
    store = createSessionStore(path);
    const loaded = store.get("test");
    assert.equal(loaded.turns[0].content, "Original account");
    assert.equal(loaded.files[0].buffer.toString(), "original evidence");
    assert.equal(loaded.files[0].bytes, undefined);
    assert.equal(loaded.inFlight, undefined);
    store.delete("test");
    assert.equal(store.get("test"), undefined);
    store.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
test("expired sessions cannot be resumed", () => {
  const store = createSessionStore(":memory:");
  store.save({
    id: "expired",
    expires: Date.now() - 1,
    revision: 0,
    files: [],
  });
  assert.equal(store.get("expired"), undefined);
  store.prune();
  store.close();
});
test("corrections retain the original transcript revision", () => {
  const store = createSessionStore(":memory:");
  const base = { id: "account", expires: Date.now() + 10000, files: [] };
  store.save({
    ...base,
    revision: 1,
    turns: [{ role: "user", content: "Paid 80000" }],
  });
  store.save({
    ...base,
    revision: 2,
    turns: [{ role: "user", content: "Correction: paid 8000" }],
  });
  assert.deepEqual(
    store.history("account").map((h) => h.turns[0].content),
    ["Paid 80000", "Correction: paid 8000"],
  );
  store.close();
});

test("legacy intake memory and history remain readable after restart", async () => {
  const root = await mkdtemp(join(tmpdir(), "advdesk-memory-"));
  const path = join(root, "intake.sqlite");
  try {
    let store = createSessionStore(path);
    const memory = {
      version: "universal-memory-1",
      requirements: [
        {
          id: "investigation-1",
          subjectId: "lockout",
          key: "basis",
          investigation: "unknown",
          sources: [{ turn: 2, quote: "I don't know" }],
        },
      ],
    };
    store.save({
      id: "universal",
      expires: Date.now() + 10000,
      revision: 1,
      files: [],
      draft: null,
      interviewMemory: { ready: false, universalMemory: memory },
      investigationHistory: [
        { revision: 1, decision: { selectedIntent: "investigation-1" } },
      ],
    });
    store.close();
    store = createSessionStore(path);
    const loaded = store.get("universal");
    assert.equal(loaded.draft, null);
    assert.deepEqual(loaded.interviewMemory.universalMemory, memory);
    assert.equal(
      loaded.investigationHistory[0].decision.selectedIntent,
      "investigation-1",
    );
    store.close();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("appended turns do not copy the transcript; edits keep the full prior version", () => {
  const store = createSessionStore(":memory:");
  const base = { id: "growth", expires: Date.now() + 10000, files: [] };
  const turns = [];
  for (let revision = 1; revision <= 20; revision++) {
    turns.push({ role: "user", content: `Message ${revision}` });
    store.save({ ...base, revision, turns: [...turns] });
  }
  assert.equal(store.history("growth").length, 1);
  store.save({
    ...base,
    revision: 21,
    turns: [{ role: "user", content: "Rewritten" }],
  });
  const history = store.history("growth");
  assert.equal(history.length, 3);
  assert.equal(history[1].turns.length, 20);
  assert.equal(history[2].turns[0].content, "Rewritten");
  store.close();
});
