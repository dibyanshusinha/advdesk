/**
 * Render typed/voice conversation controls and the chat transcript.
 * Sending, retries and history updates are coordinated by workspace actions.
 */
import { textIn } from "../shared/hindi.js";
import { useWorkspace } from "../app/workspace-context.jsx";
import { Chat } from "../components/Chat.jsx";
import { VoiceOrb } from "../components/VoiceOrb.jsx";
import { photoUrl } from "../shared/api.js";
import { useRef, useState } from "react";

export function ConversationPage() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  const [message, setMessage] = useState("");
  const picker = useRef(null);
  return (
    <section
      className="conversation"
      id="conversation"
      aria-labelledby="conversation-title"
      hidden={s.page !== "conversation"}
    >
      <div className="voice-heading">
        <p className="note" id="matter-stage" role="status">
          {t("Your conversation")}
        </p>
        <h1 id="conversation-title">{t("I'm here. Take your time.")}</h1>
        <p className="note">{t("Tell your story in your own words.")}</p>
      </div>
      <VoiceOrb />
      <p className="state" id="voice-state" role="status">
        {t(s.status)}
      </p>
      {s.preferences.voice && s.ownVoice === "loading" && (
        <p className="note own-voice" id="own-voice" role="status">
          {t("Getting AdvDesk’s own voice ready, first time only… {percent}%", {
            percent: s.ownVoicePercent,
          })}
        </p>
      )}
      <button
        type="button"
        className="btn subtle interrupt"
        id="interrupt"
        onClick={a.microphone}
        hidden={s.voiceMode !== "speaking"}
      >
        {s.voiceWaiting ? t("Tap to talk") : t("Interrupt")}
      </button>
      <Chat />
      <div className="composer-area">
        <p
          className="note"
          id="live-transcript"
          aria-live="polite"
          hidden={!s.liveTranscript}
        >
          {s.liveTranscript}
        </p>
        <div className="response-actions">
          <button
            id="retry-ai"
            type="button"
            aria-label={t("Retry response")}
            title={t("Retry response")}
            onClick={() => a.respond()}
            hidden={!s.retry}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20 7v5h-5" />
              <path d="M20 12a8 8 0 1 0-2.3 5.7M20 7v5" />
            </svg>
          </button>
        </div>
        {s.attachments.length > 0 && (
          <ul className="pending-photos" aria-label={t("Photos to send")}>
            {s.attachments.map((file, i) => (
              <li key={file.id}>
                <img
                  src={photoUrl(s.sessionId, file.id)}
                  alt={file.name || t("Photo {number}", { number: i + 1 })}
                />
                <button
                  type="button"
                  aria-label={t("Remove {name}", {
                    name: file.name || t("Photo {number}", { number: i + 1 }),
                  })}
                  onClick={() => a.removeAttachment(file.id)}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <form
          className="composer"
          id="message-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (a.add(message)) setMessage("");
          }}
        >
          {s.attachmentsEnabled && (
            <>
              <input
                ref={picker}
                id="attach-input"
                type="file"
                accept="image/*,video/*"
                multiple
                hidden
                onChange={(event) => {
                  a.attach([...event.target.files]);
                  event.target.value = "";
                }}
              />
              <button
                type="button"
                id="attach"
                aria-label={t("Add photos or video")}
                title={t("Add photos or video")}
                disabled={s.uploading}
                onClick={() => picker.current.click()}
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.5 12.6 20.9a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8" />
                </svg>
              </button>
            </>
          )}
          <input
            id="message"
            aria-label={t("Your message")}
            placeholder={t("Type instead…")}
            maxLength="12000"
            required={s.attachments.length === 0}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <button
            type="submit"
            aria-label={t("Send reply")}
            title={t("Send reply")}
            disabled={s.uploading}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 19V5m-6 6 6-6 6 6" />
            </svg>
          </button>
        </form>
        <button
          className="btn"
          id="send-answer"
          type="button"
          onClick={a.sendAnswer}
          hidden={!s.sendAnswer}
        >
          {t("Send answer")}
        </button>
        <button
          className="btn subtle"
          id="open-matter"
          type="button"
          onClick={a.openMatter}
          hidden={
            !s.sessionId ||
            s.busy ||
            !s.turns.some((turn) => turn.role === "assistant")
          }
        >
          {s.matter
            ? t("Open matter for your advocate")
            : t("Prepare matter for your advocate")}
        </button>
      </div>
    </section>
  );
}
