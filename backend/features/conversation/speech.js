/**
 * The advocate's spoken voice: one reply as streamed speech from Google's Gemini
 * text-to-speech. It reads English, Hindi and the two mixed. Shared with the browser-only
 * GitHub Pages build: no Node APIs or environment settings here.
 */
import { z } from "zod";
import { LANGUAGES } from "./language.js";

export const SPEECH_ORIGIN = "https://generativelanguage.googleapis.com";
const SPEECH_URL = `${SPEECH_ORIGIN}/v1beta/interactions?alt=sse`;
const SPEECH_MODEL = "gemini-3.8-flash-tts";
// Google describes this voice as warm.
const VOICE = "Sulafat";
// Longer replies are read by the browser's own voice.
export const SPEECH_MAX = 5000;

const MANNER =
  "Calm, caring and reassuring, like an experienced Indian advocate sitting with a worried client. Soft and warm, unhurried, with natural pauses. Never like an announcement.";
const ACCENT = {
  english: "Natural Indian English.",
  hindi: "Natural, everyday spoken Hindi.",
  hinglish:
    "Everyday Hinglish as spoken in North India: Hindi words said as Hindi even when written in English letters, English words in an Indian accent.",
};

export const speechInput = z
  .object({
    text: z.string().trim().min(1).max(SPEECH_MAX),
    language: z.enum(LANGUAGES).default("english"),
  })
  .strict();

const failure = (code, message) => Object.assign(new Error(message), { code });

/** Yield 24 kHz, mono, 16-bit little-endian PCM as Uint8Arrays while it is generated. */
export async function* streamSpeech(
  transport,
  { text, language, apiKey, signal, voice = VOICE },
) {
  const response = await transport(SPEECH_URL, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      model: SPEECH_MODEL,
      stream: true,
      store: false,
      input: [
        {
          type: "user_input",
          content: [
            {
              type: "text",
              text,
              annotations: [
                {
                  type: "speech_metadata",
                  style: `${MANNER} ${ACCENT[language]}`,
                },
              ],
            },
          ],
        },
      ],
      response_format: { type: "audio", mime_type: "audio/l16" },
      generation_config: { speech_config: [{ voice }] },
    }),
  });
  if (!response.ok)
    throw failure(
      response.status === 429 ? "SPEECH_LIMIT" : "SPEECH_FAILED",
      `Speech request failed (HTTP ${response.status})`,
    );
  let heard = false;
  for await (const event of serverEvents(response.body)) {
    if (event.event_type === "error")
      throw failure("SPEECH_FAILED", "Speech generation stopped");
    if (event.event_type !== "step.delta" || event.delta?.type !== "audio")
      continue;
    if (!event.delta.data) continue;
    heard = true;
    yield Uint8Array.from(atob(event.delta.data), (c) => c.charCodeAt(0));
  }
  if (!heard) throw failure("SPEECH_FAILED", "No speech was returned");
}

async function* serverEvents(body) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      buffer += done ? "\n" : decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) {
        const data = line.startsWith("data:") && line.slice(5).trim();
        if (data && data !== "[DONE]") yield JSON.parse(data);
      }
      if (done) return;
    }
  } finally {
    // Stop the download when the listener leaves early.
    await reader.cancel().catch(() => {});
  }
}
