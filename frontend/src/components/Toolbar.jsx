/** The bar under the header: keep conversation navigation and settings within reach. */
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
        id="open-settings"
        type="button"
        onClick={() => a.setDialog("settings")}
      >
        Settings · <span lang="hi">सेटिंग्स</span>
      </button>
    </div>
  );
}
