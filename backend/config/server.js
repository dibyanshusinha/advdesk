/**
 * Validate the configured port and fix the server host to loopback. In a GitHub
 * codespace, also name the private address GitHub forwards to that port.
 * Keep these settings shared so access checks and the listener agree on the origin.
 */
import "./environment.js";

export function serverConfig() {
  const port = Number(process.env.ADVDESK_CONVERSATION_PORT || 3002);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(
      "ADVDESK_CONVERSATION_PORT must be an integer between 1 and 65535",
    );
  return {
    port,
    host: "127.0.0.1",
    forwardedHost: codespaceHost(port),
    directoryPort: Number(process.env.ADVDESK_DIRECTORY_PORT || 3003),
  };
}

/** For example "my-codespace-3002.app.github.dev"; undefined outside Codespaces. */
function codespaceHost(port) {
  const {
    CODESPACES,
    CODESPACE_NAME: name,
    GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: domain,
  } = process.env;
  return CODESPACES === "true" && name && domain
    ? `${name}-${port}.${domain}`
    : undefined;
}
