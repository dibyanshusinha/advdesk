/** An advocate's settings: taking new cases, password, signing out, deleting. */
import { useState } from "react";
import { advocate } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export function Settings({ me, setMe, leave }) {
  const { profile } = me;
  const { busy, error, run } = useAction();
  const toggle = run(async () =>
    setMe(
      await advocate.api("/me/taking-cases", {
        method: "PUT",
        body: { takingCases: !profile.takingCases },
      }),
    ),
  );
  const signOut = run(async () => {
    await advocate.api("/sign-out", { method: "POST" });
    leave();
  });
  const remove = run(async () => {
    await advocate.api("/me", { method: "DELETE" });
    leave();
  });
  return (
    <section id="settings">
      <h1>Settings</h1>
      <p className="note">Signed in as {me.email}</p>
      {profile && (
        <div className="card">
          <label className="tick">
            <input
              type="checkbox"
              checked={profile.takingCases}
              disabled={busy}
              onChange={toggle}
            />
            I am taking new cases
          </label>
          <p className="note">
            Turn this off to stop new requests. You can still answer the ones
            you have.
          </p>
        </div>
      )}
      <PasswordForm />
      <ErrorText error={error} />
      <div className="actions">
        <button disabled={busy} onClick={signOut}>
          Sign out
        </button>
        <details>
          <summary>Delete my account</summary>
          <p>
            This removes your profile, your requests and everything we hold
            about you. It cannot be undone.
          </p>
          <button disabled={busy} onClick={remove}>
            Delete for good
          </button>
        </details>
      </div>
    </section>
  );
}

function PasswordForm() {
  const [draft, setDraft] = useState({ current: "", password: "" });
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const submit = run(async () => {
    setSaved(false);
    await advocate.api("/me/password", { method: "PUT", body: draft });
    setDraft({ current: "", password: "" });
    setSaved(true);
  });
  const field = (name) => ({
    name,
    type: "password",
    required: true,
    value: draft[name],
    onChange: (event) => setDraft({ ...draft, [name]: event.target.value }),
  });
  return (
    <form className="card" onSubmit={submit}>
      <h2>Change password</h2>
      <label>
        Current password
        <input autoComplete="current-password" {...field("current")} />
      </label>
      <label>
        New password
        <input
          autoComplete="new-password"
          minLength={10}
          {...field("password")}
        />
        <small>At least 10 characters. Other devices are signed out.</small>
      </label>
      <button disabled={busy}>Change password</button>
      <ErrorText error={error} />
      {saved && <p role="status">Password changed.</p>}
    </form>
  );
}
