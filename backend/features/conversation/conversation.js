/**
 * One conversation turn on the server: send recent chat history, with any photos
 * the person shared, to the configured model and return its answer. On request, write
 * a matter brief from the same history. The logic is in turn.js and matter.js.
 */
import { readFileSync } from "node:fs";
import { DEFAULT_CONTEXT_CHARS, replyTo } from "./turn.js";
import { translateMatter, writeMatter } from "./matter.js";
import { serverModel, visionEnabled } from "./model-config.js";

export * from "./turn.js";

const prompt = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const policy = prompt("./reply-prompt.md");
const matterPolicy = prompt("./matter-prompt.md");
const translationPolicy = prompt("./matter-translation-prompt.md");

function contextBudget() {
  const value = Number(
    process.env.ADVDESK_MODEL_CONTEXT_CHARS || DEFAULT_CONTEXT_CHARS,
  );
  return Number.isFinite(value) && value >= 1000
    ? value
    : DEFAULT_CONTEXT_CHARS;
}

/** `loadFile(id)` returns a stored file { mediaType, kind, buffer } or undefined. */
const options = (transport, loadFile) => ({
  model: serverModel(),
  transport,
  contextChars: contextBudget(),
  vision: visionEnabled(),
  loadFile: (id) => {
    const file = loadFile?.(id);
    return file && { ...file, data: file.buffer.toString("base64") };
  },
});
export async function converse(
  { turns, language },
  transport = fetch,
  loadFile,
) {
  return replyTo(turns, { ...options(transport, loadFile), policy, language });
}
export async function prepareMatter(
  { turns },
  transport = fetch,
  loadFile,
  signal,
) {
  return writeMatter(turns, {
    ...options(transport, loadFile),
    policy: matterPolicy,
    signal,
  });
}
export async function matterInOtherLanguage(input, transport = fetch, signal) {
  return translateMatter(input, {
    ...options(transport),
    policy: translationPolicy,
    signal,
  });
}
