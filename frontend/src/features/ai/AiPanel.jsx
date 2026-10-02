import { useState } from "react";
import { api } from "../../shared/api.js";
import { Badge } from "../../shared/ui.jsx";

export function AiPanel({ matterId }) {
  const [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [result, setResult] = useState(null),
    [error, setError] = useState("");
  return (
    <div>
      <p>
        Optional suggestions organize your intake text for review. They are not
        professional advice. The configured AI provider receives only your
        intake information; documents and private notes are excluded.
      </p>
      {!result && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              setResult(
                await api(`/matters/${matterId}/ai`, "POST", { consent }),
              );
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label className="checkbox">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            I consent to this optional AI processing.
          </label>
          <button className="button primary full" disabled={busy}>
            {busy ? "Preparing suggestions…" : "Prepare suggestions"}
          </button>
        </form>
      )}
      {error && <p className="error-text">{error}</p>}
      {result?.message && <p role="status">{result.message}</p>}
      {result?.artifact && (
        <div>
          <Badge tone="amber">Unreviewed suggestions</Badge>
          <h3>Draft summary</h3>
          <p>{result.artifact.summary}</p>
          <h4>Possible categories</h4>
          <p>{result.artifact.categories.join(", ")}</p>
          <h4>Suggested questions</h4>
          {result.artifact.questions.map((q, i) => (
            <p key={i}>{q}</p>
          ))}
          {result.artifact.facts.map((f, i) => (
            <blockquote key={i}>
              {f.text}
              <small>Source: client statement — “{f.excerpt}”</small>
            </blockquote>
          ))}
          <p>
            No information was changed. Use the matter editor to make
            corrections before professional review.
          </p>
        </div>
      )}
    </div>
  );
}
