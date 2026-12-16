/**
 * Map inference failures to stable, user-facing messages and status classifications.
 * Keep raw provider responses, credentials and internal diagnostics out of API errors.
 */
export function conversationFailure(error) {
  const providerErrors = {
    MODEL_CONFIG_ERROR:
      "Configure the model provider and model on the server (see env/.env.example).",
    MODEL_AUTH_ERROR:
      "The model API key is missing or was rejected. Check the server configuration.",
    MODEL_QUOTA_EXHAUSTED:
      "The model provider reports exhausted credits or a billing problem. Check the account.",
    MODEL_RATE_LIMIT:
      "The model provider is rate limiting requests. Wait briefly before retrying.",
    MODEL_BUSY:
      "The model provider is busy right now. Wait a moment and retry.",
    MODEL_NOT_FOUND:
      "The configured model is unavailable. Check the server model setting.",
    MODEL_REFUSAL:
      "The model declined this request. Rephrase the request or seek direct professional assistance.",
    MODEL_INCOMPLETE: "The model did not finish its response. Retry this turn.",
    MODEL_EMPTY_RESPONSE:
      "The model returned no usable response. Retry this turn.",
  };
  if (providerErrors[error.code])
    return {
      code: error.code,
      error: providerErrors[error.code] + " Your text is retained.",
    };
  if (error.code === "MODEL_HTTP_ERROR")
    return {
      code: error.code,
      error:
        "The model rejected this request. Your text is saved; retry or check the model service.",
    };
  if (error.name === "TimeoutError" || error.name === "AbortError")
    return {
      code: "MODEL_TIMEOUT",
      error:
        "The model took too long to finish. Your text is retained; retry this turn.",
    };
  if (error.name === "ZodError" || error instanceof SyntaxError)
    return {
      code: "MODEL_OUTPUT_INVALID",
      error:
        "The model returned an unusable answer. Your text is retained; retry this turn.",
    };
  return {
    code: "CONNECTION_FAILED",
    error:
      "Could not reach the conversation service or model provider. Your text is retained; reconnect and retry.",
  };
}
