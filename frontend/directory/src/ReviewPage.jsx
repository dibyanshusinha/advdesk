/** The administrator's page: check each advocate's enrolment, then verify or return it. */
import { useEffect, useState } from "react";
import { api, session } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

const HEADINGS = {
  pending: "Waiting for you",
  verified: "Verified",
  returned: "Returned to the advocate",
};

export function ReviewPage() {
  const [signedIn, setSignedIn] = useState(() => !!session.get());
  const [profiles, setProfiles] = useState();
  const [failure, setFailure] = useState();
  useEffect(() => {
    if (!signedIn) return;
    api("/admin/profiles").then(
      (result) => setProfiles(result.profiles),
      (error) => {
        // An expired session, or an advocate's: ask for the admin key.
        if ([401, 403].includes(error.status)) setSignedIn(false);
        else setFailure(error);
      },
    );
  }, [signedIn]);
  if (!signedIn) return <AdminSignIn onSignedIn={() => setSignedIn(true)} />;
  if (failure) return <ErrorText error={failure} />;
  if (!profiles) return <p role="status">Loading…</p>;
  const signOut = async () => {
    await api("/sign-out", { method: "POST" }).catch(() => {});
    session.end();
    setProfiles(undefined);
    setSignedIn(false);
  };
  return (
    <>
      <h1>Review advocates</h1>
      <div className="card note">
        <p>Before you verify someone:</p>
        <ol>
          <li>
            Find the enrolment number on the State Bar Council&apos;s roll, and
            check that the name and date match and the enrolment is active.
          </li>
          <li>
            Confirm this person is that advocate. Enrolment numbers are public,
            so use a phone number or email from the Bar Council or the bar
            association, not the one typed here.
          </li>
          <li>
            Check that the profile only states facts, with no praise or claims.
          </li>
        </ol>
      </div>
      {Object.entries(HEADINGS).map(([status, heading]) => {
        const group = profiles.filter((profile) => profile.status === status);
        return (
          <section key={status} id={status}>
            <h2>
              {heading} ({group.length})
            </h2>
            {group.map((profile) => (
              <Profile
                key={`${profile.id}:${profile.version}`}
                profile={profile}
                setProfiles={setProfiles}
              />
            ))}
          </section>
        );
      })}
      <button onClick={signOut}>Sign out</button>
    </>
  );
}

function AdminSignIn({ onSignedIn }) {
  const [key, setKey] = useState("");
  const { busy, error, run } = useAction();
  const submit = run(async () => {
    const { token } = await api("/admin/sign-in", { body: { key } });
    session.start(token);
    onSignedIn();
  });
  return (
    <>
      <h1>Review advocates</h1>
      <form className="card" onSubmit={submit}>
        <label>
          Admin key
          <input
            name="key"
            type="password"
            required
            autoComplete="current-password"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          Sign in
        </button>
        <ErrorText error={error} />
      </form>
    </>
  );
}

function Profile({ profile, setProfiles }) {
  const { data } = profile;
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  const decide = (decision) =>
    run(async () => {
      const result = await api(`/admin/profiles/${profile.id}/review`, {
        body: { decision, note, version: profile.version },
      });
      setProfiles(result.profiles);
    });
  return (
    <article className="card">
      <h3>{data.name}</h3>
      {profile.sameEnrolment > 0 && (
        <p className="error">
          {profile.sameEnrolment} other profile
          {profile.sameEnrolment > 1 && "s"} with this enrolment number. At most
          one can be genuine.
        </p>
      )}
      <dl>
        <dt>Enrolment</dt>
        <dd>
          {data.enrolmentNumber}, {data.enrolmentDate}, State Bar Council of{" "}
          {data.council}
        </dd>
        <dt>Bar association</dt>
        <dd>{data.barAssociation}</dd>
        <dt>Qualifications</dt>
        <dd>{data.qualifications}</dd>
        <dt>Office</dt>
        <dd>
          {data.address}
          <br />
          {data.phone}
          <br />
          {data.email}
        </dd>
        <dt>Signed in with</dt>
        <dd>{profile.signInEmail}</dd>
        <dt>Areas</dt>
        <dd>{data.practices.join(", ")}</dd>
        <dt>Cities</dt>
        <dd>{data.cities.join("; ")}</dd>
        <dt>New cases</dt>
        <dd>{profile.takingCases ? "Yes" : "Not now"}</dd>
      </dl>
      {profile.reviews.map((review) => (
        <p className="note" key={review.at}>
          {new Date(review.at).toLocaleString("en-IN")}:{" "}
          {review.decision === "verify" ? "verified" : "returned"}.{" "}
          {review.note}
        </p>
      ))}
      <label>
        {profile.status === "verified"
          ? "Why it is being taken down (the advocate sees this)"
          : "How you checked, or what to fix (the advocate sees this only if you return it)"}
        <textarea
          rows="2"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </label>
      <div className="actions">
        {profile.status !== "verified" && (
          <button
            className="primary"
            disabled={busy}
            onClick={decide("verify")}
          >
            Verify
          </button>
        )}
        {profile.status !== "returned" && (
          <button disabled={busy} onClick={decide("return")}>
            {profile.status === "verified" ? "Take down" : "Return"}
          </button>
        )}
      </div>
      <ErrorText error={error} />
    </article>
  );
}
