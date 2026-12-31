/**
 * Conversation limits and the model call for one turn. This module runs both on
 * the server and in the browser-only GitHub Pages build, so that a change to the
 * chat behaves the same in each: no Node APIs or environment settings here.
 */
import { z } from "zod";
import { requestCompletion } from "./model-provider.js";
import { LANGUAGES, languageNote } from "./language.js";
import { reviewDraft, splitReply } from "./reply-review.js";

export const CONVERSATION_VERSION = "conversation-1";
// A user message is bounded by the composer; a reply by the model token limit.
export const USER_TURN_MAX = 12000;
export const REPLY_MAX = 64000;
// Characters of recent conversation sent to the model unless configured otherwise.
export const DEFAULT_CONTEXT_CHARS = 200000;
// Stored conversations can grow well past what is sent to the model.
export const MAX_TURNS = 400;
export const MAX_CONVERSATION_CHARS = 1000000;
// Photos per message, per conversation, and how many recent ones the model sees.
export const MAX_ATTACHMENTS_PER_TURN = 8;
export const MAX_FILES_PER_SESSION = 80;
export const MAX_IMAGES_PER_REPLY = 16;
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
    language: z.enum(LANGUAGES).optional(),
  })
  .strict();

/** Most recent turns that fit the model budget, starting with a user turn. */
export function contextWindow(turns, budget = DEFAULT_CONTEXT_CHARS) {
  let start = turns.length - 1,
    used = turns[start].content.length;
  while (start > 0 && used + turns[start - 1].content.length <= budget)
    used += turns[--start].content.length;
  while (start < turns.length - 1 && turns[start].role !== "user") start++;
  return { turns: turns.slice(start), omitted: start > 0 };
}
/**
 * Turn stored turns into model messages. A message with photos becomes a list of
 * parts: a short label, the newest images (up to MAX_IMAGES_PER_REPLY across the
 * conversation) and the person's text. `loadFile(id)` returns
 * { mediaType, kind, data } with base64 data, or undefined.
 */
export function modelMessages(
  turns,
  loadFile = () => undefined,
  vision = true,
) {
  let budget = vision ? MAX_IMAGES_PER_REPLY : 0;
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
        data: file.data,
      });
    if (content.trim()) parts.push({ type: "text", text: content });
    return { role, content: parts };
  });
}

/**
 * Ask the model for the next reply. `policy` is the text of reply-prompt.md and
 * `model` a configuration described in model-config.js. The model writes private
 * case notes before its reply; only the reply is returned. A draft that breaks the
 * interview rules is sent back once, and kept if the second attempt fails.
 */
export async function replyTo(
  turns,
  {
    policy,
    model,
    transport,
    loadFile,
    signal,
    contextChars,
    vision,
    language,
  },
) {
  const system = policy + languageNote(language);
  const recent = contextWindow(turnsSchema.parse(turns), contextChars);
  const timeout = AbortSignal.timeout(180000);
  const messages = modelMessages(recent.turns, loadFile, vision);
  const ask = async (extra = []) => {
    const { content, truncated } = await requestCompletion(
      transport,
      {
        system: recent.omitted ? `${system}\n\n${OMITTED_NOTE}` : system,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        messages: [...messages, ...extra],
      },
      model,
    );
    return { ...splitReply(content), content, truncated };
  };
  let draft = await ask();
  const problems = draft.truncated ? [] : reviewDraft(draft);
  if (problems.length) {
    try {
      const second = await ask([
        { role: "assistant", content: draft.content },
        {
          role: "user",
          content: `[Note from the app, not from the person. They have not seen that draft. Write it again for them, in the same format, keeping what is right and fixing this: ${problems.join(" ")} Do not mention this note.]`,
        },
      ]);
      if (!second.truncated && reviewDraft(second).length < problems.length)
        draft = second;
    } catch (error) {
      // The first draft is still a usable answer unless the request was cancelled.
      if (signal?.aborted) throw error;
    }
  }
  let reply = draft.reply;
  const cut =
    draft.truncated || reply.length > REPLY_MAX - TRUNCATED_NOTE.length;
  if (cut)
    reply = reply.slice(0, REPLY_MAX - TRUNCATED_NOTE.length) + TRUNCATED_NOTE;
  return { reply, truncated: cut, stage: "conversation" };
}
