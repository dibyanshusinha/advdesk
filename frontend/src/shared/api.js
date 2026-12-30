/** JSON transport shared by conversation session and message requests. */
const base = "/api/conversation";
// The GitHub Pages build replaces this module with ../browser/api.js, which has
// the same exports but answers in the page instead of calling the server.
export const browserOnly = false;
export const prepare = async () => {};
export const photoUrl = (sessionId, fileId) =>
  `${base}/session/${sessionId}/files/${fileId}`;
export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
/** Speech for one reply, as Uint8Arrays of PCM (see backend .../speech.js). */
export async function* speech(body, signal) {
  const response = await fetch(`${base}/speech`, {
    method: "POST",
    signal,
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok)
    throw new ApiError("Speech is unavailable.", response.status);
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    yield value;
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
