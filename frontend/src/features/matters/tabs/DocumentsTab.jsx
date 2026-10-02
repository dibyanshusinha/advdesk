import { UploadForm } from "../../documents/UploadForm.jsx";
import { Download, FileText, ShieldCheck, Upload } from "lucide-react";
import { date, human } from "../../../shared/format.js";
import { Badge, Empty } from "../../../shared/ui.jsx";
import { ExtractionPanel } from "../../documents/ExtractionPanel.jsx";

export function DocumentsTab({ detail, m, notify, refresh, setDialog, tab }) {
  return (
    tab === "Documents" && (
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>Documents & evidence</h2>
            <p className="muted">
              PDF, JPEG or PNG · up to 15 MB each · 50 document versions per
              matter
            </p>
          </div>
          <button
            className="button primary"
            onClick={() =>
              setDialog({
                title: "Add a document",
                description:
                  "Use sample documents in this demo. Originals are preserved; processing and verification are separate.",
                content: (
                  <UploadForm
                    matterId={m.id}
                    onDone={() => {
                      setDialog(null);
                      refresh();
                      notify("Document uploaded");
                    }}
                  />
                ),
              })
            }
          >
            <Upload size={16} />
            Upload document
          </button>
        </div>
        {detail.documents?.length ? (
          <div className="document-list">
            {detail.documents.map((d) => (
              <div key={d.id} className="document-row">
                <span className="file-icon">
                  <FileText size={21} />
                </span>
                <div>
                  <h4>{d.name || d.filename || d.originalName}</h4>
                  <small>
                    {human(d.type || d.documentType || "document")} ·{" "}
                    {date(d.createdAt)} · Version {d.documentVersion || 1}
                  </small>
                </div>
                <Badge tone="neutral">
                  {human(d.processingStatus || d.status || "Uploaded")}
                </Badge>
                <button
                  className="text-button"
                  onClick={() =>
                    setDialog({
                      title: "Extracted document text",
                      content: <ExtractionPanel document={d} />,
                    })
                  }
                >
                  Review text
                </button>
                <Badge tone="neutral">{human(d.scanStatus)}</Badge>
                <a
                  className="icon-button"
                  title={"Download " + (d.name || "document")}
                  href={`/api/documents/${d.id}/download`}
                >
                  <Download size={18} />
                </a>
              </div>
            ))}
          </div>
        ) : (
          <Empty title="Bring the facts together">
            Add documents that help explain your matter. Missing documents can
            be requested as a task.
          </Empty>
        )}
        <div className="soft-box">
          <ShieldCheck size={18} />
          <p>
            Uploading a document does not verify its contents. Only authorized
            participants can access it.
          </p>
        </div>
      </section>
    )
  );
}
