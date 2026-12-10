/** Browser recovery stores only conversation text and request/revision metadata. */
export const intro =
  "Tell me what happened or what help you need. We can work through it together.";
export const userText = (turns) =>
  turns.filter((turn) => turn.role === "user").map((turn) => turn.content);
export function restoreSession(saved = {}) {
  const turns = (Array.isArray(saved.turns) ? saved.turns : [])
    .filter(
      (turn) =>
        ["user", "assistant"].includes(turn?.role) &&
        typeof turn.content === "string",
    )
    .map(({ role, content }) => ({ role, content }));
  return {
    turns,
    statements: userText(turns),
    currentWorkingId: saved.currentWorkingId || crypto.randomUUID(),
    sessionId: saved.sessionId || null,
    serverRevision: saved.serverRevision || 0,
    pendingRequest: saved.pendingRequest || null,
  };
}
export function snapshot(state) {
  return Object.fromEntries(
    [
      "turns",
      "currentWorkingId",
      "sessionId",
      "serverRevision",
      "pendingRequest",
    ].map((key) => [key, state[key]]),
  );
}
