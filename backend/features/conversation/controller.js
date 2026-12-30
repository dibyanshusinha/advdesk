/**
 * Conversation HTTP API: create, resume and delete a session, share photos, and send a chat turn.
 * Persist accepted text before inference so retries and server restarts do not
 * lose it. Revision checks prevent stale tabs from overwriting newer messages,
 * and assistant turns are accepted only if this server generated them.
 */
import { Router } from "express";
import { randomUUID, createHash } from "node:crypto";
import { createSessionStore } from "../../../db/intake-sessions.js";
import { z } from "zod";
import {
  converse,
  conversationInput,
  CONVERSATION_VERSION,
  MAX_FILES_PER_SESSION,
  prepareMatter,
} from "./conversation.js";
import { matterInput } from "./matter.js";
import { speechKey, visionEnabled } from "./model-config.js";
import { speechInput, streamSpeech } from "./speech.js";
import { conversationFailure } from "./errors.js";

const DAY = 86400000;
const IDLE_CACHE_MS = 10 * 60000;
const MAX_REPLY_HASHES = 2000;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const httpError = (status, message, extra = {}) =>
  Object.assign(new Error(message), { status, ...extra });
// The browser resizes photos first; this bound keeps one upload inside the JSON limit.
export const MAX_FILE_BYTES = 2.5 * 1024 * 1024;
const IMAGE_SIGNATURES = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) =>
    b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex")),
  "image/webp": (b) =>
    b.subarray(0, 4).toString("latin1") === "RIFF" &&
    b.subarray(8, 12).toString("latin1") === "WEBP",
  "image/gif": (b) => b.subarray(0, 4).toString("latin1") === "GIF8",
};
const fileInput = z
  .object({
    mediaType: z.enum(Object.keys(IMAGE_SIGNATURES)),
    kind: z.enum(["photo", "video-frame"]),
    name: z.string().max(200).default(""),
    data: z
      .string()
      .min(1)
      .max(Math.ceil(MAX_FILE_BYTES / 3) * 4)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  })
  .strict();

export function retentionDays() {
  const days = Number(process.env.ADVDESK_INTAKE_RETENTION_DAYS || 30);
  if (!Number.isInteger(days) || days < 1 || days > 90)
    throw new Error("Conversation retention must be between 1 and 90 days");
  return days;
}

