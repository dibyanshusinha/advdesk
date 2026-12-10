/**
 * Conversation-only HTTP API: create/resume a session and send a chat turn.
 * Persist accepted text before inference so retries and server restarts do not
 * lose it. Revision checks prevent stale tabs from overwriting newer messages.
 */
import { Router } from "express";
import { randomUUID, createHash } from "node:crypto";
import { createSessionStore } from "../../../db/intake-sessions.js";
import {
  converse,
  conversationInput,
  CONVERSATION_VERSION,
} from "./conversation.js";
import { conversationFailure } from "./errors.js";

export function createConversationController(app) {
  const router = Router();
  const sessions = new Map();
  app.locals.converse = converse;
  app.locals.sessionStore = createSessionStore();
  const retention =
    Number(process.env.ADVDESK_INTAKE_RETENTION_DAYS || 30) * 86400000;
  if (
    !Number.isFinite(retention) ||
    retention < 86400000 ||
    retention > 90 * 86400000
  )
    throw new Error("Conversation retention must be between 1 and 90 days");
  const persist = (session) => app.locals.sessionStore.save(session);
  function session(id) {
    const value = sessions.get(id) || app.locals.sessionStore.get(id);
    if (!value || Date.now() > value.expires)
      throw Object.assign(
        new Error(
          "Conversation expired. Your browser text is retained; start a new session to continue.",
        ),
        { status: 410 },
      );
    sessions.set(id, value);
    if (value.engineVersion !== CONVERSATION_VERSION) {
      // Keep historical text/files in storage, but never replay an old intake result.
      value.engineVersion = CONVERSATION_VERSION;
      value.revision++;
      value.draft = null;
      value.completedRequest = null;
      value.requestLedger = {};
      persist(value);
    }
    return value;
  }
  router.post("/session", (_req, res) => {
    const value = {
      id: randomUUID(),
      created: Date.now(),
      expires: Date.now() + retention,
      revision: 0,
      engineVersion: CONVERSATION_VERSION,
      turns: [],
      files: [],
    };
    sessions.set(value.id, value);
    persist(value);
    res.json({
      sessionId: value.id,
      revision: value.revision,
      expiresAt: value.expires,
    });
  });
  router.get("/session/:id", (req, res) => {
    try {
      const value = session(req.params.id);
      res.json({
        turns: value.turns || [],
        reply: value.draft?.reply || null,
        revision: value.revision,
        expiresAt: value.expires,
      });
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });
  router.post("/", async (req, res) => {
    let value,
      ownsLock = false;
    try {
      const parsed = conversationInput.safeParse(req.body);
      if (!parsed.success)
        return res.status(400).json({
          error:
            "Conversation input is invalid or too long. Your text is retained.",
        });
      const input = parsed.data;
      value = session(input.sessionId);
      const fingerprint = createHash("sha256")
        .update(JSON.stringify(input.turns))
        .digest("hex");
      const recorded = value.requestLedger?.[input.requestId];
      if (
        recorded &&
        (recorded.fingerprint !== fingerprint ||
          recorded.revision !== value.revision)
      )
        return res.status(409).json({
          error: "This request ID belongs to different or older text.",
          code: "REQUEST_REUSED",
          revision: value.revision,
        });
      // An identical retry returns the same answer, without a second model call.
      if (value.completedRequest?.id === input.requestId)
        return res.json(value.completedRequest.response);
      if (value.inFlight)
        return res.status(409).json({
          error: "A response is already being prepared.",
          code: "TURN_BUSY",
          revision: value.revision,
        });
      if (!recorded && input.expectedRevision !== value.revision)
        return res.status(409).json({
          error:
            "This conversation changed elsewhere. Compare the saved text before continuing.",
          code: "REVISION_CONFLICT",
          revision: value.revision,
        });
      if (!recorded && Object.keys(value.requestLedger || {}).length >= 1000)
        return res
          .status(413)
          .json({ error: "Start a new conversation to continue." });
      value.inFlight = true;
      ownsLock = true;
      const cancellation = new AbortController();
      value.cancellation = cancellation;
      res.on("close", () => {
        if (!res.writableEnded) cancellation.abort();
      });
      value.turns = input.turns;
      value.draft = null;
      if (!recorded) value.revision++;
      value.requestLedger = {
        ...value.requestLedger,
        [input.requestId]: { fingerprint, revision: value.revision },
      };
      persist(value);
      const transport = (url, init) =>
        fetch(url, {
          ...init,
          signal: AbortSignal.any([init.signal, cancellation.signal]),
        });
      const result = await app.locals.converse(input, transport);
      if (cancellation.signal.aborted) return;
      const response = {
        reply: result.reply,
        stage: "conversation",
        revision: value.revision,
      };
      value.draft = { reply: result.reply };
      value.completedRequest = { id: input.requestId, response };
      persist(value);
      res.json(response);
    } catch (error) {
      if (res.destroyed) return;
      const failure = error.status
        ? { error: error.message }
        : conversationFailure(error);
      res.status(error.status || 503).json(failure);
    } finally {
      // A rejected concurrent request must never release the active request's lock.
      if (ownsLock) {
        value.inFlight = false;
        delete value.cancellation;
      }
    }
  });
  app.locals.sessionStore.prune();
  const pruning = setInterval(() => {
    app.locals.sessionStore.prune();
    for (const [id, value] of sessions)
      if (Date.now() > value.expires) {
        value.cancellation?.abort();
        sessions.delete(id);
      }
  }, 60000).unref();
  return {
    router,
    close() {
      clearInterval(pruning);
      for (const value of sessions.values()) value.cancellation?.abort();
      app.locals.sessionStore.close();
    },
  };
}
