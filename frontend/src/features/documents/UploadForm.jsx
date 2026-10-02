import { useEffect, useRef, useState } from "react";
import { getCsrfToken } from "../../shared/api.js";
import { Upload } from "lucide-react";
import { human } from "../../shared/format.js";

export function UploadForm({ matterId, onDone }) {
  const [file, setFile] = useState(null),
    [kind, setKind] = useState("evidence"),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const req = useRef(null);
  useEffect(
    () => () => {
      req.current?.abort();
    },
    [],
  );
  const upload = () => {
    if (!file) return;
    setBusy(true);
    setError("");
    const fd = new FormData();
    fd.append("file", file);
    fd.append("type", kind);
    const xhr = new XMLHttpRequest();
    req.current = xhr;
    xhr.open("POST", `/api/matters/${matterId}/documents`);
    xhr.setRequestHeader("X-CSRF-Token", getCsrfToken());
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      setBusy(false);
      if (xhr.status >= 200 && xhr.status < 300) onDone();
      else {
        try {
          const r = JSON.parse(xhr.responseText);
          setError(
            r.error?.message ||
              r.error ||
              r.message ||
              "Upload failed. Try again.",
          );
        } catch {
          setError("Upload failed. Try again.");
        }
      }
    };
    xhr.onerror = () => {
      setBusy(false);
      setError(
        "Upload interrupted. Your file remains selected so you can retry.",
      );
    };
    xhr.onabort = () => {
      setBusy(false);
      setProgress(0);
      setError("Upload cancelled. Choose Upload to retry.");
    };
    xhr.send(fd);
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        upload();
      }}
    >
      <label className="upload-area">
        <Upload size={28} />
        <strong>{file?.name || "Choose a document"}</strong>
        <span>PDF, JPEG, or PNG · up to 15 MB</span>
        <input
          required
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </label>
      <label>
        Document type
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          {[
            "evidence",
            "agreement",
            "notice",
            "order",
            "invoice",
            "correspondence",
            "other",
          ].map((t) => (
            <option key={t} value={t}>
              {human(t)}
            </option>
          ))}
        </select>
      </label>
      {busy && (
        <>
          <progress value={progress} max="100" />
          <p>{progress}% uploaded · awaiting server validation</p>
          <button
            type="button"
            className="text-button"
            onClick={() => req.current?.abort()}
          >
            Cancel upload
          </button>
        </>
      )}
      {error && <p className="error-text">{error}</p>}
      <button className="button primary full" disabled={busy || !file}>
        {busy ? "Uploading…" : error ? "Retry upload" : "Upload document"}
        <Upload size={16} />
      </button>
    </form>
  );
}
