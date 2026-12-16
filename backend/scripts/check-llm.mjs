/**
 * Optional live conversation smoke check. Sends fictional text only.
 * `node backend/scripts/check-llm.mjs --interview` also prints the reply to a
 * fictional bike-collision opener, to eyeball the advocate interview style.
 */
import "../config/environment.js";
import { randomUUID } from "node:crypto";
import { converse } from "../features/conversation/conversation.js";
const interview = process.argv.includes("--interview");
const content = interview
  ? "hey I was travelling today and one bike hit me"
  : "Fictional connectivity test: say hello in one sentence.";
try {
  const result = await converse({
    sessionId: randomUUID(),
    requestId: randomUUID(),
    expectedRevision: 0,
    turns: [{ role: "user", content }],
  });
  console.log(
    `Live OmniRoute conversation passed (${result.reply.length} characters).`,
  );
  if (interview) console.log(`\nUser: ${content}\nAdvDesk: ${result.reply}`);
} catch (error) {
  console.error(
    `Conversation check failed: ${error.code || error.name}. Check the gateway connection, model ID and server credentials.`,
  );
  process.exitCode = 1;
}
