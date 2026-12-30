/** The only model task is a conversational answer from the full chat history. */
import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  converse,
  contextWindow,
  REPLY_MAX,
} from "../features/conversation/conversation.js";
const answer = (text, stop_reason = "end_turn") =>
  new Response(
    JSON.stringify({
      id: "msg_test",
      type: "message",
      role: "assistant",
      model: "claude-opus-5-5",
      content: [{ type: "text", text }],
      stop_reason,
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
    { headers: { "content-type": "application/json" } },
  );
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
    assert.deepEqual(body.messages, turns);
    assert.match(body.system[0].text, /cannot open other documents/);
    return answer(
      "Keep the payment record and request a delivery date or refund in writing.",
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
      async () =>
        new Response(
          JSON.stringify({ type: "error", error: { type: "api_error" } }),
          { status: 400 },
        ),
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
      system = JSON.parse(init.body).system[0].text;
      return answer("I'm sorry, that sounds scary. Are you hurt?");
    },
  );
  assert.match(system, /experienced, practising advocate/);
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

test("the prompt asks for clarification, one step at a time, without self-undermining hedges", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /do not fit together, stop and clear that up/);
  assert.match(prompt, /So the bike hit your car while you were driving\?/);
  assert.match(prompt, /Never join two questions/);
  assert.match(prompt, /make that the only question in that reply/);
  assert.match(prompt, /one decisive, compact recommendation/);
  assert.match(prompt, /JH 01 AB 1234/);
  assert.match(prompt, /Do not add reflexive disclaimers/);
  assert.doesNotMatch(prompt, /must be confirmed with a local lawyer/);
});

test("long conversations send only recent turns to the model and say so", async () => {
  const turns = [];
  for (let i = 0; i < 30; i++)
    turns.push(
      { role: "user", content: `Question ${i} `.padEnd(3000, ".") },
      { role: "assistant", content: `Answer ${i} `.padEnd(3000, ".") },
    );
  turns.push({ role: "user", content: "Latest question" });
  process.env.ADVDESK_MODEL_CONTEXT_CHARS = "60000";
  let sent;
  try {
    await converse(input(turns), async (_url, init) => {
      sent = JSON.parse(init.body);
      return answer("Reply");
    });
  } finally {
    delete process.env.ADVDESK_MODEL_CONTEXT_CHARS;
  }
  const chat = sent.messages;
  assert.ok(chat.length < turns.length);
  assert.equal(chat[0].role, "user");
  assert.equal(chat.at(-1).content, "Latest question");
  assert.ok(chat.reduce((n, m) => n + m.content.length, 0) <= 60000);
  assert.match(sent.system[0].text, /left out/);
});

test("the context window always keeps the latest user turn", () => {
  const turns = [
    { role: "user", content: "a".repeat(5000) },
    { role: "assistant", content: "b".repeat(5000) },
    { role: "user", content: "c".repeat(5000) },
  ];
  assert.deepEqual(contextWindow(turns, 1000), {
    turns: turns.slice(2),
    omitted: true,
  });
  assert.deepEqual(contextWindow(turns, 20000), { turns, omitted: false });
});

test("a reply cut at the token limit is returned with a note, within limits", async () => {
  const result = await converse(
    input([{ role: "user", content: "Explain everything" }]),
    async () => answer("x".repeat(REPLY_MAX + 500), "max_tokens"),
  );
  assert.equal(result.truncated, true);
  assert.ok(result.reply.length <= REPLY_MAX);
  assert.match(result.reply, /Ask me to continue/);
});

test("photos become labelled image parts, newest first within the budget", async () => {
  const { modelMessages, MAX_IMAGES_PER_REPLY } =
    await import("../features/conversation/conversation.js");
  const ids = Array.from(
    { length: MAX_IMAGES_PER_REPLY + 2 },
    (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
  );
  const file = (kind) => ({
    mediaType: "image/jpeg",
    kind,
    data: "aW1n",
  });
  const turns = [
    { role: "user", content: "Old photos", attachments: ids.slice(0, 2) },
    { role: "assistant", content: "Thanks." },
    {
      role: "user",
      content: "",
      attachments: ids.slice(2, 6),
    },
    { role: "assistant", content: "And?" },
    { role: "user", content: "More", attachments: ids.slice(6) },
  ];
  const messages = modelMessages(turns, (id) =>
    file(ids.indexOf(id) >= 2 && ids.indexOf(id) < 6 ? "video-frame" : "photo"),
  );
  assert.match(
    messages[0].content[0].text,
    /2 earlier attachments are not shown/,
  );
  assert.equal(messages[0].content.length, 2);
  assert.match(
    messages[2].content[0].text,
    /4 still frames taken from a video/,
  );
  assert.equal(messages[2].content.filter((p) => p.type === "image").length, 4);
  assert.equal(messages[1].content, "Thanks.");
  assert.equal(messages[4].content.at(-1).text, "More");
});

test("the prompt asks for photos, weighs routes by stakes and cites only real law", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /attach photos or a short video/);
  assert.match(prompt, /Weigh every route against the amount at stake/);
  assert.match(prompt, /Police often delay or discourage/);
  assert.match(prompt, /Do not apply fixed money thresholds/);
  assert.doesNotMatch(prompt, /Rs 2,000 to 10,000/);
  assert.match(prompt, /Bharatiya Nyaya Sanhita/);
  assert.match(prompt, /Never invent a case name/);
  assert.match(prompt, /the police decide whether to register it/);
  assert.match(prompt, /do not raise it again/);
  assert.doesNotMatch(prompt, /do not ask the user to upload files/);
});

