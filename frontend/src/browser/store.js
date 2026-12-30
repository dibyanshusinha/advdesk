/**
 * Conversations, photos and the remembered login of the GitHub Pages build, in this
 * browser's IndexedDB.
 * If storage is unavailable, the conversation lasts until the page is reloaded.
 */
const SESSIONS = "sessions";
const DEVICE = "device";
let database;

function run(store, mode, action) {
  return new Promise((resolve, reject) => {
    if (!database) return resolve(undefined);
    const request = action(
      database.transaction(store, mode).objectStore(store),
    );
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(() => undefined);
}

export async function openStore() {
  const open = new Promise((resolve, reject) => {
    const request = indexedDB.open("advdesk", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(SESSIONS, { keyPath: "id" });
      request.result.createObjectStore(DEVICE);
    };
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

export const readSession = (id) =>
  run(SESSIONS, "readonly", (store) => store.get(id));
export const writeSession = (value) =>
  run(SESSIONS, "readwrite", (store) => store.put(value));
export const removeSession = (id) =>
  run(SESSIONS, "readwrite", (store) => store.delete(id));

export async function removeExpired(now = Date.now()) {
  const sessions = await run(SESSIONS, "readonly", (store) => store.getAll());
  for (const { id, expires } of sessions || [])
    if (expires < now) await removeSession(id);
}

export const readDeviceKey = () =>
  run(DEVICE, "readonly", (store) => store.get("login"));
export const writeDeviceKey = (key) =>
  run(DEVICE, "readwrite", (store) => store.put(key, "login"));
export const removeDeviceKey = () =>
  run(DEVICE, "readwrite", (store) => store.delete("login"));
