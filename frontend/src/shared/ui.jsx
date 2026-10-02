import { useState, useRef, useEffect } from "react";
import { ArrowUpRight, Check, CircleDot, X } from "lucide-react";
import { human } from "./format.js";

export function Badge({ children, tone = "" }) {
  return <span className={"badge " + tone}>{children}</span>;
}

export function Empty({ title, children }) {
  return (
    <div className="empty">
      <CircleDot size={25} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}

export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">
        <svg
          viewBox="15 35 170 110"
          className="logo-mark-svg"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <g
            className="logo-desk"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="20" y1="95" x2="72" y2="95" />
            <polyline points="35,115 35,107 55,107" />
            <line x1="180" y1="95" x2="128" y2="95" />
            <polyline points="165,115 165,107 145,107" />
          </g>
          <g
            className="logo-tie"
            strokeWidth="7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="90,40 110,40 105,55 95,55" />
            <polygon points="95,62 105,62 116,120 100,140 84,120" />
          </g>
        </svg>
      </span>
      AdvDesk<span className="logo-period">.</span>
    </span>
  );
}

export function Modal({ dialog, close }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.showModal();
    const el = ref.current;
    return () => {
      el?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="modal-heading">
        <h2>{dialog.title}</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close dialog"
          onClick={close}
        >
          <X size={20} />
        </button>
      </div>
      {dialog.description && (
        <p className="modal-description">{dialog.description}</p>
      )}
      {dialog.content || (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const data = {};
            const fd = new FormData(e.currentTarget);
            dialog.fields?.forEach(
              (f) =>
                (data[f.name] =
                  f.type === "checkbox" ? fd.has(f.name) : fd.get(f.name)),
            );
            try {
              await dialog.action?.(data);
              close();
            } catch (err) {
              setError(err.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {dialog.fields?.map((f) => (
            <label
              key={f.name}
              className={f.type === "checkbox" ? "checkbox" : ""}
            >
              {f.type !== "checkbox" && f.label}
              {f.type === "textarea" ? (
                <textarea
                  name={f.name}
                  defaultValue={f.value || ""}
                  required={f.required}
                  rows={4}
                />
              ) : f.type === "select" ? (
                <select
                  name={f.name}
                  defaultValue={f.value}
                  required={f.required}
                >
                  {f.options?.map((o) => (
                    <option
                      value={typeof o === "string" ? o : o.value}
                      key={typeof o === "string" ? o : o.value}
                    >
                      {typeof o === "string" ? human(o) : o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  name={f.name}
                  type={f.type || "text"}
                  defaultValue={
                    f.type === "checkbox" ? undefined : (f.value ?? "")
                  }
                  defaultChecked={f.type === "checkbox" ? !!f.value : undefined}
                  required={f.required}
                  min={f.type === "number" ? 0 : undefined}
                />
              )}
              {f.type === "checkbox" && <span>{f.label}</span>}
              {f.help && <small>{f.help}</small>}
            </label>
          ))}
          {error && (
            <div className="alert error" role="alert">
              {String(error)}
            </div>
          )}
          <div className="modal-actions">
            <button type="button" className="button" onClick={close}>
              Cancel
            </button>
            <button type="submit" className="button primary" disabled={busy}>
              {busy ? "Saving…" : dialog.submit || "Save changes"}
              <Check size={16} />
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

export function Compose({ placeholder, submit, action }) {
  const [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <form
      className="compose"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await action(text);
          setText("");
        } catch (e) {
          setError(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="sr-only">{placeholder}</label>
      <textarea
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        required
        rows={4}
      />
      {error && <p className="error-text">{error}</p>}
      <button className="button primary" disabled={busy}>
        {busy ? "Saving…" : submit}
        <ArrowUpRight size={15} />
      </button>
    </form>
  );
}
