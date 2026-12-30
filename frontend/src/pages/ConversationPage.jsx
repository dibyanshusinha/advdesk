/**
 * Render typed/voice conversation controls and the chat transcript.
 * Sending, retries and history updates are coordinated by workspace actions.
 */
import { useWorkspace } from "../app/workspace-context.jsx";
import { Chat } from "../components/Chat.jsx";
import { LanguagePicker } from "../components/LanguagePicker.jsx";
import { VoiceOrb } from "../components/VoiceOrb.jsx";
import { photoUrl } from "../shared/api.js";
import { useRef, useState } from "react";

export function ConversationPage() {
  const { state: s, actions: a } = useWorkspace();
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
          Your conversation
        </p>
        <h1 id="conversation-title">I'm here. Take your time.</h1>
        <p className="note">Tell your story in your own words.</p>
      </div>
      <VoiceOrb />
      <p className="state" id="voice-state" role="status">
        {s.status}
      </p>
      <LanguagePicker id="language" />
      {s.preferences.voice && s.ownVoice === "loading" && (
        <p className="note own-voice" id="own-voice" role="status">
          Getting AdvDesk’s own voice ready, first time only…{" "}
          {s.ownVoicePercent}%
        </p>
      )}
      <button
        type="button"
        className="btn subtle interrupt"
        id="interrupt"
        onClick={a.microphone}
        hidden={s.voiceMode !== "speaking"}
      >
        {s.voiceWaiting ? "Tap to talk" : "Interrupt"}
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
            aria-label="Retry response"
            title="Retry response"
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
          <ul className="pending-photos" aria-label="Photos to send">
            {s.attachments.map((file, i) => (
              <li key={file.id}>
                <img
                  src={photoUrl(s.sessionId, file.id)}
                  alt={file.name || `Photo ${i + 1}`}
                />
                <button
                  type="button"
                  aria-label={`Remove ${file.name || `photo ${i + 1}`}`}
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
                aria-label="Add photos or video"
                title="Add photos or video"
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
            aria-label="Your message"
            placeholder="Type instead…"
            maxLength="12000"
            required={s.attachments.length === 0}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <button
            type="submit"
            aria-label="Send reply"
            title="Send reply"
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
          Send answer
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
            ? "Open matter for your advocate"
            : "Prepare matter for your advocate"}
        </button>
      </div>
    </section>
  );
}
