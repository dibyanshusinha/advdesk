/** Requests from clients. A client's name and phone arrive only once the client has paid. */
import { useEffect, useState } from "react";
import { advocate } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { ProposalDetails, ProposalForm, rupees } from "./Proposal.jsx";
import { useAction } from "./use-action.js";

const STATUS = {
  accepted: "Proposal sent. The client now decides.",
  declined: "You declined.",
  expired: "Not answered within 24 hours.",
  withdrawn: "The client withdrew this request.",
  closed: "The client chose another advocate.",
  chosen: "The client accepted your proposal.",
  connected: "You are connected. Please call the client.",
};
const time = (at) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function AdvocateRequests() {
  const [requests, setRequests] = useState();
  const [failure, setFailure] = useState();
  const [writing, setWriting] = useState();
  const { busy, error, run } = useAction();
  useEffect(() => {
    const load = () =>
      advocate
        .api("/me/requests")
        .then((result) => setRequests(result.requests), setFailure);
    load();
    addEventListener("focus", load);
    return () => removeEventListener("focus", load);
  }, []);
  const answer = async (request, proposal) => {
    const result = await advocate.api(`/me/requests/${request.id}/answer`, {
      body: { proposal },
    });
    setRequests(result.requests);
    setWriting(undefined);
  };
  return (
    <section id="requests">
      <h1>Requests from clients</h1>
      <p className="note">
        Send a proposal or decline within 24 hours. You see who the client is
        once they accept and pay. AdvDesk adds its charge for case preparation
        to your fee and the client sees one price. We do not send emails yet, so
        please check here.
      </p>
      <ErrorText error={error || failure} />
      {requests?.length === 0 && <p className="card">No requests yet.</p>}
      {requests?.map((request) => (
        <article className="card" key={request.id} data-status={request.status}>
          <h2>
            {request.practice}, {request.place}
          </h2>
          <blockquote>{request.note}</blockquote>
          <p className="status">
            {STATUS[request.status] || `Answer by ${time(request.answerBy)}.`}
          </p>
          {request.client && (
            <p>
              <strong>{request.client.name}</strong>{" "}
              <a href={`tel:${request.client.phone.replace(/[^\d+]/g, "")}`}>
                {request.client.phone}
              </a>
            </p>
          )}
          {request.status === "chosen" &&
            (request.conflict?.clearedAt ? (
              <p>You see who the client is once they pay.</p>
            ) : (
              request.conflict && (
                <Conflict
                  conflict={request.conflict}
                  busy={busy}
                  confirm={run(async () =>
                    setRequests(
                      (
                        await advocate.api(
                          `/me/requests/${request.id}/no-conflict`,
                          { method: "POST", body: {} },
                        )
                      ).requests,
                    ),
                  )}
                />
              )
            ))}
          {request.status === "connected" && (
            <p>
              {request.payment
                ? `The client has paid. Your fee is ${rupees(request.payment.fee)}.${request.payment.test ? " This was a test: no money moved." : ""}`
                : "The client has not paid your fee yet."}
            </p>
          )}
          {request.proposal && writing !== request.id && (
            <details>
              <summary>Your proposal, {rupees(request.proposal.fee)}</summary>
              <ProposalDetails proposal={request.proposal} />
            </details>
          )}
          {!["waiting", "accepted", "chosen"].includes(
            request.status,
          ) ? null : writing === request.id ? (
            <ProposalForm
              proposal={request.proposal}
              send={(proposal) => answer(request, proposal)}
              cancel={() => setWriting(undefined)}
            />
          ) : (
            <div className="actions">
              {request.status !== "chosen" && (
                <button
                  className={request.proposal ? undefined : "primary"}
                  disabled={busy}
                  onClick={() => setWriting(request.id)}
                >
                  {request.proposal ? "Change proposal" : "Write a proposal"}
                </button>
              )}
              <button
                disabled={busy}
                onClick={run(() => answer(request, null))}
              >
                {request.proposal ? "I can no longer take it" : "Decline"}
              </button>
            </div>
          )}
        </article>
      ))}
    </section>
  );
}

/** Who the other side is, so that the advocate can step back before learning more. */
const Conflict = ({ conflict, busy, confirm }) => (
  <div className="charge">
    <dl>
      <dt>Other side</dt>
      <dd>{conflict.otherSide}</dd>
      <dt>Where the case stands</dt>
      <dd>{conflict.stage}</dd>
    </dl>
    <p>
      Do you act, or have you acted, for anyone on the other side? If so, choose
      &ldquo;I can no longer take it&rdquo;. Please do not use or share these
      names, also if you decline.
    </p>
    <button className="primary" disabled={busy} onClick={confirm}>
      I do not act for the other side
    </button>
  </div>
);
