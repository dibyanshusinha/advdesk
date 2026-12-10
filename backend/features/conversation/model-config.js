/**
 * Resolve configured text model ID and the OmniRoute endpoint.
 * Upstream provider selection and credentials belong to the gateway, not the browser.
 */
// All inference goes through OmniRoute; upstream selection belongs to the gateway.
export function chatModel() {
  const model = process.env.ADVDESK_OMNIROUTE_MODEL?.trim();
  if (!model)
    throw Object.assign(
      new Error("ADVDESK_OMNIROUTE_MODEL is not configured"),
      { code: "MODEL_CONFIG_ERROR" },
    );
  return model;
}
export function completionUrl() {
  const base = new URL(
    process.env.ADVDESK_OMNIROUTE_BASE_URL?.trim() ||
      "http://127.0.0.1:20128/v1",
  );
  if (
    !["http:", "https:"].includes(base.protocol) ||
    base.username ||
    base.password ||
    base.search ||
    base.hash
  )
    throw Object.assign(new Error("Invalid OmniRoute base URL"), {
      code: "MODEL_CONFIG_ERROR",
    });
  return `${base.href.replace(/\/+$/, "")}/chat/completions`;
}
