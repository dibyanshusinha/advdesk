import { useEffect, useState } from "react";
import { api } from "../../shared/api.js";
import { CalendarDays } from "lucide-react";
import { date, human } from "../../shared/format.js";

export function Booking({ matterId, advocateId, client, role, onError }) {
  const [slots, setSlots] = useState([]),
    [bookings, setBookings] = useState([]),
    [loaded, setLoaded] = useState(false),
    [message, setMessage] = useState("");
  const load = async () => {
    if (!advocateId) return;
    try {
      const r = await api("/availability?advocateId=" + advocateId);
      setSlots(r.slots || r.availability || []);
      setBookings((r.bookings || []).filter((b) => b.matterId === matterId));
      setLoaded(true);
    } catch (e) {
      onError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, [advocateId]);
  return (
    <section className="panel">
      <div className="section-heading">
        <h2>Consultation booking</h2>
        <CalendarDays size={21} />
      </div>
      {!advocateId ? (
        <p className="muted">
          Available slots appear after an advocate accepts your invitation.
        </p>
      ) : (
        <>
          {message && <div className="alert">{message}</div>}
          {slots.filter((s) => s.status !== "BOOKED" && !s.booked).length ? (
            <div className="slot-grid">
              {slots
                .filter((s) => s.status !== "BOOKED" && !s.booked)
                .map((s) => (
                  <button
                    className="slot"
                    disabled={!client}
                    key={s.id}
                    onClick={async () => {
                      try {
                        await api(`/matters/${matterId}/bookings`, "POST", {
                          slotId: s.id,
                        });
                        setMessage(
                          "Consultation booked. Your time is reserved.",
                        );
                        await load();
                      } catch (e) {
                        onError(e.message);
                      }
                    }}
                  >
                    <CalendarDays size={18} />
                    <strong>{date(s.start)}</strong>
                    <span>
                      {new Date(s.start).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <small>{client ? "Book this slot" : "Available"}</small>
                  </button>
                ))}
            </div>
          ) : (
            <p className="muted">
              {loaded
                ? "No open consultation slots. Ask your advocate to add availability."
                : "Loading availability…"}
            </p>
          )}
          {bookings.map((b) => (
            <div className="task-row" key={b.id}>
              <CalendarDays size={18} />
              <div>
                <h4>{date(b.start || b.createdAt)}</h4>
                <small>{human(b.status)}</small>
              </div>
              {b.status === "CONFIRMED" && (
                <button
                  className="text-button"
                  onClick={async () => {
                    try {
                      await api(`/bookings/${b.id}`, "POST", {
                        action: "cancel",
                      });
                      setMessage(
                        "Booking cancelled. Choose another slot to reschedule.",
                      );
                      await load();
                    } catch (e) {
                      onError(e.message);
                    }
                  }}
                >
                  Cancel booking
                </button>
              )}
              {b.status === "CONFIRMED" && (
                <label>
                  Reschedule
                  <select
                    aria-label="Reschedule consultation"
                    defaultValue=""
                    onChange={async (e) => {
                      if (!e.target.value) return;
                      try {
                        await api(`/bookings/${b.id}`, "POST", {
                          action: "reschedule",
                          slotId: e.target.value,
                          reason:
                            "Participant requested a new consultation time",
                        });
                        setMessage(
                          "Consultation rescheduled; the previous time is in history.",
                        );
                        await load();
                      } catch (e) {
                        onError(e.message);
                      }
                    }}
                  >
                    <option value="">Choose another available slot</option>
                    {slots.map((slot) => (
                      <option value={slot.id} key={slot.id}>
                        {new Date(slot.start).toLocaleString()}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {b.status === "CONFIRMED" &&
                role === "advocate" &&
                ["complete", "no_show"].map((action) => (
                  <button
                    className="text-button"
                    key={action}
                    onClick={async () => {
                      try {
                        await api(`/bookings/${b.id}`, "POST", { action });
                        await load();
                      } catch (e) {
                        onError(e.message);
                      }
                    }}
                  >
                    {action === "complete"
                      ? "Mark consultation complete"
                      : "Record no-show"}
                  </button>
                ))}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
