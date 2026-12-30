/** The language of replies. Mock transports only. */
import test from "node:test";
import assert from "node:assert/strict";
import { replyTo } from "../features/conversation/turn.js";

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
