/**
 * The conversation API for the GitHub Pages build, which has no server. It has the
 * same exports and routes as ../shared/api.js, and uses the server's own prompt and
 * turn logic, so replies behave the same in both versions.
 */
import policy from "../../../backend/features/conversation/reply-prompt.md?raw";
import matterPolicy from "../../../backend/features/conversation/matter-prompt.md?raw";
import { writeMatter } from "../../../backend/features/conversation/matter.js";
import {
  MAX_FILES_PER_SESSION,
  replyTo,
} from "../../../backend/features/conversation/turn.js";
import {
  speechInput,
  streamSpeech,
} from "../../../backend/features/conversation/speech.js";
import { claudeEffort } from "../../../backend/features/conversation/model-config.js";
import { conversationFailure } from "../../../backend/features/conversation/errors.js";
import { currentAccess, restoreAccess } from "./access.js";
import { PROVIDERS } from "./providers.js";
import {
  openStore,
  readSession,
  removeExpired,
  removeSession,
  writeSession,
} from "./store.js";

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

/** Restore the login and this tab's conversation before the first render. */
export async function prepare() {
  await openStore();
  await Promise.all([restoreAccess(), removeExpired()]);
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
  const { provider, model, apiKey } = currentAccess();
  return provider === "claude"
    ? {
        provider: "anthropic",
        model,
        effort: claudeEffort(model),
        apiKey,
      }
    : {
        provider: "openai-compatible",
        model,
        url: `${PROVIDERS.gemini.origin}/v1beta/openai/chat/completions`,
        apiKey,
      };
}

// Failures whose server wording points at server settings.
const MESSAGES = {
  MODEL_AUTH_ERROR:
    "The provider rejected this page's API key. Update the ADVDESK_PAGES_API_KEY secret on GitHub and publish again. Your text is retained.",
  MODEL_NOT_FOUND:
    "The model set for this page is not available. Check ADVDESK_PAGES_MODEL on GitHub. Your text is retained.",
  CONNECTION_FAILED:
    "Could not reach the model provider. Your text is retained; reconnect and retry.",
};

const modelOptions = (value, model, prompt, signal) => ({
  policy: prompt,
  model,
  signal,
  transport: (url, init) => fetch(url, init),
  loadFile: (id) => value.files[id],
});

function readable(error, signal) {
  if (signal?.aborted) return signal.reason;
  console.warn("Model request failed:", error.code || error.name);
  const failure = conversationFailure(error);
  return new ApiError(
    MESSAGES[failure.code] || failure.error,
    503,
    failure.code,
  );
}

async function matter(value, { turns }, signal) {
  try {
    return await writeMatter(
      turns,
      modelOptions(value, modelConfig(), matterPolicy, signal),
    );
  } catch (error) {
    throw readable(error, signal);
  }
}

async function answer({ sessionId, requestId, turns, language }, signal) {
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
      ...modelOptions(value, model, policy, signal),
      language,
    });
  } catch (error) {
    throw readable(error, signal);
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

/** Speech for one reply, straight from the provider this page already uses. */
export const speech = (body, signal) =>
  streamSpeech((url, init) => fetch(url, init), {
    ...speechInput.parse(body),
    apiKey: currentAccess().apiKey,
    signal,
  });

export async function api(
  path = "",
  { body, signal, method = body ? "POST" : "GET" } = {},
) {
  if (path === "") return answer(body, signal);
  if (path === "/settings")
    return {
      retentionDays: RETENTION_DAYS,
      attachments: true,
      naturalVoice: currentAccess()?.provider === "gemini",
    };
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
  const [, id, part] =
    path.match(/^\/session\/([^/]+)(\/files|\/matter)?$/) || [];
  if (!id) throw new ApiError("Not found.", 404);
  if (method === "DELETE") {
    if (session?.id === id) session = null;
    await removeSession(id);
    return {};
  }
  const value = find(id);
  if (part === "/matter") return matter(value, body, signal);
  if (part === "/files") {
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
