import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import { ArrowRight, CalendarDays } from "lucide-react";
import { date, human } from "../../shared/format.js";
import { Empty } from "../../shared/ui.jsx";

export function Schedule({ session, matters, navigate }) {
  const [data, setData] = useState({}),
    [error, setError] = useState("");
  useEffect(() => {
    api(
      "/availability" +
        (session.user.role === "advocate"
          ? "?advocateId=" + session.user.id
          : ""),
    )
      .then(setData)
      .catch((e) => setError(e.message));
  }, [session]);
  return (
    <div className="two-columns">
      <section className="panel">
        <h2>Next matter dates</h2>
        {matters.filter((m) => m.nextDue).length ? (
          matters
            .filter((m) => m.nextDue)
            .map((m) => (
              <button
                key={m.id}
                className="notification"
                onClick={() => navigate("/matters/" + m.id)}
              >
                <CalendarDays size={20} />
                <div>
                  <h4>{m.title}</h4>
                  <p>{m.nextAction}</p>
                  <small>{date(m.nextDue)}</small>
                </div>
                <ArrowRight size={17} />
              </button>
            ))
        ) : (
          <Empty title="No scheduled next dates">
            Dates set in your matters will appear here.
          </Empty>
        )}
      </section>
      <section className="panel">
        <h2>Consultations & availability</h2>
        {error && <p className="error-text">{error}</p>}
        {[
          ...(data.bookings || []),
          ...(session.user.role === "advocate"
            ? data.slots || data.availability || []
            : []),
        ].map((b) => (
          <div className="task-row" key={b.id}>
            <CalendarDays size={18} />
            <div>
              <h4>{date(b.start || b.createdAt)}</h4>
              <small>
                {b.start
                  ? new Date(b.start).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "Consultation"}{" "}
                · {human(b.status || "Available")}
              </small>
            </div>
          </div>
        ))}
        {!data.bookings?.length && !data.slots?.length && (
          <Empty title="Make time for a conversation">
            Open a matter’s Team & scope tab to book an available slot.
          </Empty>
        )}
      </section>
    </div>
  );
}
