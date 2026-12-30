/** Page shell: clients search at "#", advocates use "#advocate", the reviewer "#review". */
import { useEffect, useState } from "react";
import { api } from "./api.js";
import { FindPage } from "./FindPage.jsx";
import { AdvocatePage } from "./AdvocatePage.jsx";
import { ReviewPage } from "./ReviewPage.jsx";

const PAGES = { advocate: AdvocatePage, review: ReviewPage };
const pageName = () => location.hash.slice(1).split("?")[0];

export function App() {
  const [page, setPage] = useState(pageName);
  const [options, setOptions] = useState();
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const changed = () => setPage(pageName());
    addEventListener("hashchange", changed);
    const timer = setTimeout(() => setSlow(true), 4000);
    api("/options")
      .then(setOptions, (failure) => setError(failure.message))
      .finally(() => clearTimeout(timer));
    return () => {
      removeEventListener("hashchange", changed);
      clearTimeout(timer);
    };
  }, []);
  const Page = PAGES[page] || FindPage;
  const link = (name, label) => (
    <a href={`#${name}`} aria-current={page === name ? "page" : undefined}>
      {label}
    </a>
  );
  return (
    <>
      <header>
        <div>
          <strong>AdvDesk</strong>
          <nav>
            {link("", "Find an advocate")}
            {link("advocate", "For advocates")}
          </nav>
        </div>
      </header>
      <main>
        <div className={Page === FindPage ? undefined : "narrow"}>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : options ? (
            <Page options={options} />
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
