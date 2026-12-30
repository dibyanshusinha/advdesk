/** The Hindi and English versions of a matter must say the same. */
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import request from "supertest";
process.env.ADVDESK_CONVERSATION_PORT = "3002";
process.env.ADVDESK_INTAKE_DATABASE = ":memory:";
const { createApp } = await import("../app.js");
const { matterInOtherLanguage } =
  await import("../features/conversation/conversation.js");
const { englishLabels, hindiLabels, missingFigures } =
  await import("../features/conversation/matter-language.js");
const { advocateLink, shortMatter } =
  await import("../../frontend/src/shared/advocate-link.js");
const app = await createApp();
after(() => app.locals.close());

const MATTER = `MATTER
Unpaid wages

CLIENT
Name: To be filled in

WHAT HAPPENED
- 5 March 2026: paid ₹80,000

ADVOCATE NEEDED
Practice: Job and labour
City: Not known
State: Jharkhand
Request: Help with unpaid wages.
Summary: Wages are unpaid. Slips exist.
Advocates in the case: R. Das`;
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

test("headings and labels go into Hindi and back unchanged", () => {
  const hindi = hindiLabels(MATTER);
  assert.match(hindi, /^मामला\n/);
  assert.match(hindi, /नाम: भरना बाकी है/);
  assert.match(hindi, /केस में शामिल वकील: R\. Das/);
  assert.equal(englishLabels(hindi), MATTER);
});

test("the translation is given fixed words and reports lost figures", async () => {
  let sent;
  const reply = (text, stop) => async (_url, init) => {
    sent = JSON.parse(init.body);
    return answer(text, stop);
  };
  const result = await matterInOtherLanguage(
    { text: MATTER, to: "hindi" },
    reply("MATTER\nबकाया वेतन\n\nWHAT HAPPENED\n- 5 मार्च 2026: ₹8,000 दिए"),
  );
  assert.match(sent.system[0].text, /exactly the same thing/);
  assert.match(JSON.stringify(sent.messages), /Target language: Hindi/);
  assert.match(result.matter, /^मामला\nबकाया वेतन\n\nक्या हुआ/);
  assert.deepEqual(result.missing, ["80000"]);
  // Going back, the model sees the English headings it knows.
  await matterInOtherLanguage(
    { text: hindiLabels(MATTER), to: "english" },
    reply(MATTER),
  );
  assert.match(JSON.stringify(sent.messages), /ADVOCATE NEEDED/);
  // Half a translation is refused rather than shown as the whole matter.
  await assert.rejects(
    matterInOtherLanguage(
      { text: MATTER, to: "hindi" },
      reply("MATTER", "max_tokens"),
    ),
    { code: "MODEL_INCOMPLETE" },
  );
});

test("figures match across scripts and separators", () => {
  assert.deepEqual(missingFigures("₹1,50,000 on 5/3", "५/३ को 150000"), []);
});

test("the short Hindi version stays anonymous", () => {
  const short = shortMatter(hindiLabels(MATTER), "hindi");
  assert.match(short, /^मामला\nJob and labour, Jharkhand/);
  assert.match(short, /Wages are unpaid/);
  assert.doesNotMatch(short, /80,000|Das/);
  assert.match(advocateLink("https://a.example/", MATTER), /Job\+and\+labour/);
});

test("the translation route needs a live session and a language", async () => {
  const post = (path, body) =>
    request(app).post(path).set("Host", "127.0.0.1:3002").send(body);
  const { sessionId } = (await post("/api/conversation/session", {})).body;
  const path = (id) => `/api/conversation/session/${id}/matter/translation`;
  app.locals.translateMatter = async ({ to }) => ({ matter: to, missing: [] });
  const input = { text: MATTER, to: "hindi" };
  assert.deepEqual((await post(path(sessionId), input)).body, {
    matter: "hindi",
    missing: [],
  });
  assert.equal(
    (await post(path(sessionId), { ...input, to: "french" })).status,
    400,
  );
  assert.equal((await post(path(randomUUID()), input)).status, 410);
});
