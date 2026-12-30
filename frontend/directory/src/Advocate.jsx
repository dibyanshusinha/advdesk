/**
 * How clients see an advocate: a card in the results, and a full profile. Show facts
 * the advocate declared and we checked. Clients do not see who it is before they pay. The Bar Council's rules leave no room for
 * ratings, reviews, fees or praise.
 */
import { Icon, PIN, PracticeIcon, TICK } from "./practices.jsx";

export function AdvocateCard({ advocate: a, practice, open, actions }) {
  // The kind of case searched for comes first.
  const areas = [practice, ...a.practices.filter((name) => name !== practice)];
  return (
    <article className="card advocate">
      <Avatar name={a.name} />
      <div className="about">
        <h2>{title(a)}</h2>
        <p>{experience(a)}</p>
        <p className="note">{a.qualifications}</p>
        <Place advocate={a} />
        <ul className="areas">
          {areas.map((name) => (
            <li key={name} className={name === practice ? "match" : undefined}>
              {name}
            </li>
          ))}
        </ul>
      </div>
      <div className="act">
        <Checks />
        <RequestButton advocate={a} actions={actions} />
        <button onClick={open}>View profile</button>
      </div>
    </article>
  );
}

export function AdvocateProfile({ advocate: a, actions, back }) {
  return (
    <>
      <button className="back" onClick={back}>
        ← Back to advocates
      </button>
      <article className="profile">
        <div className="card advocate">
          <Avatar name={a.name} />
          <div className="about">
            <h1>{title(a)}</h1>
            <p>{experience(a)}</p>
            <p className="note">{a.qualifications}</p>
            <Place advocate={a} />
          </div>
          <div className="act">
            <Checks />
            <RequestButton advocate={a} actions={actions} />
          </div>
        </div>
        <div className="columns">
          <div>
            <section className="card">
              <h2>Areas of practice</h2>
              <ul className="practice-list">
                {a.practices.map((name) => (
                  <li key={name}>
                    <PracticeIcon practice={name} />
                    {name}
                  </li>
                ))}
              </ul>
            </section>
            <section className="card">
              <h2>Enrolment</h2>
              <dl>
                {a.name && (
                  <>
                    {" "}
                    <dt>Bar Council</dt>
                    <dd>State Bar Council of {a.council}</dd>
                    <dt>Number</dt>
                    <dd>{a.enrolmentNumber}</dd>
                    <dt>Enrolled on</dt>
                    <dd>{day(a.enrolmentDate)}</dd>
                    <dt>Bar association</dt>
                    <dd>{a.barAssociation}</dd>
                  </>
                )}{" "}
                <dt>Checked by AdvDesk</dt>
                <dd>{day(a.checkedOn)}</dd>
              </dl>
              {!a.name && (
                <p className="note">
                  AdvDesk checked this advocate&apos;s enrolment. You see their
                  name, enrolment and contact details once you accept a price
                  and pay.
                </p>
              )}
            </section>
          </div>
          <div>
            <section className="card">
              <h2>How it works</h2>
              <ol className="tips">
                <li>Send a request with an anonymous summary of your case.</li>
                <li>
                  Within 24 hours the advocate sends a private proposal, with
                  their fee and time, or declines.
                </li>
                <li>
                  Choose one proposal. Once you have paid, you see who the
                  advocate is and each other&apos;s contact details.
                </li>
              </ol>
            </section>
          </div>
        </div>
      </article>
    </>
  );
}

const experience = ({ years }) =>
  years < 1
    ? "Advocate, enrolled this past year"
    : `Advocate, enrolled ${years} ${years === 1 ? "year" : "years"} ago`;

/** Clients learn an advocate's name only once they are connected. */
export const title = ({ name, id }) => name || `Advocate ${id}`;

const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21a8 8 0 0 1 16 0";
function Avatar({ name }) {
  if (!name)
    return (
      <div className="avatar" aria-hidden="true">
        <Icon path={PERSON} />
      </div>
    );
  const words = name
    .replace(/^(adv|advocate|mr|mrs|ms|dr)\.? /i, "")
    .split(" ");
  const initials = [words[0], words.length > 1 ? words.at(-1) : ""]
    .map((word) => [...word][0] || "")
    .join("");
  return (
    <div className="avatar" aria-hidden="true">
      {initials.toUpperCase()}
    </div>
  );
}

/** Who a request went to, in short. */
export const AdvocateFacts = ({ advocate: a }) => (
  <div className="facts">
    <Avatar name={a.name} />
    <div>
      <h2>{title(a)}</h2>
      <p>{experience(a)}</p>
      <p className="note">
        {a.qualifications}.{" "}
        {a.name
          ? `Enrolment ${a.enrolmentNumber}, State Bar Council of ${a.council}.`
          : "Enrolment checked by AdvDesk."}
      </p>
    </div>
  </div>
);

const REQUESTED = {
  accepted: "Sent a proposal",
  chosen: "You chose them",
  connected: "Connected",
  declined: "Cannot take it",
  expired: "Did not answer",
};
function RequestButton({ advocate, actions }) {
  // Only the administrator's search has contact details.
  if (actions.contact) return <ContactLinks contact={advocate.contact} />;
  const { requestOf, ask, busy } = actions;
  const status = requestOf(advocate);
  return (
    <button
      className="primary"
      disabled={busy || !!status}
      onClick={() => ask(advocate)}
    >
      {status ? REQUESTED[status] || "Requested" : "Send request"}
    </button>
  );
}

function Place({ advocate: { near } }) {
  return (
    <p className="line">
      <Icon path={PIN} />
      <span>
        <strong>{near.city}</strong>
        {near.km > 0 && `, ${near.km} km away`}
      </span>
    </p>
  );
}

function Checks() {
  return (
    <div className="checks">
      <p className="line good">
        <Icon path={TICK} />
        Enrolment checked
      </p>
      <p className="line good">
        <Icon path={TICK} />
        Taking new cases
      </p>
    </div>
  );
}

export const ContactLinks = ({ contact: { phone, email, address } }) => (
  <div className="contact">
    <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>
    <a href={`mailto:${email}`}>{email}</a>
    <p className="note">{address}</p>
  </div>
);

const day = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
