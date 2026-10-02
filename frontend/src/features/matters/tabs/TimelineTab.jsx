import { Plus } from "lucide-react";
import { date, human } from "../../../shared/format.js";

export function TimelineTab({ detail, form, m, route, tab }) {
  return (
    tab === "Timeline" && (
      <section className="panel">
        <div className="section-heading">
          <h2>A continuous record</h2>
          <button
            className="button"
            onClick={() =>
              form(
                "Record an event",
                [
                  {
                    name: "title",
                    label: "What happened?",
                    required: true,
                  },
                  {
                    name: "date",
                    label: "Date",
                    type: "date",
                    required: true,
                  },
                  {
                    name: "type",
                    label: "Event type",
                    type: "select",
                    options: [
                      "event",
                      "hearing",
                      "filing",
                      "order",
                      "agreement",
                      "notice",
                    ],
                  },
                  {
                    name: "forum",
                    label: "Court / forum (if applicable)",
                  },
                  {
                    name: "reference",
                    label: "Proceeding / document reference",
                  },
                ],
                `${route}/events`,
                "POST",
                "Events are recorded manually. Confirm legal dates with your advocate.",
              )
            }
          >
            <Plus size={15} />
            Add event
          </button>
        </div>
        <div className="timeline">
          {(detail.events || []).map((e) => (
            <div key={e.id}>
              <span className="timeline-dot" />
              <small>
                {date(e.date || e.createdAt)} · {human(e.type)}
              </small>
              <h3>{e.title}</h3>
              <p>{[e.forum, e.reference].filter(Boolean).join(" · ")}</p>
            </div>
          ))}
          <div>
            <span className="timeline-dot" />
            <small>{date(m.createdAt)}</small>
            <h3>Matter recorded</h3>
            <p>The beginning of your shared record.</p>
          </div>
        </div>
      </section>
    )
  );
}
