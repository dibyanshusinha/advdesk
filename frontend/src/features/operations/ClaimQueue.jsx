import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import { date, human } from "../../shared/format.js";

export function ClaimQueue({ onClaim }) {
  const [data, setData] = useState({ matters: [], reviews: [] }),
    [error, setError] = useState(""),
    [reason, setReason] = useState("");
  const load = () =>
    api("/ops/unassigned")
      .then(setData)
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  return (
    <section className="panel">
      <h2>Unassigned operations work</h2>
      <p>
        Claim specific work only when you are authorized to coordinate it. The
        reason and privileged access are recorded.
      </p>
      <label>
        Reason for taking responsibility
        <input
          minLength={10}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      {error && <p className="error-text">{error}</p>}
      {[...(data.matters || []), ...(data.reviews || [])].map((r) => (
        <div className="task-row" key={r.id}>
          <div>
            <strong>{r.categories?.join(", ") || human(r.kind)}</strong>
            <small>
              {human(r.status)} · {date(r.createdAt)}
            </small>
          </div>
          <button
            className="button"
            disabled={reason.trim().length < 10}
            onClick={async () => {
              try {
                await api(`/ops/claim/${r.id}`, "POST", { reason });
                await load();
                onClaim();
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            Claim responsibility
          </button>
        </div>
      ))}
      {!data.matters?.length && !data.reviews?.length && (
        <p>No unassigned records.</p>
      )}
    </section>
  );
}
