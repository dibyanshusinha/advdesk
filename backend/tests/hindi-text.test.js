/** Everything the interview says about itself has Hindi words. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { HINDI, textIn } from "../../frontend/src/shared/hindi.js";

const root = new URL("../../frontend/src/", import.meta.url);
const source = readdirSync(root, { recursive: true })
  .filter((file) => /\.jsx?$/.test(file) && !file.endsWith("hindi.js"))
  .map((file) => readFileSync(new URL(file, root), "utf8"))
  .join("\n");
const literals = (pattern) =>
  [...source.matchAll(pattern)].map(([, text]) => text);

test("each text shown through t() has a Hindi version", () => {
  const used = literals(/\bt\(\s*"([^"]+)"/g);
  assert.ok(used.length > 60);
  assert.deepEqual(
    used.filter((text) => !HINDI[text]),
    [],
  );
});

test("each status and message does too", () => {
  // Statuses are kept in English and translated when shown.
  const statuses = [
    ...literals(/\bmode\(\s*"\w+",\s*(?:speaking && )?"([^"]+)"/g),
    ...literals(/\bstatus:\s*"([^"]+)"/g),
    ...literals(/[?:]\s*"([^"]+ · [^"]+)"/g),
    ...literals(/setNote\("([^"]+)"/g),
  ];
  assert.ok(statuses.length > 20);
  assert.deepEqual(
    statuses.filter((text) => !HINDI[text]),
    [],
  );
});

test("values are put into either language", () => {
  assert.equal(textIn("english")("Photo {number}", { number: 2 }), "Photo 2");
  assert.equal(textIn("hindi")("Photo {number}", { number: 2 }), "फ़ोटो 2");
  assert.equal(textIn("hindi")("Not translated yet"), "Not translated yet");
});
