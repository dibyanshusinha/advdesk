/**
 * Conversations and photos for the GitHub Pages build, in this browser's IndexedDB.
 * If storage is unavailable, the conversation lasts until the page is reloaded.
 */
const STORE = "sessions";
let database;

function run(mode, action) {
  return new Promise((resolve, reject) => {
    if (!database) return resolve(undefined);
    const request = action(
      database.transaction(STORE, mode).objectStore(STORE),
    );
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(() => undefined);
}

export async function openStore() {
  const open = new Promise((resolve, reject) => {
    const request = indexedDB.open("advdesk", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  // Private browsing modes can leave the request unanswered.
  const giveUp = new Promise((resolve) => setTimeout(resolve, 2000));
  try {
    database = await Promise.race([open, giveUp]);
  } catch {
    /* Storage is blocked. */
  }
}

export const readSession = (id) => run("readonly", (s) => s.get(id));
export const writeSession = (value) => run("readwrite", (s) => s.put(value));
export const removeSession = (id) => run("readwrite", (s) => s.delete(id));

export async function removeExpired(now = Date.now()) {
  for (const { id, expires } of (await run("readonly", (s) => s.getAll())) ||
    [])
    if (expires < now) await removeSession(id);
}