export function createConversationController(app) {
  const router = Router();
  // Sessions in use stay in memory so concurrent requests share one object and
  // one lock. Idle entries are dropped by the pruning timer.
  const sessions = new Map();
  app.locals.converse = converse;
  app.locals.prepareMatter = prepareMatter;
  app.locals.streamSpeech = streamSpeech;
  app.locals.speechKey = speechKey;
  const store = (app.locals.sessionStore = createSessionStore());
  const days = retentionDays();
  // Expiry slides forward on every save, so an active conversation never expires mid-use.
  const persist = (value) => {
    value.expires = Date.now() + days * DAY;
    store.save(value);
  };

  function session(id) {
    let value = sessions.get(id);
    if (!value) {
      value = uuid.test(id) ? store.get(id) : undefined;
      if (value) upgrade(value);
    }
    if (!value || Date.now() > value.expires)
      throw httpError(
        410,
        "Conversation expired. Your browser text is retained; start a new session to continue.",
      );
    value.lastUsed = Date.now();
    sessions.set(id, value);
    return value;
  }
  // Bring stored sessions up to date in memory; the next accepted turn persists it.
  function upgrade(value) {
    if (value.engineVersion !== CONVERSATION_VERSION) {
      // Keep historical text/files in storage, but never replay an old intake result.
      value.engineVersion = CONVERSATION_VERSION;
      value.revision++;
      value.draft = null;
      value.completedRequest = null;
      value.requestLedger = {};
    }
    // Sessions saved before reply tracking: trust the replies they already hold.
    if (!Array.isArray(value.replyHashes))
      value.replyHashes = [
        ...(value.turns || [])
          .filter((t) => t.role === "assistant")
          .map((t) => sha256(t.content)),
        ...(value.draft?.reply ? [sha256(value.draft.reply)] : []),
      ];
  }

  router.get("/settings", (_req, res) =>
    res.json({
      retentionDays: days,
      attachments: visionEnabled(),
      naturalVoice: Boolean(app.locals.speechKey()),
    }),
  );

  // Read a reply aloud: raw PCM, sent on as it is generated. Nothing is stored.
  router.post("/speech", async (req, res) => {
    const cancellation = new AbortController();
    res.on("close", () => cancellation.abort());
    try {
      const parsed = speechInput.safeParse(req.body);
      if (!parsed.success)
        throw httpError(400, "This text could not be read aloud.");
      const apiKey = app.locals.speechKey();
      if (!apiKey) throw httpError(404, "The natural voice is not set up.");
      const speech = app.locals.streamSpeech(fetch, {
        ...parsed.data,
        apiKey,
        signal: cancellation.signal,
      });
      for await (const chunk of speech) {
        if (!res.headersSent)
          res
            .type("application/octet-stream")
            .set("Cache-Control", "no-store")
            .set("X-Content-Type-Options", "nosniff");
        res.write(chunk);
      }
      res.end();
    } catch (error) {
      if (cancellation.signal.aborted) return;
      if (!error.status)
        console.error("Speech failed:", error.code || error.name);
      // Part of the audio is already sent: break off so the browser notices.
      if (res.headersSent) return res.destroy();
      res.status(error.status || 503).json({
        error: error.status
          ? error.message
          : "The natural voice is not available right now.",
        code: error.code,
      });
    }
  });

  // Share a photo (or a still frame from a video) for the next message to reference.
  router.post("/session/:id/files", (req, res) => {
    try {
      if (!visionEnabled())
        throw httpError(403, "Photo sharing is turned off for this model.");
      const value = session(req.params.id);
      const parsed = fileInput.safeParse(req.body);
      if (!parsed.success)
        throw httpError(400, "That file could not be read as a photo.");
      const { mediaType, kind, name, data } = parsed.data;
      const buffer = Buffer.from(data, "base64");
      if (
        buffer.length > MAX_FILE_BYTES ||
        !IMAGE_SIGNATURES[mediaType](buffer)
      )
        throw httpError(400, "That file could not be read as a photo.");
      if (store.countFiles(value.id) >= MAX_FILES_PER_SESSION)
        throw httpError(
          413,
          "This conversation already holds as many photos as it can.",
        );
      const id = randomUUID();
      store.addFile({ id, sessionId: value.id, mediaType, kind, name, buffer });
      res.json({ fileId: id });
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  router.get("/session/:id/files/:fileId", (req, res) => {
    try {
      const value = session(req.params.id);
      const file = uuid.test(req.params.fileId)
        ? store.getFile(value.id, req.params.fileId)
        : undefined;
      if (!file) return res.status(404).json({ error: "Not found." });
      res
        .type(file.mediaType)
        .set("Cache-Control", "private, max-age=3600")
        .set("X-Content-Type-Options", "nosniff")
        .send(file.buffer);
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  // Write a matter brief from the conversation. It is returned, not stored: the
  // browser keeps it with the person's own corrections.
  router.post("/session/:id/matter", async (req, res) => {
    const cancellation = new AbortController();
    res.on("close", () => cancellation.abort());
    try {
      const value = session(req.params.id);
      const parsed = matterInput.safeParse(req.body);
      if (!parsed.success)
        throw httpError(400, "This conversation could not be read.");
      const { turns } = parsed.data;
      const known = new Set(value.replyHashes);
      if (
        turns.some(
          (t) => t.role === "assistant" && !known.has(sha256(t.content)),
        )
      )
        throw httpError(
          400,
          "The conversation contains an assistant reply this app did not write.",
          { code: "UNKNOWN_REPLY" },
        );
      const { matter } = await app.locals.prepareMatter(
        { turns },
        fetch,
        (id) => store.getFile(value.id, id),
        cancellation.signal,
      );
      if (!res.destroyed) res.json({ matter });
    } catch (error) {
      if (res.destroyed) return;
      if (error.status)
        return res
          .status(error.status)
          .json({ error: error.message, code: error.code });
      console.error("Matter brief failed:", error.code || error.name);
      res.status(503).json(conversationFailure(error));
    }
  });

  router.post("/session", (_req, res) => {
    const value = {
      id: randomUUID(),
      created: Date.now(),
      revision: 0,
      engineVersion: CONVERSATION_VERSION,
      turns: [],
      files: [],
      replyHashes: [],
      lastUsed: Date.now(),
    };
    persist(value);
    sessions.set(value.id, value);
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
        pending: Boolean(value.running),
        revision: value.revision,
        expiresAt: value.expires,
      });
    } catch (error) {
      res.status(error.status || 500).json({ error: error.message });
    }
  });

  // "New conversation" removes the previous one; nothing else can reach it.
  router.delete("/session/:id", async (req, res) => {
    const id = req.params.id;
    if (!uuid.test(id)) return res.sendStatus(404);
    const running = sessions.get(id)?.running;
    sessions.delete(id);
    if (running) {
      running.cancellation.abort();
      await running.promise.catch(() => {});
    }
    store.delete(id);
    res.sendStatus(204);
  });

  router.post("/", async (req, res) => {
    const fail = (error) => {
      if (res.headersSent || res.destroyed) return;
      if (error.status)
        return res.status(error.status).json({
          error: error.message,
          code: error.code,
          revision: error.revision,
        });
      console.error(
        "Conversation reply failed:",
        error.code || error.name,
        error.message,
      );
      res.status(503).json(conversationFailure(error));
    };
    const send = (body) => {
      if (!res.headersSent && !res.destroyed) res.json(body);
    };
    try {
      const parsed = conversationInput.safeParse(req.body);
      if (!parsed.success)
        throw httpError(
          400,
          "Conversation input is invalid or too long. Your text is retained.",
        );
      const input = parsed.data;
      const value = session(input.sessionId);
      // Photos on the new message must have been shared with this conversation.
      const latest = input.turns.at(-1);
      if (latest.attachments?.some((id) => !store.getFile(value.id, id)))
        throw httpError(
          400,
          "A photo on this message is no longer available. Attach it again.",
          { code: "UNKNOWN_ATTACHMENT" },
        );
      const fingerprint = sha256(JSON.stringify(input.turns));
      const recorded = value.requestLedger?.[input.requestId];
      if (
        recorded &&
        (recorded.fingerprint !== fingerprint ||
          recorded.revision !== value.revision)
      )
        throw httpError(
          409,
          "This request ID belongs to different or older text.",
          {
            code: "REQUEST_REUSED",
            revision: value.revision,
          },
        );
      // An identical retry returns the same answer, without a second model call.
      if (value.completedRequest?.id === input.requestId)
        return send(value.completedRequest.response);
      // The same request is still running (for example after a reload): wait for it.
      if (value.running?.id === input.requestId)
        return send(await value.running.promise);
      // The browser abandoned its latest unanswered request and sent a new one.
      const superseding =
        !recorded &&
        Boolean(input.supersedes) &&
        value.requestLedger?.[input.supersedes]?.revision === value.revision;
      if (value.running) {
        if (!superseding)
          throw httpError(409, "A response is already being prepared.", {
            code: "TURN_BUSY",
            revision: value.revision,
          });
        value.running.cancellation.abort();
        await value.running.promise.catch(() => {});
        if (value.running)
          throw httpError(409, "A response is already being prepared.", {
            code: "TURN_BUSY",
            revision: value.revision,
          });
      }
      if (
        !recorded &&
        !superseding &&
        input.expectedRevision !== value.revision
      )
        throw httpError(
          409,
          "This conversation changed elsewhere. Compare the saved text before continuing.",
          { code: "REVISION_CONFLICT", revision: value.revision },
        );
      const known = new Set(value.replyHashes);
      const unknown = input.turns
        .filter((t) => t.role === "assistant")
        .map((t) => sha256(t.content))
        .filter((hash) => !known.has(hash));
      if (unknown.length) {
        // A fresh session may continue an expired one from the browser's copy.
        // Those replies are recorded as imported rather than generated here.
        if (value.revision !== 0 || value.turns?.length)
          throw httpError(
            400,
            "The conversation contains an assistant reply this app did not write.",
            { code: "UNKNOWN_REPLY" },
          );
        value.importedReplyHashes = unknown;
        value.replyHashes = [...value.replyHashes, ...unknown];
      }

      value.turns = input.turns;
      value.draft = null;
      if (!recorded) value.revision++;
      // Requests for older revisions can never be replayed, so keep only current ones.
      value.requestLedger = Object.fromEntries(
        Object.entries(value.requestLedger || {}).filter(
          ([, entry]) => entry.revision === value.revision,
        ),
      );
      value.requestLedger[input.requestId] = {
        fingerprint,
        revision: value.revision,
      };
      persist(value);

      // The reply is produced even if the browser disconnects, so a reload can
      // collect it. Only a superseding request, a delete or shutdown cancels it.
      const cancellation = new AbortController();
      const transport = (url, init) =>
        fetch(url, {
          ...init,
          signal: init?.signal
            ? AbortSignal.any([init.signal, cancellation.signal])
            : cancellation.signal,
        });
      const running = { id: input.requestId, cancellation };
      value.running = running;
      running.promise = (async () => {
        try {
          const result = await app.locals.converse(input, transport, (id) =>
            store.getFile(value.id, id),
          );
          if (cancellation.signal.aborted)
            throw Object.assign(new Error("Reply cancelled"), {
              name: "AbortError",
            });
          const response = {
            reply: result.reply,
            truncated: Boolean(result.truncated),
            stage: "conversation",
            revision: value.revision,
          };
          value.draft = { reply: result.reply };
          value.completedRequest = { id: input.requestId, response };
          value.replyHashes = [
            ...value.replyHashes,
            sha256(result.reply),
          ].slice(-MAX_REPLY_HASHES);
          if (sessions.get(value.id) === value) persist(value);
          return response;
        } finally {
          // Release before waiters resume; a rejected request never holds this lock.
          if (value.running === running) value.running = null;
        }
      })();
      send(await running.promise);
    } catch (error) {
      fail(error);
    }
  });

  store.prune();
  const pruning = setInterval(() => {
    store.prune();
    const now = Date.now();
    for (const [id, value] of sessions)
      if (
        now > value.expires ||
        (!value.running && now - value.lastUsed > IDLE_CACHE_MS)
      ) {
        value.running?.cancellation.abort();
        sessions.delete(id);
      }
  }, 60000).unref();
  return {
    router,
    close() {
      clearInterval(pruning);
      for (const value of sessions.values())
        value.running?.cancellation.abort();
      store.close();
    },
  };
}
