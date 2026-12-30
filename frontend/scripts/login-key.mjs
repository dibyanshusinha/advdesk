/** Print a new random login key for the GitHub Pages build. */
import { newLoginKey } from "../src/browser/login-key.js";

console.log(`\nYour login key:  ${await newLoginKey()}\n`);
console.log(
  "Save it in your password manager and as the GitHub Actions secret ADVDESK_PAGES_LOGIN_KEY.",
);
