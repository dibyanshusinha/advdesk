/** An advocate's settings: taking new cases, and their account. */
import { AccountSettings } from "./AccountSettings.jsx";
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
  return (
    <section id="settings">
      <h1>Settings</h1>
      <p className="note">Logged in as {me.email}</p>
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
      <ErrorText error={error} />
      <AccountSettings
        session={advocate}
        kept="your profile, your requests and everything we hold about you"
        leave={leave}
      />
    </section>
  );
}
