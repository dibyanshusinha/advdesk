/** The administrator's page: check each advocate's enrolment, then verify or return it. */
import { useEffect, useState } from "react";
import { api, session } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { PlaceList } from "./FindPage.jsx";
import { useAction } from "./use-action.js";

const HEADINGS = {
  pending: "Waiting for you",
  verified: "Verified",
  returned: "Returned to the advocate",
};

const DECISIONS = {
  verify: "verified",
  return: "returned",
  boost: "boosted",
  unboost: "boost ended",
};
const date = (time) =>
  new Date(time).toLocaleDateString("en-IN", { dateStyle: "long" });

export function ReviewPage({ options }) {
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
                key={`${profile.id}:${profile.version}:${profile.boostedUntil}`}
                profile={profile}
                setProfiles={setProfiles}
              />
            ))}
          </section>
        );
      })}
      <Scores options={options} />
      <button onClick={signOut}>Sign out</button>
    </>
  );
}

/** Why a search suggests whom it does. */
function Scores({ options }) {
  const [search, setSearch] = useState({ practice: "", place: "" });
  const [scores, setScores] = useState();
  const { busy, error, run } = useAction();
  const change = (field) => (event) =>
    setSearch({ ...search, [field]: event.target.value });
  const submit = run(async () =>
    setScores((await api("/admin/scores", { body: search })).scores),
  );
  return (
    <section id="scores">
      <h2>Private scores</h2>
      <div className="card">
        <p className="note">
          The two best scores are suggested first, and equal scores take turns.
          The third place goes to whoever without a boost has waited longest.
          Clients never see scores.
        </p>
        <form className="search" onSubmit={submit}>
          <label>
            City
            <input
              list="places"
              required
              autoComplete="off"
              value={search.place}
              onChange={change("place")}
            />
          </label>
          <PlaceList options={options} />
          <label>
            Kind of case
            <select
              required
              value={search.practice}
              onChange={change("practice")}
            >
              <option value="">Choose one</option>
              {options.practices.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <button disabled={busy}>Show scores</button>
        </form>
        <ErrorText error={error} />
        {scores?.length === 0 && <p>Nobody fits this search yet.</p>}
        {scores?.length > 0 && (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Advocate</th>
                  <th>Score</th>
                  <th>Distance</th>
                  <th>Boost</th>
                  <th>Focus</th>
                  <th>Last suggested</th>
                </tr>
              </thead>
              <tbody>
                {scores.map(({ id, name, city, km, score, lastSuggested }) => (
                  <tr key={id}>
                    <td>
                      {name}
                      <small>
                        {city}, {km} km
                      </small>
                    </td>
                    <td>
                      <strong>{score.total}</strong>
                    </td>
                    <td>{score.distance}</td>
                    <td>{score.boost}</td>
                    <td>{score.focus}</td>
                    <td>{lastSuggested ? date(lastSuggested) : "Not yet"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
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
          {DECISIONS[review.decision]}. {review.note}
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
      {profile.status === "verified" && (
        <Boost profile={profile} setProfiles={setProfiles} />
      )}
    </article>
  );
}

function Boost({ profile, setProfiles }) {
  const [days, setDays] = useState(30);
  const [note, setNote] = useState("");
  const { busy, error, run } = useAction();
  // Read once: the card is rebuilt after every change.
  const [boosted] = useState(() => profile.boostedUntil > Date.now());
  const save = (length) =>
    run(async () => {
      const result = await api(`/admin/profiles/${profile.id}/boost`, {
        method: "PUT",
        body: { days: length, note },
      });
      setNote("");
      setProfiles(result.profiles);
    });
  return (
    <fieldset className="boost">
      <legend>
        {boosted
          ? `Boosted until ${date(profile.boostedUntil)}`
          : "Show more often"}
      </legend>
      <p className="note">
        A boost adds 25 points to this advocate&apos;s private score when they
        fit a search. Clients and the advocate cannot see it.
      </p>
      <label>
        Why, for your record
        <input value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      <div className="actions">
        <select
          aria-label="Boost for"
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        >
          <option value="7">7 days</option>
          <option value="30">30 days</option>
          <option value="90">90 days</option>
        </select>
        <button disabled={busy} onClick={save(days)}>
          {boosted ? "Change boost" : "Boost"}
        </button>
        {boosted && (
          <button disabled={busy} onClick={save(0)}>
            End boost
          </button>
        )}
      </div>
      <ErrorText error={error} />
    </fieldset>
  );
}
