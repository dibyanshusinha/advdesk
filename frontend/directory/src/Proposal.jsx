/** An advocate's private estimate: the form to write it, and how the client sees it. */
import { useState } from "react";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export const rupees = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const FIELDS = [
  [
    "approach",
    "How you would handle it",
    1000,
    "The steps you suggest and what is realistic. Do not promise a result.",
  ],
  ["covers", "What your fee covers", 300, "For example drafting and hearings."],
  [
    "otherCosts",
    "Other costs",
    300,
    "For example court fees and travel, or None.",
  ],
  ["time", "How long it may take", 150, "For example 2 to 4 months."],
];

export function ProposalForm({ proposal, send, cancel }) {
  const [draft, setDraft] = useState({
    approach: "",
    covers: "",
    otherCosts: "",
    time: "",
    ...proposal,
    fee: proposal ? String(proposal.fee) : "",
  });
  const [fair, setFair] = useState(false);
  const { busy, error, run } = useAction();
  const submit = run(() => {
    const { approach, covers, otherCosts, time, fee } = draft;
    return send({
      ...{ approach, covers, otherCosts, time, fair },
      fee: Number(fee),
    });
  });
  const input = (name) => ({
    name,
    required: true,
    "aria-invalid": error?.field === name || undefined,
    value: draft[name],
    onChange: (event) => setDraft({ ...draft, [name]: event.target.value }),
  });
  const field = ([name, label, maxLength, help]) => (
    <label key={name}>
      {label}
      {name === "approach" ? (
        <textarea rows="4" maxLength={maxLength} {...input(name)} />
      ) : (
        <input maxLength={maxLength} {...input(name)} />
      )}
      <small>{help}</small>
    </label>
  );
  return (
    <form className="proposal-form" onSubmit={submit}>
      <h3>Your proposal</h3>
      <p className="note">
        Only this client sees it. Phone numbers, emails and links are hidden
        until they choose you.
      </p>
      {field(FIELDS[0])}
      <label>
        Your fee, in rupees
        <input
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          {...input("fee")}
        />
        <small>Your estimate for this case. You receive all of it.</small>
      </label>
      {FIELDS.slice(1).map(field)}
      <label className="tick">
        <input
          type="checkbox"
          required
          checked={fair}
          onChange={(event) => setFair(event.target.checked)}
        />
        My fee does not depend on the result, and I promise no result.
      </label>
      <div className="actions">
        <button className="primary" disabled={busy}>
          {proposal ? "Update proposal" : "Send proposal"}
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
      </div>
      <ErrorText error={error} />
    </form>
  );
}

/** What the advocate wrote. The client pays this fee and nothing on top. */
export const ProposalDetails = ({ proposal }) => (
  <>
    <p className="approach">{proposal.approach}</p>
    <dl>
      <dt>Fee</dt>
      <dd>
        <strong>{rupees(proposal.fee)}</strong>
      </dd>
      <dt>It covers</dt>
      <dd>{proposal.covers}</dd>
      <dt>Other costs</dt>
      <dd>{proposal.otherCosts}</dd>
      <dt>Likely time</dt>
      <dd>{proposal.time}</dd>
    </dl>
  </>
);
