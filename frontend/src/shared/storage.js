/**
 * Read browser-local JSON with a fallback when storage is unavailable or invalid.
 * Preferences are local to this browser; conversation sessions also persist on the server.
 */
// Invalid or unavailable browser storage must not prevent opening the app.
export const readLocal = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};
