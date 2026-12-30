/**
 * The advocates who fit a prepared matter. The kind of case and city come from the
 * matter; the client can correct them until the first request is sent. Only those two
 * and the minimum years are sent to the server.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { AdvocateCard, AdvocateProfile } from "./Advocate.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export function AdvocateList({ options, matter, fixed, requests, ask, busy }) {
  const [search, setSearch] = useState({
    practice: matter.practice,
    place: matter.place,
    minYears: 0,
  });
  // The last answer, with the search it answers.
  const [found, setFound] = useState();
  const [correcting, setCorrecting] = useState(
    !matter.practice || !matter.place,
  );
  const [profile, setProfile] = useState();
  const { busy: loading, error, run } = useAction();

  // An open profile is a step in the browser's history, so Back returns to the list.
  useEffect(() => {
    const back = () => setProfile(undefined);
    addEventListener("popstate", back);
    return () => removeEventListener("popstate", back);
  }, []);
  const openProfile = (advocate) => {
    history.pushState(null, "");
    setProfile(advocate);
    scrollTo(0, 0);
  };

  const find = (changes = {}) => {
    const next = { ...search, ...changes };
    setSearch(next);
    return run(async () => {
      setFound({ ...(await api("/search", { body: next })), search: next });
      setCorrecting(false);
    })();
  };
  const started = useRef(false);
  useEffect(() => {
    if (started.current || correcting) return;
    started.current = true;
    find();
  });
  const more = run(async () => {
    const { others, next } = await api("/search", {
      body: { ...found.search, cursor: found.next },
    });
    setFound({ ...found, others: [...found.others, ...others], next });
  });
  const actions = {
    busy,
    requestOf: ({ id }) =>
      requests.find(({ advocateId }) => advocateId === id)?.status,
    // Say which search found them, since the first request opens the case with it.
    ask: (advocate) => ask({ ...advocate, search: found.search }),
  };

  if (profile)
    return (
      <AdvocateProfile
        advocate={profile}
        actions={actions}
        back={() => history.back()}
      />
    );
  if (correcting)
    return (
      <CorrectCase
        options={options}
        search={search}
        find={find}
        busy={loading}
        error={error}
      />
    );
  return (
    <div aria-live="polite">
      <ErrorText error={error} />
      {!found && !error && <p role="status">Finding advocates…</p>}
      {found && (
        <Results
          found={found}
          find={find}
          more={more}
          busy={loading}
          years={options.years}
          openProfile={openProfile}
          actions={actions}
          correct={fixed ? undefined : () => setCorrecting(true)}
        />
      )}
    </div>
  );
}

function CorrectCase({ options, search, find, busy, error }) {
  const [draft, setDraft] = useState(search);
  const change = (field) => (event) =>
    setDraft({ ...draft, [field]: event.target.value });
  return (
    <div className="narrow">
      <h1>Check two things</h1>
      <p className="note">
        We need these to show the advocates who fit your matter.
      </p>
      <form
        className="card"
        onSubmit={(event) => {
          event.preventDefault();
          find(draft);
        }}
      >
        <CaseFields options={options} values={draft} change={change} />
        <button className="primary" disabled={busy}>
          Show advocates
        </button>
        <ErrorText error={error} />
      </form>
    </div>
  );
}

/** The kind of case and the city; change(field) gives the handler for that field. */
export function CaseFields({ options, values, change }) {
  return (
    <>
      <label>
        Kind of case
        <select
          name="practice"
          required
          value={values.practice}
          onChange={change("practice")}
        >
          <option value="">Choose one</option>
          {options.practices.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        City
        <input
          name="place"
          list="places"
          required
          autoComplete="off"
          placeholder="Start typing, then pick from the list"
          value={values.place}
          onChange={change("place")}
        />
      </label>
      <PlaceList options={options} />
    </>
  );
}

export function PlaceList({ options }) {
  return (
    <datalist id="places">
      {options.places.map((name) => (
        <option key={name} value={name} />
      ))}
    </datalist>
  );
}

export function Results({
  found,
  find,
  more,
  busy,
  years,
  openProfile,
  actions,
  correct,
}) {
  const { total, suggested, others, next, search } = found;
  const cards = (advocates) =>
    advocates.map((advocate) => (
      <AdvocateCard
        key={`${advocate.council}:${advocate.enrolmentNumber}`}
        advocate={advocate}
        practice={search.practice}
        open={() => openProfile(advocate)}
        actions={actions}
      />
    ));
  return (
    <>
      <div className="results-head">
        <div>
          <h1>
            {total} {total === 1 ? "advocate" : "advocates"} for your matter
          </h1>
          <p className="note">
            {search.practice} near {search.place}{" "}
            {correct && (
              <button className="link" onClick={correct}>
                Change
              </button>
            )}
          </p>
        </div>
        <label>
          Years since enrolment
          <select
            value={search.minYears}
            disabled={busy}
            onChange={(event) =>
              find({ ...search, minYears: Number(event.target.value) })
            }
          >
            {years.map((least) => (
              <option key={least} value={least}>
                {least ? `${least} or more` : "Any"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!total && (
        <p className="card">
          No verified advocate who fits is taking new cases near this city yet.
          {search.minYears > 0 && " Try any number of years."} Your District
          Legal Services Authority gives free legal help to those who qualify;
          call the national legal aid helpline on 15100.
        </p>
      )}
      {suggested.length > 0 && (
        <section id="suggested">
          <h2>Shown first for your case</h2>
          <p className="note">
            Chosen by how near they are, then AdvDesk&apos;s own choice, then
            how focused they are on this kind of case. One place goes to an
            advocate whose turn it is. This does not rate anyone.
          </p>
          {cards(suggested)}
          <h2>Everyone else who fits</h2>
          <p className="note">Nearest first, in no other order.</p>
        </section>
      )}
      {cards(others)}
      {next && (
        <button disabled={busy} onClick={more}>
          {busy ? "Loading…" : "Show more advocates"}
        </button>
      )}
    </>
  );
}
