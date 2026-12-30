/**
 * The conversation API for the GitHub Pages build, which has no server. It has the
 * same exports and routes as ../shared/api.js, and uses the server's own prompt and
 * turn logic, so replies behave the same in both versions.
 */
import policy from "../../../backend/features/conversation/reply-prompt.md?raw";
import {
  MAX_FILES_PER_SESSION,
  replyTo,
} from "../../../backend/features/conversation/turn.js";
import { claudeEffort } from "../../../backend/features/conversation/model-config.js";
import { conversationFailure } from "../../../backend/features/conversation/errors.js";
import { modelKey, PROVIDERS } from "./model-key.js";
import {
  openStore,
  readSession,
  removeExpired,
  removeSession,
  writeSession,
} from "./session-store.js";

export const browserOnly = true;
const RETENTION_DAYS = 30;

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

// This tab's conversation: { id, revision, turns, reply, completedRequest, files, expires }.
let session = null;

/** Restore this tab's conversation, so its photos can be shown on first render. */
export async function prepare() {
  await openStore();
  await removeExpired();
  try {
    const { sessionId } = JSON.parse(
      sessionStorage.getItem("advdesk-conversation"),
    );
    if (sessionId) session = (await readSession(sessionId)) || null;
  } catch {
    /* No conversation to restore. */
  }
}

export const photoUrl = (_sessionId, fileId) => {
  const file = session?.files[fileId];
  return file && `data:${file.mediaType};base64,${file.data}`;
};

const save = (value) => {
  value.expires = Date.now() + RETENTION_DAYS * 86400000;
  return writeSession(value);
};

function find(id) {
  if (session?.id !== id)
    throw new ApiError(
      "Conversation expired. Your browser text is retained; retry to continue.",
      410,
    );
  return session;
}

function modelConfig() {
  const saved = modelKey();
  if (!saved)
    throw new ApiError(
      "Add your model key to get a reply. Your text is retained.",
      401,
      "MODEL_KEY_NEEDED",
    );
  const { provider, model, key } = saved;
  return provider === "claude"
    ? {
        provider: "anthropic",
        model,
        effort: claudeEffort(model),
        apiKey: key,
      }
    : {
        provider: "openai-compatible",
        model,
        url: `${PROVIDERS.gemini.origin}/v1beta/openai/chat/completions`,
        apiKey: key,
      };
}

// Failures whose server wording points at server settings.
const MESSAGES = {
  MODEL_AUTH_ERROR:
    "Your model key was rejected. Check it under Model key on the home screen. Your text is retained.",
  MODEL_NOT_FOUND:
    "That model is not available for your key. Change it under Model key on the home screen. Your text is retained.",
  CONNECTION_FAILED:
    "Could not reach the model provider. Your text is retained; reconnect and retry.",
};

async function answer({ sessionId, requestId, turns }, signal) {
  const value = find(sessionId);
  // An identical retry returns the same answer, without a second model call.
  if (value.completedRequest?.id === requestId)
    return value.completedRequest.response;
  const model = modelConfig();
  value.turns = turns;
  value.reply = null;
  const revision = ++value.revision;
  save(value);
  let result;
  try {
    result = await replyTo(turns, {
      policy,
      model,
      signal,
      transport: (url, init) => fetch(url, init),
      loadFile: (id) => value.files[id],
    });
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    console.warn("Reply failed:", error.code || error.name);
    const failure = conversationFailure(error);
    throw new ApiError(
      MESSAGES[failure.code] || failure.error,
      503,
      failure.code,
    );
  }
  const response = { ...result, revision };
  // Keep the reply only if the conversation was not changed or deleted meanwhile.
  if (value === session && value.revision === revision) {
    value.reply = result.reply;
    value.completedRequest = { id: requestId, response };
    save(value);
  }
  return response;
}

export async function api(
  path = "",
  { body, signal, method = body ? "POST" : "GET" } = {},
) {
  if (path === "") return answer(body, signal);
  if (path === "/settings")
    return { retentionDays: RETENTION_DAYS, attachments: true };
  if (path === "/session") {
    session = {
      id: crypto.randomUUID(),
      revision: 0,
      turns: [],
      reply: null,
      files: {},
    };
    save(session);
    return { sessionId: session.id, revision: 0 };
  }
  const [, id, files] = path.match(/^\/session\/([^/]+)(\/files)?$/) || [];
  if (!id) throw new ApiError("Not found.", 404);
  if (method === "DELETE") {
    if (session?.id === id) session = null;
    await removeSession(id);
    return {};
  }
  const value = find(id);
  if (files) {
    if (Object.keys(value.files).length >= MAX_FILES_PER_SESSION)
      throw new ApiError(
        "This conversation already holds as many photos as it can.",
        413,
      );
    const fileId = crypto.randomUUID();
    value.files[fileId] = body;
    save(value);
    return { fileId };
  }
  return { turns: value.turns, reply: value.reply, revision: value.revision };
}
