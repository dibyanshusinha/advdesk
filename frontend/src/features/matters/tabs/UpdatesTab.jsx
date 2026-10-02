import { MessageSquare } from "lucide-react";
import { date, initials } from "../../../shared/format.js";
import { Compose, Empty } from "../../../shared/ui.jsx";
import { api } from "../../../shared/api.js";

export function UpdatesTab({ detail, refresh, route, session, tab }) {
  return (
    tab === "Updates" && (
      <section className="panel narrow-panel">
        <div className="section-heading">
          <h2>Keep the conversation together</h2>
          <MessageSquare size={20} />
        </div>
        {(detail.updates || []).map((u) => (
          <div
            className={
              "update " + (u.ownerId === session.user.id ? "mine" : "")
            }
            key={u.id}
          >
            <span className="avatar small">
              {u.ownerId === session.user.id
                ? initials(session.user.name)
                : "AD"}
            </span>
            <div>
              <strong>
                {u.authorName ||
                  (u.ownerId === session.user.id ? "You" : "Matter team")}
              </strong>
              <small>{date(u.createdAt)}</small>
              <p className="prose">{u.text}</p>
            </div>
          </div>
        ))}
        {!detail.updates?.length && (
          <Empty title="Your matter conversation">
            Share an update, ask a question, or acknowledge the next action.
          </Empty>
        )}
        <Compose
          placeholder="Share an update with your matter team…"
          submit="Post update"
          action={async (text) => {
            await api(`${route}/updates`, "POST", { text });
            refresh();
          }}
        />
      </section>
    )
  );
}
