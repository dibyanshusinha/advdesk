/**
 * Authorise this browser for the GitHub Pages build. The login key decrypts the API key published with
 * the page. The API key is held in memory only; to stay authorised, the browser stores
 * a decryption key that scripts can use but cannot read out.
 */
import { deriveKey, unseal } from "./login-key.js";
import { readDeviceKey, removeDeviceKey, writeDeviceKey } from "./store.js";

let sealed = null;
let access = null; // { provider, model, apiKey } while authorised.

export const currentAccess = () => access;

/** Load the encrypted API key and authorise if this device was remembered. */
export async function restoreAccess() {
  try {
    const response = await fetch("./access.json", { cache: "no-store" });
    if (response.ok) sealed = await response.json();
  } catch {
    /* The authorise screen reports it. */
  }
  const key = sealed && (await readDeviceKey());
  if (key) access = await unseal(sealed, key);
}

/** Authorise, or return why that was not possible. */
export async function authorise(text, remember) {
  if (!sealed) await restoreAccess();
  if (!sealed)
    return "Could not load the page's key data. Check your connection and try again.";
  const key = await deriveKey(text);
  access = await unseal(sealed, key);
  if (!access)
    return "That access key is not right. Check for a typo and capital letters.";
  if (remember) await writeDeviceKey(key);
  else await removeDeviceKey();
  return null;
}

export async function unauthorise() {
  access = null;
  await removeDeviceKey();
}
