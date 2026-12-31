/**
 * The frame around each page. It loads the choices every form needs, then the page.
 * `current` marks the place in the header all client and advocate pages share.
 */
import { useEffect, useState } from "react";
import { Logo } from "../../src/components/Logo.jsx";
import { SiteHeader } from "../../src/components/SiteHeader.jsx";
import { api } from "./api.js";

export function Shell({ current, title, wide, children }) {
  const [options, setOptions] = useState();
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    api("/options")
      .then(setOptions, (failure) => setError(failure.message))
      .finally(() => clearTimeout(timer));
    return () => clearTimeout(timer);
  }, []);
  return (
    <>
      {current ? (
        <SiteHeader
          home={import.meta.env.INTERVIEW_PAGE}
          directory="./"
          current={current}
        />
      ) : (
        <header className="site-header">
          <div>
            <div className="brand">
              <Logo />
            </div>
            <span>{title}</span>
          </div>
        </header>
      )}
      {options?.testSite && (
        <p className="test-site">
          Test site: the advocates are made up and no money moves. Please do not
          enter real details.
        </p>
      )}
      <main>
        <div className={wide ? undefined : "narrow"}>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : options ? (
            children(options)
          ) : (
            <p role="status">
              {slow
                ? "Waking the server up. This can take about a minute."
                : "Loading…"}
            </p>
          )}
        </div>
      </main>
    </>
  );
}

/** Buttons that switch between parts of one page: { name: label }. */
export const Tabs = ({ tabs, tab, setTab }) => (
  <div className="tabs">
    {Object.entries(tabs).map(([name, label]) => (
      <button
        key={name}
        aria-current={tab === name ? "page" : undefined}
        onClick={() => setTab(name)}
      >
        {label}
      </button>
    ))}
  </div>
);
