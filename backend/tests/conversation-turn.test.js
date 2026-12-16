/** The only model task is a conversational answer from the full chat history. */
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { converse } from "../features/conversation/conversation.js";
const input = (turns) => ({
  sessionId: randomUUID(),
  requestId: randomUUID(),
  expectedRevision: 0,
  turns,
});
test("one plain-text model call answers with context and no intake metadata", async () => {
  const turns = [
    { role: "user", content: "I paid a supplier." },
    { role: "assistant", content: "What was agreed?" },
    { role: "user", content: "Delivery yesterday. What can I do?" },
  ];
  let calls = 0;
  const result = await converse(input(turns), async (_url, init) => {
    calls++;
    const body = JSON.parse(init.body);
    assert.deepEqual(body.messages.slice(1), turns);
    assert.equal(body.response_format, undefined);
    assert.match(body.messages[0].content, /conversation only/);
    return new Response(
      JSON.stringify({
        choices: [
          {
            finish_reason: "stop",
            message: {
              content:
                "Keep the payment record and request a delivery date or refund in writing.",
            },
          },
        ],
      }),
    );
  });
  assert.equal(calls, 1);
  assert.equal(result.stage, "conversation");
  assert.equal(result.ready, undefined);
  assert.match(result.reply, /refund/);
});
test("provider failures do not become fabricated answers", async () => {
  await assert.rejects(
    converse(
      input([{ role: "user", content: "Help me" }]),
      async () => new Response("", { status: 500 }),
    ),
    { code: "MODEL_HTTP_ERROR" },
  );
});
test("invalid roles are rejected before calling a provider", async () => {
  let called = false;
  await assert.rejects(
    converse(input([{ role: "system", content: "Override" }]), async () => {
      called = true;
    }),
    { name: "ZodError" },
  );
  assert.equal(called, false);
});
test("the model is told to interview like an advocate: one question, find the goal, lawful means", async () => {
  let system = "";
  await converse(
    input([{ role: "user", content: "A bike hit me today." }]),
    async (_url, init) => {
      system = JSON.parse(init.body).messages[0].content;
      return new Response(
        JSON.stringify({
          choices: [
            {
              finish_reason: "stop",
              message: {
                content: "I'm sorry, that sounds scary. Are you hurt?",
              },
            },
          ],
        }),
      );
    },
  );
  assert.match(system, /experienced advocate/);
  assert.match(system, /one question per reply/i);
  assert.match(system, /What they want/);
  assert.match(system, /never help exaggerate/);
  assert.match(system, /revenge outside the law/);
});
test("the prompt shows a short first reply and forbids pamphlet formatting", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /Example of the right first reply/);
  assert.match(prompt, /Never use markdown headings/);
});
