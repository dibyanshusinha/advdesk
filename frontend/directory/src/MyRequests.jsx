/** The client's requests: wait for proposals, compare prices, choose one, then pay. */
import { client } from "./api.js";
import { AdvocateFacts, ContactLinks, title } from "./Advocate.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { ProposalDetails, rupees } from "./Proposal.jsx";
import { useAction } from "./use-action.js";

const time = (at) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const STATUS = {
  waiting: ({ answerBy }) => `Waiting for an answer until ${time(answerBy)}.`,
  expired: () => "No answer within 24 hours. You can ask someone else.",
  accepted: ({ proposal }) =>
    proposal
      ? "Sent you a proposal."
      : "Sent a proposal. AdvDesk is preparing your final price.",
  declined: () => "Cannot take your case.",
  withdrawn: () => "You withdrew this request.",
  closed: () => "Closed, because you chose another advocate.",
  chosen: () => "You accepted this price. Pay to see who the advocate is.",
  connected: () => "You are connected with this advocate.",
};
const OPEN = ["waiting", "accepted", "chosen", "connected"];

export function MyRequests({ mine, setMine, end, busy: ending, options }) {
  const { busy, error, run } = useAction();
  const change = (request, action, body) =>
    run(async () => {
      try {
        setMine(
          await client.api(`/case/requests/${request.id}/${action}`, {
            method: "POST",
            body,
          }),
        );
      } catch (problem) {
        // Show the proposal or amount as it is now, with the reason.
        if (problem.status === 409) setMine(await client.api("/case"));
        throw problem;
      }
    });
  const chosen = mine.requests.some(({ status }) =>
    ["chosen", "connected"].includes(status),
  );
  const proposals = mine.requests.filter(
    ({ status, proposal }) => status === "accepted" && proposal,
  );
  return (
    <section id="my-requests">
      <h1>My requests</h1>
      <p className="note">
        {mine.practice} near {mine.place}. We do not send emails yet, so log in
        here to see answers.
      </p>
      <ErrorText error={error} />
      {!mine.requests.length && <p className="card">No requests yet.</p>}
      {proposals.length > 1 && (
        <section className="card scroll" id="compare">
          <h2>Compare proposals</h2>
          <table>
            <thead>
              <tr>
                <th>Advocate</th>
                <th>Final price</th>
                <th>Other costs</th>
                <th>Likely time</th>
              </tr>
            </thead>
            <tbody>
              {proposals.map(({ id, advocate, proposal }) => (
                <tr key={id}>
                  <td>{title(advocate)}</td>
                  <td>{rupees(proposal.price)}</td>
                  <td>{proposal.otherCosts}</td>
                  <td>{proposal.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">
            Newest request first. A lower price may cover less work, so read
            each proposal in full.
          </p>
        </section>
      )}
      {mine.requests.map((request) => (
        <article className="card" key={request.id} data-status={request.status}>
          <p className="status">{STATUS[request.status](request)}</p>
          <AdvocateFacts advocate={request.advocate} />
          {["accepted", "chosen", "connected"].includes(request.status) &&
            request.proposal && <ProposalDetails proposal={request.proposal} />}
          {["chosen", "connected"].includes(request.status) && (
            <Payment
              request={request}
              busy={busy}
              open={options.testMoney}
              pay={change(request, "pay", {
                price: request.proposal?.price,
              })}
            />
          )}
          {request.contact && (
            <>
              <ContactLinks contact={request.contact} />
              <p>
                They can now see your name and phone number. Send them your
                matter yourself:{" "}
                <a href={`${import.meta.env.INTERVIEW_PAGE}#matter`}>
                  open your matter
                </a>
                , then use Share or Save as PDF.
              </p>
            </>
          )}
          {!request.verified && OPEN.includes(request.status) && (
            <p className="error">
              AdvDesk is checking this advocate&apos;s profile again. Please
              wait, or ask someone else.
            </p>
          )}
          <div className="actions">
            {request.status === "accepted" &&
              request.proposal &&
              request.verified &&
              !chosen && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={change(request, "choose", {
                    at: request.proposal.at,
                  })}
                >
                  Accept {rupees(request.proposal.price)}
                </button>
              )}
            {OPEN.includes(request.status) && !request.payment && (
              <button disabled={busy} onClick={change(request, "withdraw")}>
                {["chosen", "connected"].includes(request.status)
                  ? "I changed my mind"
                  : "Withdraw request"}
              </button>
            )}
          </div>
          {request.status === "accepted" && request.proposal && (
            <p className="note">
              You pay AdvDesk, and AdvDesk pays the advocate. Once you have
              paid, you see who the advocate is, you both see each other&apos;s
              contact details and your other requests close.
            </p>
          )}
        </article>
      ))}
      <details>
        <summary>End this case</summary>
        <p>
          This deletes your requests, name and phone number from AdvDesk. It
          cannot be undone.
        </p>
        <button disabled={ending} onClick={end}>
          End and delete
        </button>
      </details>
    </section>
  );
}

/** No payment company is connected yet, so this only shows how paying will work. */
function Payment({ request, busy, open, pay }) {
  if (request.payment)
    return (
      <p className="status paid">
        Paid {rupees(request.payment.price)} on {time(request.payment.paidAt)}.
        {request.payment.test && " This was a test: no money moved."}
      </p>
    );
  if (!open)
    return <p className="note">Online payment is not open on AdvDesk yet.</p>;
  return (
    <div className="pay">
      <button className="primary" disabled={busy} onClick={pay}>
        Pay {rupees(request.proposal.price)} (test)
      </button>
      <p className="note">
        You see the advocate&apos;s name and contact details once you pay. This
        is a test: no money moves and no card is asked.
      </p>
    </div>
  );
}
