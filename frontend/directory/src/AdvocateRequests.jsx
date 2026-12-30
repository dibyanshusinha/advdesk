/** Requests from clients. A client's name and phone arrive only once they choose. */
import { useEffect, useState } from "react";
import { advocate } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

const STATUS = {
  accepted: "You accepted. The client now decides.",
  declined: "You declined.",
  expired: "Not answered within 24 hours.",
  withdrawn: "The client withdrew this request.",
  closed: "The client chose another advocate.",
  chosen: "The client chose you. Please call them.",
};
const time = (at) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

export function AdvocateRequests() {
  const [requests, setRequests] = useState();
  const [failure, setFailure] = useState();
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
  const answer = (request, accept) =>
    run(async () => {
      const result = await advocate.api(`/me/requests/${request.id}/answer`, {
        body: { accept },
      });
      setRequests(result.requests);
    });
  return (
    <section id="requests">
      <h1>Requests from clients</h1>
      <p className="note">
        Answer within 24 hours. We do not send emails yet, so please check here.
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
          <div className="actions">
            {request.status === "waiting" && (
              <button
                className="primary"
                disabled={busy}
                onClick={answer(request, true)}
              >
                Accept
              </button>
            )}
            {["waiting", "accepted"].includes(request.status) && (
              <button disabled={busy} onClick={answer(request, false)}>
                {request.status === "accepted"
                  ? "I can no longer take it"
                  : "Decline"}
              </button>
            )}
          </div>
        </article>
      ))}
    </section>
  );
}
