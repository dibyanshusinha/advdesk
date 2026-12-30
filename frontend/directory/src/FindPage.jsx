/**
 * The client's search. It sends only a kind of case and a city. The address may carry
 * both, as "#?practice=…&place=…", so the interview app can link here later; what
 * follows "#" is never sent to a server.
 */
import { useEffect, useRef, useState } from "react";
import { api } from "./api.js";
import { AdvocateCard, AdvocateProfile } from "./Advocate.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { PracticeIcon, problem } from "./practices.jsx";
import { useAction } from "./use-action.js";

export function FindPage({ options }) {
  const [search, setSearch] = useState(() => {
    const given = new URLSearchParams(location.hash.split("?")[1]);
    const practice = given.get("practice");
    return {
      practice: options.practices.includes(practice) ? practice : "",
      place: given.get("place") || "",
      minYears: 0,
    };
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
      setFound({ ...(await api("/search", { body: next })), search: next }),
    )();
  };
  const more = run(async () => {
    const { others, next } = await api("/search", {
      body: { ...found.search, cursor: found.next },
    });
    setFound({ ...found, others: [...found.others, ...others], next });
  });
  const pick = (practice) => {
    if (options.places.includes(search.place)) return find({ practice });
    change({ practice });
    placeField.current.focus();
  };

  if (profile)
    return <AdvocateProfile advocate={profile} back={() => history.back()} />;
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
          />
        )}
      </div>
      {!found && <Problems options={options} pick={pick} chosen={search} />}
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

function Results({ found, find, more, busy, years, openProfile }) {
  const { total, suggested, others, next, search } = found;
  const cards = (advocates) =>
    advocates.map((advocate) => (
      <AdvocateCard
        key={`${advocate.council}:${advocate.enrolmentNumber}`}
        advocate={advocate}
        practice={search.practice}
        open={() => openProfile(advocate)}
      />
    ));
  return (
    <>
      <div className="results-head">
        <div>
          <h1>
            {total} {total === 1 ? "advocate" : "advocates"}
          </h1>
          <p className="note">
            {search.practice} near {search.place}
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
