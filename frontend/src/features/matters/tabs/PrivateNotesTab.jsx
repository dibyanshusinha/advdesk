import { Badge, Compose } from "../../../shared/ui.jsx";
import { date } from "../../../shared/format.js";
import { api } from "../../../shared/api.js";

export function PrivateNotesTab({ detail, refresh, route, tab }) {
  return (
    tab === "Private notes" && (
      <section className="panel">
        <div className="section-heading">
          <h2>Your private working notes</h2>
          <Badge tone="neutral">Only you</Badge>
        </div>
        <p className="muted">
          Excluded from client views, operations views, notifications, AI, and
          client exports.
        </p>
        {(detail.notes || []).map((n) => (
          <div className="note" key={n.id}>
            <p className="prose">{n.text}</p>
            <small>{date(n.createdAt)}</small>
          </div>
        ))}
        <Compose
          placeholder="Write a private note…"
          submit="Save private note"
          action={async (text) => {
            await api(`${route}/notes`, "POST", { text });
            refresh();
          }}
        />
      </section>
    )
  );
}
