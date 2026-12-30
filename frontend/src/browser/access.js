/**
 * Log in to the GitHub Pages build. The login key decrypts the API key published with
 * the page. The API key is held in memory only; to stay signed in, the browser stores
 * a decryption key that scripts can use but cannot read out.
 */
import { deriveKey, readLoginKey, unseal } from "./login-key.js";
import { readDeviceKey, removeDeviceKey, writeDeviceKey } from "./store.js";

let sealed = null;
let access = null; // { provider, model, apiKey } while signed in.

export const currentAccess = () => access;

/** Load the encrypted API key and sign in if this device was remembered. */
export async function restoreAccess() {
  try {
    const response = await fetch("./access.json", { cache: "no-store" });
    if (response.ok) sealed = await response.json();
  } catch {
    /* The login screen reports it. */
  }
  const key = sealed && (await readDeviceKey());
  if (key) access = await unseal(sealed, key);
}

/** Sign in, or return why that was not possible. */
export async function logIn(text, remember) {
  if (!sealed) await restoreAccess();
  if (!sealed)
    return "Could not load the login data. Check your connection and try again.";
  const loginKey = await readLoginKey(text);
  if (!loginKey) return "That is not a complete login key. Check for a typo.";
  const key = await deriveKey(loginKey);
  access = await unseal(sealed, key);
  if (!access) return "That login key does not open this page.";
  if (remember) await writeDeviceKey(key);
  else await removeDeviceKey();
  return null;
}

export async function logOut() {
  access = null;
  await removeDeviceKey();
}
