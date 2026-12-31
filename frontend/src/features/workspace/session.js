/** Browser recovery stores conversation text, photo IDs and request/revision metadata. */
export const userText = (turns) =>
  turns.filter((turn) => turn.role === "user").map((turn) => turn.content);
/** A turn's role, text and any photo IDs, without other fields. */
export const keepTurn = ({ role, content, attachments }) =>
  Array.isArray(attachments) && attachments.length
    ? {
        role,
        content,
        attachments: attachments.filter((id) => typeof id === "string"),
      }
    : { role, content };
export function restoreSession(saved = {}) {
  const turns = (Array.isArray(saved.turns) ? saved.turns : [])
    .filter(
      (turn) =>
        ["user", "assistant"].includes(turn?.role) &&
        typeof turn.content === "string",
    )
    .map(keepTurn);
  return {
    turns,
    statements: userText(turns),
    currentWorkingId: saved.currentWorkingId || crypto.randomUUID(),
    sessionId: saved.sessionId || null,
    serverRevision: saved.serverRevision || 0,
    pendingRequest: saved.pendingRequest || null,
    // The brief for an advocate: { text (English), hindi, created, stale, corrected, missing }.
    // `corrected` names the version changed since the two last matched.
    matter: typeof saved.matter?.text === "string" ? saved.matter : null,
    // Photos picked for the next message: { id, name }.
    attachments: Array.isArray(saved.attachments) ? saved.attachments : [],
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
      "attachments",
      "matter",
    ].map((key) => [key, state[key]]),
  );
}
