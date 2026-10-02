import { useState } from "react";
import { date, human, money } from "../../shared/format.js";
import { ArrowRight, ArrowUpRight, CreditCard, RotateCcw } from "lucide-react";
import { Badge, Empty } from "../../shared/ui.jsx";
export function Finance({
  detail,
  role,
  demo,
  api,
  refresh,
  form,
  act,
  dialog,
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const checkout = async (q) => {
    setBusy(true);
    setError("");
    try {
      const r = await api(`/quotes/${q.id}/checkout`, "POST", {});
      refresh();
      if (r.checkoutUrl) {
        const u = new URL(r.checkoutUrl);
        if (u.protocol === "https:") window.location.assign(u.href);
        else
          throw new Error("The provider returned an invalid checkout address.");
      } else if (
        r.environment === "SIMULATION" ||
        r.payment?.environment === "SIMULATION" ||
        demo
      )
        dialog({
          title: "Simulated PhonePe checkout",
          description:
            "This is an isolated demo. No money moves and no live payment API is called. Choose a provider outcome to exercise the payment lifecycle.",
          content: (
            <div className="simulation">
              <strong>{money(r.payment.amount)}</strong>
              <p>Order {r.payment.providerOrderId || r.payment.id}</p>
              {["captured", "failed", "pending"].map((outcome) => (
                <button
                  className="button full"
                  key={outcome}
                  onClick={async () => {
                    try {
                      await api(`/payments/${r.payment.id}/simulate`, "POST", {
                        outcome,
                      });
                      refresh();
                      dialog(null);
                    } catch (e) {
                      setError(e.message);
                      dialog(null);
                    }
                  }}
                >
                  Simulate {outcome}
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
          ),
        });
      else
        setError(
          "Checkout created. The payment provider has not returned a hosted checkout URL. Reconcile before retrying.",
        );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="finance">
      <div className="alert">
        <CreditCard size={18} />
        {demo
          ? "Simulation environment · Fictional fees. No real charges, refunds, or payouts."
          : "PhonePe payment status is verified by the backend. A reported payment is not confirmed collection."}
      </div>
      {error && <div className="alert error">{error}</div>}
      <section className="panel">
        <div className="section-heading">
          <h2>Quotes & payment</h2>
          <Badge tone="neutral">INR</Badge>
        </div>
        {!(detail.quotes || []).length && (
          <Empty title="Fees are agreed before work begins">
            Your advocate will propose a scope with professional and platform
            fees.
          </Empty>
        )}
        {(detail.quotes || []).map((q) => (
          <div className="scope-card" key={q.id}>
            <div className="section-heading">
              <h3>Professional engagement quote</h3>
              <Badge>{human(q.status)}</Badge>
            </div>
            {q.items?.map((it, i) => (
              <div className="fee-line" key={i}>
                <span>
                  {it.label}
                  <small>{it.payee || human(it.type)}</small>
                </span>
                <strong>{money(it.amount)}</strong>
              </div>
            ))}
            <div className="fee-line total">
              <strong>Total</strong>
              <strong>{money(q.amount)}</strong>
            </div>
            {role === "client" && q.status === "ACCEPTED" && (
              <button
                className="button primary"
                disabled={busy}
                onClick={() => checkout(q)}
              >
                {busy ? "Opening checkout…" : "Continue to payment"}
                <ArrowUpRight size={15} />
              </button>
            )}
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>Payment history & reconciliation</h2>
        {!(detail.payments || []).length && (
          <Empty title="No payment attempts yet">
            A payment is collected only after a verified provider confirmation.
          </Empty>
        )}
        {(detail.payments || []).map((p) => (
          <div className="payment-row" key={p.id}>
            <div className="section-heading">
              <div>
                <h3>{money(p.amount)}</h3>
                <small className="muted">
                  {p.providerOrderId || p.id} · {date(p.createdAt)}
                </small>
              </div>
              <Badge
                tone={
                  p.status === "FAILED"
                    ? "red"
                    : p.status === "PENDING"
                      ? "amber"
                      : ""
                }
              >
                {human(p.status)}
              </Badge>
            </div>
            <div className="button-row">
              <button
                className="button small-button"
                onClick={() =>
                  act(
                    `/payments/${p.id}/reconcile`,
                    {},
                    "POST",
                    "Provider status reconciled",
                  )
                }
              >
                Reconcile <RotateCcw size={13} />
              </button>
              {demo &&
                ["PENDING", "CREATED", "INITIATED"].includes(p.status) &&
                ["captured", "failed", "pending"].map((outcome) => (
                  <button
                    key={outcome}
                    className="text-button"
                    onClick={() =>
                      act(
                        `/payments/${p.id}/simulate`,
                        {
                          outcome,
                        },
                        "POST",
                        "Simulated payment status updated",
                      )
                    }
                  >
                    Simulate {outcome}
                  </button>
                ))}
              {role === "client" && (
                <button
                  className="text-button"
                  onClick={() =>
                    form(
                      "Report a payment",
                      [
                        {
                          name: "reference",
                          label: "Payment reference",
                          required: true,
                        },
                      ],
                      `/payments/${p.id}/report`,
                      "POST",
                      "This records a report, not confirmed payment. Verification is separate.",
                    )
                  }
                >
                  Report reference
                </button>
              )}
              {["CAPTURED", "PARTIALLY_REFUNDED", "COMPLETED"].includes(
                p.status,
              ) && (
                <button
                  className="text-button"
                  onClick={() =>
                    form(
                      "Request a refund",
                      [
                        {
                          name: "amount",
                          label: "Refund amount (₹)",
                          type: "number",
                          required: true,
                        },
                        {
                          name: "reason",
                          label: "Reason",
                          type: "textarea",
                          required: true,
                        },
                      ],
                      `/payments/${p.id}/refunds`,
                      "POST",
                      "Refund requests require authorized review and provider confirmation.",
                      (d) => ({
                        ...d,
                        amount: Math.round(Number(d.amount) * 100),
                      }),
                    )
                  }
                >
                  Request refund
                </button>
              )}
            </div>
            {p.reportedReference && (
              <p className="small-text">
                Reported reference: {p.reportedReference} · not proof of payment
              </p>
            )}
          </div>
        ))}
      </section>
      <div className="two-columns">
        <section className="panel">
          <h2>Refunds</h2>
          {!(detail.refunds || []).length && (
            <p className="muted">No refunds have been requested.</p>
          )}
          {(detail.refunds || []).map((r) => (
            <div className="refund-row" key={r.id}>
              <div className="section-heading">
                <strong>{money(r.amount)}</strong>
                <Badge tone="amber">{human(r.status)}</Badge>
              </div>
              <p>{r.reason}</p>
              {role === "ops" && (
                <div className="button-row">
                  {["REQUESTED", "PENDING_APPROVAL"].includes(r.status) && (
                    <button
                      className="button small-button"
                      onClick={() =>
                        act(
                          `/refunds/${r.id}/approve`,
                          {},
                          "POST",
                          "Refund approved for provider processing",
                        )
                      }
                    >
                      Approve refund
                    </button>
                  )}
                  {demo &&
                    ["APPROVED", "PENDING", "PROCESSING", "SUBMITTED"].includes(
                      r.status,
                    ) && (
                      <>
                        <button
                          className="text-button"
                          onClick={() =>
                            act(
                              `/refunds/${r.id}/simulate`,
                              {
                                outcome: "completed",
                              },
                              "POST",
                              "Simulated refund confirmed",
                            )
                          }
                        >
                          Simulate completion
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            act(
                              `/refunds/${r.id}/simulate`,
                              {
                                outcome: "failed",
                              },
                              "POST",
                              "Simulated refund failure recorded",
                            )
                          }
                        >
                          Simulate failure
                        </button>
                      </>
                    )}
                </div>
              )}
            </div>
          ))}
        </section>
        <section className="panel">
          <h2>Settlement ledger</h2>
          <p className="muted">
            Collected fees and advocate payouts are separate. No automatic
            splitting or escrow is implied.
          </p>
          {!(detail.settlements || []).length && (
            <p className="muted">
              Allocations appear after confirmed collection.
            </p>
          )}
          {(detail.settlements || []).map((s) => (
            <div className="refund-row" key={s.id}>
              <div className="section-heading">
                <strong>{money(s.amount)}</strong>
                <Badge tone="neutral">{human(s.status)}</Badge>
              </div>
              <p>{s.payeeName || s.payee || "Professional fee allocation"}</p>
              {s.reference && <small>Reference: {s.reference}</small>}
              {role === "ops" && (
                <button
                  className="text-button"
                  onClick={() =>
                    form(
                      "Update settlement record",
                      [
                        {
                          name: "status",
                          label: "Verified settlement state",
                          type: "select",
                          options: ["PENDING", "ON_HOLD", "PAID", "FAILED"],
                        },
                        {
                          name: "reference",
                          label: "Supporting reference",
                          required: true,
                        },
                        {
                          name: "reason",
                          label: "Review reason",
                          required: true,
                        },
                      ],
                      `/settlements/${s.id}`,
                      "POST",
                      "This updates the ledger; it does not initiate a payout.",
                    )
                  }
                >
                  Record settlement status
                </button>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
