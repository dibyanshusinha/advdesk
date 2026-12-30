/**
 * The public site. Its address opens the advocate's side. A client arrives at "#case"
 * from a prepared matter in the interview app; there is no open search to land on. The
 * administrator's side is a separate page, AdminPage.jsx.
 */
import { useEffect, useState } from "react";
import { AdvocatePage } from "./AdvocatePage.jsx";
import { CasePage } from "./CasePage.jsx";
import { Shell } from "./Shell.jsx";

const isCase = () => /^#case\b/.test(location.hash);

export function App() {
  // Counting visits starts the page again when another matter opens it.
  const [visit, setVisit] = useState(() => ({ client: isCase(), count: 0 }));
  useEffect(() => {
    const changed = () =>
      setVisit(({ count }) => ({ client: isCase(), count: count + 1 }));
    addEventListener("hashchange", changed);
    return () => removeEventListener("hashchange", changed);
  }, []);
  return visit.client ? (
    <Shell title="Your case" wide>
      {(options) => <CasePage key={visit.count} options={options} />}
    </Shell>
  ) : (
    <Shell title="For advocates">
      {(options) => <AdvocatePage options={options} />}
    </Shell>
  );
}
