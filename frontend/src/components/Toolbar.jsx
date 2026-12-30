/** The bar under the header: keep conversation navigation and spoken-reply preference within reach. */
import { useWorkspace } from "../app/workspace-context.jsx";
export function Toolbar() {
  const { state: s, actions: a } = useWorkspace();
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
            ? "Back to the conversation"
            : "Pause and return Home"
        }
      >
        ←
      </button>
      <button
        className="btn subtle"
        id="voice-output"
        type="button"
        aria-pressed={s.preferences.voice}
        onClick={() => a.preference("voice", !s.preferences.voice)}
      >
        Spoken replies {s.preferences.voice ? "on" : "off"}
      </button>
    </div>
  );
}
