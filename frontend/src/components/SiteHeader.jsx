/**
 * The header on every client and advocate page, so that they read as one site, and the
 * choice of side on the login page. The interview and the directory are separate builds
 * at one address; each passes the links that lead to the other.
 */
import { useSyncExternalStore } from "react";
import { Logo } from "./Logo.jsx";
import { siteSession } from "../shared/site-session.js";

/**
 * `directory` is empty where there is no advocate directory, which leaves only the name.
 * `onHome` lets the interview go home without loading the page again.
 */
export function SiteHeader({ home, directory, current, onHome }) {
  const isAdvocate = useSyncExternalStore(
    siteSession.subscribe,
    siteSession.isAdvocate,
  );
  const isClient = useSyncExternalStore(
    siteSession.subscribe,
    siteSession.isClient,
  );
  const link = (name) => ({
    "aria-current": current === name ? "page" : undefined,
  });
  const goHome =
    onHome &&
    ((event) => {
      event.preventDefault();
      onHome();
    });
  return (
    <header className="site-header">
      <div>
        <a className="brand" href={home} onClick={goHome}>
          <Logo />
        </a>
        {directory && (
          <nav aria-label="AdvDesk">
            <a href={home} onClick={goHome} {...link("case")}>
              Your case
            </a>
            {isClient && (
              <a href={`${directory}#requests`} {...link("requests")}>
                My requests
              </a>
            )}
            {isAdvocate && (
              <a href={directory} {...link("advocate")}>
                My account
              </a>
            )}
            {!isAdvocate && !isClient && (
              <a className="log-in" href={`${directory}#requests`}>
                Log in
              </a>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}

export const RoleChoice = ({ role, client, advocate }) => (
  <nav className="role-choice" aria-label="Log in as">
    <a href={client} aria-current={role === "client" ? "page" : undefined}>
      Client
    </a>
    <a href={advocate} aria-current={role === "advocate" ? "page" : undefined}>
      Advocate
    </a>
  </nav>
);
