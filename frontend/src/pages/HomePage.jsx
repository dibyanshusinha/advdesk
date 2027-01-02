/** Entry points for a new chat or the active conversation retained in this tab. */
import { textIn } from "../shared/hindi.js";
import { useWorkspace } from "../app/workspace-context.jsx";
import { unauthorise } from "../browser/access.js";
import { browserOnly } from "../shared/api.js";
export function HomePage() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
  return (
    <section
      id="welcome"
      aria-labelledby="welcome-title"
      hidden={s.page !== "welcome"}
    >
      <div className="home-heading">
        <p className="eyebrow">{t("YOUR ADVDESK")}</p>
        <h1 id="welcome-title">{t("Let's talk it through.")}</h1>
        <p className="note">
          {t("Tell me what happened or what help you need.")}
        </p>
      </div>
      <div className="home-ctas">
        <button
          className="home-card featured"
          id="new-matter"
          onClick={a.newConversation}
        >
          <span>
            <strong>{t("New conversation")}</strong>
            <small>{t("Speak or type at your own pace.")}</small>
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
            <strong>{t("Continue conversation")}</strong>
            <small>{t("Pick up where you left off.")}</small>
          </span>
          <span aria-hidden="true">→</span>
        </button>
      </div>
      {import.meta.env.DIRECTORY_PAGE && (
        <p className="home-advocate">
          {t("Are you an advocate?")}{" "}
          <a href={import.meta.env.DIRECTORY_PAGE}>
            {t("Log in or create your profile")}
          </a>
        </p>
      )}
      {/* Removes the login key from this browser. Not "Log out": the header's "Log in" is
          for the separate client and advocate accounts. */}
      {browserOnly && (
        <button
          className="btn subtle unauthorise"
          id="unauthorise"
          onClick={async () => {
            a.stop();
            await unauthorise();
            location.reload();
          }}
        >
          {t("Unauthorise this browser")}
        </button>
      )}
    </section>
  );
}
