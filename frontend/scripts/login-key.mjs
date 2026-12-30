/** Print a random login key for the GitHub Pages build. Optional: any key works. */
import { randomInt } from "node:crypto";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // No 0/o or 1/i/l.
const key = Array.from({ length: 5 }, () =>
  Array.from({ length: 4 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(
    "",
  ),
).join("-");
console.log(`\nYour login key:  ${key}\n`);
console.log(
  "Save it in your password manager and as the GitHub Actions secret ADVDESK_PAGES_LOGIN_KEY.",
);
