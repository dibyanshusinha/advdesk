import { Check, Plus } from "lucide-react";
import { date, human } from "../../../shared/format.js";
import { Badge, Empty } from "../../../shared/ui.jsx";

export function TasksTab({
  act,
  advocate,
  busy,
  detail,
  m,
  newTask,
  ops,
  session,
  tab,
}) {
  return (
    tab === "Tasks" && (
      <section className="panel">
        <div className="section-heading">
          <h2>Small steps. Clear responsibility.</h2>
          {(advocate || ops) && (
            <button className="button primary" onClick={newTask}>
              <Plus size={16} />
              Create task
            </button>
          )}
        </div>
        {detail.tasks?.length ? (
          detail.tasks.map((t) => (
            <div key={t.id} className="task-row">
              <button
                aria-label={
                  "Mark " + t.title + (t.status === "DONE" ? " open" : " done")
                }
                className={"task-check " + (t.status === "DONE" ? "done" : "")}
                disabled={busy}
                onClick={() =>
                  act(
                    `/tasks/${t.id}`,
                    {
                      status: t.status === "DONE" ? "TODO" : "DONE",
                    },
                    "PATCH",
                    "Task updated",
                  )
                }
              >
                {t.status === "DONE" && <Check size={16} />}
              </button>
              <div>
                <h4>{t.title}</h4>
                <small>
                  {t.ownerId === session.user.id
                    ? "You"
                    : t.ownerId === m.clientId
                      ? "Client"
                      : "Advocate"}{" "}
                  · Due {date(t.dueDate)}
                  {t.dependsOn?.length ? " · Has a prerequisite" : ""}
                </small>
              </div>
              <Badge tone={t.status === "DONE" ? "" : "amber"}>
                {human(t.status)}
              </Badge>
            </div>
          ))
        ) : (
          <Empty title="The next step can start here">
            Your advocate or operations coordinator can create a task, set a
            date, and assign responsibility.
          </Empty>
        )}
      </section>
    )
  );
}
