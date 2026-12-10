import test from "node:test";
import assert from "node:assert/strict";
import { modelTransport } from "../features/conversation/model-provider.js";
import { completionUrl } from "../features/conversation/model-config.js";

const completion = (content = '{"target":null}', finish_reason = "stop") => ({
  ok: true,
  json: async () => ({ choices: [{ finish_reason, message: { content } }] }),
});
const request = {
  method: "POST",
  signal: AbortSignal.timeout(10000),
  body: JSON.stringify({
    model: "gateway/text",
    messages: [{ role: "user", content: "Fictional account" }],
  }),
};

test("OmniRoute receives plain chat completions and server-only authentication", async () => {
  const previous = process.env.ADVDESK_OMNIROUTE_API_KEY;
  process.env.ADVDESK_OMNIROUTE_API_KEY = "fictional-test-secret";
  try {
    const result = await modelTransport(
      async (url, init) => {
        assert.equal(url, "http://127.0.0.1:20128/v1/chat/completions");
        assert.equal(
          init.headers.Authorization,
          "Bearer fictional-test-secret",
        );
        assert.equal(init.signal, request.signal);
        assert.equal(init.headers["X-OmniRoute-No-Cache"], "true");
        assert.equal(init.headers["x-omniroute-no-memory"], "true");
        assert.ok(!init.body.includes("fictional-test-secret"));
        const body = JSON.parse(init.body);
        assert.equal(body.model, "gateway/text");
        assert.equal(body.store, false);
        assert.equal(body.stream, false);
        assert.deepEqual(body.messages, JSON.parse(request.body).messages);
        assert.equal(body.response_format, undefined);
        return completion();
      },
      null,
      request,
    );
    assert.equal((await result.json()).message.content, '{"target":null}');
  } finally {
    if (previous === undefined) delete process.env.ADVDESK_OMNIROUTE_API_KEY;
    else process.env.ADVDESK_OMNIROUTE_API_KEY = previous;
  }
});

test("gateway failures retain safe classifications without exposing response bodies", async () => {
  for (const [status, code] of [
    [401, "MODEL_AUTH_ERROR"],
    [403, "MODEL_AUTH_ERROR"],
    [429, "MODEL_RATE_LIMIT"],
    [404, "MODEL_NOT_FOUND"],
    [500, "MODEL_HTTP_ERROR"],
  ]) {
    await assert.rejects(
      modelTransport(async () => ({ ok: false, status }), null, request),
      { code },
    );
  }
  await assert.rejects(
    modelTransport(
      async () => ({
        ok: false,
        status: 429,
        json: async () => ({ error: { type: "insufficient_quota" } }),
      }),
      null,
      request,
    ),
    { code: "MODEL_QUOTA_EXHAUSTED" },
  );
  for (const [result, code] of [
    [completion("", "length"), "MODEL_INCOMPLETE"],
    [completion("", "content_filter"), "MODEL_REFUSAL"],
    [completion(""), "MODEL_EMPTY_RESPONSE"],
    [
      {
        ok: true,
        json: async () => ({
          choices: [
            { finish_reason: "stop", message: { refusal: "declined" } },
          ],
        }),
      },
      "MODEL_REFUSAL",
    ],
  ])
    await assert.rejects(
      modelTransport(async () => result, null, request),
      { code },
    );
});

test("custom gateway paths are preserved and invalid URL credentials are rejected", () => {
  const previous = process.env.ADVDESK_OMNIROUTE_BASE_URL;
  try {
    process.env.ADVDESK_OMNIROUTE_BASE_URL = "https://gateway.example/api/v1/";
    assert.equal(
      completionUrl(),
      "https://gateway.example/api/v1/chat/completions",
    );
    process.env.ADVDESK_OMNIROUTE_BASE_URL =
      "https://secret@gateway.example/v1";
    assert.throws(() => completionUrl(), { code: "MODEL_CONFIG_ERROR" });
  } finally {
    if (previous === undefined) delete process.env.ADVDESK_OMNIROUTE_BASE_URL;
    else process.env.ADVDESK_OMNIROUTE_BASE_URL = previous;
  }
});
