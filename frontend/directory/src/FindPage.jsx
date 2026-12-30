/**
 * The client's search. It sends only a kind of case and a city. The address may carry
 * both, as "#?practice=…&place=…", so the interview app can link here later; what
 * follows "#" is never sent to a server.
 */
import { useState } from "react";
import { api } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { useAction } from "./use-action.js";

export function FindPage({ options }) {
  const [search, setSearch] = useState(() => {
    const given = new URLSearchParams(location.hash.split("?")[1]);
    const practice = given.get("practice");
    return {
      practice: options.practices.includes(practice) ? practice : "",
      place: given.get("place") || "",
    };
  });
  const [found, setFound] = useState();
  const { busy, error, run } = useAction();
  const change = (field) => (event) => {
    setSearch({ ...search, [field]: event.target.value });
    setFound(undefined);
  };
  const submit = run(async () =>
    setFound((await api("/search", { body: search })).advocates),
  );
  return (
    <>
      <h1>Find an advocate near you</h1>
      <p className="note">
        We only show advocates whose enrolment we have checked and who are
        taking new cases.
      </p>
      <form className="card" onSubmit={submit}>
        <label>
          Kind of case
          <select
            name="practice"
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
        <label>
          City where the case is
          <input
            name="place"
            list="places"
            required
            autoComplete="off"
            placeholder="Start typing, then pick from the list"
            value={search.place}
            onChange={change("place")}
          />
        </label>
        <PlaceList options={options} />
        <button className="primary" disabled={busy}>
          {busy ? "Searching…" : "Show advocates"}
        </button>
        <ErrorText error={error} />
      </form>
      <div aria-live="polite">
        {found && <Results found={found} again={submit} busy={busy} />}
      </div>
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

function Results({ found, again, busy }) {
  if (!found.length)
    return (
      <p className="card">
        No verified advocate for this kind of case is taking new cases near this
        city yet. Your District Legal Services Authority gives free legal help
        to those who qualify; call the national legal aid helpline on 15100.
      </p>
    );
  return (
    <>
      <p className="note">
        This is not a ranking. Advocates who fit equally well take turns being
        shown, and nobody pays for a place.
      </p>
      {found.map((advocate) => (
        <Advocate
          key={`${advocate.council}:${advocate.enrolmentNumber}`}
          advocate={advocate}
        />
      ))}
      <button disabled={busy} onClick={again}>
        Show others who also fit
      </button>
    </>
  );
}

function Advocate({ advocate: a }) {
  return (
    <article className="card">
      <h2>{a.name}</h2>
      <ul className="reasons">
        <li>Handles {a.practice.toLowerCase()} cases</li>
        <li>
          Practises in {a.near.city}
          {a.near.km > 0 && `, about ${a.near.km} km away`}
        </li>
        <li>Taking new cases</li>
        <li>Enrolment checked by AdvDesk on {day(a.checkedOn)}</li>
      </ul>
      <dl>
        <dt>Enrolled</dt>
        <dd>
          {day(a.enrolmentDate)}, State Bar Council of {a.council} (
          {a.enrolmentNumber})
        </dd>
        <dt>Bar association</dt>
        <dd>{a.barAssociation}</dd>
        <dt>Qualifications</dt>
        <dd>{a.qualifications}</dd>
        <dt>Areas of practice</dt>
        <dd>{a.practices.join(", ")}</dd>
        <dt>Office</dt>
        <dd>{a.address}</dd>
        <dt>Contact</dt>
        <dd>
          <a href={`tel:${a.phone.replace(/[^\d+]/g, "")}`}>{a.phone}</a>
          <br />
          <a href={`mailto:${a.email}`}>{a.email}</a>
        </dd>
      </dl>
    </article>
  );
}

const day = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
