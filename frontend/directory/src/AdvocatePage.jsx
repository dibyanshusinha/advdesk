/** An advocate's own account: requests from clients, the profile form and settings. */
import { useEffect, useState } from "react";
import { advocate } from "./api.js";
import { PlaceList } from "./AdvocateList.jsx";
import { AdvocateRequests } from "./AdvocateRequests.jsx";
import { ErrorText } from "./ErrorText.jsx";
import { Settings } from "./Settings.jsx";
import { Tabs } from "./Shell.jsx";
import { SignIn } from "./SignIn.jsx";
import { useAction } from "./use-action.js";

const STATUS = {
  pending:
    "Waiting for verification. We check your enrolment before clients can send you requests.",
  verified:
    "Verified. Clients whose case fits can send you a request while you are taking new cases.",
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
  const [signedIn, setSignedIn] = useState(() => advocate.active());
  const [failure, setFailure] = useState();
  useEffect(() => {
    if (!signedIn) return;
    advocate.api("/me").then(setMe, (error) => {
      if (error.status === 401) {
        advocate.end();
        setSignedIn(false);
      } else setFailure(error);
    });
  }, [signedIn]);
  const leave = () => {
    advocate.end();
    setMe(undefined);
    setSignedIn(false);
  };
  if (!signedIn)
    return <SignIn role="advocate" onSignedIn={() => setSignedIn(true)} />;
  if (failure) return <ErrorText error={failure} />;
  if (!me) return <p role="status">Loading…</p>;
  return <Account me={me} setMe={setMe} leave={leave} options={options} />;
}

function Account({ me, setMe, leave, options }) {
  const { profile } = me;
  const [tab, setTab] = useState(profile ? "requests" : "profile");
  return (
    <>
      <Tabs
        tabs={{
          ...(profile && { requests: "Requests" }),
          profile: "Profile",
          settings: "Settings",
        }}
        tab={tab}
        setTab={setTab}
      />
      {profile && (
        <section className="card" id="status" data-status={profile.status}>
          <p>{STATUS[profile.status]}</p>
          {profile.note && <blockquote>{profile.note}</blockquote>}
        </section>
      )}
      {tab === "requests" && <AdvocateRequests />}
      {/* Kept while hidden, so that switching tabs does not lose what was typed. */}
      <div hidden={tab !== "profile"}>
        <h1>Your profile</h1>
        <ProfileForm profile={profile} setMe={setMe} options={options} />
      </div>
      {tab === "settings" && <Settings me={me} setMe={setMe} leave={leave} />}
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
      await advocate.api("/me/profile", {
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
        Clients see your name, enrolment, qualifications and areas of practice,
        and whichever of your cities is nearest to them. Only a client who
        chooses you sees your phone, email and address. Changing your name,
        address, enrolment, bar association or qualifications needs a new check,
        and your profile is hidden until then.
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
