/** Review, correct and share the matter brief written from the conversation. */
import { useState } from "react";
import { useWorkspace } from "../app/workspace-context.jsx";
import { advocateLink } from "../shared/advocate-link.js";
import { photoUrl } from "../shared/api.js";

const DIRECTORY = import.meta.env.DIRECTORY_PAGE;
const COVER =
  "CONFIDENTIAL: prepared to get legal advice from an advocate.\nWritten by AI (AdvDesk) from the client's own account. Not independently verified.";

export function MatterPage() {
  const { state: s, actions: a } = useWorkspace();
  const [note, setNote] = useState("");
  const { matter } = s;
  const photos = s.turns.flatMap((turn) => turn.attachments || []);
  const text = matter
    ? `${COVER}\nPrepared on ${new Date(matter.created).toLocaleDateString("en-IN", { dateStyle: "long" })}.\n\n${matter.text}`
    : "";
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
                : "Check every line, correct anything wrong and fill in your name and phone.")}
        </p>
        {matter && (
          <>
            <textarea
              id="matter-text"
              aria-label="Matter brief"
              value={matter.text}
              disabled={s.matterBusy}
              onChange={(event) => a.editMatter(event.target.value)}
            />
            {photos.length > 0 && (
              <p className="note">
                Save as PDF includes your {photos.length} shared{" "}
                {photos.length === 1 ? "photo" : "photos"}. Copy and Share send
                the text only.
              </p>
            )}
            <p className="note matter-warning">
              Send this only to your advocate. It includes facts that could be
              used against you, so don't post it in a group or give it to the
              police or the other side.
            </p>
            <div className="actions">
              {typeof navigator.share === "function" && (
                <button
                  className="btn primary"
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
            </div>
            <p className="note" role="status">
              {note}
            </p>
            {DIRECTORY && !s.matterBusy && (
              <div className="matter-next">
                <h2>Need an advocate?</h2>
                <p className="note">
                  See the advocates near you who take this kind of case, and
                  send them a request. Your matter is not sent; you share it
                  with the one you choose.
                </p>
                <a
                  className="btn primary"
                  id="matter-advocates"
                  href={advocateLink(DIRECTORY, matter.text)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Choose an advocate
                </a>
              </div>
            )}
          </>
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
          <div className="matter-print-text">{text}</div>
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
