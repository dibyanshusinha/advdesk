/** The first request of a case: what the advocate will see, now and once chosen. */
import { useState } from "react";
import { api, client } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export function RequestForm({ advocate, matter, options, send, back }) {
  const [draft, setDraft] = useState({
    note: matter.note || "",
    name: "",
    phone: "",
  });
  const [consent, setConsent] = useState(false);
  const { busy, error, run } = useAction();
  const field = (name) => ({
    name,
    required: true,
    "aria-invalid": error?.field === name || undefined,
    value: draft[name],
    onChange: (event) => setDraft({ ...draft, [name]: event.target.value }),
  });
  const submit = run(async () => {
    const { practice, place } = advocate.search;
    // The case may be open already if only sending the request failed.
    if (!client.active()) {
      const { token } = await api("/case", {
        body: { ...draft, practice, place, consent },
      });
      client.start(token);
    }
    await send();
  });
  return (
    <div className="narrow">
      <button className="back" onClick={back}>
        ← Back to advocates
      </button>
      <h1>Request {advocate.name}</h1>
      <p className="note">
        They have 24 hours to accept or decline. You decide after that.
      </p>
      <form className="card" onSubmit={submit}>
        <label>
          What the advocate sees first
          <textarea rows="4" maxLength={options.maxNote} {...field("note")} />
          <small>
            Together with &ldquo;{advocate.search.practice}, near{" "}
            {advocate.search.place}&rdquo;. Keep it to one or two lines. Leave
            out names and anything that could be used against you.
          </small>
        </label>
        <label>
          Your name
          <input autoComplete="name" {...field("name")} />
        </label>
        <label>
          Your phone number
          <input type="tel" autoComplete="tel" {...field("phone")} />
          <small>
            Only the advocate you choose in the end sees your name and number.
          </small>
        </label>
        <label className="tick">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
          />
          I agree to AdvDesk keeping these details for up to 90 days and sharing
          them as described here. I can delete them at any time.
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Sending…" : "Send request"}
        </button>
        <ErrorText error={error} />
      </form>
      <p className="note">
        Your conversation and your matter are not sent. You share the matter
        yourself with the advocate you choose.
      </p>
    </div>
  );
}
