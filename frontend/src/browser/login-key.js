/**
 * The login key and the encrypted API key of the GitHub Pages build. Runs in Node when
 * the page is published and in the browser at login.
 *
 * Any login key works. Anyone can download the encrypted copy from the public page and
 * guess at it offline, so a short or common key is weak whatever happens here; the slow
 * derivation below only makes each guess expensive.
 */
const ITERATIONS = 3000000;
// Fixed, so that a device stays signed in when the page is published again.
const SALT = "advdesk-pages-login-1";

const bytes = (text) => new TextEncoder().encode(text);
const toBase64 = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

/** An AES key that the browser can use and store, but not read out. */
export async function deriveKey(loginKey) {
  const material = await crypto.subtle.importKey(
    "raw",
    // Keyboards may add a space at the end or encode an accent differently.
    bytes(loginKey.trim().normalize("NFKC")),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: bytes(SALT),
      iterations: ITERATIONS,
    },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/** Encrypt { provider, model, apiKey } into text that is safe to publish. */
export async function seal(access, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    bytes(JSON.stringify(access)),
  );
  return { iv: toBase64(iv), data: toBase64(data) };
}

/** The sealed access, or null if this key does not open it. */
export async function unseal(sealed, key) {
  try {
    const data = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(sealed.iv) },
      key,
      fromBase64(sealed.data),
    );
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}
