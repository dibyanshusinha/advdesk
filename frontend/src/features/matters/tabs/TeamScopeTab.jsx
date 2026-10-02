import { ArrowRight, Check, Plus, RotateCcw, Users } from "lucide-react";
import { Badge, Empty } from "../../../shared/ui.jsx";
import {
  categoryName,
  date,
  human,
  initials,
  money,
} from "../../../shared/format.js";
import { api } from "../../../shared/api.js";
import { Booking } from "../../schedule/Booking.jsx";

export function TeamScopeTab({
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
}) {
  return (
    tab === "Team & scope" && (
      <>
        <section className="panel">
          <div className="section-heading">
            <h2>Professional engagement</h2>
            {advocate && (
              <button className="button primary" onClick={scopeForm}>
                <Plus size={15} />
                Propose scope & fees
              </button>
            )}
          </div>
          {(detail.engagements || []).map((e) => (
            <div className="scope-card" key={e.id}>
              <div className="section-heading">
                <h3>Scoped professional review</h3>
                <Badge>{human(e.status)}</Badge>
              </div>
              <p className="prose">{e.scope}</p>
              <h4>Exclusions</h4>
              <p>{e.exclusions}</p>
              <div className="scope-meta">
                <div>
                  <small>Professional fee</small>
                  <strong>{money(e.professionalFee)}</strong>
                </div>
                <div>
                  <small>Platform fee</small>
                  <strong>{money(e.platformFee)}</strong>
                </div>
                <div>
                  <small>Response window</small>
                  <strong>{e.responseDays} days</strong>
                </div>
              </div>
              <p>
                <strong>Cancellation terms:</strong> {e.cancellationTerms}
              </p>
              {e.status === "ACCEPTED" && advocate && (
                <button
                  className="button"
                  onClick={() =>
                    act(
                      `/engagements/${e.id}/complete`,
                      {},
                      "POST",
                      "Engagement completed; the matter remains open",
                    )
                  }
                >
                  Complete this engagement
                </button>
              )}
              {e.status === "PROPOSED" && client && (
                <div className="button-row">
                  {["decline", "clarify"].map((action) => (
                    <button
                      className="text-button"
                      key={action}
                      onClick={() =>
                        form(
                          action === "decline"
                            ? "Decline proposed scope"
                            : "Request scope clarification",
                          [
                            {
                              name: "reason",
                              label: "Your response",
                              type: "textarea",
                              required: true,
                            },
                          ],
                          `/engagements/${e.id}/respond`,
                          "POST",
                          undefined,
                          (d) => ({ ...d, action }),
                        )
                      }
                    >
                      {action === "decline"
                        ? "Decline scope"
                        : "Request clarification"}
                    </button>
                  ))}
                </div>
              )}
              {e.status === "PROPOSED" && client && (
                <button
                  className="button primary"
                  disabled={busy}
                  onClick={() =>
                    act(
                      `/engagements/${e.id}/accept`,
                      {},
                      "POST",
                      "Scope accepted. You can now review payment options.",
                    )
                  }
                >
                  Accept this scope & fees <Check size={15} />
                </button>
              )}
            </div>
          ))}
          {!detail.engagements?.length && (
            <Empty title="A clear scope comes first">
              Advocate acceptance is followed by a proposal defining the work,
              fees, exclusions, and response window.
            </Empty>
          )}
        </section>
        <section className="panel">
          <div className="section-heading">
            <h2>Advocate selection</h2>
            {client && (
              <button
                className="button"
                onClick={async () => {
                  try {
                    const r = await api(`${route}/matches`);
                    setDetail((d) => ({
                      ...d,
                      matches: r.candidates,
                      matchMessage: r.message,
                    }));
                    notify("Shortlist refreshed");
                  } catch (e) {
                    setError(e.message);
                  }
                }}
              >
                Refresh shortlist <RotateCcw size={14} />
              </button>
            )}
          </div>
          <p className="muted">
            Only the advocate you explicitly select receives a request.
            Selection does not create a professional engagement or initiate
            payment.
          </p>
          {(detail.invitations || []).map((i) => (
            <div key={i.id} className="task-row">
              <Users size={19} />
              <div>
                <h4>
                  {i.advocateName ||
                    session.personas?.find((p) => p.id === i.advocateId)
                      ?.name ||
                    "Selected advocate"}
                </h4>
                <small>
                  {human(i.status)} · {i.reason || "Request history preserved"}
                  {i.status === "PENDING" && (
                    <>
                      {" "}
                      · Sent {date(i.createdAt)} · Respond by{" "}
                      {date(i.deadline || i.expiresAt)}
                    </>
                  )}
                </small>
              </div>
              {i.status === "PENDING" && client && (
                <button
                  className="text-button"
                  onClick={() =>
                    act(
                      `/invitations/${i.id}/cancel`,
                      {},
                      "POST",
                      "Invitation cancelled; you can select another advocate",
                    )
                  }
                >
                  Cancel request
                </button>
              )}
              {i.status === "PENDING" &&
                advocate &&
                i.advocateId === session.user.id && (
                  <button
                    className="button"
                    onClick={() => navigate("/dashboard")}
                  >
                    Respond in inbox
                  </button>
                )}
            </div>
          ))}
          {client && (
            <div className="candidate-grid">
              {(Array.isArray(detail.matches)
                ? detail.matches
                : detail.matches?.candidates || []
              ).map((c) => (
                <div className="candidate" key={c.id}>
                  <div className="avatar large">{initials(c.name)}</div>
                  <h3>{c.name}</h3>
                  <small>
                    {session.demo
                      ? "Demo verification — fictional profile"
                      : "Approved for matching"}
                  </small>
                  <p>{(c.categories || []).map(categoryName).join(" · ")}</p>
                  <div className="muted small-text">
                    {c.location} · {(c.languages || []).join(", ")}
                  </div>
                  <ul>
                    {(c.reasons || []).map((r, j) => (
                      <li key={j}>
                        <Check size={13} />
                        {typeof r === "string" ? r : JSON.stringify(r)}
                      </li>
                    ))}
                  </ul>
                  {Array.isArray(c.missing) && c.missing.length > 0 && (
                    <p className="small-text">
                      To clarify:{" "}
                      {c.missing
                        .map((item) =>
                          typeof item === "string"
                            ? item
                            : JSON.stringify(item),
                        )
                        .join("; ")}
                    </p>
                  )}
                  {c.provisional && (
                    <Badge tone="amber">Details need confirmation</Badge>
                  )}
                  <p>
                    Indicative fee{" "}
                    <strong>
                      {c.fee === null || c.fee === undefined
                        ? "To be agreed"
                        : money(c.fee)}
                    </strong>
                  </p>
                  <button
                    className="button full"
                    disabled={
                      busy ||
                      (detail.invitations || []).some(
                        (i) => i.status === "PENDING",
                      ) ||
                      (detail.assignments || []).some(
                        (a) => a.status === "ACTIVE",
                      )
                    }
                    onClick={() =>
                      setDialog({
                        title: `Send a request to ${c.name}?`,
                        description:
                          "This advocate will receive your prepared brief. Other candidates receive nothing. Full records require an accepted engagement.",
                        submit: "Send request",
                        action: async () => {
                          await api(`${route}/invitations`, "POST", {
                            advocateId: c.id,
                          });
                          refresh();
                          notify("Request sent to your selected advocate");
                        },
                      })
                    }
                  >
                    Request this advocate <ArrowRight size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
          {client &&
            !(
              Array.isArray(detail.matches)
                ? detail.matches
                : detail.matches?.candidates || []
            ).length && (
              <Empty title="Check professional availability">
                {detail.matchMessage ||
                  "Refresh the shortlist to see eligible advocates. If no suitable advocate is available, your matter remains safely recorded for follow-up."}
              </Empty>
            )}
          {ops && (
            <button
              className="button danger"
              onClick={() =>
                form(
                  "Revoke assignment",
                  [
                    {
                      name: "reason",
                      label: "Reason and continuity plan",
                      required: true,
                      type: "textarea",
                    },
                  ],
                  `${route}/revoke`,
                  "POST",
                  "Future advocate access will be revoked. Engagement and financial history are preserved.",
                )
              }
            >
              Revoke assignment
            </button>
          )}
        </section>
        {!detail.limited && (
          <Booking
            matterId={m.id}
            advocateId={
              (detail.assignments || []).find((a) => a.status === "ACTIVE")
                ?.advocateId
            }
            client={client}
            role={role}
            onError={setError}
          />
        )}
      </>
    )
  );
}
