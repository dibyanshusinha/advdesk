/**
 * Resolve which model answers and how to reach it. Credentials stay on the server.
 * The default is Claude through the Anthropic API; any OpenAI-compatible endpoint
 * (OpenAI, a local Ollama or LM Studio, OpenRouter, a company gateway) also works.
 */
import { SPEECH_ORIGIN } from "./speech.js";

const configError = (message) =>
  Object.assign(new Error(message), { code: "MODEL_CONFIG_ERROR" });

export const PROVIDERS = ["anthropic", "openai-compatible"];
export const DEFAULT_CLAUDE_MODEL = "claude-opus-5-5";

export function modelProvider() {
  const provider = (process.env.ADVDESK_MODEL_PROVIDER || "anthropic")
    .trim()
    .toLowerCase();
  if (!PROVIDERS.includes(provider))
    throw configError(
      `ADVDESK_MODEL_PROVIDER must be one of: ${PROVIDERS.join(", ")}`,
    );
  return provider;
}

export function chatModel() {
  const provider = modelProvider();
  const model = process.env.ADVDESK_MODEL?.trim();
  if (model) return model;
  if (provider === "anthropic") return DEFAULT_CLAUDE_MODEL;
  throw configError("ADVDESK_MODEL is not configured");
}

/**
 * The model the server is configured to use, as model-provider.js expects it:
 * { provider, model, effort } for Claude, or { provider, model, url, apiKey }.
 */
export function serverModel() {
  const provider = modelProvider();
  const model = chatModel();
  return provider === "anthropic"
    ? {
        provider,
        model,
        effort: process.env.ADVDESK_MODEL_EFFORT?.trim() || claudeEffort(model),
      }
    : {
        provider,
        model,
        url: completionUrl(),
        apiKey: process.env.ADVDESK_OPENAI_API_KEY?.trim(),
      };
}

/** Default reasoning effort for Claude models that support it (low, medium, high, xhigh, max). */
export function claudeEffort(model) {
  // Current Claude models accept effort; "medium" suits conversational replies.
  return /^claude-(opus-5|sonnet-5|haiku-5|fable|mythos)/.test(model)
    ? "medium"
    : undefined;
}

export function completionUrl() {
  const raw = process.env.ADVDESK_OPENAI_BASE_URL?.trim();
  if (!raw)
    throw configError(
      "ADVDESK_OPENAI_BASE_URL is required for the openai-compatible provider",
    );
  let base;
  try {
    base = new URL(raw);
  } catch {
    throw configError("Invalid ADVDESK_OPENAI_BASE_URL");
  }
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw configError("Invalid ADVDESK_OPENAI_BASE_URL");
  return `${base.href.replace(/\/+$/, "")}/chat/completions`;
}

/**
 * The key for the natural speaking voice, or undefined to use the browser's own voice.
 * It comes from Google, so a Gemini chat key also works for it.
 */
export function speechKey() {
  const own = process.env.ADVDESK_VOICE_API_KEY?.trim();
  if (own) return own;
  try {
    const model = serverModel();
    if (model.url && new URL(model.url).origin === SPEECH_ORIGIN)
      return model.apiKey || undefined;
  } catch {
    /* The chat reports a model setting that is wrong. */
  }
}

/** Whether the model is sent shared photos (ADVDESK_MODEL_VISION=false turns this off). */
export function visionEnabled() {
  const value = process.env.ADVDESK_MODEL_VISION?.trim().toLowerCase();
  return !["false", "0", "no", "off"].includes(value || "");
}
