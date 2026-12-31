/**
 * Render conversation turns, shared photos, scrolling and message edit/delete controls.
 */
import { textIn } from "../shared/hindi.js";
import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { photoUrl } from "../shared/api.js";
import { languageOf } from "../features/voice/languages.js";

export function Chat() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  const [menu, setMenu] = useState(null);
  const ref = useRef(null),
    follow = useRef(true);
  useEffect(() => {
    if (follow.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [s.turns]);
  const { intro } = languageOf(s.preferences.language);
  let statement = -1;
  return (
    <div
      ref={ref}
      className="chat"
      id="chat"
      role="log"
      aria-label={t("Conversation")}
      aria-live="polite"
      onScroll={() => {
        const el = ref.current;
        follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      }}
    >
      {[{ role: "assistant", content: intro }, ...s.turns].map(
        (turn, offset) => {
          const index = offset - 1,
            userIndex = turn.role === "user" ? ++statement : null;
          return (
            <div
              className={"turn" + (turn.role === "user" ? " user" : "")}
              key={offset}
            >
              {/* Before the text, so that the text can wrap around them. */}
              <div className="turn-controls">
                {index >= 0 && (
                  <details className="turn-menu" open={menu === index}>
                    <summary
                      className="turn-control"
                      aria-label={t("Message actions")}
                      onClick={(event) => {
                        event.preventDefault();
                        setMenu(menu === index ? null : index);
                      }}
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <g fill="currentColor">
                          <circle cx="12" cy="5" r="2" />
                          <circle cx="12" cy="12" r="2" />
                          <circle cx="12" cy="19" r="2" />
                        </g>
                      </svg>
                    </summary>
                    <div className="turn-menu-items">
                      {userIndex !== null && (
                        <button
                          type="button"
                          onClick={() => {
                            setMenu(null);
                            a.editStatement(userIndex);
                          }}
                        >
                          {t("Edit statement")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setMenu(null);
                          a.deleteMessage(index);
                        }}
                      >
                        {t("Delete message")}
                      </button>
                    </div>
                  </details>
                )}
                <button
                  type="button"
                  className="turn-control"
                  aria-label={t("Play message")}
                  onClick={() => a.play(turn.content)}
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path fill="currentColor" d="M8 5v14l11-7z" />
                  </svg>
                </button>
              </div>
              {turn.role === "user" ? (
                <strong className="unseen">{t("You")}</strong>
              ) : (
                <strong className="turn-name">{t("AdvDesk Saathi")}</strong>
              )}
              {turn.attachments?.length > 0 && (
                <div className="turn-photos">
                  {turn.attachments.map((id, i) => (
                    <img
                      key={id}
                      src={photoUrl(s.sessionId, id)}
                      alt={t("Shared photo {number}", { number: i + 1 })}
                      loading="lazy"
                    />
                  ))}
                </div>
              )}
              {turn.content && <p>{turn.content}</p>}
            </div>
          );
        },
      )}
    </div>
  );
}
