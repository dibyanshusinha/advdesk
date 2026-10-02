import {
  ArrowRight,
  ArrowUpRight,
  CircleDot,
  RotateCcw,
  Settings,
} from "lucide-react";
import { MetricsPanel } from "./MetricsPanel.jsx";
import { ClaimQueue } from "./ClaimQueue.jsx";
import { Badge, Empty } from "../../shared/ui.jsx";
import { human } from "../../shared/format.js";

export function Operations({
  reviews,
  settings,
  dashboard,
  form,
  act,
  session,
  refresh,
}) {
  const rows = reviews.reviews || [];
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">HUMAN ATTENTION, WHERE IT MATTERS</div>
          <h1>Keep the next step moving.</h1>
          <p>
            Review identity, professional eligibility, and operational
            exceptions.
          </p>
        </div>
        <button className="button" onClick={refresh}>
          <RotateCcw size={15} />
          Refresh queues
        </button>
      </div>
      <MetricsPanel />
      {session.user.canClaimMatters && <ClaimQueue onClaim={refresh} />}
      <section className="panel">
        <div className="section-heading">
          <h2>Verification review queue</h2>
          <Badge tone="amber">{rows.length} records</Badge>
        </div>
        {rows.length ? (
          rows.map((r) => (
            <div className="review-row" key={r.id}>
              <div>
                <div className="eyebrow">{human(r.kind)}</div>
                <h3>{r.name || r.profile?.name || "Applicant review"}</h3>
                <p>
                  {r.purpose ||
                    r.profile?.barCouncil ||
                    r.source ||
                    "Authorized manual verification required"}
                </p>
                {r.evidenceReference && (
                  <p className="small-text">
                    Restricted evidence reference: {r.evidenceReference}
                  </p>
                )}
                <Badge tone="neutral">{human(r.status)}</Badge>
              </div>
              <button
                className="button"
                onClick={() =>
                  form(
                    "Record verification decision",
                    [
                      {
                        name: "decision",
                        label: "Decision",
                        type: "select",
                        options: [
                          "VERIFIED",
                          "NEEDS_CORRECTION",
                          "REJECTED",
                          "SUSPENDED",
                        ],
                      },
                      {
                        name: "practiceStatus",
                        label:
                          "Practice status confirmed by source (professional checks)",
                        type: "select",
                        options: ["UNKNOWN", "ACTIVE", "INACTIVE"],
                      },
                      {
                        name: "reason",
                        label: "Findings and reason",
                        type: "textarea",
                        required: true,
                      },
                      {
                        name: "source",
                        label: "Authoritative source checked",
                        required: true,
                      },
                      {
                        name: "evidence",
                        label: "Supporting review evidence / reference",
                        required: true,
                      },
                    ],
                    `/ops/reviews/${r.id}`,
                    "POST",
                    session.demo
                      ? "Demo verification only. Do not enter real identity evidence."
                      : "Record source-backed checks and their scope. An uploaded credential alone is not professional verification.",
                  )
                }
              >
                Review application <ArrowUpRight size={15} />
              </button>
            </div>
          ))
        ) : (
          <Empty title="No applications awaiting review">
            New identity and professional submissions will appear here.
          </Empty>
        )}
      </section>
      <section className="panel">
        <h2>Operations queues</h2>
        {Object.entries(dashboard.queues || {}).map(([key, value]) => (
          <div className="queue-group" key={key}>
            <h3>{human(key)}</h3>
            {Array.isArray(value) ? (
              value.length ? (
                value.map((x, i) => (
                  <div className="task-row" key={x.id || i}>
                    <CircleDot size={17} />
                    <div>
                      <h4>
                        {x.subject ||
                          x.title ||
                          x.name ||
                          human(x.kind) ||
                          "Needs review"}
                      </h4>
                      <p>{x.text || x.reason || x.message || x.status}</p>
                    </div>
                    {(x.kind === "support" ||
                      key.toLowerCase().includes("support")) && (
                      <button
                        className="text-button"
                        onClick={() =>
                          form(
                            "Respond to support request",
                            [
                              {
                                name: "status",
                                label: "Status",
                                type: "select",
                                options: ["OPEN", "IN_PROGRESS", "RESOLVED"],
                              },
                              {
                                name: "response",
                                label: "Response and next action",
                                type: "textarea",
                                required: true,
                              },
                            ],
                            `/ops/support/${x.id}`,
                          )
                        }
                      >
                        Record response <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                ))
              ) : (
                <p className="muted">No items in this queue.</p>
              )
            ) : (
              <p>
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </p>
            )}
          </div>
        ))}
        {!Object.keys(dashboard.queues || {}).length && (
          <p className="muted">No additional exceptions are queued.</p>
        )}
      </section>
      <section className="panel">
        <div className="section-heading">
          <h2>Protected service settings</h2>
          <Settings size={20} />
        </div>
        <p>
          Changes are validated and audited. Provider configuration is managed
          securely on the server.
        </p>
        <div className="settings-grid">
          {Object.entries(settings)
            .filter(
              ([k]) =>
                ![
                  "id",
                  "sandbox",
                  "kind",
                  "ownerId",
                  "createdAt",
                  "updatedAt",
                ].includes(k),
            )
            .map(([k, v]) => (
              <div key={k}>
                <small>{human(k)}</small>
                <strong>
                  {typeof v === "object" ? JSON.stringify(v) : String(v)}
                </strong>
              </div>
            ))}
        </div>
        <button
          className="button"
          onClick={() =>
            form(
              "Update operations policy",
              [
                {
                  name: "invitationHours",
                  label: "Invitation expiry (hours)",
                  type: "number",
                  value: settings.invitationHours || 48,
                  required: true,
                },
                {
                  name: "coverage",
                  label: "Service coverage (comma separated)",
                  value: settings.coverage?.join?.(", ") || "",
                },
                {
                  name: "paymentIdentityServices",
                  label:
                    "Require identity before payment for these services (comma separated)",
                  value: (settings.paymentIdentityServices || []).join(", "),
                },
                {
                  name: "bookingIdentityServices",
                  label:
                    "Require identity before booking for these services (comma separated)",
                  value: (settings.bookingIdentityServices || []).join(", "),
                },
                {
                  name: "verificationPolicy",
                  label: "Verification policy notes",
                  type: "textarea",
                  value: settings.verificationPolicy || "",
                },
                ...[
                  "issue",
                  "coverage",
                  "language",
                  "mode",
                  "capacity",
                  "budget",
                ].map((key) => ({
                  name: "weight_" + key,
                  label: human(key) + " matching weight (0–100)",
                  type: "number",
                  value: settings.weights?.[key] ?? 10,
                  required: true,
                })),
                {
                  name: "reason",
                  label: "Reason for policy change",
                  required: true,
                },
              ],
              "/ops/settings",
              "POST",
              "Eligibility and money-moving safety checks remain enforced.",
              (d) => ({
                ...d,
                invitationHours: Number(d.invitationHours),
                paymentIdentityServices: d.paymentIdentityServices
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
                bookingIdentityServices: d.bookingIdentityServices
                  .split(",")
                  .map((x) => x.trim())
                  .filter(Boolean),
                weights: Object.fromEntries(
                  [
                    "issue",
                    "coverage",
                    "language",
                    "mode",
                    "capacity",
                    "budget",
                  ].map((k) => [k, Number(d["weight_" + k])]),
                ),
                coverage: d.coverage
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              }),
            )
          }
        >
          Edit operational settings
        </button>
      </section>
      <section className="panel">
        <h2>Provider health</h2>
        <div className="settings-grid">
          {Object.entries(session.providerHealth || {}).map(([key, value]) => (
            <div key={key}>
              <small>{human(key)}</small>
              <strong>
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </strong>
            </div>
          ))}
        </div>
        <p className="muted">
          Simulation outcomes never confirm live provider connectivity.
        </p>
      </section>
    </>
  );
}
