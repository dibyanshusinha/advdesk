import { ShieldCheck } from "lucide-react";
import { date, human } from "../../../shared/format.js";

export function AuditTab({ detail, form, route, tab }) {
  return (
    tab === "Audit" && (
      <section className="panel">
        <button
          className="button"
          onClick={() =>
            form(
              "Record coordination time",
              [
                {
                  name: "minutes",
                  label: "Minutes",
                  type: "number",
                  required: true,
                },
                {
                  name: "activity",
                  label: "Coordination activity",
                  required: true,
                },
              ],
              `${route}/coordination`,
              "POST",
              undefined,
              (d) => ({ ...d, minutes: Number(d.minutes) }),
            )
          }
        >
          Record coordination time
        </button>
        <h2>Activity audit</h2>
        {(detail.audit || []).map((a) => (
          <div className="task-row" key={a.id}>
            <ShieldCheck size={18} />
            <div>
              <h4>{human(a.action)}</h4>
              <small>
                {date(a.createdAt)} · {a.actorId || a.ownerId}
              </small>
            </div>
          </div>
        ))}
      </section>
    )
  );
}
