/** The login page. Clients have no account; advocates use an email address and password. */
import { useState } from "react";
import { RoleChoice } from "../../src/components/SiteHeader.jsx";
import { api, advocate } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export function SignIn({ onSignedIn }) {
  const [creating, setCreating] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();
  const submit = run(async () => {
    const { token } = await api(creating ? "/sign-up" : "/sign-in", {
      body: { email, password },
    });
    advocate.start(token);
    await onSignedIn();
  });
  return (
    <>
      <h1>{creating ? "Create your advocate account" : "Log in"}</h1>
      <RoleChoice
        role="advocate"
        client={import.meta.env.INTERVIEW_PAGE}
        advocate="./"
      />
      {!creating && (
        <p className="note">
          This login is for advocates. Clients do not need an account.
        </p>
      )}
      {creating && (
        <p className="note">
          Create your profile, free. Once we have checked your enrolment,
          clients nearby with a matching case can send you a request, and you
          accept or decline. Clients can see every advocate who fits, and
          AdvDesk picks a few to show first.
        </p>
      )}
      <form className="card" onSubmit={submit}>
        <label>
          Your email
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <small>For logging in only. Clients do not see it.</small>
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={creating ? 10 : undefined}
            autoComplete={creating ? "new-password" : "current-password"}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {creating && (
            <small>
              At least 10 characters. Keep it safe: we cannot reset it yet.
            </small>
          )}
        </label>
        <div className="actions">
          <button className="primary" disabled={busy}>
            {creating ? "Create account" : "Log in"}
          </button>
          <button type="button" onClick={() => setCreating(!creating)}>
            {creating
              ? "I already have an account"
              : "I am new here: create an account"}
          </button>
        </div>
        <ErrorText error={error} />
      </form>
    </>
  );
}
