/** Model adapters: Claude by default, any OpenAI-compatible endpoint by setting. */
import test from "node:test";
import assert from "node:assert/strict";
import { requestCompletion } from "../features/conversation/model-provider.js";
import {
  chatModel,
  completionUrl,
} from "../features/conversation/model-config.js";

const request = {
  system: "Policy text",
  signal: AbortSignal.timeout(10000),
  messages: [{ role: "user", content: "Fictional account" }],
};
const withEnv = async (values, run) => {
  const previous = Object.fromEntries(
    Object.keys(values).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, values);
  try {
    return await run();
  } finally {
    for (const [key, value] of Object.entries(previous))
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
  }
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
const claudeMessage = (text, stop_reason = "end_turn") => ({
  id: "msg_test",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: text === null ? [] : [{ type: "text", text }],
  stop_reason,
  usage: { input_tokens: 1, output_tokens: 1 },
});

test("Claude is the default provider and receives the policy, history and settings", async () => {
  await withEnv({ ADVDESK_MODEL: "" }, async () => {
    assert.equal(chatModel(), "claude-opus-5-5");
    let calls = 0;
    const result = await requestCompletion(async (url, init) => {
      calls++;
      assert.match(String(url), /^https:\/\/api\.anthropic\.com\/v1\/messages/);
      const headers = new Headers(init.headers);
      assert.match(
        `${headers.get("x-api-key")} ${headers.get("authorization")}`,
        /test-key-not-used/,
      );
      assert.match(headers.get("anthropic-beta"), /server-side-fallback/);
      const body = JSON.parse(init.body);
      assert.equal(body.model, "claude-opus-5-5");
      assert.equal(body.system[0].text, "Policy text");
      assert.deepEqual(body.messages, request.messages);
      assert.deepEqual(body.output_config, { effort: "medium" });
      assert.equal(body.fallbacks, "default");
      assert.equal(body.thinking, undefined);
      return json(claudeMessage("Keep the receipt."));
    }, request);
    assert.equal(calls, 1);
    assert.deepEqual(result, {
      content: "Keep the receipt.",
      truncated: false,
    });
  });
});

test("Claude stop reasons and API errors map to stable codes", async () => {
  assert.deepEqual(
    await requestCompletion(
      async () => json(claudeMessage("Partial", "max_tokens")),
      request,
    ),
    { content: "Partial", truncated: true },
  );
  await assert.rejects(
    requestCompletion(
      async () => json(claudeMessage(null, "refusal")),
      request,
    ),
    { code: "MODEL_REFUSAL" },
  );
  await assert.rejects(
    requestCompletion(async () => json(claudeMessage(null)), request),
    { code: "MODEL_EMPTY_RESPONSE" },
  );
  for (const [status, type, code] of [
    [401, "authentication_error", "MODEL_AUTH_ERROR"],
    [403, "permission_error", "MODEL_AUTH_ERROR"],
    [404, "not_found_error", "MODEL_NOT_FOUND"],
    [402, "billing_error", "MODEL_QUOTA_EXHAUSTED"],
    [400, "invalid_request_error", "MODEL_HTTP_ERROR"],
  ])
    await assert.rejects(
      requestCompletion(
        async () =>
          json(
            { type: "error", error: { type, message: "secret detail" } },
            status,
          ),
        request,
      ),
      (error) => {
        assert.equal(error.code, code);
        assert.doesNotMatch(error.message, /secret detail/);
        return true;
      },
    );
});

test("other models without refusal fallbacks or effort get neither", async () => {
  await withEnv({ ADVDESK_MODEL: "claude-haiku-4-5" }, async () => {
    await requestCompletion(async (_url, init) => {
      const body = JSON.parse(init.body);
      assert.equal(body.fallbacks, undefined);
      assert.equal(body.output_config, undefined);
      return json(claudeMessage("Hi"));
    }, request);
  });
});

test("an OpenAI-compatible endpoint receives plain chat completions and server-only authentication", async () => {
  await withEnv(
    {
      ADVDESK_MODEL_PROVIDER: "openai-compatible",
      ADVDESK_MODEL: "llama3.1",
      ADVDESK_OPENAI_BASE_URL: "http://127.0.0.1:11434/v1",
      ADVDESK_OPENAI_API_KEY: "fictional-test-secret",
    },
    async () => {
      const result = await requestCompletion(async (url, init) => {
        assert.equal(url, "http://127.0.0.1:11434/v1/chat/completions");
        assert.equal(
          init.headers.Authorization,
          "Bearer fictional-test-secret",
        );
        assert.equal(init.signal, request.signal);
        const body = JSON.parse(init.body);
        assert.equal(body.model, "llama3.1");
        assert.equal(body.stream, false);
        assert.equal(body.store, undefined);
        assert.deepEqual(body.messages, [
          { role: "system", content: "Policy text" },
          ...request.messages,
        ]);
        return json({
          choices: [{ finish_reason: "stop", message: { content: "Answer" } }],
        });
      }, request);
      assert.deepEqual(result, { content: "Answer", truncated: false });
    },
  );
});

test("OpenAI-compatible failures and finish reasons are classified safely", async () => {
  const completion = (content, finish_reason = "stop") => ({
    ok: true,
    json: async () => ({ choices: [{ finish_reason, message: { content } }] }),
  });
  await withEnv(
    {
      ADVDESK_MODEL_PROVIDER: "openai-compatible",
      ADVDESK_MODEL: "gpt-test",
      ADVDESK_OPENAI_BASE_URL: "https://gateway.example/v1",
    },
    async () => {
      for (const [status, code] of [
        [401, "MODEL_AUTH_ERROR"],
        [403, "MODEL_AUTH_ERROR"],
        [429, "MODEL_RATE_LIMIT"],
        [404, "MODEL_NOT_FOUND"],
        [503, "MODEL_BUSY"],
        [500, "MODEL_HTTP_ERROR"],
      ])
        await assert.rejects(
          requestCompletion(async () => ({ ok: false, status }), request),
          { code },
        );
      await assert.rejects(
        requestCompletion(
          async () => ({
            ok: false,
            status: 429,
            json: async () => ({ error: { type: "insufficient_quota" } }),
          }),
          request,
        ),
        { code: "MODEL_QUOTA_EXHAUSTED" },
      );
      for (const [result, code] of [
        [completion("", "length"), "MODEL_EMPTY_RESPONSE"],
        [completion("", "content_filter"), "MODEL_REFUSAL"],
        [completion(""), "MODEL_EMPTY_RESPONSE"],
      ])
        await assert.rejects(
          requestCompletion(async () => result, request),
          { code },
        );
      for (const [reason, truncated] of [
        ["length", true],
        ["end_turn", false],
        [null, false],
      ])
        assert.deepEqual(
          await requestCompletion(
            async () => completion("Answer", reason),
            request,
          ),
          { content: "Answer", truncated },
        );
    },
  );
});

test("endpoint settings are validated", async () => {
  await withEnv(
    { ADVDESK_OPENAI_BASE_URL: "https://gateway.example/api/v1/" },
    () =>
      assert.equal(
        completionUrl(),
        "https://gateway.example/api/v1/chat/completions",
      ),
  );
  await withEnv(
    { ADVDESK_OPENAI_BASE_URL: "https://secret@gateway.example/v1" },
    () => assert.throws(() => completionUrl(), { code: "MODEL_CONFIG_ERROR" }),
  );
  await withEnv({ ADVDESK_MODEL_PROVIDER: "omniroute" }, () =>
    assert.throws(() => chatModel(), { code: "MODEL_CONFIG_ERROR" }),
  );
  await withEnv(
    { ADVDESK_MODEL_PROVIDER: "openai-compatible", ADVDESK_MODEL: "" },
    () => assert.throws(() => chatModel(), { code: "MODEL_CONFIG_ERROR" }),
  );
});

test("only OpenAI's own API receives the OpenAI-only store field", async () => {
  for (const [base, store] of [
    ["https://api.openai.com/v1", false],
    ["https://generativelanguage.googleapis.com/v1beta/openai/", undefined],
  ])
    await withEnv(
      {
        ADVDESK_MODEL_PROVIDER: "openai-compatible",
        ADVDESK_MODEL: "test-model",
        ADVDESK_OPENAI_BASE_URL: base,
      },
      () =>
        requestCompletion(async (url, init) => {
          assert.equal(JSON.parse(init.body).store, store, url);
          return json({
            choices: [{ finish_reason: "stop", message: { content: "Hi" } }],
          });
        }, request),
    );
});

const photoRequest = {
  system: "Policy text",
  signal: AbortSignal.timeout(10000),
  messages: [
    {
      role: "user",
      content: [
        { type: "text", text: "[The person attached: 1 photo.]" },
        { type: "image", mediaType: "image/jpeg", data: "/9j/AA==" },
        { type: "text", text: "This is the scratch" },
      ],
    },
  ],
};

test("photos reach Claude as base64 image blocks", async () => {
  await requestCompletion(async (_url, init) => {
    const [message] = JSON.parse(init.body).messages;
    assert.deepEqual(message.content[1], {
      type: "image",
      source: { type: "base64", media_type: "image/jpeg", data: "/9j/AA==" },
    });
    assert.equal(message.content[2].text, "This is the scratch");
    return json(claudeMessage("I can see a scratch."));
  }, photoRequest);
});

test("photos reach an OpenAI-compatible endpoint as data URLs", async () => {
  await withEnv(
    {
      ADVDESK_MODEL_PROVIDER: "openai-compatible",
      ADVDESK_MODEL: "vision-model",
      ADVDESK_OPENAI_BASE_URL: "http://127.0.0.1:11434/v1",
    },
    async () => {
      await requestCompletion(async (_url, init) => {
        const message = JSON.parse(init.body).messages[1];
        assert.deepEqual(message.content[1], {
          type: "image_url",
          image_url: { url: "data:image/jpeg;base64,/9j/AA==" },
        });
        return json({
          choices: [{ finish_reason: "stop", message: { content: "Seen" } }],
        });
      }, photoRequest);
    },
  );
});
