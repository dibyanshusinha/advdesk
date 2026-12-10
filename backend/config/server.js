/**
 * Validate the configured port and fix the server host to loopback.
 * Keep these settings shared so access checks and the listener agree on the origin.
 */
import "./environment.js";

export function serverConfig() {
  const port = Number(process.env.ADVDESK_CONVERSATION_PORT || 3002);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(
      "ADVDESK_CONVERSATION_PORT must be an integer between 1 and 65535",
    );
  return { port, host: "127.0.0.1" };
}
