/** What a client's and an advocate's account share: password, logging out, deleting. */
import { useState } from "react";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

/** `session` is client or advocate from api.js; `kept` says what deleting removes. */
export function AccountSettings({ session, kept, leave }) {
  const { busy, error, run } = useAction();
  const logOut = run(async () => {
    await session.api("/sign-out", { method: "POST" });
    leave();
  });
  const remove = run(async () => {
    await session.api("/me", { method: "DELETE" });
    leave();
  });
  return (
    <>
      <PasswordForm session={session} />
      <ErrorText error={error} />
      <div className="actions">
        <button disabled={busy} onClick={logOut}>
          Log out
        </button>
        <details>
          <summary>Delete my account</summary>
          <p>This removes {kept}. It cannot be undone.</p>
          <button disabled={busy} onClick={remove}>
            Delete for good
          </button>
        </details>
      </div>
    </>
  );
}

function PasswordForm({ session }) {
  const [draft, setDraft] = useState({ current: "", password: "" });
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const submit = run(async () => {
    setSaved(false);
    await session.api("/me/password", { method: "PUT", body: draft });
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
        <small>At least 10 characters. Other devices are logged out.</small>
      </label>
      <button disabled={busy}>Change password</button>
      <ErrorText error={error} />
      {saved && <p role="status">Password changed.</p>}
    </form>
  );
}
