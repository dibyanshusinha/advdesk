/**
 * One conversation turn: send recent chat history, with any photos the person
 * shared, to the configured model and return its answer. There is no
 * extraction, completeness check or review stage.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { requestCompletion } from "./model-provider.js";
import { visionEnabled } from "./model-config.js";

export const CONVERSATION_VERSION = "conversation-1";
// A user message is bounded by the composer; a reply by the model token limit.
export const USER_TURN_MAX = 12000;
export const REPLY_MAX = 64000;
// Stored conversations can grow well past what is sent to the model.
export const MAX_TURNS = 400;
export const MAX_CONVERSATION_CHARS = 1000000;
// Photos per message, per conversation, and how many recent ones the model sees.
export const MAX_ATTACHMENTS_PER_TURN = 8;
export const MAX_FILES_PER_SESSION = 80;
export const MAX_IMAGES_PER_REPLY = 16;
const policy = readFileSync(
  new URL("./reply-prompt.md", import.meta.url),
  "utf8",
);
const TRUNCATED_NOTE =
  "\n\n(This reply reached the length limit. Ask me to continue.)";
const OMITTED_NOTE =
  "Earlier parts of this conversation were left out because it is long. If an earlier detail matters and is not repeated below, say what you are assuming or ask the person to repeat it.";

const turn = z
  .object({
    role: z.enum(["user", "assistant"]),
    content: z.string().max(REPLY_MAX),
    // IDs of photos uploaded to this session; only the person's turns carry them.
    attachments: z
      .array(z.string().uuid())
      .min(1)
      .max(MAX_ATTACHMENTS_PER_TURN)
      .optional(),
  })
  .strict()
  .refine(
    (t) => t.role === "assistant" || t.content.length <= USER_TURN_MAX,
    "User message is too long",
  )
  .refine((t) => t.role === "user" || !t.attachments, "Only users attach files")
  .refine(
    (t) => t.content.trim().length > 0 || t.attachments,
    "Message is empty",
  );
export const turnsSchema = z
  .array(turn)
  .min(1)
  .max(MAX_TURNS)
  .refine(
    (turns) =>
      turns.reduce((n, t) => n + t.content.length, 0) <= MAX_CONVERSATION_CHARS,
    "Conversation is too long",
  );
export const conversationInput = z
  .object({
    sessionId: z.string().uuid(),
    requestId: z.string().uuid(),
    // The unanswered request this one replaces, when the browser moved on.
    supersedes: z.string().uuid().optional(),
    expectedRevision: z.number().int().nonnegative(),
    turns: turnsSchema,
  })
  .strict();

/** Most recent turns that fit the model budget, starting with a user turn. */
export function contextWindow(turns, budget = contextBudget()) {
  let start = turns.length - 1,
    used = turns[start].content.length;
  while (start > 0 && used + turns[start - 1].content.length <= budget)
    used += turns[--start].content.length;
  while (start < turns.length - 1 && turns[start].role !== "user") start++;
  return { turns: turns.slice(start), omitted: start > 0 };
}
function contextBudget() {
  const value = Number(process.env.ADVDESK_MODEL_CONTEXT_CHARS || 200000);
  return Number.isFinite(value) && value >= 1000 ? value : 200000;
}

/**
 * Turn stored turns into model messages. A message with photos becomes a list of
 * parts: a short label, the newest images (up to MAX_IMAGES_PER_REPLY across the
 * conversation) and the person's text. `loadFile(id)` returns
 * { mediaType, kind, buffer } or undefined.
 */
export function modelMessages(turns, loadFile = () => undefined) {
  let budget = visionEnabled() ? MAX_IMAGES_PER_REPLY : 0;
  const keep = new Set();
  for (let i = turns.length - 1; i >= 0; i--)
    for (const id of [...(turns[i].attachments || [])].reverse())
      if (budget > 0) {
        keep.add(id);
        budget--;
      }
  return turns.map(({ role, content, attachments }) => {
    if (!attachments) return { role, content };
    const files = attachments.map((id) => ({
      id,
      file: keep.has(id) ? loadFile(id) : undefined,
    }));
    const images = files.filter((f) => f.file);
    const frames = images.filter((f) => f.file.kind === "video-frame").length;
    const photos = images.length - frames;
    const missing = files.length - images.length;
    const label = [
      photos && `${photos} photo${photos === 1 ? "" : "s"}`,
      frames &&
        `${frames} still frame${frames === 1 ? "" : "s"} taken from a video, in time order`,
      missing &&
        `${missing} earlier attachment${missing === 1 ? " is" : "s are"} not shown again; rely on what was said about ${missing === 1 ? "it" : "them"}`,
    ]
      .filter(Boolean)
      .join("; ");
    const parts = [{ type: "text", text: `[The person attached: ${label}.]` }];
    for (const { file } of images)
      parts.push({
        type: "image",
        mediaType: file.mediaType,
        data: file.buffer.toString("base64"),
      });
    if (content.trim()) parts.push({ type: "text", text: content });
    return { role, content: parts };
  });
}

export async function converse({ turns }, transport = fetch, loadFile) {
  const recent = contextWindow(turnsSchema.parse(turns));
  const { content, truncated } = await requestCompletion(transport, {
    system: recent.omitted ? `${policy}\n\n${OMITTED_NOTE}` : policy,
    signal: AbortSignal.timeout(180000),
    messages: modelMessages(recent.turns, loadFile),
  });
  let reply = content.trim();
  const cut = truncated || reply.length > REPLY_MAX - TRUNCATED_NOTE.length;
  if (cut)
    reply = reply.slice(0, REPLY_MAX - TRUNCATED_NOTE.length) + TRUNCATED_NOTE;
  return { reply, truncated: cut, stage: "conversation" };
}
