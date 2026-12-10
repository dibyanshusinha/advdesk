/** Text-only OmniRoute adapter. Credentials and raw provider errors stay on the server. */
import { completionUrl } from "./model-config.js";
const failure = (code, message) => Object.assign(new Error(message), { code });
export async function modelTransport(transport, _url, request) {
  const key = process.env.ADVDESK_OMNIROUTE_API_KEY?.trim();
  const local = JSON.parse(request.body);
  const response = await transport(completionUrl(), {
    ...request,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
      "X-OmniRoute-No-Cache": "true",
      "x-omniroute-no-memory": "true",
    },
    body: JSON.stringify({
      model: local.model,
      messages: local.messages,
      store: false,
      stream: false,
      max_tokens: 4096,
    }),
  });
  if (!response.ok) {
    let quota = false;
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
      response.status === 401 || response.status === 403
        ? "MODEL_AUTH_ERROR"
        : response.status === 429
          ? quota
            ? "MODEL_QUOTA_EXHAUSTED"
            : "MODEL_RATE_LIMIT"
          : response.status === 404
            ? "MODEL_NOT_FOUND"
            : "MODEL_HTTP_ERROR";
    throw failure(code, `OmniRoute request failed (HTTP ${response.status})`);
  }
  const result = await response.json();
  const choice = result.choices?.[0];
  if (choice?.message?.refusal || choice?.finish_reason === "content_filter")
    throw failure("MODEL_REFUSAL", "The model declined this request");
  if (choice && choice.finish_reason !== "stop")
    throw failure("MODEL_INCOMPLETE", "The model did not finish its response");
  const content = choice?.message?.content;
  if (typeof content !== "string" || !content.trim())
    throw failure("MODEL_EMPTY_RESPONSE", "The model returned no answer");
  return {
    ok: true,
    status: 200,
    json: async () => ({ message: { content } }),
  };
}
