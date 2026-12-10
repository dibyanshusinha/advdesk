/**
 * Render typed/voice conversation controls and the chat transcript.
 * Sending, retries and history updates are coordinated by workspace actions.
 */
import { useWorkspace } from "../app/workspace-context.jsx";
import { Chat } from "../components/Chat.jsx";
import { VoiceOrb } from "../components/VoiceOrb.jsx";
import { useState } from "react";

export function ConversationPage() {
  const { state: s, actions: a } = useWorkspace();
  const [message, setMessage] = useState("");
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
      <button
        type="button"
        className="btn subtle interrupt"
        id="interrupt"
        onClick={a.microphone}
        hidden={s.voiceMode !== "speaking"}
      >
        Interrupt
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
        <form
          className="composer"
          id="message-form"
          onSubmit={(event) => {
            event.preventDefault();
            if (a.add(message)) setMessage("");
          }}
        >
          <input
            id="message"
            aria-label="Your message"
            placeholder="Type instead…"
            maxLength="12000"
            required
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
          <button type="submit" aria-label="Send reply" title="Send reply">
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
      </div>
    </section>
  );
}
