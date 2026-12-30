/** The spoken voice and the language of replies. Mock transports only. */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
process.env.ADVDESK_CONVERSATION_PORT = "3002";
process.env.ADVDESK_INTAKE_DATABASE = ":memory:";
const { createApp } = await import("../app.js");
const { streamSpeech } = await import("../features/conversation/speech.js");
const { replyTo } = await import("../features/conversation/turn.js");
const { speechKey } = await import("../features/conversation/model-config.js");
const app = await createApp();
after(() => app.locals.close());
const post = (body) =>
  request(app)
    .post("/api/conversation/speech")
    .set("Host", "127.0.0.1:3002")
    .send(body);
const event = (value) => `data: ${JSON.stringify(value)}\n\n`;
const audio = (...bytes) =>
  event({
    event_type: "step.delta",
    delta: { type: "audio", data: Buffer.from(bytes).toString("base64") },
  });
const collect = async (chunks) => {
  const bytes = [];
  for await (const chunk of chunks) bytes.push(...chunk);
  return bytes;
};
/** A streamed response cut into small pieces, as a network may deliver it. */
const streamed = (text) =>
  new Response(
    new ReadableStream({
      start(controller) {
        const bytes = new TextEncoder().encode(text);
        for (let i = 0; i < bytes.length; i += 7)
          controller.enqueue(bytes.slice(i, i + 7));
        controller.close();
      },
    }),
  );

test("speech is requested in a caring manner, unstored, and streamed back in order", async () => {
  let sent;
  const bytes = await collect(
    streamSpeech(
      async (url, init) => {
        sent = { url, headers: init.headers, body: JSON.parse(init.body) };
        return streamed(
          event({ event_type: "interaction.created" }) +
            audio(1, 2, 3, 4) +
            audio(5, 6) +
            "data: [DONE]\n\n",
        );
      },
      { text: "Aap theek hain?", language: "hinglish", apiKey: "k" },
    ),
  );
  assert.deepEqual(bytes, [1, 2, 3, 4, 5, 6]);
  assert.ok(!sent.url.includes("k="), "The key must not be in the address");
  assert.equal(sent.headers["x-goog-api-key"], "k");
  assert.equal(sent.body.store, false);
  const [part] = sent.body.input[0].content;
  assert.equal(part.text, "Aap theek hain?");
  assert.match(part.annotations[0].style, /caring[\s\S]*Hinglish/);
});

test("a used-up limit, an error and silence are failures", async () => {
  const run = (response) =>
    collect(
      streamSpeech(async () => response, {
        text: "Hello",
        language: "english",
        apiKey: "k",
      }),
    );
  await assert.rejects(run(new Response("{}", { status: 429 })), {
    code: "SPEECH_LIMIT",
  });
  await assert.rejects(run(streamed(event({ event_type: "error" }))), {
    code: "SPEECH_FAILED",
  });
  await assert.rejects(run(streamed("data: [DONE]\n\n")), {
    code: "SPEECH_FAILED",
  });
});

test("the speech route sends audio, or an error the page can fall back from", async () => {
  assert.equal((await post({ text: "Hello" })).status, 404);
  app.locals.speechKey = () => "k";
  app.locals.streamSpeech = async function* () {
    yield Uint8Array.of(1, 2);
    yield Uint8Array.of(3, 4);
  };
  const spoken = await post({ text: "Hello", language: "hindi" }).buffer(true);
  assert.equal(spoken.status, 200);
  assert.deepEqual([...spoken.body], [1, 2, 3, 4]);
  assert.equal((await post({ text: "" })).status, 400);
  assert.equal((await post({ text: "Hi", language: "french" })).status, 400);
  // eslint-disable-next-line require-yield
  app.locals.streamSpeech = async function* () {
    throw Object.assign(new Error("secret detail"), { code: "SPEECH_LIMIT" });
  };
  const failed = await post({ text: "Hello" });
  assert.equal(failed.status, 503);
  assert.equal(failed.body.code, "SPEECH_LIMIT");
  assert.ok(!JSON.stringify(failed.body).includes("secret"));
});

test("a Gemini chat key also speaks; other providers need a voice key", () => {
  const names = [
    "ADVDESK_MODEL_PROVIDER",
    "ADVDESK_OPENAI_BASE_URL",
    "ADVDESK_OPENAI_API_KEY",
    "ADVDESK_VOICE_API_KEY",
  ];
  const before = names.map((name) => process.env[name]);
  try {
    delete process.env.ADVDESK_VOICE_API_KEY;
    assert.equal(speechKey(), undefined);
    process.env.ADVDESK_MODEL_PROVIDER = "openai-compatible";
    process.env.ADVDESK_OPENAI_API_KEY = "chat";
    process.env.ADVDESK_OPENAI_BASE_URL = "https://api.openai.com/v1";
    assert.equal(speechKey(), undefined);
    process.env.ADVDESK_OPENAI_BASE_URL =
      "https://generativelanguage.googleapis.com/v1beta/openai";
    assert.equal(speechKey(), "chat");
    process.env.ADVDESK_VOICE_API_KEY = "voice";
    assert.equal(speechKey(), "voice");
  } finally {
    names.forEach((name, i) => {
      if (before[i] === undefined) delete process.env[name];
      else process.env[name] = before[i];
    });
  }
});

test("the chosen language reaches the model", async () => {
  const systems = [];
  const ask = (language) =>
    replyTo([{ role: "user", content: "Mera phone chori ho gaya" }], {
      policy: "POLICY",
      model: {
        provider: "openai-compatible",
        model: "m",
        url: "https://example.test/chat/completions",
      },
      transport: async (_url, init) => {
        systems.push(JSON.parse(init.body).messages[0].content);
        return Response.json({
          choices: [{ message: { content: "Kahan chori hua?" } }],
        });
      },
      language,
    });
  await ask("hinglish");
  await ask(undefined);
  assert.match(systems[0], /^POLICY[\s\S]*chose Hinglish/);
  assert.equal(systems[1], "POLICY");
});
