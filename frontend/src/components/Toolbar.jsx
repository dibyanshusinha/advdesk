/** The bar under the header: keep conversation navigation and settings within reach. */
import { textIn } from "../shared/hindi.js";
import { useWorkspace } from "../app/workspace-context.jsx";
export function Toolbar() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  return (
    <div className="toolbar" hidden={s.page === "welcome"}>
      <button
        className="round"
        id="back"
        onClick={() =>
          a.navigate(s.page === "matter" ? "conversation" : "welcome")
        }
        aria-label={
          s.page === "matter"
            ? t("Back to the conversation")
            : t("Pause and return Home")
        }
      >
        ←
      </button>
      <button
        className="round"
        id="open-settings"
        type="button"
        aria-label={t("Settings")}
        title={t("Settings")}
        onClick={() => a.setDialog("settings")}
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3.2" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.8 1.2v.1a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.8-1.2l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0-1.2-2.8H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.8l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.8 1.2l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0 1.2 2.8h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
        </svg>
      </button>
    </div>
  );
}
