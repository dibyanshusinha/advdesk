/**
 * Model adapters for text and photos. Each returns { content, truncated } or throws an
 * error with a stable `code`; raw provider responses and credentials stay here.
 */
import Anthropic from "@anthropic-ai/sdk";
import { serverModel } from "./model-config.js";

export const MAX_REPLY_TOKENS = 16000;
const failure = (code, message, cause) =>
  Object.assign(new Error(message, { cause }), { code });

/**
 * Ask a model for the next reply: the server's configured one unless `config` is given.
 * `system` is the policy text; `messages` alternate user/assistant turns.
 */
export async function requestCompletion(
  transport,
  { system, messages, signal },
  config = serverModel(),
) {
  const request = { ...config, system, messages, signal };
  return config.provider === "anthropic"
    ? requestClaude(transport, request)
    : requestOpenAICompatible(transport, request);
}

// Models that accept server-side refusal fallbacks ("default" routes by category).
const FALLBACK_MODELS =
  /^claude-(fable-5-[12]|mythos-5-[12]|opus-5(-5)?|sonnet-5-5)$/;

async function requestClaude(
  transport,
  { model, effort, apiKey, system, messages, signal },
) {
  // Without a key the SDK reads ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an
  // `ant auth login` profile. A given key is the person's own, used in their browser.
  const client = new Anthropic({
    fetch: transport,
    maxRetries: 2,
    ...(apiKey ? { apiKey, dangerouslyAllowBrowser: true } : {}),
  });
  const fallbacks = FALLBACK_MODELS.test(model);
  let response;
  try {
    response = await client.beta.messages.create(
      {
        model,
        max_tokens: MAX_REPLY_TOKENS,
        // The policy never changes, so it is cached across turns.
        system: [
          { type: "text", text: system, cache_control: { type: "ephemeral" } },
        ],
        messages: messages.map(({ role, content }) => ({
          role,
          content: Array.isArray(content)
            ? content.map((part) =>
                part.type === "image"
                  ? {
                      type: "image",
                      source: {
                        type: "base64",
                        media_type: part.mediaType,
                        data: part.data,
                      },
                    }
                  : part,
              )
            : content,
        })),
        ...(effort ? { output_config: { effort } } : {}),
        // If a safety classifier declines, retry on a suitable model in the same call.
        ...(fallbacks
          ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }
          : {}),
      },
      { signal },
    );
  } catch (error) {
    throw classifyClaudeError(error);
  }
  if (response.stop_reason === "refusal")
    throw failure("MODEL_REFUSAL", "The model declined this request");
  const content = response.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
  if (!content.trim())
    throw failure("MODEL_EMPTY_RESPONSE", "The model returned no answer");
  return { content, truncated: response.stop_reason === "max_tokens" };
}

function classifyClaudeError(error) {
  // Abort and timeout keep their names so errors.js reports them as timeouts.
  if (error instanceof Anthropic.APIUserAbortError)
    return Object.assign(new Error("Request cancelled"), {
      name: "AbortError",
    });
  if (error instanceof Anthropic.APIConnectionTimeoutError)
    return Object.assign(new Error("Request timed out"), {
      name: "TimeoutError",
    });
  if (error instanceof Anthropic.APIConnectionError)
    return failure(
      "CONNECTION_FAILED",
      "Could not reach the Claude API",
      error,
    );
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  )
    return failure(
      "MODEL_AUTH_ERROR",
      "Claude API credentials rejected",
      error,
    );
  if (error instanceof Anthropic.NotFoundError)
    return failure("MODEL_NOT_FOUND", "Claude model not found", error);
  if (error instanceof Anthropic.APIError && [503, 529].includes(error.status))
    return failure("MODEL_BUSY", "Claude API overloaded", error);
  if (error instanceof Anthropic.RateLimitError)
    return failure("MODEL_RATE_LIMIT", "Claude API rate limit", error);
  if (error instanceof Anthropic.APIError) {
    if (error.status === 402 || error.type === "billing_error")
      return failure("MODEL_QUOTA_EXHAUSTED", "Claude API billing", error);
    return failure(
      "MODEL_HTTP_ERROR",
      `Claude API request failed (HTTP ${error.status ?? "stream"})`,
      error,
    );
  }
  // Missing credentials surface as a plain Error from the SDK constructor or request.
  if (/api[_ ]?key|auth/i.test(error?.message || ""))
    return failure("MODEL_AUTH_ERROR", "Claude API credentials missing", error);
  return error;
}

async function requestOpenAICompatible(
  transport,
  { model, url, apiKey: key, system, messages, signal },
) {
  // `store` is OpenAI's own field; other providers (Gemini, for one) reject it.
  const openai = new URL(url).hostname === "api.openai.com";
  const response = await transport(url, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        ...messages.map(({ role, content }) => ({
          role,
          content: Array.isArray(content)
            ? content.map((part) =>
                part.type === "image"
                  ? {
                      type: "image_url",
                      image_url: {
                        url: `data:${part.mediaType};base64,${part.data}`,
                      },
                    }
                  : part,
              )
            : content,
        })),
      ],
      ...(openai ? { store: false } : {}),
      stream: false,
      max_tokens: MAX_REPLY_TOKENS,
    }),
  });
  if (!response.ok) {
    let quota = false,
      badKey = false;
    // Gemini reports a wrong key as 400 rather than 401.
    if (response.status === 400)
      badKey = /API_KEY_INVALID|API key not valid|valid API key/i.test(
        await response.text().catch(() => ""),
      );
    if (response.status === 429) {
      try {
        const detail = await response.json();
        quota =
          detail.error?.type === "insufficient_quota" ||
          ["insufficient_quota", "credit_balance_exhausted"].includes(
            detail.error?.code,
          );
      } catch {
        /* Keep the HTTP failure even if its body cannot be read. */
      }
    }
    const code =
      badKey || response.status === 401 || response.status === 403
        ? "MODEL_AUTH_ERROR"
        : response.status === 429
          ? quota
            ? "MODEL_QUOTA_EXHAUSTED"
            : "MODEL_RATE_LIMIT"
          : response.status === 404
            ? "MODEL_NOT_FOUND"
            : response.status === 503 || response.status === 529
              ? "MODEL_BUSY"
              : "MODEL_HTTP_ERROR";
    throw failure(code, `Model request failed (HTTP ${response.status})`);
  }
  const result = await response.json();
  const choice = result.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === "content_filter")
    throw failure("MODEL_REFUSAL", "The model declined this request");
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw failure("MODEL_EMPTY_RESPONSE", "The model returned no answer");
  // Providers differ ("stop", "end_turn", null); only a length stop is special.
  const truncated = ["length", "max_tokens"].includes(choice.finish_reason);
  return { content, truncated };
}
