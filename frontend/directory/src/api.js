/**
 * JSON requests to the directory server. The hosted page and server are on different
 * sites, so a signed-in browser sends a token with each request instead of a cookie.
 */
// Empty on your computer, where one server gives both the page and the API.
const server = import.meta.env.DIRECTORY_API;
const TOKEN = "advdesk-directory-token";

export class ApiError extends Error {
  constructor(message, status, field) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
  }
}

export const session = {
  get: () => localStorage.getItem(TOKEN),
  start: (token) => localStorage.setItem(TOKEN, token),
  end: () => localStorage.removeItem(TOKEN),
};

export async function api(path, { method, body } = {}) {
  const token = session.get();
  let response;
  try {
    response = await fetch(`${server}/api${path}`, {
      method: method || (body ? "POST" : "GET"),
      headers: {
        ...(body && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Could not reach AdvDesk. Check your connection.", 0);
  }
  const result = await response.json().catch(() => ({}));
  if (response.ok) return result;
  throw new ApiError(
    result.error || "Something went wrong. Please try again.",
    response.status,
    result.field,
  );
}
