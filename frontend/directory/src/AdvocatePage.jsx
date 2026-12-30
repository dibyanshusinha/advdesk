/** An advocate's own page: where the profile stands, whether they take cases, the form. */
import { useEffect, useState } from "react";
import { api, session } from "./api.js";
import { ErrorText } from "./ErrorText.jsx";
import { PlaceList } from "./FindPage.jsx";
import { SignIn } from "./SignIn.jsx";
import { useAction } from "./use-action.js";

const STATUS = {
  pending:
    "Waiting for verification. We check your enrolment before clients can see your profile.",
  verified: "Verified. Clients can find you while you are taking new cases.",
  returned: "Not verified yet. Please fix this and submit again:",
};
const EMPTY = {
  name: "",
  phone: "",
  email: "",
  address: "",
  enrolmentNumber: "",
  enrolmentDate: "",
  council: "",
  barAssociation: "",
  qualifications: "",
  practices: [],
  cities: [],
};
const TEXT = [
  ["name", "Name, as on your enrolment certificate"],
  ["enrolmentNumber", "Enrolment number"],
  ["enrolmentDate", "Date of enrolment", { type: "date" }],
  ["barAssociation", "Bar association you belong to"],
  ["qualifications", "Qualifications", { placeholder: "For example BA, LLB" }],
  ["address", "Office address"],
  ["phone", "Office phone", { type: "tel" }],
  ["email", "Office email", { type: "email" }],
];

export function AdvocatePage({ options }) {
  const [me, setMe] = useState();
  const [signedIn, setSignedIn] = useState(() => !!session.get());
  const [failure, setFailure] = useState();
  useEffect(() => {
    if (!signedIn) return;
    api("/me").then(setMe, (error) => {
      // An expired session, or the administrator's: start again as an advocate.
      if ([401, 403].includes(error.status)) {
        session.end();
        setSignedIn(false);
      } else setFailure(error);
    });
  }, [signedIn]);
  const leave = () => {
    session.end();
    setMe(undefined);
    setSignedIn(false);
  };
  if (!signedIn) return <SignIn onSignedIn={() => setSignedIn(true)} />;
  if (failure) return <ErrorText error={failure} />;
  if (!me) return <p role="status">Loading…</p>;
  return <Account me={me} setMe={setMe} leave={leave} options={options} />;
}

function Account({ me, setMe, leave, options }) {
  const { profile } = me;
  const { busy, error, run } = useAction();
  const signOut = run(async () => {
    await api("/sign-out", { method: "POST" });
    leave();
  });
  const remove = run(async () => {
    await api("/me", { method: "DELETE" });
    leave();
  });
  const toggle = run(async () =>
    setMe(
      await api("/me/taking-cases", {
        method: "PUT",
        body: { takingCases: !profile.takingCases },
      }),
    ),
  );
  return (
    <>
      <h1>Your profile</h1>
      <p className="note">Signed in as {me.email}</p>
      {profile && (
        <section className="card" id="status" data-status={profile.status}>
          <p>{STATUS[profile.status]}</p>
          {profile.note && <blockquote>{profile.note}</blockquote>}
          <label className="tick">
            <input
              type="checkbox"
              checked={profile.takingCases}
              disabled={busy}
              onChange={toggle}
            />
            I am taking new cases
          </label>
        </section>
      )}
      <ProfileForm profile={profile} setMe={setMe} options={options} />
      <ErrorText error={error} />
      <div className="actions">
        <button onClick={signOut}>Sign out</button>
        <details>
          <summary>Delete my account</summary>
          <p>
            This removes your profile and everything we hold about you. It
            cannot be undone.
          </p>
          <button onClick={remove}>Delete for good</button>
        </details>
      </div>
    </>
  );
}

function ProfileForm({ profile, setMe, options }) {
  const [draft, setDraft] = useState(() =>
    Object.fromEntries(
      Object.entries(EMPTY).map(([field, empty]) => [
        field,
        profile?.[field] ?? empty,
      ]),
    ),
  );
  const [declaration, setDeclaration] = useState(false);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const set = (field, value) => {
    setDraft({ ...draft, [field]: value });
    setSaved(false);
  };
  const submit = run(async () => {
    setMe(
      await api("/me/profile", {
        method: "PUT",
        body: { profile: draft, declaration },
      }),
    );
    setSaved(true);
    setDeclaration(false);
  });
  const invalid = (field) => (error?.field === field ? true : undefined);
  return (
    <form className="card" onSubmit={submit}>
      <p className="note">
        Clients see everything here except your practice cities, which only
        decide which searches you appear in. Changing your name, address,
        enrolment, bar association or qualifications needs a new check, and your
        profile is hidden until then.
      </p>
      {TEXT.map(([field, label, attributes]) => (
        <label key={field}>
          {label}
          <input
            name={field}
            required
            aria-invalid={invalid(field)}
            value={draft[field]}
            onChange={(event) => set(field, event.target.value)}
            {...attributes}
          />
        </label>
      ))}
      <label>
        State Bar Council
        <select
          name="council"
          required
          aria-invalid={invalid("council")}
          value={draft.council}
          onChange={(event) => set("council", event.target.value)}
        >
          <option value="">Choose one</option>
          {options.councils.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <fieldset>
        <legend>Areas of practice, up to {options.maxPractices}</legend>
        {options.practices.map((name) => {
          const checked = draft.practices.includes(name);
          return (
            <label className="tick" key={name}>
              <input
                type="checkbox"
                checked={checked}
                disabled={
                  !checked && draft.practices.length >= options.maxPractices
                }
                onChange={() =>
                  set(
                    "practices",
                    checked
                      ? draft.practices.filter((other) => other !== name)
                      : [...draft.practices, name],
                  )
                }
              />
              {name}
            </label>
          );
        })}
      </fieldset>
      <Cities
        chosen={draft.cities}
        choose={(cities) => set("cities", cities)}
        options={options}
      />
      <label className="tick">
        <input
          type="checkbox"
          name="declaration"
          required
          checked={declaration}
          onChange={(event) => setDeclaration(event.target.checked)}
        />
        I declare that this information is true, and I agree to AdvDesk checking
        it and publishing it to clients.
      </label>
      <button className="primary" disabled={busy}>
        {profile ? "Save changes" : "Submit for verification"}
      </button>
      <ErrorText error={error} />
      {saved && <p role="status">Saved.</p>}
    </form>
  );
}

function Cities({ chosen, choose, options }) {
  const [text, setText] = useState("");
  const type = (value) => {
    if (options.places.includes(value) && !chosen.includes(value)) {
      choose([...chosen, value]);
      setText("");
    } else setText(value);
  };
  return (
    <fieldset>
      <legend>
        Cities whose courts you practise in, up to {options.maxCities}
      </legend>
      {chosen.map((name) => (
        <p className="chosen" key={name}>
          {name}
          <button
            type="button"
            aria-label={`Remove ${name}`}
            onClick={() => choose(chosen.filter((other) => other !== name))}
          >
            Remove
          </button>
        </p>
      ))}
      {chosen.length < options.maxCities && (
        <input
          name="city"
          aria-label="Add a city"
          list="places"
          autoComplete="off"
          placeholder="Start typing, then pick from the list"
          value={text}
          onChange={(event) => type(event.target.value)}
        />
      )}
      <PlaceList options={options} />
    </fieldset>
  );
}
