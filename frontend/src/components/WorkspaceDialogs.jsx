/**
 * Select and render dialogs for the current workspace operation.
 */
import { textIn } from "../shared/hindi.js";
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";
import { Dialog } from "./Dialog.jsx";
import { browserOnly } from "../shared/api.js";
import { LANGUAGES, languageOf } from "../features/voice/languages.js";
import { userText } from "../features/workspace/session.js";

const place = browserOnly ? "browser" : "computer";
const provider = browserOnly
  ? "the AI model provider this page uses"
  : "the AI model provider this app is set up with";

// The box before the person first speaks; its two main lines are each language's notice.
const CONSENT = {
  english: {
    title: "Before you speak",
    more: "Full details",
    type: "Type instead",
    allow: "Allow voice input",
    details: (days) =>
      `Your browser’s speech service may send audio to its provider to turn it into text. Conversation text is stored on this ${place} and sent to ${provider} for replies. Conversations are deleted after ${days} days without a new message, or when you start a new conversation. Browser copies remain until you clear browser storage. Provider processing and retention depend on the gateway and its upstream services. You can pause at any time or type instead.`,
  },
  hindi: {
    lang: "hi",
    title: "बोलने से पहले",
    more: "पूरी जानकारी",
    type: "लिखकर बताएँ",
    allow: "ठीक है, बोलें",
    details: (days) =>
      `आपकी आवाज़ को लिखने के लिए ब्राउज़र उसे अपनी स्पीच सर्विस को भेज सकता है। बातचीत का लिखा हुआ हिस्सा इस ${browserOnly ? "ब्राउज़र" : "कंप्यूटर"} पर रखा जाता है और जवाब पाने के लिए AI सर्विस को भेजा जाता है। ${days} दिन तक नया मैसेज न आने पर, या नई बातचीत शुरू करने पर, पुरानी बातचीत मिटा दी जाती है। ब्राउज़र में रखी कॉपी तब तक रहती है जब तक आप ब्राउज़र का डेटा साफ़ नहीं करते। AI सर्विस डेटा को कैसे और कब तक रखती है, यह उस सर्विस और उससे जुड़ी कंपनियों पर निर्भर है। आप कभी भी रुक सकते हैं या लिखकर बता सकते हैं।`,
  },
};

export function WorkspaceDialogs() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  const [editText, setEditText] = useState(s.statements[s.editIndex] || "");
  const consent = CONSENT[s.preferences.language] || CONSENT.english;
  const typeInstead = () => {
    a.stop();
    a.setDialog(null);
  };
  return (
    <>
      <Dialog
        id="voice-consent"
        aria-labelledby="consent-title"
        open={s.dialog === "voice-consent"}
        lang={consent.lang}
        onDismiss={typeInstead}
      >
        <h2 id="consent-title">{consent.title}</h2>
        {languageOf(s.preferences.language).notice.map((line) => (
          <p key={line} className="notice">
            {line}
          </p>
        ))}
        <details>
          <summary>{consent.more}</summary>
          <p>{consent.details(s.retentionDays)}</p>
        </details>
        <div className="actions">
          <button className="btn" id="consent-cancel" onClick={typeInstead}>
            {consent.type}
          </button>
          <button
            className="btn primary"
            id="consent-start"
            onClick={a.allowVoice}
          >
            {consent.allow}
          </button>
        </div>
      </Dialog>
      <Dialog
        id="choose-language"
        aria-labelledby="choose-language-title"
        open={s.dialog === "language"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="choose-language-title">
          Choose your language
          <span lang="hi">अपनी भाषा चुनें</span>
        </h2>
        {LANGUAGES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            className="btn language-card"
            lang={id === "hindi" ? "hi" : undefined}
            onClick={() => a.startIn(id)}
          >
            {label}
          </button>
        ))}
        {/* The chat says "AdvDesk Saathi" (companion), so say here what that is. */}
        <p className="note">
          AdvDesk Saathi is an AI, not a person.
          <br />
          <span lang="hi">AdvDesk साथी एक AI है, इंसान नहीं।</span>
        </p>
      </Dialog>
      <Dialog
        id="settings"
        aria-labelledby="settings-title"
        open={s.dialog === "settings"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="settings-title">{t("Settings")}</h2>
        <p>
          Language · <span lang="hi">भाषा</span>
        </p>
        <LanguagePicker id="language" />
        <label className="setting">
          <input
            id="voice-output"
            type="checkbox"
            checked={s.preferences.voice}
            onChange={(event) => a.preference("voice", event.target.checked)}
          />
          {t("Spoken replies")}
        </label>
        <div className="actions">
          <button
            className="btn primary"
            id="settings-done"
            onClick={() => a.setDialog(null)}
          >
            {t("Done")}
          </button>
        </div>
      </Dialog>
      <Dialog
        id="revision-conflict"
        aria-labelledby="conflict-title"
        open={s.dialog === "revision-conflict"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="conflict-title">{t("This account changed elsewhere")}</h2>
        <p>
          {t(
            "Compare the saved account with your text before continuing. Both source versions remain in the local history.",
          )}
        </p>
        <h3>{t("Saved account")}</h3>
        <pre id="conflict-saved" style={{ whiteSpace: "pre-wrap" }}>
          {userText(s.conflictAccount?.turns || []).join("\n\n")}
        </pre>
        <h3>{t("Your text")}</h3>
        <pre id="conflict-local" style={{ whiteSpace: "pre-wrap" }}>
          {userText(s.turns).join("\n\n")}
        </pre>
        <div className="actions">
          <button
            className="btn"
            id="conflict-load"
            onClick={() => a.resolveConflict(true)}
          >
            {t("Use saved account")}
          </button>
          <button
            className="btn primary"
            id="conflict-keep"
            onClick={() => a.resolveConflict(false)}
          >
            {t("Use my edited account")}
          </button>
          <button
            className="btn"
            id="conflict-cancel"
            onClick={() => a.setDialog(null)}
          >
            {t("Decide later")}
          </button>
        </div>
      </Dialog>
      <Dialog
        id="new-conversation"
        aria-labelledby="new-conversation-title"
        open={s.dialog === "new-conversation"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="new-conversation-title">{t("Start a new conversation?")}</h2>
        <p>
          {browserOnly
            ? t(
                "The current conversation will be deleted from this browser. Copy anything you want to keep first.",
              )
            : t(
                "The current conversation will be deleted from this computer. Copy anything you want to keep first.",
              )}
        </p>
        <div className="actions">
          <button
            className="btn"
            id="new-conversation-cancel"
            onClick={() => a.setDialog(null)}
          >
            {t("Keep current conversation")}
          </button>
          <button
            className="btn primary"
            id="new-conversation-confirm"
            onClick={a.confirmNewConversation}
          >
            {t("Delete and start new")}
          </button>
        </div>
      </Dialog>
      <Dialog
        id="edit-dialog"
        aria-labelledby="edit-title"
        open={s.dialog === "edit-dialog"}
        onDismiss={() => a.setDialog(null)}
      >
        <h2 id="edit-title">{t("Correct your statement")}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            a.saveCorrection(editText);
          }}
        >
          <textarea
            id="edit-text"
            aria-label={t("Corrected statement")}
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
              {t("Cancel")}
            </button>
            <button className="btn primary" value="save">
              {t("Save correction")}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
