/** Entry points for a new chat or the active conversation retained in this tab. */
import { useWorkspace } from "../app/workspace-context.jsx";
import { logOut } from "../browser/access.js";
import { browserOnly } from "../shared/api.js";
export function HomePage() {
  const { state: s, actions: a } = useWorkspace();
  return (
    <section
      id="welcome"
      aria-labelledby="welcome-title"
      hidden={s.page !== "welcome"}
    >
      <div className="home-heading">
        <p className="eyebrow">YOUR ADVDESK</p>
        <h1 id="welcome-title">Let's talk it through.</h1>
        <p className="note">Tell me what happened or what help you need.</p>
      </div>
      <div className="home-ctas">
        <button
          className="home-card featured"
          id="new-matter"
          onClick={a.newConversation}
        >
          <span>
            <strong>New conversation</strong>
            <small>Speak or type at your own pace.</small>
          </span>
          <span aria-hidden="true">↗</span>
        </button>
        <button
          className="home-card"
          id="resume-conversation"
          onClick={a.resume}
          hidden={!s.turns.length}
        >
          <span>
            <strong>Continue conversation</strong>
            <small>Pick up where you left off.</small>
          </span>
          <span aria-hidden="true">→</span>
        </button>
        {browserOnly && (
          <button
            className="btn subtle"
            id="log-out"
            onClick={async () => {
              a.stop();
              await logOut();
              location.reload();
            }}
          >
            Log out
          </button>
        )}
      </div>
      {import.meta.env.DIRECTORY_PAGE && (
        <p className="home-advocate">
          Are you an advocate?{" "}
          <a href={import.meta.env.DIRECTORY_PAGE}>
            Log in or create your profile
          </a>
        </p>
      )}
    </section>
  );
}
