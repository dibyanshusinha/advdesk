/**
 * One conversation turn: send the chat history to the configured model and
 * return its answer. There is no extraction, completeness check or review stage.
 */
import { readFileSync } from "node:fs";
import { z } from "zod";
import { modelTransport } from "./model-provider.js";
import { chatModel } from "./model-config.js";

export const CONVERSATION_VERSION = "conversation-1";
const policy = readFileSync(
  new URL("./reply-prompt.md", import.meta.url),
  "utf8",
);
export const conversationInput = z
  .object({
    sessionId: z.string().uuid(),
    requestId: z.string().uuid(),
    expectedRevision: z.number().int().nonnegative(),
    turns: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            content: z.string().min(1).max(12000),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()
  .refine(
    (input) =>
      input.turns.reduce((n, turn) => n + turn.content.length, 0) <= 40000,
    "Conversation is too long",
  );

export async function converse(input, transport = fetch) {
  const { turns } = conversationInput.parse(input);
  const response = await modelTransport(transport, null, {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model: chatModel(),
      messages: [{ role: "system", content: policy }, ...turns],
    }),
  });
  const result = await response.json();
  const reply = result.message.content.trim();
  if (!reply || reply.length > 16000)
    throw new SyntaxError("The model returned an empty or oversized reply");
  return { turns, reply, stage: "conversation" };
}
