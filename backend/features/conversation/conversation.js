/**
 * One conversation turn on the server: send recent chat history, with any photos
 * the person shared, to the configured model and return its answer. There is no
 * extraction, completeness check or review stage. The logic is in turn.js.
 */
import { readFileSync } from "node:fs";
import { DEFAULT_CONTEXT_CHARS, replyTo } from "./turn.js";
import { serverModel, visionEnabled } from "./model-config.js";

export * from "./turn.js";

const policy = readFileSync(
  new URL("./reply-prompt.md", import.meta.url),
  "utf8",
);

function contextBudget() {
  const value = Number(
    process.env.ADVDESK_MODEL_CONTEXT_CHARS || DEFAULT_CONTEXT_CHARS,
  );
  return Number.isFinite(value) && value >= 1000
    ? value
    : DEFAULT_CONTEXT_CHARS;
}

/** `loadFile(id)` returns a stored file { mediaType, kind, buffer } or undefined. */
export async function converse({ turns }, transport = fetch, loadFile) {
  return replyTo(turns, {
    policy,
    model: serverModel(),
    transport,
    contextChars: contextBudget(),
    vision: visionEnabled(),
    loadFile: (id) => {
      const file = loadFile?.(id);
      return file && { ...file, data: file.buffer.toString("base64") };
    },
  });
}
