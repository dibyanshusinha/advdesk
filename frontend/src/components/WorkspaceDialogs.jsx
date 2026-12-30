/**
 * Select and render dialogs for the current workspace operation.
 */
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";
import { Dialog } from "./Dialog.jsx";
import { browserOnly } from "../shared/api.js";
import { userText } from "../features/workspace/session.js";

const place = browserOnly ? "browser" : "computer";
const provider = browserOnly
  ? "the AI model provider this page uses"
  : "the configured AI model provider (Claude by default)";

export function WorkspaceDialogs() {
  const { state: s, actions: a } = useWorkspace();
  const [editText, setEditText] = useState(s.statements[s.editIndex] || "");
  return (
    <>
      <Dialog
        id="voice-consent"
        aria-labelledby="consent-title"
        open={s.dialog === "voice-consent"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="consent-title">Before you speak</h2>
        <p>Which language will you speak?</p>
        <LanguagePicker id="consent-language" />
        <p>
          Your browser’s speech service may send audio to its provider to turn
          it into text. Conversation text is stored on this {place} and sent to{" "}
          {provider} for replies.{" "}
          {s.naturalVoice &&
            "Replies are sent to Google to be read aloud in a natural voice. "}
          Conversations are deleted after {s.retentionDays} days without a new
          message, or when you start a new conversation. Browser copies remain
          until you clear browser storage. Provider processing and retention
          depend on the gateway and its upstream services. You can pause at any
          time or type instead.
        </p>
        <div className="actions">
          <button
            className="btn"
            id="consent-cancel"
            onClick={() => {
              a.stop();
              a.setDialog(null);
            }}
          >
            Type instead
          </button>
          <button
            className="btn primary"
            id="consent-start"
            onClick={a.allowVoice}
          >
            Allow voice input
          </button>
        </div>
      </Dialog>
      <Dialog
        id="revision-conflict"
        aria-labelledby="conflict-title"
        open={s.dialog === "revision-conflict"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="conflict-title">This account changed elsewhere</h2>
        <p>
          Compare the saved account with your text before continuing. Both
          source versions remain in the local history.
        </p>
        <h3>Saved account</h3>
        <pre id="conflict-saved" style={{ whiteSpace: "pre-wrap" }}>
          {userText(s.conflictAccount?.turns || []).join("\n\n")}
        </pre>
        <h3>Your text</h3>
        <pre id="conflict-local" style={{ whiteSpace: "pre-wrap" }}>
          {userText(s.turns).join("\n\n")}
        </pre>
        <div className="actions">
          <button
            className="btn"
            id="conflict-load"
            onClick={() => a.resolveConflict(true)}
          >
            Use saved account
          </button>
          <button
            className="btn primary"
            id="conflict-keep"
            onClick={() => a.resolveConflict(false)}
          >
            Use my edited account
          </button>
          <button
            className="btn"
            id="conflict-cancel"
            onClick={() => a.setDialog(null)}
          >
            Decide later
          </button>
        </div>
      </Dialog>
      <Dialog
        id="new-conversation"
        aria-labelledby="new-conversation-title"
        open={s.dialog === "new-conversation"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="new-conversation-title">Start a new conversation?</h2>
        <p>
          The current conversation will be deleted from this {place}. Copy
          anything you want to keep first.
        </p>
        <div className="actions">
          <button
            className="btn"
            id="new-conversation-cancel"
            onClick={() => a.setDialog(null)}
          >
            Keep current conversation
          </button>
          <button
            className="btn primary"
            id="new-conversation-confirm"
            onClick={a.confirmNewConversation}
          >
            Delete and start new
          </button>
        </div>
      </Dialog>
      <Dialog
        id="edit-dialog"
        aria-labelledby="edit-title"
        open={s.dialog === "edit-dialog"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="edit-title">Correct your statement</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            a.saveCorrection(editText);
          }}
        >
          <textarea
            id="edit-text"
            aria-label="Corrected statement"
            maxLength="12000"
            rows="6"
            value={editText}
            onChange={(event) => setEditText(event.target.value)}
          ></textarea>
          <div className="actions">
            <button
              className="btn"
              type="button"
              onClick={() => a.setDialog(null)}
            >
              Cancel
            </button>
            <button className="btn primary" value="save">
              Save correction
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
