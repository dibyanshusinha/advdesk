import { Badge, Empty } from "../../../shared/ui.jsx";
import { date, human } from "../../../shared/format.js";
import {
  ArrowRight,
  Check,
  Clock3,
  Gavel,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AiPanel } from "../../ai/AiPanel.jsx";
import { api } from "../../../shared/api.js";

export function OverviewTab({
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
}) {
  return (
    tab === "Overview" && (
      <div className="detail-columns">
        <div>
          <section className="panel">
            <div className="section-heading">
              <h2>The matter at a glance</h2>
              <Badge tone="neutral">Client account</Badge>
            </div>
            <h4>Desired outcome</h4>
            <p className="prose">{m.objective}</p>
            <h4>What happened</h4>
            <p className="prose">{m.narrative || m.brief?.narrative}</p>
            {m.parties?.length > 0 && (
              <>
                <h4>People and organizations involved</h4>
                <p className="prose">
                  {typeof m.parties === "string"
                    ? m.parties
                    : m.parties
                        .map((p) =>
                          typeof p === "string"
                            ? p
                            : [p.name, p.relationship]
                                .filter(Boolean)
                                .join(" · "),
                        )
                        .join("\n")}
                </p>
              </>
            )}
            {m.checks && (
              <div className="soft-box">
                <div>
                  <h4>Prepared intake checks</h4>
                  <p>
                    Phone: {human(m.checks.phone)} · Identity:{" "}
                    {human(m.checks.identity)}
                  </p>
                  <p>
                    Statements, legal merit and deadlines are not verified by
                    intake preparation.
                  </p>
                </div>
              </div>
            )}
            {m.existingCase && (
              <div className="soft-box">
                <Gavel size={18} />
                <p>
                  Existing proceeding:{" "}
                  {typeof m.existingCase === "string"
                    ? m.existingCase
                    : JSON.stringify(m.existingCase)}
                </p>
              </div>
            )}
            {m.urgency && (
              <div className="soft-box amber">
                <Clock3 size={17} />
                <p>
                  Immediate concerns: {m.urgency}. Any legal deadline requires
                  professional confirmation.
                </p>
              </div>
            )}
            {!detail.limited && (client || advocate) && (
              <button
                className="text-button"
                onClick={() =>
                  setDialog({
                    title: "Optional AI assistance",
                    content: <AiPanel matterId={m.id} />,
                  })
                }
              >
                <Sparkles size={15} />
                Prepare an AI summary
              </button>
            )}
          </section>
          <section className="panel">
            <div className="section-heading">
              <h2>Professional review</h2>
              {advocate && !detail.limited && (
                <button
                  className="button small-button"
                  onClick={() =>
                    form(
                      "Publish a reviewed assessment",
                      [
                        {
                          name: "text",
                          label: "Your professional assessment",
                          type: "textarea",
                          required: true,
                        },
                        {
                          name: "nextAction",
                          label: "The next action in plain language",
                          required: true,
                        },
                        {
                          name: "dueDate",
                          label: "Next action date",
                          type: "date",
                          required: true,
                        },
                      ],
                      `${route}/assessments`,
                      "POST",
                      "This will be visible to the client. Confirm the facts, scope, and next step before publishing.",
                      (d) => ({ ...d, publish: true }),
                    )
                  }
                >
                  <Plus size={14} />
                  Publish review
                </button>
              )}
            </div>
            {detail.assessments?.length ? (
              detail.assessments.map((a) => (
                <div className="assessment" key={a.id}>
                  <Badge>
                    <ShieldCheck size={12} />
                    Advocate reviewed
                  </Badge>
                  <p className="prose">{a.text}</p>
                  <div className="soft-box">
                    <ArrowRight size={17} />
                    <span>{a.nextAction}</span>
                  </div>
                  <small className="muted">
                    Published {date(a.createdAt)}
                    {m.reviewStale || a.stale || a.invalidated
                      ? " · Facts changed; review requires refresh"
                      : ""}
                  </small>
                </div>
              ))
            ) : (
              <Empty title="A professional perspective comes next">
                An advocate will review the agreed scope and publish their
                assessment here. Intake information is not legal advice.
              </Empty>
            )}
          </section>
        </div>
        <aside>
          <section className="panel">
            <div className="section-heading">
              <h2>Matter plan</h2>
              {advocate && !detail.limited && (
                <button
                  className="text-button"
                  onClick={async () => {
                    try {
                      const r = await api("/templates");
                      setDialog({
                        title: "Adapt the matter plan",
                        description:
                          "Templates are editable starting points. The appropriate procedure is a professional decision.",
                        fields: [
                          {
                            name: "template",
                            label: "Starting template",
                            type: "select",
                            options: (r.templates || r).map((t) => ({
                              value: t.id || t.name,
                              label: t.name || t.title || t.id,
                            })),
                          },
                          {
                            name: "milestones",
                            label:
                              "Milestones: title | TODO, IN_PROGRESS, DONE, or SKIPPED (one per line)",
                            type: "textarea",
                            value: (workflow?.milestones || [])
                              .map((x) => `${x.title} | ${x.status}`)
                              .join("\n"),
                            required: true,
                          },
                          {
                            name: "reason",
                            label: "Reason for this plan",
                            required: true,
                          },
                        ],
                        action: async (d) => {
                          await api(`${route}/workflow`, "POST", {
                            ...d,
                            milestones: d.milestones
                              .split("\n")
                              .filter(Boolean)
                              .map((line) => {
                                const [title, status] = line
                                  .split("|")
                                  .map((s) => s.trim());
                                return {
                                  title,
                                  status:
                                    status ||
                                    workflow?.milestones?.find(
                                      (m) => m.title === title,
                                    )?.status ||
                                    "TODO",
                                };
                              }),
                          });
                          refresh();
                        },
                      });
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  Edit
                </button>
              )}
            </div>
            {!workflow?.milestones?.length && (
              <p className="muted">
                Your advocate will agree the matter plan. No milestones have
                been recorded yet.
              </p>
            )}
            <div className="milestones">
              {(workflow?.milestones || []).map((s, i) => (
                <div
                  key={i}
                  className={
                    ["DONE", "COMPLETED"].includes(s.status) ? "complete" : ""
                  }
                >
                  <span>
                    {["DONE", "COMPLETED"].includes(s.status) ? (
                      <Check size={13} />
                    ) : (
                      i + 1
                    )}
                  </span>
                  <p>
                    {s.title}
                    <small>{human(s.status)}</small>
                  </p>
                </div>
              ))}
            </div>
          </section>
          <section className="panel subtle">
            <h3>One matter. A continuous record.</h3>
            <p>
              Your documents, decisions, and next steps stay together as the
              matter evolves.
            </p>
            {m.status === "CLOSED" ? (
              <button
                className="button full"
                onClick={() =>
                  form(
                    "Reopen this matter",
                    [
                      {
                        name: "reason",
                        label: "Why are you reopening it?",
                        type: "textarea",
                        required: true,
                      },
                    ],
                    `${route}/reopen`,
                  )
                }
              >
                Reopen matter
              </button>
            ) : (
              !detail.limited && (
                <button
                  className="button full"
                  onClick={() =>
                    form(
                      "Record closure",
                      [
                        {
                          name: "reason",
                          label: "Closure reason",
                          type: "select",
                          options: [
                            "resolved",
                            "paused",
                            "withdrawn",
                            "transferred",
                            "review_complete",
                            "other",
                          ],
                          required: true,
                        },
                        {
                          name: "outcome",
                          label: "Outcome against your original objective",
                          type: "textarea",
                          required: true,
                        },
                        {
                          name: "unresolved",
                          label: "What remains unresolved?",
                          type: "textarea",
                        },
                      ],
                      `${route}/close`,
                      "POST",
                      "Completing a review does not necessarily mean the legal problem is resolved.",
                    )
                  }
                >
                  Record closure
                </button>
              )
            )}
            {m.outcome && <p>{m.outcome}</p>}
          </section>
        </aside>
      </div>
    )
  );
}
