/**
 * Who is using AdvDesk in this browser: an advocate who is logged in, a client who is
 * logged in, or both. Every page shares this storage. The header only needs to
 * know that a token exists; the directory's own pages send it to the server.
 */
export const ADVOCATE_TOKEN = "advdesk-directory-token";
export const CLIENT_TOKEN = "advdesk-client-token";
const CHANGED = "advdesk-session";

const has = (key) => () => {
  try {
    return !!localStorage.getItem(key);
  } catch {
    return false;
  }
};

export const siteSession = {
  isAdvocate: has(ADVOCATE_TOKEN),
  isClient: has(CLIENT_TOKEN),
  /** Tell this page; other tabs hear of it from the browser. */
  changed: () => dispatchEvent(new Event(CHANGED)),
  subscribe(listener) {
    addEventListener(CHANGED, listener);
    addEventListener("storage", listener);
    return () => {
      removeEventListener(CHANGED, listener);
      removeEventListener("storage", listener);
    };
  },
};