const noted = (stage, reply) =>
  `<notes>\nStage: ${stage}\nKnown: no licence\n</notes>\n<reply>\n${reply}\n</reply>`;
const opener = input([{ role: "user", content: "My gun went off." }]);

test("case notes never reach the person, even when the format is incomplete", async () => {
  for (const text of [
    noted("listening", "Where is the gun now?"),
    "<notes>Stage: listening</notes>\nWhere is the gun now?",
    "<notes>Stage: listening\n<reply>Where is the gun now?",
    "Where is the gun now?",
  ])
    assert.equal(
      (await converse(opener, async () => answer(text))).reply,
      "Where is the gun now?",
    );
  await assert.rejects(
    converse(opener, async () =>
      answer("<notes>Stage: listening", "max_tokens"),
    ),
    { code: "MODEL_EMPTY_RESPONSE" },
  );
});

test("a draft that breaks the interview rules is rewritten once", async () => {
  const bodies = [];
  const drafts = [
    noted("listening", "I understand. Where is the gun? Who saw it?"),
    noted("listening", "The gun is the bigger problem. Where is it now?"),
  ];
  const { reply } = await converse(opener, async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return answer(drafts[bodies.length - 1]);
  });
  assert.equal(reply, "The gun is the bigger problem. Where is it now?");
  assert.equal(bodies.length, 2);
  const note = bodies[1].messages.at(-1).content;
  assert.match(note, /stock phrase/);
  assert.match(note, /more than one question/);
});

test("the first draft is kept when the rewrite fails or is no better", async () => {
  const first = "Where is the gun? Who saw it?";
  for (const second of [
    () => new Response("{}", { status: 400 }),
    () => answer("Who saw it? Where is the gun?"),
  ]) {
    let calls = 0;
    const { reply } = await converse(opener, async () =>
      ++calls === 1 ? answer(first) : second(),
    );
    assert.equal(reply, first);
    assert.equal(calls, 2);
  }
});

test("the draft check allows long advice and quoted questions but not long interviews", async () => {
  const { reviewDraft } =
    await import("../features/conversation/reply-review.js");
  const long = "word ".repeat(120) + "Can you do that today?";
  assert.equal(reviewDraft({ reply: long, stage: "advising" }).length, 0);
  assert.equal(reviewDraft({ reply: long, stage: "listening" }).length, 1);
  const quoted =
    'If they ask "where is the gun?", say your lawyer will answer. Is that clear?';
  assert.equal(reviewDraft({ reply: quoted }).length, 0);
});

test("the prompt prepares a defence instead of lecturing, within honest limits", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /When the person may be the one blamed/);
  assert.match(prompt, /"Contact a lawyer" on its own is not advice/);
  assert.match(prompt, /they must not lie/);
  assert.match(prompt, /section 25\(1B\)\(a\)/);
  assert.match(prompt, /section 482/);
});

test("the prompt uses the law for the client and avoids creating new exposure", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /## Use the law for them/);
  assert.match(prompt, /never with a new problem of your making/);
  assert.match(prompt, /Law for them:/);
  assert.match(prompt, /Never invent a defence/);
  assert.match(prompt, /does not by itself protect against prosecution/);
});

test("the prompt gives truthful words to use and things not to say", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /## Tell them what to say and what not to say/);
  assert.match(prompt, /the exact words to use, in quotes/);
  assert.match(prompt, /Every sentence must be true/);
  assert.match(prompt, /Never supply a false or misleading account/);
});

test("the prompt recommends early private settlement and states its limits", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /make settlement your first recommendation/);
  assert.match(prompt, /before any FIR, the two sides can settle privately/);
  assert.match(prompt, /It binds the two people, not the police/);
  assert.match(prompt, /must not promise to hide the weapon/);
});

test("the prompt builds a defence for charges that cannot be settled", () => {
  const prompt = readFileSync(
    new URL("../features/conversation/reply-prompt.md", import.meta.url),
    "utf8",
  );
  assert.match(prompt, /Never stop at "that is the State's case"/);
  assert.match(prompt, /one main line and one fallback/);
  assert.match(prompt, /never suggest a bribe/);
});
