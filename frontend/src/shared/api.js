/** JSON transport shared by conversation session and message requests. */
const base = "/api/conversation";
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
export async function api(
  path = "",
  { body, signal, method = body ? "POST" : "GET" } = {},
) {
  const response = await fetch(`${base}${path}`, {
    method,
    signal,
    ...(body
      ? {
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }
      : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      result.error || "Could not complete this request. Your text is retained.",
      response.status,
      result.code,
    );
  return result;
}
