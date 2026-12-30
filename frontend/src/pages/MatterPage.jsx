/** Review, correct and share the matter brief written from the conversation. */
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { MatterDocument } from "../components/MatterDocument.jsx";
import { advocateLink, shortMatter } from "../shared/advocate-link.js";
import { LANGUAGES } from "../features/voice/languages.js";
import { photoUrl } from "../shared/api.js";

const DIRECTORY = import.meta.env.DIRECTORY_PAGE;
const COVER =
  "CONFIDENTIAL: prepared to get legal advice from an advocate.\nWritten by AI (AdvDesk) from the client's own account. Not independently verified.";

const HINDI_COVER =
  "गोपनीय: वकील से कानूनी सलाह लेने के लिए तैयार किया गया।\nAI (AdvDesk) ने क्लाइंट की बताई बातों से लिखा है। अलग से जाँच नहीं हुई है।";
const NAMES = { english: "English", hindi: "Hindi" };

/** What the person should know about the two versions right now. */
function statusOf({ matter, matterBusy, matterError }) {
  if (matterBusy === "english" && !matter?.corrected)
    return "Writing the matter from your whole conversation. This can take a minute.";
  if (matterBusy)
    return `Making the ${NAMES[matterBusy]} version say the same. This can take a minute.`;
  if (matterError) return matterError;
  if (matter?.stale)
    return "You have said more since this was written. Write it again to include it.";
  if (matter?.corrected && matter.hindi)
    return `Your corrections are only in the ${NAMES[matter.corrected]} version. Update the other one before you send it.`;
  if (matter?.missing?.length)
    return `Compare the two versions. These figures may differ: ${matter.missing.join(", ")}.`;
  return "Check every line. Use Edit to correct anything wrong and fill in your name and phone.";
}

