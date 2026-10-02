import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import { Badge } from "../../shared/ui.jsx";
import { human } from "../../shared/format.js";

export function ExtractionPanel({ document: doc }) {
  const [result, setResult] = useState({
      status: doc.processingStatus,
      pages: [],
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = () =>
    api(`/documents/${doc.id}/extraction`)
      .then(setResult)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
    const timer = setInterval(load, 3000);
    return () => clearInterval(timer);
  }, [doc.id]);
  return (
    <div>
      <p>
        Local text extraction keeps your original document intact. Verify every
        fact and date against the original; extraction does not establish a
        legal deadline.
      </p>
      <Badge tone="neutral">{human(result.status)}</Badge>
      {error && <p className="error-text">{error}</p>}
      <button
        className="button space-top"
        disabled={busy || result.status === "QUEUED"}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api(`/documents/${doc.id}/extract`, "POST", {});
            setResult(r);
            await load();
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {result.pages?.length ? "Extract again" : "Extract document text"}
      </button>
      {result.status === "WAITING_CONFIGURATION" && (
        <p>
          Local extraction is not configured. Review the original manually or
          ask operations to configure the extractor.
        </p>
      )}
      {result.status === "NEEDS_MANUAL_REVIEW" && (
        <p>
          Reliable text could not be extracted. Review the original manually.
        </p>
      )}
      {result.pages?.map((p) => (
        <section key={p.id}>
          <h4>
            Page {p.page} · {human(p.method)} · Unverified
          </h4>
          <pre className="extracted-text">{p.text}</pre>
        </section>
      ))}
    </div>
  );
}
