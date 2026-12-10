/** Optional live conversation smoke check. Sends fictional text only. */
import "../config/environment.js";
import { randomUUID } from "node:crypto";
import { converse } from "../features/conversation/conversation.js";
try {
  const result = await converse({
    sessionId: randomUUID(),
    requestId: randomUUID(),
    expectedRevision: 0,
    turns: [
      {
        role: "user",
        content: "Fictional connectivity test: say hello in one sentence.",
      },
    ],
  });
  console.log(
    `Live OmniRoute conversation passed (${result.reply.length} characters).`,
  );
} catch (error) {
  console.error(
    `Conversation check failed: ${error.code || error.name}. Check the gateway connection, model ID and server credentials.`,
  );
  process.exitCode = 1;
}
