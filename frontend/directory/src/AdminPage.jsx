/**
 * The administrator's site, on its own address with its own sign-in: approve advocates,
 * boost them, follow requests and search the directory.
 */
import { useEffect, useState } from "react";
import { admin, api } from "./api.js";
import { CaseFields } from "./AdvocateList.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { FindPage } from "./FindPage.jsx";
import { rupees } from "./Proposal.jsx";
import { Tabs } from "./Shell.jsx";
import { useAction } from "./use-action.js";

const DECISIONS = {
  verify: "approved",
  return: "sent back",
  boost: "boosted",
  unboost: "boost ended",
};
const date = (time) =>
  new Date(time).toLocaleDateString("en-IN", { dateStyle: "long" });

export function AdminPage({ options }) {
  const [signedIn, setSignedIn] = useState(() => admin.active());
  const [profiles, setProfiles] = useState();
  const [tab, setTab] = useState("signups");
  const [failure, setFailure] = useState();
  useEffect(() => {
    if (!signedIn) return;
    admin.api("/admin/profiles").then(
      (result) => setProfiles(result.profiles),
      (error) => {
        if (error.status === 401) {
          admin.end();
          setSignedIn(false);
        } else setFailure(error);
      },
    );
  }, [signedIn]);
  if (!signedIn) return <AdminSignIn onSignedIn={() => setSignedIn(true)} />;
  if (failure) return <ErrorText error={failure} />;
  if (!profiles) return <p role="status">Loading…</p>;
  const waiting = profiles.filter(({ status }) => status === "pending");
  const list = (group, none) =>
    group.length ? (
      group.map((profile) => (
        <Profile
          key={`${profile.id}:${profile.version}:${profile.boostedUntil}`}
          profile={profile}
          setProfiles={setProfiles}
        />
      ))
    ) : (
      <p className="card">{none}</p>
    );
  const group = (status) =>
    profiles.filter((profile) => profile.status === status);
  const signOut = async () => {
    await admin.api("/sign-out", { method: "POST" }).catch(() => {});
    admin.end();
    setProfiles(undefined);
    setSignedIn(false);
  };
  return (
    <>
      <Tabs
        tabs={{
          signups: `New sign-ups (${waiting.length})`,
          advocates: "Advocates",
          requests: "Requests",
          find: "Find an advocate",
          scores: "Who is shown first",
        }}
        tab={tab}
        setTab={setTab}
      />
      {tab === "signups" && (
        <>
          <h1>New sign-ups</h1>
          <p className="note">
            These people say they are advocates. Clients cannot see them until
            you approve them.
          </p>
          <details className="card">
            <summary>What to check before you approve</summary>
            <ol>
              <li>
                Find the enrolment number on the State Bar Council&apos;s roll,
                and check that the name and date match and the enrolment is
                active.
              </li>
              <li>
                Confirm this person is that advocate. Enrolment numbers are
                public, so use a phone number or email from the Bar Council or
                the bar association, not the one typed here.
              </li>
              <li>
                Check that the profile only states facts, with no praise or
                claims.
              </li>
            </ol>
          </details>
          {list(waiting, "Nobody is waiting for approval.")}
        </>
      )}
      {tab === "advocates" && (
        <>
          <h1>Approved advocates</h1>
          {list(group("verified"), "Nobody has been approved yet.")}
          <h2>Sent back or taken down</h2>
          {list(group("returned"), "Nobody.")}
        </>
      )}
      {tab === "requests" && <Requests />}
      {tab === "find" && <FindPage options={options} />}
      {tab === "scores" && <Scores options={options} />}
      <button className="sign-out" onClick={signOut}>
        Sign out
      </button>
    </>
  );
}

const REQUEST_STATUS = {
  waiting: "Waiting",
  expired: "No answer",
  accepted: "Proposal sent",
  declined: "Declined",
  withdrawn: "Withdrawn",
  chosen: "Accepted, not paid yet",
  connected: "Connected",
  closed: "Client chose another",
};

/** What clients asked for, without who they are. */
function Requests() {
  const [requests, setRequests] = useState();
  const [failure, setFailure] = useState();
  useEffect(() => {
    admin
      .api("/admin/requests")
      .then((result) => setRequests(result.requests), setFailure);
  }, []);
  return (
    <section id="requests">
      <h1>Requests to advocates</h1>
      <p className="note">
        The latest 200. A client&apos;s name, phone and note are not shown here.
        When an advocate sends a proposal, add AdvDesk&apos;s charge for
        preparing that case. The client then sees one final price, without the
        two parts. This is a test: no money moves.
      </p>
      <ErrorText error={failure} />
      <div className="card scroll">
        {requests?.length === 0 && <p>No requests yet.</p>}
        {requests?.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>Sent</th>
                <th>Case</th>
                <th>Advocate</th>
                <th>Status</th>
                <th>Advocate&apos;s fee</th>
                <th>AdvDesk&apos;s charge</th>
                <th>Client pays</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td>{date(request.requestedAt)}</td>
                  <td>
                    {request.practice}
                    <small>{request.place}</small>
                  </td>
                  <td>{request.advocate}</td>
                  <td>{REQUEST_STATUS[request.status]}</td>
                  <td>{request.fee && rupees(request.fee)}</td>
                  <td>
                    <ChargeCell
                      key={request.proposalAt}
                      request={request}
                      setRequests={setRequests}
                    />
                  </td>
                  <td>
                    {request.charge &&
                      rupees(request.fee + request.charge.amount)}
                    {request.payment && <small>Paid (test)</small>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}

/** AdvDesk's charge on top of the advocate's fee; fixed once the client accepts. */
function ChargeCell({ request, setRequests }) {
  const { charge } = request;
  const [amount, setAmount] = useState(charge ? String(charge.amount) : "");
  const { busy, error, run } = useAction();
  if (request.status !== "accepted")
    return charge ? rupees(charge.amount) : null;
  const save = run(async () => {
    const result = await admin.api(`/admin/requests/${request.id}/charge`, {
      method: "PUT",
      body: { amount: Number(amount), proposalAt: request.proposalAt },
    });
    setRequests(result.requests);
  });
  return (
    <form className="charge-form" onSubmit={save}>
      <input
        type="number"
        min="0"
        step="1"
        required
        aria-label={`Charge for ${request.advocate}, in rupees`}
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <button disabled={busy}>{charge ? "Change" : "Set"}</button>
      <small>
        {charge
          ? "The client can see the price"
          : "The client is waiting for the price"}
      </small>
      <ErrorText error={error} />
    </form>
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
    setScores((await admin.api("/admin/scores", { body: search })).scores),
  );
  return (
    <section id="scores">
      <h1>Who is shown first</h1>
      <div className="card">
        <p className="note">
          The two best scores are suggested first, and equal scores take turns.
          The third place goes to whoever without a boost has waited longest.
          Clients never see scores.
        </p>
        <form className="search" onSubmit={submit}>
          <CaseFields options={options} values={search} change={change} />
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
    admin.start(token);
    onSignedIn();
  });
  return (
    <>
      <h1>Admin sign-in</h1>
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
      const result = await admin.api(`/admin/profiles/${profile.id}/review`, {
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
          : "How you checked, or what to fix (the advocate sees this only if you send it back)"}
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
            Approve
          </button>
        )}
        {profile.status !== "returned" && (
          <button disabled={busy} onClick={decide("return")}>
            {profile.status === "verified" ? "Take down" : "Send back"}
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
      const result = await admin.api(`/admin/profiles/${profile.id}/boost`, {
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
