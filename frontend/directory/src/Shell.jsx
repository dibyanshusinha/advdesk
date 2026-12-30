/** The frame around each site. It loads the choices every form needs, then its page. */
import { useEffect, useState } from "react";
import { api } from "./api.js";

export function Shell({ title, wide, children }) {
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
      <header>
        <div>
          <strong>AdvDesk</strong>
          <span>{title}</span>
        </div>
      </header>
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
