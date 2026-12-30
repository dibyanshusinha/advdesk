/**
 * Search every verified advocate without a matter. Only the administrator can open this;
 * clients get the same results from AdvocateList.jsx once their matter is ready. Looking
 * here does not use up anyone's turn to be shown first.
 */
import { useEffect, useRef, useState } from "react";
import { admin } from "./api.js";
import { AdvocateProfile } from "./Advocate.jsx";
import { PlaceList, Results } from "./AdvocateList.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { PracticeIcon, problem } from "./practices.jsx";
import { useAction } from "./use-action.js";

export function FindPage({ options }) {
  const [search, setSearch] = useState({
    practice: "",
    place: "",
    minYears: 0,
  });
  // The last answer, with the search it answers.
  const [found, setFound] = useState();
  const [profile, setProfile] = useState();
  const placeField = useRef(null);
  const { busy, error, run } = useAction();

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

  const change = (changes) => setSearch({ ...search, ...changes });
  const find = (changes = {}) => {
    const next = { ...search, ...changes };
    setSearch(next);
    return run(async () =>
      setFound({
        ...(await admin.api("/search", { body: next })),
        search: next,
      }),
    )();
  };
  const more = run(async () => {
    const { others, next } = await admin.api("/search", {
      body: { ...found.search, cursor: found.next },
    });
    setFound({ ...found, others: [...found.others, ...others], next });
  });
  const pick = (practice) => {
    if (options.places.includes(search.place)) return find({ practice });
    change({ practice });
    placeField.current.focus();
  };

  const actions = { contact: true };
  if (profile)
    return (
      <AdvocateProfile
        advocate={profile}
        actions={actions}
        back={() => history.back()}
      />
    );
  return (
    <>
      {!found && (
        <div className="hero">
          <h1>Find an advocate near you</h1>
          <p>For your kind of case, with their enrolment checked.</p>
        </div>
      )}
      <form
        className="search"
        onSubmit={(event) => {
          event.preventDefault();
          find();
        }}
      >
        <label>
          City
          <input
            ref={placeField}
            name="place"
            list="places"
            required
            autoComplete="off"
            placeholder="Type your city"
            value={search.place}
            onChange={(event) => change({ place: event.target.value })}
          />
        </label>
        <PlaceList options={options} />
        <label>
          Kind of case
          <select
            name="practice"
            required
            value={search.practice}
            onChange={(event) => change({ practice: event.target.value })}
          >
            <option value="">Choose one</option>
            {options.practices.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Searching…" : "Search"}
        </button>
      </form>
      <ErrorText error={error} />
      <div aria-live="polite">
        {found && (
          <Results
            found={found}
            find={find}
            more={more}
            busy={busy}
            years={options.years}
            openProfile={openProfile}
            actions={actions}
          />
        )}
      </div>
      {!found && <Problems options={options} pick={pick} chosen={search} />}
    </>
  );
}

function Problems({ options, pick, chosen }) {
  return (
    <>
      <h2>What do you need help with?</h2>
      <div className="problems">
        {options.practices.map((name) => (
          <button
            key={name}
            onClick={() => pick(name)}
            aria-pressed={chosen.practice === name}
          >
            <PracticeIcon practice={name} />
            <span>
              {problem(name)}
              <small>{name}</small>
            </span>
          </button>
        ))}
      </div>
      <ul className="promises">
        <li>
          <strong>Enrolment checked</strong>
          We match each advocate to the Bar Council&apos;s roll first.
        </li>
        <li>
          <strong>Matched to your case</strong>
          See everyone who fits, with a few shown first.
        </li>
        <li>
          <strong>Free and private</strong>
          We only use your city and kind of case to search.
        </li>
      </ul>
    </>
  );
}
