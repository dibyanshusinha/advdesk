/**
 * Write a matter brief for the person's advocate from the whole conversation. Like
 * turn.js, this runs on the server and in the browser-only build: no Node APIs here.
 */
import { z } from "zod";
import { requestCompletion } from "./model-provider.js";
import {
  englishLabels,
  hindiLabels,
  missingFigures,
} from "./matter-language.js";
import { contextWindow, modelMessages, turnsSchema } from "./turn.js";

export const matterInput = z.object({ turns: turnsSchema }).strict();
export const translationInput = z
  .object({
    text: z.string().trim().min(1).max(60000),
    to: z.enum(["english", "hindi"]),
  })
  .strict();

const plain = (content) => content.replace(/\*\*|^#{1,6} /gm, "").trim();
const limit = (signal) => {
  const timeout = AbortSignal.timeout(180000);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};

/** One message holding the labelled transcript, with photos where they were shared. */
export function transcript(messages) {
  const parts = [];
  for (const { role, content } of messages) {
    const speaker = role === "user" ? "CLIENT" : "ADVDESK (AI)";
    for (const part of Array.isArray(content)
      ? content
      : [{ type: "text", text: content }])
      parts.push(
        part.type === "text"
          ? { type: "text", text: `${speaker}: ${part.text}` }
          : part,
      );
  }
  parts.push({
    type: "text",
    text: "[The transcript ends here. Write the matter brief.]",
  });
  return [{ role: "user", content: parts }];
}

/** `policy` is the text of matter-prompt.md; other options are as for replyTo(). */
export async function writeMatter(
  turns,
  { policy, model, transport, loadFile, signal, contextChars, vision },
) {
  const recent = contextWindow(turnsSchema.parse(turns), contextChars);
  const { content, truncated } = await requestCompletion(
    transport,
    {
      system: policy,
      signal: limit(signal),
      messages: transcript(modelMessages(recent.turns, loadFile, vision)),
    },
    model,
  );
  const notes = [
    recent.omitted &&
      "The start of this long conversation was left out of the brief.",
    truncated && "The brief reached the length limit and may be incomplete.",
  ].filter(Boolean);
  return {
    matter: [plain(content), ...notes].join("\n\n"),
  };
}

/**
 * The same brief in the other language: the first version is translated rather than
 * written again, so that the two agree. `missing` lists figures that got lost.
 */
export async function translateMatter(
  { text, to },
  { policy, model, transport, signal },
) {
  const { content, truncated } = await requestCompletion(
    transport,
    {
      system: policy,
      signal: limit(signal),
      messages: [
        {
          role: "user",
          content: `Target language: ${to === "hindi" ? "Hindi" : "English"}\n\n${englishLabels(text)}`,
        },
      ],
    },
    model,
  );
  // Half a translation would leave facts out of one version.
  if (truncated)
    throw Object.assign(new Error("Translation cut short"), {
      code: "MODEL_INCOMPLETE",
    });
  const matter = plain(content);
  return {
    matter: to === "hindi" ? hindiLabels(matter) : matter,
    missing: missingFigures(text, matter),
  };
}
