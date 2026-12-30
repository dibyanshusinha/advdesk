/**
 * The person's own model key for the GitHub Pages build. It is typed into the page,
 * kept in this browser only and sent only to the chosen provider; the page's content
 * security policy (frontend/vite.config.js) blocks requests to anywhere else.
 */
const STORAGE = "advdesk-model-key";

export const PROVIDERS = {
  gemini: {
    name: "Google Gemini",
    model: "gemini-3.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    origin: "https://generativelanguage.googleapis.com",
  },
  claude: {
    name: "Claude",
    model: "claude-opus-5-5",
    keyUrl: "https://platform.claude.com/settings/keys",
    origin: "https://api.anthropic.com",
  },
};

let current; // { provider, model, key, remember }
const stores = () => [sessionStorage, localStorage];

export function modelKey() {
  if (current !== undefined) return current;
  current = null;
  try {
    for (const store of stores()) {
      const saved = JSON.parse(store.getItem(STORAGE) || "null");
      if (PROVIDERS[saved?.provider] && saved.model && saved.key) {
        current = saved;
        break;
      }
    }
  } catch {
    /* Without storage the key lasts until the page closes. */
  }
  return current;
}

/** Remembered keys survive closing the browser; others last as long as the tab. */
export function saveModelKey(value) {
  forgetModelKey();
  current = value;
  try {
    (value.remember ? localStorage : sessionStorage).setItem(
      STORAGE,
      JSON.stringify(value),
    );
  } catch {
    /* Kept in memory. */
  }
}

export function forgetModelKey() {
  current = null;
  try {
    for (const store of stores()) store.removeItem(STORAGE);
  } catch {
    /* Nothing was stored. */
  }
}
