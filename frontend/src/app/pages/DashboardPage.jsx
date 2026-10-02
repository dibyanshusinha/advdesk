import {
  ArrowRight,
  ArrowUpRight,
  BriefcaseBusiness,
  CheckCircle2,
  CircleDot,
  FileText,
  FolderOpen,
  Home,
  Plus,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Badge, Empty } from "../../shared/ui.jsx";
import { api } from "../../shared/api.js";
import { categoryName, human } from "../../shared/format.js";

export function DashboardPage({
  advocate,
  client,
  dashboard,
  filter,
  form,
  matchedMatters,
  matters,
  navigate,
  ops,
  refresh,
  route,
  search,
  session,
  setDialog,
  setFilter,
  setSearch,
}) {
  return (
    (route === "/dashboard" || route === "/matters") && (
      <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
            </div>
            <h1>
              {route === "/matters"
                ? "Your matters, together."
                : ops
                  ? "A clear view of what needs you."
                  : advocate
                    ? `Welcome back, ${session.user.name.split(" ")[0]}.`
                    : `A little more clarity, ${session.user.name.split(" ")[0]}.`}
            </h1>
            <p>
              {ops
                ? "Review exceptions and keep every matter moving."
                : advocate
                  ? "Prepared matters. Focused reviews. A clear next action."
                  : "Everything you need to move your legal matters forward."}
            </p>
          </div>
          {!ops && (
            <button className="button primary" onClick={() => navigate("/new")}>
              <Plus size={17} />
              {advocate ? "Add existing matter" : "Start a new matter"}
            </button>
          )}
        </div>
        {route === "/dashboard" && (
          <>
            <div className="stats-grid">
              {[
                [
                  FolderOpen,
                  "Open matters",
                  matters.filter((x) => x.status !== "CLOSED").length,
                  "Your work, in one place",
                ],
                [
                  CircleDot,
                  advocate ? "New invitations" : "Needs attention",
                  advocate
                    ? (dashboard.invitations || []).filter(
                        (i) => i.status === "PENDING",
                      ).length
                    : (dashboard.metrics?.needsAttention ??
                      dashboard.metrics?.overdue ??
                      0),
                  advocate
                    ? "Prepared for your review"
                    : "Review the next action",
                ],
                [
                  CheckCircle2,
                  "Closed matters",
                  matters.filter((x) => x.status === "CLOSED").length,
                  "History stays with you",
                ],
              ].map(([Icon, label, value, caption]) => (
                <div className="stat-card" key={label}>
                  <div className="stat-top">
                    <span>{label}</span>
                    <Icon size={18} />
                  </div>
                  <strong>{value}</strong>
                  <small>{caption}</small>
                </div>
              ))}
            </div>
            {advocate &&
              (dashboard.invitations || []).filter(
                (x) => x.status === "PENDING",
              ).length > 0 && (
                <section className="section">
                  <div className="section-heading">
                    <h2>Your invitation inbox</h2>
                    <Badge tone="amber">Action needed</Badge>
                  </div>
                  {dashboard.invitations
                    .filter((x) => x.status === "PENDING")
                    .map((inv) => (
                      <div className="invitation-card" key={inv.id}>
                        <div>
                          <div className="eyebrow">
                            CLIENT-SELECTED INVITATION · LIMITED BRIEF
                          </div>
                          <h3>
                            {inv.brief?.title ||
                              inv.matterTitle ||
                              "Professional assistance requested"}
                          </h3>
                          <p>
                            {inv.brief?.narrative ||
                              inv.brief?.summary ||
                              inv.brief?.objective ||
                              "Review the prepared brief before deciding."}
                          </p>
                          <small>
                            Intake statements are unreviewed. Complete your
                            conflict check before accepting.
                          </small>
                        </div>
                        <div className="button-row">
                          <button
                            className="button primary"
                            onClick={() =>
                              setDialog({
                                title: "Accept this invitation",
                                description:
                                  "Acceptance reserves your assignment. It does not establish the professional engagement until a specific scope is accepted.",
                                fields: [
                                  {
                                    name: "conflictClear",
                                    label:
                                      "I have completed my conflict check and am clear to proceed.",
                                    type: "checkbox",
                                    required: true,
                                  },
                                ],
                                submit: "Accept invitation",
                                action: async (d) => {
                                  await api(
                                    `/invitations/${inv.id}/respond`,
                                    "POST",
                                    {
                                      action: "accept",
                                      conflictClear: d.conflictClear,
                                    },
                                  );
                                  refresh();
                                },
                              })
                            }
                          >
                            Accept invitation
                          </button>
                          <button
                            className="button"
                            onClick={() =>
                              form(
                                "Decline invitation",
                                [
                                  {
                                    name: "reason",
                                    label: "Reason",
                                    required: true,
                                  },
                                ],
                                `/invitations/${inv.id}/respond`,
                                "POST",
                                "The client can select another advocate.",
                                (d) => ({ ...d, action: "decline" }),
                              )
                            }
                          >
                            Decline
                          </button>
                          <button
                            className="text-button"
                            onClick={() =>
                              form(
                                "Request clarification",
                                [
                                  {
                                    name: "reason",
                                    label: "What would you like clarified?",
                                    type: "textarea",
                                    required: true,
                                  },
                                ],
                                `/invitations/${inv.id}/respond`,
                                "POST",
                                undefined,
                                (d) => ({ ...d, action: "clarify" }),
                              )
                            }
                          >
                            Ask a question
                          </button>
                          <button
                            className="text-button"
                            onClick={() => navigate("/matters/" + inv.matterId)}
                          >
                            View brief <ArrowRight size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                </section>
              )}
            {matters.length > 0 && (
              <div className="next-card">
                <div className="next-symbol">
                  <ArrowUpRight size={28} />
                </div>
                <div className="next-content">
                  <div className="eyebrow">A GOOD PLACE TO START</div>
                  <h2>
                    {matters.find((x) => x.status !== "CLOSED")?.nextAction ||
                      "Take the next step on your matter"}
                  </h2>
                  <p>
                    {matters.find((x) => x.status !== "CLOSED")?.title ||
                      matters[0].title}
                  </p>
                </div>
                <button
                  className="button light"
                  onClick={() =>
                    navigate(
                      "/matters/" +
                        (
                          matters.find((x) => x.status !== "CLOSED") ||
                          matters[0]
                        ).id,
                    )
                  }
                >
                  View next action <ArrowRight size={16} />
                </button>
                <div className="next-orbit" />
              </div>
            )}
          </>
        )}
        <section className="section">
          <div className="section-heading">
            <h2>
              {client ? "Your matters" : "Matter workspace"}{" "}
              <span className="count">{matters.length}</span>
            </h2>
            <span className="muted small-text">
              {session.demo
                ? "Sample matters · real workflows"
                : "Visible only to authorized participants"}
            </span>
          </div>
          <div className="list-toolbar">
            <div className="filter-tabs">
              {["All matters", "Active", "Closed"].map((f) => (
                <button
                  className={filter === f ? "selected" : ""}
                  key={f}
                  onClick={() => setFilter(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <label className="search">
              <Search size={16} />
              <input
                aria-label="Search matters"
                placeholder="Search your matters"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
          </div>
          <div className="matter-grid">
            {matchedMatters.map((item, i) => (
              <button
                className="matter-card"
                key={item.id}
                onClick={() => navigate("/matters/" + item.id)}
              >
                <div className="matter-card-top">
                  <span className={"matter-icon color-" + (i % 4)}>
                    {i % 3 === 0 ? (
                      <Home size={21} />
                    ) : i % 3 === 1 ? (
                      <BriefcaseBusiness size={21} />
                    ) : (
                      <FileText size={21} />
                    )}
                  </span>
                  <Badge
                    tone={
                      item.status === "CLOSED"
                        ? "neutral"
                        : item.status?.includes("WAIT")
                          ? "amber"
                          : ""
                    }
                  >
                    {human(item.status)}
                  </Badge>
                </div>
                <div className="matter-category">
                  {(item.categories || ["other"]).map(categoryName).join(" · ")}
                </div>
                <h3>{item.title}</h3>
                <p>{item.objective || item.narrative}</p>
                <div className="matter-next">
                  <CircleDot size={14} />
                  <span>{item.nextAction || "Review matter details"}</span>
                </div>
                <div className="matter-footer">
                  <span>
                    <span className="tiny-dot" />
                    {item.location || "Location to be confirmed"}
                  </span>
                  <ArrowUpRight size={17} />
                </div>
              </button>
            ))}
          </div>
          {!matchedMatters.length && (
            <Empty title="A clear place to begin">
              {matters.length
                ? "No matters match your search."
                : "Create a matter to keep your facts, documents, and next steps together."}
            </Empty>
          )}
        </section>
        <div className="quiet-footer">
          <ShieldCheck size={15} />
          <span>
            Your information stays in your private workspace and is shared only
            with authorized participants.
          </span>
        </div>
      </>
    )
  );
}
