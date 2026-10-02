import {
  ArrowLeft,
  ArrowUpRight,
  CalendarDays,
  Download,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { categoryName, date, human } from "../../shared/format.js";
import { Badge } from "../../shared/ui.jsx";
import { OverviewTab } from "../../features/matters/tabs/OverviewTab.jsx";
import { DocumentsTab } from "../../features/matters/tabs/DocumentsTab.jsx";
import { TasksTab } from "../../features/matters/tabs/TasksTab.jsx";
import { TimelineTab } from "../../features/matters/tabs/TimelineTab.jsx";
import { UpdatesTab } from "../../features/matters/tabs/UpdatesTab.jsx";
import { PrivateNotesTab } from "../../features/matters/tabs/PrivateNotesTab.jsx";
import { AuditTab } from "../../features/matters/tabs/AuditTab.jsx";
import { TeamScopeTab } from "../../features/matters/tabs/TeamScopeTab.jsx";
import { FeesTab } from "../../features/matters/tabs/FeesTab.jsx";
export function MatterPage({
  act,
  advocate,
  busy,
  client,
  detail,
  form,
  m,
  matterFormFields,
  navigate,
  newTask,
  notify,
  ops,
  refresh,
  role,
  route,
  scopeForm,
  session,
  setDetail,
  setDialog,
  setError,
  setTab,
  tab,
  workflow,
}) {
  return (
    route.startsWith("/matters/") &&
    (!detail ? (
      <div className="loading-content">
        <span className="spinner" />
        Loading matter…
      </div>
    ) : (
      <>
        <button className="back-link" onClick={() => navigate("/matters")}>
          <ArrowLeft size={15} />
          All matters
        </button>
        <div className="page-heading matter-title">
          <div>
            <div className="eyebrow">
              {(m.categories || ["other"]).map(categoryName).join(" · ")}{" "}
              <span> / </span> {m.location || "Location not specified"}
            </div>
            <h1>{m.title}</h1>
            <div className="button-row">
              <Badge>{human(m.status)}</Badge>
              <span className="muted small-text">
                Recorded {date(m.createdAt)} ·{" "}
                {session.demo ? "Fictional sample" : "Private matter"}
              </span>
            </div>
          </div>
          <div className="button-row">
            {!detail.limited && (
              <a className="button" href={`/api/matters/${m.id}/export`}>
                <Download size={15} />
                Export
              </a>
            )}
            {(client || ops || (advocate && !detail.limited)) && (
              <button
                className="icon-button bordered"
                title="Edit matter"
                onClick={() =>
                  form(
                    "Correct matter information",
                    matterFormFields,
                    route,
                    "PATCH",
                    "Your corrections are preserved as a new version. Prior professional review may need to be refreshed.",
                    (d) => ({
                      ...d,
                      categories: d.categories
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    }),
                  )
                }
              >
                <SlidersHorizontal size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="matter-action-banner">
          <div>
            <div className="eyebrow">WHAT HAPPENS NEXT</div>
            <h2>
              {m.nextAction || "Review the matter and agree on the next action"}
            </h2>
            <p>
              <span className="inline-icon">
                <Users size={14} />
                {m.nextOwner || "Responsibility to be agreed"}
              </span>
              <span className="inline-icon">
                <CalendarDays size={14} />
                {m.nextDue ? date(m.nextDue) : "Timing to be agreed"}
              </span>
            </p>
          </div>
          <span className="action-circle">
            <ArrowUpRight size={24} />
          </span>
        </div>
        {detail.limited && (
          <div className="alert">
            You have access to the prepared brief only. Full documents and work
            history become available after the client accepts your professional
            scope.
          </div>
        )}
        <div className="detail-tabs">
          {(detail.limited
            ? ["Overview", "Team & scope"]
            : [
                "Overview",
                "Documents",
                "Tasks",
                "Timeline",
                "Updates",
                "Team & scope",
                "Fees",
                ...(advocate ? ["Private notes"] : []),
                ...(ops ? ["Audit"] : []),
              ]
          ).map((t) => (
            <button
              key={t}
              className={tab === t ? "selected" : ""}
              onClick={() => setTab(t)}
            >
              {t}
            </button>
          ))}
        </div>
        <OverviewTab
          {...{
            advocate,
            client,
            detail,
            form,
            m,
            refresh,
            route,
            setDialog,
            setError,
            tab,
            workflow,
          }}
        />
        <DocumentsTab
          {...{
            detail,
            m,
            notify,
            refresh,
            setDialog,
            tab,
          }}
        />
        <TasksTab
          {...{
            act,
            advocate,
            busy,
            detail,
            m,
            newTask,
            ops,
            session,
            tab,
          }}
        />
        <TimelineTab
          {...{
            detail,
            form,
            m,
            route,
            tab,
          }}
        />
        <UpdatesTab
          {...{
            detail,
            refresh,
            route,
            session,
            tab,
          }}
        />
        <PrivateNotesTab
          {...{
            detail,
            refresh,
            route,
            tab,
          }}
        />
        <AuditTab
          {...{
            detail,
            form,
            route,
            tab,
          }}
        />
        <TeamScopeTab
          {...{
            act,
            advocate,
            busy,
            client,
            detail,
            form,
            m,
            navigate,
            notify,
            ops,
            refresh,
            role,
            route,
            scopeForm,
            session,
            setDetail,
            setDialog,
            setError,
            tab,
          }}
        />
        <FeesTab
          {...{
            act,
            detail,
            form,
            refresh,
            role,
            session,
            setDialog,
            tab,
          }}
        />
      </>
    ))
  );
}