export function MatterPage() {
  const { state: s, actions: a } = useWorkspace();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const [chosen, setChosen] = useState(null);
  const { matter } = s;
  // Until the Hindi version is ready, the English one is shown.
  const language = matter?.hindi ? chosen || s.preferences.language : "english";
  const shown = language === "hindi" ? matter.hindi : matter?.text;
  const lang = language === "hindi" ? "hi" : undefined;
  const short = matter ? shortMatter(matter.text) : "";
  const shortHindi = matter?.hindi ? shortMatter(matter.hindi, "hindi") : "";
  const outOfStep = matter && (!matter.hindi || matter.corrected);
  // Without a summary there is no short version to send.
  const sendFull = full || !short;
  // Both versions go to the advocate, English first.
  const bodies = [
    { text: sendFull ? matter?.text : short },
    { text: sendFull ? matter?.hindi : shortHindi, lang: "hi" },
  ].filter(({ text }) => text);
  const allPhotos = s.turns.flatMap((turn) => turn.attachments || []);
  const photos = sendFull ? allPhotos : [];
  const date = (locale) =>
    new Date(matter.created).toLocaleDateString(locale, { dateStyle: "long" });
  const cover = (hindi) =>
    hindi
      ? `${HINDI_COVER}\nतारीख: ${date("hi-IN")}`
      : `${COVER}\nPrepared on ${date("en-IN")}.`;
  const text = bodies
    .map((body) => `${cover(body.lang)}\n\n${body.text}`)
    .join("\n\n----------\n\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied. Paste it into a message to your advocate.");
    } catch {
      setNote("Could not copy. Select the text and copy it instead.");
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: "Matter brief", text });
    } catch (error) {
      if (error.name !== "AbortError")
        setNote("Could not open sharing. Use Copy or Save as PDF.");
    }
  };
  return (
    <section
      className="matter"
      id="matter"
      aria-labelledby="matter-title"
      hidden={s.page !== "matter"}
    >
      <div className="matter-screen">
        <h1 id="matter-title">Matter for your advocate</h1>
        <p className="note" id="matter-status" role="status">
          {statusOf(s)}
        </p>
        {matter && (
          <div className="matter-columns">
            <div className="matter-paper">
              <div className="matter-paper-head">
                <h2>{editing ? "Edit the matter" : "The matter"}</h2>
                {matter.hindi && (
                  <div className="languages" role="group" aria-label="Version">
                    {LANGUAGES.map(({ id, label }) => (
                      <button
                        key={id}
                        type="button"
                        lang={id === "hindi" ? "hi" : undefined}
                        aria-pressed={language === id}
                        disabled={editing}
                        onClick={() => setChosen(id)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
                <button
                  className="btn"
                  id="matter-edit"
                  type="button"
                  aria-pressed={editing}
                  disabled={Boolean(s.matterBusy)}
                  onClick={() => {
                    // Corrections go into the other version straight away.
                    if (editing && matter.corrected) a.matchMatter();
                    setEditing(!editing);
                  }}
                >
                  {editing ? "Done" : "Edit"}
                </button>
              </div>
              {editing ? (
                <textarea
                  id="matter-text"
                  aria-label="Matter brief"
                  lang={lang}
                  value={shown}
                  disabled={Boolean(s.matterBusy)}
                  onChange={(event) =>
                    a.editMatter(language, event.target.value)
                  }
                />
              ) : (
                <MatterDocument text={shown} lang={lang} />
              )}
            </div>
            <div className="matter-side">
              {DIRECTORY && !s.matterBusy && (
                <div className="matter-next">
                  <h2>Need an advocate?</h2>
                  <p className="note">
                    See the advocates near you who take this kind of case, and
                    ask up to 3 for a private proposal. They see only an
                    anonymous summary, which you check first. Your matter is not
                    sent.
                  </p>
                  <a
                    className="btn primary"
                    id="matter-advocates"
                    href={advocateLink(DIRECTORY, matter.text)}
                  >
                    Choose an advocate
                  </a>
                </div>
              )}
              <div>
                <h2>Send it to your advocate</h2>
                {matter.hindi && (
                  <p className="note">
                    It goes in English and in Hindi, together.
                  </p>
                )}
                {short && (
                  <fieldset className="matter-version">
                    <legend>What to send</legend>
                    <label>
                      <input
                        type="radio"
                        name="matter-version"
                        checked={!full}
                        onChange={() => setFull(false)}
                      />
                      Short version first
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="matter-version"
                        checked={full}
                        onChange={() => setFull(true)}
                      />
                      Full matter
                    </label>
                  </fieldset>
                )}
                {!sendFull && (
                  <details id="matter-short">
                    <summary>See what is sent</summary>
                    {language === "hindi" && shortHindi ? (
                      <MatterDocument text={shortHindi} lang="hi" />
                    ) : (
                      <MatterDocument text={short} />
                    )}
                  </details>
                )}
                <p className="note">
                  {sendFull
                    ? "Send this once you have spoken to the advocate, trust them, and they have confirmed that they do not act for the other side."
                    : "No names, photos or facts that could hurt you. Check it before you send it. Tell your advocate the rest before they file or argue anything, or they cannot protect you."}
                </p>
                {typeof navigator.share === "function" && (
                  <button
                    className="btn"
                    id="matter-share"
                    type="button"
                    disabled={Boolean(s.matterBusy)}
                    onClick={share}
                  >
                    Share
                  </button>
                )}
                <button
                  className="btn"
                  id="matter-pdf"
                  type="button"
                  disabled={Boolean(s.matterBusy)}
                  onClick={() => window.print()}
                >
                  Save as PDF
                </button>
                <button
                  className="btn"
                  id="matter-copy"
                  type="button"
                  disabled={Boolean(s.matterBusy)}
                  onClick={copy}
                >
                  Copy
                </button>
                {photos.length > 0 && (
                  <p className="note">
                    Save as PDF includes your {photos.length} shared{" "}
                    {photos.length === 1 ? "photo" : "photos"}. Copy and Share
                    send the text only.
                  </p>
                )}
                <p className="note" role="status" hidden={!note}>
                  {note}
                </p>
              </div>
              {sendFull && (
                <div className="matter-warning">
                  Send this only to your advocate. It includes facts that could
                  be used against you, so don't post it in a group or give it to
                  the police or the other side.
                </div>
              )}
            </div>
          </div>
        )}
        <div className="actions">
          {outOfStep && !editing && (
            <button
              className="btn"
              id="matter-match"
              type="button"
              disabled={Boolean(s.matterBusy)}
              onClick={a.matchMatter}
            >
              {matter.hindi
                ? `Update the ${matter.corrected === "hindi" ? "English" : "Hindi"} version`
                : "Write the Hindi version"}
            </button>
          )}
          <button
            className="btn subtle"
            id="matter-rewrite"
            type="button"
            disabled={Boolean(s.matterBusy)}
            onClick={a.writeMatter}
          >
            {matter ? "Write it again (replaces your edits)" : "Try again"}
          </button>
          <button
            className="btn subtle"
            id="matter-back"
            type="button"
            onClick={a.resume}
          >
            Back to the conversation
          </button>
        </div>
      </div>
      {matter && s.page === "matter" && (
        <article className="matter-print" aria-hidden="true">
          {bodies.map((body) => (
            <div key={body.lang || "en"} className="matter-version-print">
              <p className="matter-cover" lang={body.lang}>
                {cover(body.lang)}
              </p>
              <MatterDocument {...body} />
            </div>
          ))}
          {photos.map((id, i) => (
            <figure key={id}>
              <img src={photoUrl(s.sessionId, id)} alt="" />
              <figcaption>Photo {i + 1} shared by the client</figcaption>
            </figure>
          ))}
        </article>
      )}
    </section>
  );
}
