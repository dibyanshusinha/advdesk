/**
 * The login key and the encrypted API key of the GitHub Pages build. Runs in Node when
 * the page is published and in the browser at login.
 *
 * Anyone can download the encrypted copy from the public page and guess at it offline,
 * so the login key must be random, never chosen by a person. It is 80 random bits, and
 * its last group is a checksum: publishing refuses keys that were not generated here,
 * and the login screen can tell a typing mistake from a replaced key.
 */
const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // No 0/o or 1/i/l.
const RANDOM_LENGTH = 17; // 31 ** 17 is just over 80 bits.
const CHECK_LENGTH = 3;
const ITERATIONS = 1000000;
// Fixed, so that a device stays signed in when the page is published again. A salt
// protects guessable passwords; this key is random.
const SALT = "advdesk-pages-login-1";

const bytes = (text) => new TextEncoder().encode(text);
const toBase64 = (buffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)));
const fromBase64 = (text) =>
  Uint8Array.from(atob(text), (char) => char.charCodeAt(0));

async function checksum(random) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    bytes(`advdesk-login-key:${random}`),
  );
  return [...new Uint8Array(hash).slice(0, CHECK_LENGTH)]
    .map((value) => ALPHABET[value % ALPHABET.length])
    .join("");
}

export async function newLoginKey() {
  let random = "";
  while (random.length < RANDOM_LENGTH) {
    const [value] = crypto.getRandomValues(new Uint8Array(1));
    // 248 is a multiple of 31, so every character is equally likely.
    if (value < 248) random += ALPHABET[value % ALPHABET.length];
  }
  return (random + (await checksum(random))).match(/.{4}/g).join("-");
}

/** The key without spaces, dashes or capitals, or null if it is not a login key. */
export async function readLoginKey(text) {
  const key = String(text).toLowerCase().replace(/[\s-]/g, "");
  if (key.length !== RANDOM_LENGTH + CHECK_LENGTH) return null;
  const random = key.slice(0, RANDOM_LENGTH);
  return (await checksum(random)) === key.slice(RANDOM_LENGTH) ? key : null;
}

/** An AES key that the browser can use and store, but not read out. */
export async function deriveKey(loginKey) {
  const material = await crypto.subtle.importKey(
    "raw",
    bytes(loginKey),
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
