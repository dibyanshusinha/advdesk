/** The client's requests: wait for answers, choose one advocate, then get in touch. */
import { client } from "./api.js";
import { AdvocateFacts, ContactLinks } from "./Advocate.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

const time = (at) =>
  new Date(at).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const STATUS = {
  waiting: ({ answerBy }) => `Waiting for an answer until ${time(answerBy)}.`,
  expired: () => "No answer within 24 hours. You can ask someone else.",
  accepted: () => "Can take your case.",
  declined: () => "Cannot take your case.",
  withdrawn: () => "You withdrew this request.",
  closed: () => "Closed, because you chose another advocate.",
  chosen: () => "You chose this advocate.",
};
const OPEN = ["waiting", "accepted", "chosen"];

export function MyRequests({ mine, setMine, end, busy: ending }) {
  const { busy, error, run } = useAction();
  const change = (request, action) =>
    run(async () =>
      setMine(
        await client.api(`/case/requests/${request.id}/${action}`, {
          method: "POST",
        }),
      ),
    );
  return (
    <section id="my-requests">
      <h1>My requests</h1>
      <p className="note">
        {mine.practice} near {mine.place}. This list is kept in this browser
        only, so come back here to see answers.
      </p>
      <ErrorText error={error} />
      {!mine.requests.length && <p className="card">No requests yet.</p>}
      {mine.requests.map((request) => (
        <article className="card" key={request.id} data-status={request.status}>
          <p className="status">{STATUS[request.status](request)}</p>
          <AdvocateFacts advocate={request.advocate} />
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
            {request.status === "accepted" && request.verified && (
              <button
                className="primary"
                disabled={busy}
                onClick={change(request, "choose")}
              >
                Choose this advocate
              </button>
            )}
            {OPEN.includes(request.status) && (
              <button disabled={busy} onClick={change(request, "withdraw")}>
                {request.status === "chosen"
                  ? "I changed my mind"
                  : "Withdraw request"}
              </button>
            )}
          </div>
          {request.status === "accepted" && (
            <p className="note">
              Choosing shares your name and phone number with them, shows you
              theirs, and closes your other requests.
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
