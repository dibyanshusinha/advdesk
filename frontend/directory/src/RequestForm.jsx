/**
 * The first request of a case: what the advocate will see, now and once chosen. This is
 * where a client first needs an account, so it is part of the same form.
 */
import { useState } from "react";
import { maskContact } from "../../src/shared/mask.js";
import { title } from "./Advocate.jsx";
import { client } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { LoginFields, enter } from "./SignIn.jsx";
import { useAction } from "./use-action.js";

export function RequestForm({
  advocate,
  matter,
  options,
  send,
  back,
  onOtherCase,
}) {
  const [draft, setDraft] = useState({
    note: matter.note || "",
    name: "",
    phone: "",
    avoid: matter.avoid || "",
  });
  const [consent, setConsent] = useState(false);
  const [login, setLogin] = useState({ email: "", password: "" });
  const [creating, setCreating] = useState(true);
  // Read once: the fields stay while the request is being sent.
  const [loggedIn, setLoggedIn] = useState(() => client.active());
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
    if (!client.active()) await enter("client", creating, login);
    setLoggedIn(true);
    // An account may have a case already, also when only sending the request failed.
    const open = await client.api("/case").catch((problem) => {
      if (problem.status !== 404) throw problem;
    });
    if (open && (open.practice !== practice || open.place !== place))
      return onOtherCase(open);
    if (!open)
      await client.api("/case", {
        body: { ...draft, practice, place, consent },
      });
    await send();
  });
  return (
    <div className="narrow">
      <button className="back" onClick={back}>
        ← Back to advocates
      </button>
      <h1>Request {title(advocate)}</h1>
      <p className="note">
        They have 24 hours to send you a private proposal with their fee and
        time, or decline. You can ask up to 3 advocates and compare.
      </p>
      <form className="card" onSubmit={submit}>
        <label>
          What the advocate sees first
          <textarea rows="7" maxLength={options.maxNote} {...field("note")} />
          <small>
            Together with &ldquo;{advocate.search.practice}, near{" "}
            {advocate.search.place}&rdquo;. This summary comes from your matter.
            Change anything you like, and leave out names and anything that
            could be used against you.
          </small>
        </label>
        {maskContact(draft.note) !== draft.note && (
          <p className="masked" id="masked-note">
            We hide contact details. The advocate will see:{" "}
            {maskContact(draft.note)}
          </p>
        )}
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
        <label>
          Advocates who must not get your request (optional)
          <textarea
            rows="2"
            maxLength="500"
            {...field("avoid")}
            required={false}
          />
          <small>
            For example your present advocate or the other side&apos;s. Full
            names are enough, one on each line. Names found in your matter are
            filled in; please check them. You see advocates only by initials, so
            if you ask one of these by chance, we do not send it and it shows as
            not answered.
          </small>
        </label>
        {!loggedIn && (
          <fieldset id="request-login">
            <legend>
              {creating ? "Create your login" : "Log in to your account"}
            </legend>
            <p className="note">
              So that you can see the answers on any device.
            </p>
            <LoginFields
              role="client"
              creating={creating}
              draft={login}
              setDraft={setLogin}
            />
            <button
              className="link"
              type="button"
              onClick={() => setCreating(!creating)}
            >
              {creating ? "I already have an account" : "I am new here"}
            </button>
          </fieldset>
        )}
        <label className="tick">
          <input
            type="checkbox"
            required
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
          />
          I agree to AdvDesk keeping these details for up to 90 days and sharing
          them as described here. My login is kept until I delete it. I can
          delete everything at any time.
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
