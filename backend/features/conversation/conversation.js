/**
 * One conversation turn: send recent chat history to the configured model and
 * return its answer. There is no extraction, completeness check or review stage.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { requestCompletion } from "./model-provider.js";

export const CONVERSATION_VERSION = "conversation-1";
// A user message is bounded by the composer; a reply by the model token limit.
export const USER_TURN_MAX = 12000;
export const REPLY_MAX = 64000;
// Stored conversations can grow well past what is sent to the model.
export const MAX_TURNS = 400;
export const MAX_CONVERSATION_CHARS = 1000000;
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
    content: z.string().min(1).max(REPLY_MAX),
  })
  .strict()
  .refine(
    (t) => t.role === "assistant" || t.content.length <= USER_TURN_MAX,
    "User message is too long",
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

export async function converse({ turns }, transport = fetch) {
  const recent = contextWindow(turnsSchema.parse(turns));
  const { content, truncated } = await requestCompletion(transport, {
    system: recent.omitted ? `${policy}\n\n${OMITTED_NOTE}` : policy,
    signal: AbortSignal.timeout(180000),
    messages: recent.turns,
  });
  let reply = content.trim();
  const cut = truncated || reply.length > REPLY_MAX - TRUNCATED_NOTE.length;
  if (cut)
    reply = reply.slice(0, REPLY_MAX - TRUNCATED_NOTE.length) + TRUNCATED_NOTE;
  return { reply, truncated: cut, stage: "conversation" };
}
