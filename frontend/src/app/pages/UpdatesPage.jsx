import { date, human } from "../../shared/format.js";
import { Bell, ChevronRight } from "lucide-react";
import { Empty } from "../../shared/ui.jsx";

export function UpdatesPage({ dashboard, navigate, route, setDialog }) {
  return (
    route === "/updates" && (
      <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">STAY IN THE LOOP</div>
            <h1>Every update, in one place.</h1>
            <p>Activity from your authorized matters.</p>
          </div>
        </div>
        <section className="panel">
          {dashboard.notifications?.length ? (
            dashboard.notifications.map((n) => (
              <button
                key={n.id}
                className="notification"
                onClick={() =>
                  n.matterId
                    ? navigate("/matters/" + n.matterId)
                    : setDialog({
                        title: n.title || "Notification",
                        description: n.text || n.message || human(n.type),
                      })
                }
              >
                <span className="notification-icon">
                  <Bell size={18} />
                </span>
                <div>
                  <h4>{n.title || human(n.type) || "Matter update"}</h4>
                  <p>{n.text || n.message}</p>
                  <small>
                    {date(n.createdAt)} · {human(n.status || "Recorded")}
                  </small>
                </div>
                <ChevronRight size={18} />
              </button>
            ))
          ) : (
            <Empty title="You’re up to date">
              New matter activity will appear here.
            </Empty>
          )}
        </section>
      </>
    )
  );
}
