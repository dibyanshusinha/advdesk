/**
 * JSON requests to the directory server. The hosted page and server are on different
 * sites, so the browser sends a token with each request instead of a cookie. Clients,
 * advocates and the administrator each have their own token and never share one.
 */
import {
  ADVOCATE_TOKEN,
  CLIENT_TOKEN,
  siteSession,
} from "../../src/shared/site-session.js";

// On your computer this is a path of the address that shows the page.
const server = import.meta.env.DIRECTORY_API;

export class ApiError extends Error {
  constructor(message, status, field) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.field = field;
  }
}

export async function api(path, { method, body, token } = {}) {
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

/** Requests made with one kind of token, kept in this browser until end(). */
const session = (key) => ({
  active: () => !!localStorage.getItem(key),
  start: (token) => {
    localStorage.setItem(key, token);
    siteSession.changed();
  },
  end: () => {
    localStorage.removeItem(key);
    siteSession.changed();
  },
  api: (path, options) =>
    api(path, { ...options, token: localStorage.getItem(key) }),
});
export const advocate = session(ADVOCATE_TOKEN);
export const admin = session("advdesk-admin-token");
export const client = session(CLIENT_TOKEN);
/** By the role an account has on the server. */
export const sessions = { advocate, client };
