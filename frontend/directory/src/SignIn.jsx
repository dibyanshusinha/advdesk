/** The login page: a Client side and an Advocate side, with an email and a password. */
import { useState } from "react";
import { RoleChoice } from "../../src/components/SiteHeader.jsx";
import { api, sessions } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

const ABOUT = {
  client: {
    log: (
      <>
        See the answers to your requests. You do not need an account to{" "}
        <a href={import.meta.env.INTERVIEW_PAGE}>talk about your case</a>.
      </>
    ),
    create:
      "With an account you can send requests to advocates and see their answers on any device.",
  },
  advocate: {
    log: "See requests from clients and keep your profile up to date.",
    create:
      "Create your profile, free. Once we have checked your enrolment, clients nearby with a matching case can send you a request, and you accept or decline. Clients can see every advocate who fits, and AdvDesk picks a few to show first.",
  },
};
const PRIVATE = {
  client: "For logging in only. Advocates do not see it.",
  advocate: "For logging in only. Clients do not see it.",
};

/** Log in, or create an account, and keep the session in this browser. */
export async function enter(role, creating, { email, password }) {
  const { token } = await api(creating ? "/sign-up" : "/sign-in", {
    body: { role, email, password },
  });
  sessions[role].start(token);
}

export function SignIn({ role, onSignedIn }) {
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ email: "", password: "" });
  const { busy, error, run } = useAction();
  const submit = run(async () => {
    await enter(role, creating, draft);
    await onSignedIn();
  });
  return (
    <div className="narrow">
      <h1>{creating ? "Create your account" : "Log in"}</h1>
      <RoleChoice role={role} client="./#requests" advocate="./" />
      <p className="note">{ABOUT[role][creating ? "create" : "log"]}</p>
      <form className="card" onSubmit={submit}>
        <LoginFields {...{ role, creating, draft, setDraft }} />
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
    </div>
  );
}

export const LoginFields = ({ role, creating, draft, setDraft }) => (
  <>
    <label>
      Your email
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        value={draft.email}
        onChange={(event) => setDraft({ ...draft, email: event.target.value })}
      />
      <small>{PRIVATE[role]}</small>
    </label>
    <label>
      Password
      <input
        name="password"
        type="password"
        required
        minLength={creating ? 10 : undefined}
        autoComplete={creating ? "new-password" : "current-password"}
        value={draft.password}
        onChange={(event) =>
          setDraft({ ...draft, password: event.target.value })
        }
      />
      {creating && (
        <small>
          At least 10 characters. Keep it safe: we cannot reset it yet.
        </small>
      )}
    </label>
  </>
);
