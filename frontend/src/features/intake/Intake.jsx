import { useState, useEffect } from "react";
import { ArrowLeft, ArrowRight, Check, ShieldCheck } from "lucide-react";
import { Badge } from "../../shared/ui.jsx";
import {
  categories,
  categoryName,
  categoryValues,
  human,
} from "../../shared/format.js";

export function Intake({ api, onCreated, onCancel, role }) {
  const [draftReady, setDraftReady] = useState(false),
    [saveStatus, setSaveStatus] = useState("Loading saved draft…");
  const params = new URLSearchParams(location.search);
  const [step, setStep] = useState(0),
    [draft, setDraft] = useState({
      submissionKey: crypto.randomUUID(),
      title: "",
      narrative: "",
      objective: "",
      categories: params.has("category") ? [params.get("category")] : [],
      location: "",
      language: "English",
      mode: "remote",
      service: "Advice and review",
      urgency: "",
      parties: "",
      events: "",
      existingCase:
        params.get("existing") === "case"
          ? "Existing proceeding — details to follow"
          : "",
      existingAdvocate:
        params.get("existing") === "advocate"
          ? "Existing advocate — details to follow"
          : "",
      extensions: {},
      consent: false,
    }),
    [questions, setQuestions] = useState([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    let current = true;
    api("/intake-draft")
      .then((r) => {
        if (!current) return;
        if (r.draft?.data) {
          setDraft((d) => ({ ...d, ...r.draft.data }));
          setSaveStatus("Saved draft restored");
        } else setSaveStatus("Your draft is private to this account");
      })
      .catch(() => {
        if (current)
          setSaveStatus(
            "Could not restore a draft. You can continue manually.",
          );
      })
      .finally(() => {
        if (current) setDraftReady(true);
      });
    return () => {
      current = false;
    };
  }, []);
  useEffect(() => {
    if (!draftReady || busy) return;
    const timer = window.setTimeout(() => {
      setSaveStatus("Saving draft…");
      api("/intake-draft", "PUT", draft)
        .then(() => setSaveStatus("Draft saved · return anytime"))
        .catch(() =>
          setSaveStatus(
            "Draft not saved. Check your connection; retrying after your next edit.",
          ),
        );
    }, 900);
    return () => window.clearTimeout(timer);
  }, [draft, draftReady, busy]);
  const change = (key, value) => setDraft((d) => ({ ...d, [key]: value }));
  useEffect(() => {
    api(
      "/intake/questions?categories=" +
        encodeURIComponent(draft.categories.join(",")),
    )
      .then((r) => setQuestions(r.questions || []))
      .catch(() => setQuestions([]));
  }, [draft.categories]);
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await api(
        role === "advocate" ? "/advocate/matters" : "/matters",
        "POST",
        {
          ...draft,
          parties: draft.parties
            .split("\n")
            .filter(Boolean)
            .map((name) => ({ name, relationship: "To be confirmed" })),
          events: draft.events
            ? draft.events
                .split("\n")
                .filter(Boolean)
                .map((title) => ({ title }))
            : [],
        },
      );
      await api("/intake-draft", "DELETE", {}).catch(() => {});
      onCreated(r.matter.id, r.claimPath);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="intake">
      <button className="back-link" onClick={onCancel}>
        <ArrowLeft size={15} />
        Back to workspace
      </button>
      <div className="page-heading">
        <div>
          <div className="eyebrow">A NEW MATTER · YOUR OWN WORDS</div>
          <h1>Let’s start with your story.</h1>
          <p>You don’t need to know the law, the category, or every answer.</p>
        </div>
      </div>
      <p className="small-text muted" role="status">
        {saveStatus}
      </p>
      <div className="intake-layout">
        <aside className="intake-steps">
          {["The story", "A little context", "Review & save"].map((s, i) => (
            <button
              className={i === step ? "current" : ""}
              key={s}
              onClick={() => {
                if (i < step) setStep(i);
              }}
            >
              <span>{step > i ? <Check size={14} /> : i + 1}</span>
              <div>
                <strong>{s}</strong>
                <small>
                  {
                    [
                      "What happened and what you need",
                      "Details that help the right review",
                      "Your matter, ready for the next step",
                    ][i]
                  }
                </small>
              </div>
            </button>
          ))}
          <div className="intake-note">
            <ShieldCheck size={20} />
            <p>
              Only your authorized matter team will receive this information. An
              advocate first receives a limited brief.
            </p>
            <p>
              Save the information you have. You can return to correct or add
              details later.
            </p>
          </div>
        </aside>
        <form
          className="panel intake-form"
          onSubmit={(e) => {
            e.preventDefault();
            step < 2 ? setStep(step + 1) : save();
          }}
        >
          {error && <div className="alert error">{error}</div>}
          {step === 0 && (
            <>
              <div className="eyebrow">01 / THE STORY</div>
              <h2>Tell us what happened.</h2>
              <p>Or describe the matter you’re already working on.</p>
              <label>
                A short title for your matter
                <input
                  autoFocus
                  required
                  placeholder="For example, help with an unpaid invoice"
                  value={draft.title}
                  onChange={(e) => change("title", e.target.value)}
                />
              </label>
              <label>
                What happened?
                <textarea
                  required
                  rows={6}
                  placeholder="Start anywhere. Include what happened, who was involved, and what you have tried so far."
                  value={draft.narrative}
                  onChange={(e) => change("narrative", e.target.value)}
                />
              </label>
              <label>
                What would you like to achieve?
                <textarea
                  required
                  rows={3}
                  placeholder="An explanation, a document review, a resolution, help with an existing case…"
                  value={draft.objective}
                  onChange={(e) => change("objective", e.target.value)}
                />
              </label>
              <fieldset>
                <legend>
                  Does any of this sound relevant?{" "}
                  <span className="muted">Optional · choose more than one</span>
                </legend>
                <div className="category-chips">
                  {categories.map((c, i) => (
                    <button
                      key={c}
                      type="button"
                      className={
                        draft.categories.includes(categoryValues[i])
                          ? "selected"
                          : ""
                      }
                      onClick={() =>
                        change(
                          "categories",
                          draft.categories.includes(categoryValues[i])
                            ? draft.categories.filter(
                                (v) => v !== categoryValues[i],
                              )
                            : [...draft.categories, categoryValues[i]],
                        )
                      }
                    >
                      {draft.categories.includes(categoryValues[i]) && (
                        <Check size={12} />
                      )}{" "}
                      {c}
                    </button>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          {step === 1 && (
            <>
              <div className="eyebrow">02 / A LITTLE CONTEXT</div>
              <h2>Help us see the whole picture.</h2>
              <p>
                Leave anything you don’t know blank. The category never blocks
                your matter.
              </p>
              <div className="form-grid">
                <label>
                  Relevant location / jurisdiction
                  <input
                    placeholder="City, state, country — if known"
                    value={draft.location}
                    onChange={(e) => change("location", e.target.value)}
                  />
                </label>
                <label>
                  Preferred language
                  <input
                    value={draft.language}
                    onChange={(e) => change("language", e.target.value)}
                  />
                </label>
                <label>
                  Service mode
                  <select
                    value={draft.mode}
                    onChange={(e) => change("mode", e.target.value)}
                  >
                    <option value="remote">Remote</option>
                    <option value="in-person">In person</option>
                    <option value="either">Either / unsure</option>
                  </select>
                </label>
                <label>
                  Help needed
                  <select
                    value={draft.service}
                    onChange={(e) => change("service", e.target.value)}
                  >
                    <option value="Advice and review">Advice & review</option>
                    <option value="Representation">Representation</option>
                    <option value="Document drafting">Document drafting</option>
                    <option value="General assistance">I’m not sure yet</option>
                  </select>
                </label>
              </div>
              <label>
                People and organizations involved
                <textarea
                  rows={2}
                  placeholder="One per line, including their relationship to the matter"
                  value={draft.parties}
                  onChange={(e) => change("parties", e.target.value)}
                />
              </label>
              <label>
                Important events and dates
                <textarea
                  rows={2}
                  placeholder="Include upcoming dates, if any. These will need professional confirmation."
                  value={draft.events}
                  onChange={(e) => change("events", e.target.value)}
                />
              </label>
              <label>
                Existing case / proceeding details
                <input
                  placeholder="Court, forum, reference, current stage — if applicable"
                  value={draft.existingCase}
                  onChange={(e) => change("existingCase", e.target.value)}
                />
              </label>
              <label>
                Is an advocate already involved?
                <input
                  placeholder="Name and involvement, or leave blank"
                  value={draft.existingAdvocate}
                  onChange={(e) => change("existingAdvocate", e.target.value)}
                />
              </label>
              <label>
                Any immediate concerns?
                <textarea
                  rows={2}
                  placeholder="Safety concerns, notices, upcoming deadlines, or anything that needs human attention"
                  value={draft.urgency}
                  onChange={(e) => change("urgency", e.target.value)}
                />
              </label>
              {questions.length > 0 && (
                <div className="adaptive-questions">
                  <h3>A few relevant details</h3>
                  <p>
                    Optional follow-ups based on the categories you selected.
                  </p>
                  {questions
                    .filter((q) => {
                      const text = String(
                        q.text || q.label || q.question || q,
                      ).toLowerCase();
                      return !(
                        (text.includes("what outcome") && draft.objective) ||
                        (text.includes("who is involved") && draft.parties) ||
                        (text.includes("where did") && draft.location) ||
                        (text.includes("notices or upcoming") && draft.events)
                      );
                    })
                    .map((q, i) => {
                      const key =
                        q.text || q.label || q.question || q.key || String(i);
                      return (
                        <label key={key}>
                          {q.label || q.question || q.text || String(q)}
                          <input
                            placeholder="Skip or say ‘I don’t know’"
                            value={draft.extensions[key] || ""}
                            onChange={(e) =>
                              change("extensions", {
                                ...draft.extensions,
                                [key]: e.target.value,
                              })
                            }
                          />
                        </label>
                      );
                    })}
                </div>
              )}
            </>
          )}
          {step === 2 && (
            <>
              <div className="eyebrow">03 / REVIEW & SAVE</div>
              <h2>A place to move forward.</h2>
              <div className="review-block">
                <h3>{draft.title}</h3>
                <p className="prose">{draft.narrative}</p>
                <h4>Your objective</h4>
                <p>{draft.objective}</p>
                <div className="button-row">
                  {draft.categories.map((c) => (
                    <Badge key={c} tone="neutral">
                      {categoryName(c)}
                    </Badge>
                  ))}
                </div>
                <p className="muted">
                  {draft.location || "Location to be clarified"} ·{" "}
                  {draft.language} · {human(draft.mode)}
                </p>
              </div>
              <div className="soft-box">
                <ShieldCheck size={19} />
                <p>
                  Saving records your matter. An advocate must separately accept
                  the invitation and agree a professional scope. Documents can
                  be added after saving.
                </p>
              </div>
              <label className="checkbox">
                <input
                  type="checkbox"
                  required
                  checked={draft.consent}
                  onChange={(e) => change("consent", e.target.checked)}
                />
                <span>
                  I authorize AdvDesk to organize this information in my private
                  matter and share a limited brief with the advocate I select.{" "}
                  {role === "advocate"
                    ? "I confirm the client authorized this record."
                    : ""}
                </span>
              </label>
            </>
          )}
          <div className="intake-actions">
            {step > 0 ? (
              <button
                className="button"
                type="button"
                onClick={() => setStep(step - 1)}
              >
                <ArrowLeft size={15} />
                Back
              </button>
            ) : (
              <span />
            )}
            <button className="button primary" disabled={busy}>
              {busy
                ? "Saving your matter…"
                : step === 2
                  ? "Save my matter"
                  : "Continue"}
              <ArrowRight size={16} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
