/** Review, correct and share the matter brief written from the conversation. */
import { textIn } from "../shared/hindi.js";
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

/** What the person should know about the two versions right now. */
function statusOf({ matter, matterBusy, matterError }, t) {
  if (matterBusy === "english" && !matter?.corrected)
    return t(
      "Writing the matter from your whole conversation. This can take a minute.",
    );
  if (matterBusy === "english")
    return t(
      "Making the English version say the same. This can take a minute.",
    );
  if (matterBusy)
    return t("Making the Hindi version say the same. This can take a minute.");
  // An error must not hide that the two versions disagree.
  const differ =
    matter?.corrected &&
    matter.hindi &&
    (matter.corrected === "hindi"
      ? t(
          "Your corrections are only in the Hindi version, so only that one is sent. Update the English one to send both.",
        )
      : t(
          "Your corrections are only in the English version, so only that one is sent. Update the Hindi one to send both.",
        ));
  if (matterError) return [t(matterError), differ].filter(Boolean).join(" ");
  if (matter?.stale)
    return t(
      "You have said more since this was written. Write it again to include it.",
    );
  if (differ) return differ;
  if (matter?.missing?.length)
    return t("Compare the two versions. These figures may differ: {figures}.", {
      figures: matter.missing.join(", "),
    });
  return t(
    "Check every line. Use Edit to correct anything wrong and fill in your name and phone.",
  );
}

export function MatterPage() {
  const { state: s, actions: a } = useWorkspace();
  const t = textIn(s.preferences.language);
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
  // Both versions go to the advocate, English first, but never one that a correction
  // has not reached yet.
  const only = matter?.hindi && matter.corrected;
  const bodies = [
    { id: "english", text: sendFull ? matter?.text : short },
    {
      id: "hindi",
      text: sendFull ? matter?.hindi : shortHindi,
      lang: "hi",
    },
  ].filter(({ id, text }) => text && (!only || only === id));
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
        <h1 id="matter-title">{t("Matter for your advocate")}</h1>
        <p className="note" id="matter-status" role="status">
          {statusOf(s, t)}
        </p>
        {matter && (
          <div className="matter-columns">
            <div className="matter-paper">
              <div className="matter-paper-head">
                <h2>{editing ? t("Edit the matter") : t("The matter")}</h2>
                {matter.hindi && (
                  <div
                    className="languages"
                    role="group"
                    aria-label={t("Version")}
                  >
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
                  {editing ? t("Done") : t("Edit")}
                </button>
              </div>
              {editing ? (
                <textarea
                  id="matter-text"
                  aria-label={t("Matter brief")}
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
                  <h2>{t("Need an advocate?")}</h2>
                  <p className="note">
                    {t(
                      "See the advocates near you who take this kind of case, and ask up to 3 for a private proposal. They see only an anonymous summary, which you check first. Your matter is not sent.",
                    )}
                  </p>
                  {only === "hindi" ? (
                    <p className="note">
                      {t(
                        "Update the English version first. Advocates are found from it.",
                      )}
                    </p>
                  ) : (
                    <a
                      className="btn primary"
                      id="matter-advocates"
                      href={advocateLink(DIRECTORY, matter.text)}
                    >
                      {t("Choose an advocate")}
                    </a>
                  )}
                </div>
              )}
              <div>
                <h2>{t("Send it to your advocate")}</h2>
                {bodies.length > 1 && (
                  <p className="note">
                    {t("It goes in English and in Hindi, together.")}
                  </p>
                )}
                {short && (
                  <fieldset className="matter-version">
                    <legend>{t("What to send")}</legend>
                    <label>
                      <input
                        type="radio"
                        name="matter-version"
                        checked={!full}
                        onChange={() => setFull(false)}
                      />
                      {t("Short version first")}
                    </label>
                    <label>
                      <input
                        type="radio"
                        name="matter-version"
                        checked={full}
                        onChange={() => setFull(true)}
                      />
                      {t("Full matter")}
                    </label>
                  </fieldset>
                )}
                {!sendFull && (
                  <details id="matter-short">
                    <summary>{t("See what is sent")}</summary>
                    {language === "hindi" && shortHindi ? (
                      <MatterDocument text={shortHindi} lang="hi" />
                    ) : (
                      <MatterDocument text={short} />
                    )}
                  </details>
                )}
                <p className="note">
                  {sendFull
                    ? t(
                        "Send this once you have spoken to the advocate, trust them, and they have confirmed that they do not act for the other side.",
                      )
                    : t(
                        "No names, photos or facts that could hurt you. Check it before you send it. Tell your advocate the rest before they file or argue anything, or they cannot protect you.",
                      )}
                </p>
                {typeof navigator.share === "function" && (
                  <button
                    className="btn"
                    id="matter-share"
                    type="button"
                    disabled={Boolean(s.matterBusy)}
                    onClick={share}
                  >
                    {t("Share")}
                  </button>
                )}
                <button
                  className="btn"
                  id="matter-pdf"
                  type="button"
                  disabled={Boolean(s.matterBusy)}
                  onClick={() => window.print()}
                >
                  {t("Save as PDF")}
                </button>
                <button
                  className="btn"
                  id="matter-copy"
                  type="button"
                  disabled={Boolean(s.matterBusy)}
                  onClick={copy}
                >
                  {t("Copy")}
                </button>
                {photos.length > 0 && (
                  <p className="note">
                    {t(
                      "Save as PDF includes your shared photos ({count}). Copy and Share send the text only.",
                      { count: photos.length },
                    )}
                  </p>
                )}
                <p className="note" role="status" hidden={!note}>
                  {t(note)}
                </p>
              </div>
              {sendFull && (
                <div className="matter-warning">
                  {t(
                    "Send this only to your advocate. It includes facts that could be used against you, so don't post it in a group or give it to the police or the other side.",
                  )}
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
                ? matter.corrected === "hindi"
                  ? t("Update the English version")
                  : t("Update the Hindi version")
                : t("Write the Hindi version")}
            </button>
          )}
          <button
            className="btn subtle"
            id="matter-rewrite"
            type="button"
            disabled={Boolean(s.matterBusy)}
            onClick={a.writeMatter}
          >
            {matter
              ? t("Write it again (replaces your edits)")
              : t("Try again")}
          </button>
          <button
            className="btn subtle"
            id="matter-back"
            type="button"
            onClick={a.resume}
          >
            {t("Back to the conversation")}
          </button>
        </div>
      </div>
      {matter && s.page === "matter" && (
        <article className="matter-print" aria-hidden="true">
          {bodies.map((body) => (
            <div key={body.id} className="matter-version-print">
              <p className="matter-cover" lang={body.lang}>
                {cover(body.lang)}
              </p>
              <MatterDocument text={body.text} lang={body.lang} />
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
