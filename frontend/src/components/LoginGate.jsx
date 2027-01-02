/** Show the app only after the login key authorises the browser (GitHub Pages build; elsewhere it is open). */
import { useState } from "react";
import { currentAccess, authorise } from "../browser/access.js";
import { SiteHeader } from "./SiteHeader.jsx";
import { browserOnly } from "../shared/api.js";

export function LoginGate({ children }) {
  const [open, setOpen] = useState(!browserOnly || Boolean(currentAccess()));
  const [key, setKey] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  if (open) return children;
  return (
    <main className="app">
      <SiteHeader home="./" />
      <form
        className="login"
        id="login"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setProblem(null);
          const failure = await authorise(key, remember);
          setBusy(false);
          if (failure) setProblem(failure);
          else setOpen(true);
        }}
      >
        <h1>Authorise this browser</h1>
        {import.meta.env.DIRECTORY_PAGE && (
          <p>
            <a href={import.meta.env.DIRECTORY_PAGE}>
              Log in as an advocate instead
            </a>
          </p>
        )}
        {/* Password managers save an entry under a user name. */}
        <input
          name="username"
          autoComplete="username"
          value="AdvDesk"
          readOnly
          hidden
        />
        <label htmlFor="login-key">Access key</label>
        <input
          id="login-key"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
        <label className="login-remember">
          <input
            type="checkbox"
            checked={remember}
            onChange={(event) => setRemember(event.target.checked)}
          />
          Keep this browser authorised
        </label>
        <button className="btn primary" disabled={busy}>
          {busy ? "Checking…" : "Authorise"}
        </button>
        <p className="feedback" role="alert">
          {problem}
        </p>
      </form>
    </main>
  );
}
