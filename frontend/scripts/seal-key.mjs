/**
 * Encrypt the API key with the login key and add the result to the GitHub Pages build.
 * Uses Node's own modules only, so publishing can run it where no package has run.
 */
import { stat, writeFile } from "node:fs/promises";
import { deriveKey, seal } from "../src/browser/login-key.js";
import { PROVIDERS } from "../src/browser/providers.js";

const setting = (name) => process.env[name]?.trim();
const stop = (message) => {
  console.error(message);
  process.exit(1);
};

const output = new URL("../dist-pages/", import.meta.url);
const apiKey = setting("ADVDESK_PAGES_API_KEY");
const loginKey = setting("ADVDESK_PAGES_LOGIN_KEY");
const provider = setting("ADVDESK_PAGES_PROVIDER") || "gemini";
if (!apiKey) stop("Add the GitHub Actions secret ADVDESK_PAGES_API_KEY.");
// The logs of a public repository are public, so say nothing here about the key itself.
if (!loginKey) stop("Add the GitHub Actions secret ADVDESK_PAGES_LOGIN_KEY.");
if (!Object.hasOwn(PROVIDERS, provider))
  stop(
    `ADVDESK_PAGES_PROVIDER must be one of: ${Object.keys(PROVIDERS).join(", ")}`,
  );
await stat(output).catch(() => stop("Run `npm run build:pages` first."));

const model = setting("ADVDESK_PAGES_MODEL") || PROVIDERS[provider].model;
const sealed = await seal(
  { provider, model, apiKey },
  await deriveKey(loginKey),
);
await writeFile(new URL("access.json", output), JSON.stringify(sealed));
console.log("Added the encrypted API key.");
