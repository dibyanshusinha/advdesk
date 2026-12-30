/** Review, correct and share the matter brief written from the conversation. */
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { MatterDocument } from "../components/MatterDocument.jsx";
import { advocateLink, shortMatter } from "../shared/advocate-link.js";
import { photoUrl } from "../shared/api.js";

const DIRECTORY = import.meta.env.DIRECTORY_PAGE;
const COVER =
  "CONFIDENTIAL: prepared to get legal advice from an advocate.\nWritten by AI (AdvDesk) from the client's own account. Not independently verified.";

export function MatterPage() {
  const { state: s, actions: a } = useWorkspace();
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState(false);
  const [full, setFull] = useState(false);
  const { matter } = s;
  const short = matter ? shortMatter(matter.text) : "";
  // Without a summary there is no short version to send.
  const sendFull = full || !short;
  const body = sendFull ? matter?.text : short;
  const allPhotos = s.turns.flatMap((turn) => turn.attachments || []);
  const photos = sendFull ? allPhotos : [];
  const cover = matter
    ? `${COVER}\nPrepared on ${new Date(matter.created).toLocaleDateString("en-IN", { dateStyle: "long" })}.`
    : "";
  const text = matter ? `${cover}\n\n${body}` : "";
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
          {s.matterBusy
            ? "Writing the matter from your whole conversation. This can take a minute."
            : s.matterError ||
              (matter?.stale
                ? "You have said more since this was written. Write it again to include it."
                : "Check every line. Use Edit to correct anything wrong and fill in your name and phone.")}
        </p>
        {matter && (
          <div className="matter-columns">
            <div className="matter-paper">
              <div className="matter-paper-head">
                <h2>{editing ? "Edit the matter" : "The matter"}</h2>
                <button
                  className="btn"
                  id="matter-edit"
                  type="button"
                  aria-pressed={editing}
                  disabled={s.matterBusy}
                  onClick={() => setEditing(!editing)}
                >
                  {editing ? "Done" : "Edit"}
                </button>
              </div>
              {editing ? (
                <textarea
                  id="matter-text"
                  aria-label="Matter brief"
                  value={matter.text}
                  disabled={s.matterBusy}
                  onChange={(event) => a.editMatter(event.target.value)}
                />
              ) : (
                <MatterDocument text={matter.text} />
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
                    <MatterDocument text={short} />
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
                    disabled={s.matterBusy}
                    onClick={share}
                  >
                    Share
                  </button>
                )}
                <button
                  className="btn"
                  id="matter-pdf"
                  type="button"
                  disabled={s.matterBusy}
                  onClick={() => window.print()}
                >
                  Save as PDF
                </button>
                <button
                  className="btn"
                  id="matter-copy"
                  type="button"
                  disabled={s.matterBusy}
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
          <button
            className="btn subtle"
            id="matter-rewrite"
            type="button"
            disabled={s.matterBusy}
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
          <p className="matter-cover">{cover}</p>
          <MatterDocument text={body} />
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
