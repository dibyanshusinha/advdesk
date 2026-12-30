/**
 * Optional live conversation smoke check. Sends fictional text only.
 * `node backend/scripts/check-llm.mjs --interview` also prints the reply to a
 * fictional bike-collision opener, to eyeball the advocate interview style.
 * `--replay [name]` prints the model's own next reply after every answer in a
 * fictional interview from sample-interviews.js, to compare prompts or models,
 * and then the matter brief.
 */
import "../config/environment.js";
import { randomUUID } from "node:crypto";
import {
  converse,
  prepareMatter,
} from "../features/conversation/conversation.js";
import { SAMPLES } from "./sample-interviews.js";
const replayAt = process.argv.indexOf("--replay");
const interview = process.argv.includes("--interview");
const content = interview
  ? "hey I was travelling today and one bike hit me"
  : "Fictional connectivity test: say hello in one sentence.";
const send = (turns) =>
  converse({
    sessionId: randomUUID(),
    requestId: randomUUID(),
    expectedRevision: 0,
    turns,
  });
async function replay(name) {
  const sample = SAMPLES[name];
  if (!sample)
    throw Object.assign(new Error("Unknown sample"), {
      code: `NO_SAMPLE (use ${Object.keys(SAMPLES).join(", ")})`,
    });
  const turns = [];
  for (const [question, answer] of sample) {
    // The sample's own questions keep each answer in context; the model's reply is printed.
    if (turns.length) turns.push({ role: "assistant", content: question });
    turns.push({ role: "user", content: answer });
    const { reply } = await send(turns);
    console.log(`Asked: ${question}\nUser: ${answer}\nAdvDesk: ${reply}\n`);
  }
  const { matter } = await prepareMatter({ turns });
  console.log(`Matter for the advocate:\n\n${matter}`);
}
try {
  if (replayAt >= 0) await replay(process.argv[replayAt + 1] || "firearm");
  else {
    const { reply } = await send([{ role: "user", content }]);
    console.log(`Live model conversation passed (${reply.length} characters).`);
    if (interview) console.log(`\nUser: ${content}\nAdvDesk: ${reply}`);
  }
} catch (error) {
  console.error(
    `Conversation check failed: ${error.code || error.name}. Check the model provider, model ID and server credentials.`,
  );
  process.exitCode = 1;
}
