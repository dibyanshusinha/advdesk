import { Router } from "express";
import multer from "multer";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, basename } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import archiver from "archiver";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { z } from "zod";
import { fileURLToPath } from "node:url";
import { dataDir, get, list, insert, update, tx, scoped, audit, HttpError, } from "../../../database/index.js";
import { requireMatter } from "../domain/index.js";
const filesRoot = resolve(dataDir, "files");
mkdirSync(filesRoot, { recursive: true, mode: 0o700 });
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 5 },
});
function filePath(doc) {
    const key = doc.storageKey;
    if (!key || !/^[\w-]+\/[\w-]+$/.test(key))
        throw new HttpError(404, "Document content unavailable.");
    return resolve(filesRoot, key);
}
function persist(sandbox, buffer) {
    const dir = resolve(filesRoot, sandbox);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const key = `${sandbox}/${randomUUID()}`;
    writeFileSync(resolve(filesRoot, key), buffer, { mode: 0o600 });
    return key;
}
export async function createSampleDocument(sandbox, matterId, ownerId, input) {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([595, 842]);
    let y = 680;
    const header = () => {
        page.drawRectangle({
            x: 0,
            y: 756,
            width: 595,
            height: 86,
            color: rgb(0.08, 0.25, 0.24),
        });
        page.drawText("AdvDesk / SAMPLE DOCUMENT", {
            x: 42,
            y: 797,
            size: 18,
            font: bold,
            color: rgb(1, 1, 1),
        });
        page.drawText("Fictional demonstration. No legal effect. Not evidence.", {
            x: 42,
            y: 770,
            size: 10,
            font,
            color: rgb(0.9, 0.96, 0.94),
        });
    };
    header();
    const safe = (s) => s.replace(/[^\x20-\x7e\n]/g, "-");
    for (const line of [input.name, "", ...input.text.split("\n")]) {
        let words = safe(line).split(" "), out = "";
        const flush = () => {
            if (y < 65) {
                page = pdf.addPage([595, 842]);
                header();
                y = 720;
            }
            page.drawText(out, {
                x: 42,
                y,
                size: 11,
                font,
                color: rgb(0.12, 0.2, 0.23),
            });
            y -= 19;
            out = "";
        };
        for (const word of words) {
            if (font.widthOfTextAtSize(out + " " + word, 11) > 500)
                flush();
            out += (out ? " " : "") + word;
        }
        flush();
    }
    page.drawText("Prepared solely for an isolated AdvDesk demo sandbox.", {
        x: 42,
        y: 32,
        size: 9,
        font,
        color: rgb(0.4, 0.45, 0.46),
    });
    const bytes = await pdf.save();
    const doc = insert("document", sandbox, {
        name: input.name.endsWith(".pdf") ? input.name : `${input.name}.pdf`,
        type: input.type || "Sample evidence",
        mime: "application/pdf",
        size: bytes.length,
        storageKey: persist(sandbox, bytes),
        uploadStatus: "COMPLETE",
        processingStatus: "NOT_REQUESTED",
        scanStatus: "SYNTHETIC_SAFE",
        documentVersion: 1,
        synthetic: true,
        uploaderId: ownerId,
    }, { matterId, ownerId });
    return doc;
}
export async function validateFile(buffer, mime) {
    if (mime === "application/pdf" &&
        buffer.subarray(0, 5).toString() === "%PDF-") {
        let doc;
        try {
            doc = await PDFDocument.load(buffer, { ignoreEncryption: false });
        }
        catch {
            throw new HttpError(400, "This PDF is damaged, encrypted, or unsupported. Upload an unencrypted PDF.");
        }
        if (doc.getPageCount() > 500)
            throw new HttpError(400, "PDFs may contain at most 500 pages.");
        for (const [, obj] of doc.context.enumerateIndirectObjects())
            if (/\/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA)\b/.test(obj.toString()))
                throw new HttpError(400, "Active content or embedded files are not supported. Export a flattened PDF.");
        return;
    }
    if (mime === "image/png" &&
        buffer.length > 24 &&
        buffer
            .subarray(0, 8)
            .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
        buffer.subarray(12, 16).toString() === "IHDR" &&
        buffer.readUInt32BE(16) <= 20000 &&
        buffer.readUInt32BE(20) <= 20000)
        return;
    if (mime === "image/jpeg" &&
        buffer.length > 10 &&
        buffer[0] === 255 &&
        buffer[1] === 216 &&
        buffer[2] === 255 &&
        buffer[buffer.length - 2] === 255 &&
        buffer[buffer.length - 1] === 217)
        return;
    throw new HttpError(400, "File contents do not match an accepted PDF, JPEG, or PNG.");
}
export const documentRouter = Router();
documentRouter.post("/matters/:id/documents", (req, res, next) => {
    try {
        requireMatter(req.user, req.params.id, true);
        next();
    }
    catch (e) {
        next(e);
    }
}, upload.single("file"), async (req, res) => {
    const matter = requireMatter(req.user, req.params.id, true);
    if (!req.file)
        throw new HttpError(400, "Choose a PDF, JPEG, or PNG.");
    const file = req.file;
    await validateFile(file.buffer, file.mimetype);
    const fields = z
        .object({
        type: z.string().max(100).optional(),
        replacesId: z.string().optional(),
    })
        .parse(req.body);
    const existing = fields.replacesId
        ? scoped(req.user, fields.replacesId, "document")
        : undefined;
    if (existing && existing.matterId !== matter.id)
        throw new HttpError(404, "Original document not found.");
    const doc = tx(() => {
        if (list("document", req.user.sandbox, matter.id).length >= 50)
            throw new HttpError(400, "This matter has reached its limit of 50 document versions.");
        if (req.user.sandbox !== "live" &&
            list("document", req.user.sandbox).reduce((s, d) => s + d.size, 0) +
                file.size >
                150 * 1024 * 1024)
            throw new HttpError(413, "This demo sandbox has reached its 150 MB storage limit.");
        const document = insert("document", req.user.sandbox, {
            name: basename(file.originalname)
                .replace(/[^\w.() -]/g, "_")
                .slice(0, 180),
            mime: file.mimetype,
            size: file.size,
            type: fields.type || "Evidence",
            storageKey: persist(req.user.sandbox, file.buffer),
            uploadStatus: "COMPLETE",
            processingStatus: "NOT_REQUESTED",
            scanStatus: req.user.sandbox === "live" ? "QUARANTINED" : "UNSCANNED_DEMO",
            documentVersion: (existing?.documentVersion || 0) + 1,
            replacesId: existing?.id || null,
            uploaderId: req.user.id,
        }, { matterId: matter.id, ownerId: req.user.id });
        insert("job", req.user.sandbox, {
            type: "SCAN_DOCUMENT",
            documentId: document.id,
            status: "PENDING",
            attempts: 0,
        }, { matterId: matter.id, ownerId: req.user.id });
        audit(req.user, "document.uploaded", matter.id, {
            documentId: document.id,
        });
        return document;
    });
    // No scanner result is invented. Local downloads remain blocked until ClamAV clears uploads.
    res.status(201).json({
        document: { ...doc, storageKey: undefined },
        message: "Uploaded. The original is preserved. Demo files are explicitly unscanned; live files remain quarantined until scanning.",
    });
});
documentRouter.get("/documents/:id/download", (req, res) => {
    const doc = scoped(req.user, req.params.id, "document");
    requireMatter(req.user, doc.matterId, true);
    if (!["CLEAN", "SYNTHETIC_SAFE", "UNSCANNED_DEMO"].includes(doc.scanStatus))
        throw new HttpError(409, "This document is awaiting its security scan. The original is safely stored.");
    audit(req.user, "document.downloaded", doc.matterId, { documentId: doc.id });
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
    res.type(doc.mime);
    res.download(filePath(doc), doc.name);
});
function publicRecord(row) {
    const { storageKey, privateReason, conflictReason, opsIds, ...safe } = row;
    return safe;
}
export function clientExport(user, matterId) {
    const matter = requireMatter(user, matterId, true);
    const kinds = [
        "document",
        "task",
        "update",
        "event",
        "assessment",
        "engagement",
        "quote",
        "payment",
        "refund",
        "settlement",
        "workflow",
        "outcome",
        "booking",
    ];
    const records = { matter: publicRecord(matter) };
    for (const kind of kinds)
        records[kind] = list(kind, user.sandbox, matterId)
            .filter((r) => r.visibility !== "PRIVATE" &&
            (kind !== "assessment" || r.status === "PUBLISHED"))
            .map(publicRecord);
    return records;
}
documentRouter.get("/matters/:id/export", (req, res) => {
    const matterId = req.params.id;
    const records = clientExport(req.user, matterId);
    audit(req.user, "matter.exported", matterId);
    res.attachment(`advdesk-${matterId.slice(0, 8)}.zip`);
    res.setHeader("Cache-Control", "no-store");
    const zip = archiver("zip", { zlib: { level: 6 } });
    zip.on("error", () => res.destroy());
    zip.pipe(res);
    zip.append(JSON.stringify(records, null, 2), { name: "matter-record.json" });
    zip.append("AdvDesk client-accessible record. Statements are not legal findings. Private working notes and identity evidence are excluded. Quarantined documents are listed but not included.\n", { name: "README.txt" });
    for (const doc of list("document", req.user.sandbox, matterId)) {
        if (["CLEAN", "SYNTHETIC_SAFE", "UNSCANNED_DEMO"].includes(doc.scanStatus) &&
            existsSync(filePath(doc)))
            zip.file(filePath(doc), {
                name: `documents/${doc.id.slice(0, 8)}-${basename(doc.name)}`,
            });
    }
    void zip.finalize();
});
export async function processDocumentJobs() {
    const rows = dbRowsJobs();
    for (const job of rows) {
        const doc = get(job.documentId);
        if (!doc) {
            update(job.id, { status: "CANCELLED" });
            continue;
        }
        if (!process.env.CLAMSCAN_PATH) {
            update(job.id, {
                status: "WAITING_CONFIGURATION",
                error: "ClamAV scanner is not configured; file remains quarantined.",
            });
            continue;
        }
        try {
            await promisify(execFile)(process.env.CLAMSCAN_PATH, ["--no-summary", filePath(doc)], { timeout: 60000 });
            update(doc.id, { scanStatus: "CLEAN" });
            update(job.id, { status: "COMPLETED" });
        }
        catch {
            update(job.id, {
                status: "FAILED",
                attempts: job.attempts + 1,
                error: "Scan failed or detected unsafe content; file remains quarantined.",
            });
        }
    }
}
import { db } from "../../../database/index.js";
function dbRowsJobs() {
    return db
        .prepare("SELECT id FROM records WHERE kind='job' AND json_extract(data,'$.type')='SCAN_DOCUMENT' AND json_extract(data,'$.status') IN ('PENDING','WAITING_CONFIGURATION') LIMIT 5")
        .all().map((r) => get(r.id));
}
export async function createSampleImage(sandbox, matterId, ownerId) {
    const bytes = readFileSync(
      fileURLToPath(new URL("../../fixtures/sample-inspection.png", import.meta.url)),
    );
    return insert("document", sandbox, {
        name: "fictional-inspection-sketch.png",
        type: "Sample evidence sketch",
        mime: "image/png",
        size: bytes.length,
        storageKey: persist(sandbox, bytes),
        uploadStatus: "COMPLETE",
        processingStatus: "NOT_REQUESTED",
        scanStatus: "SYNTHETIC_SAFE",
        documentVersion: 1,
        synthetic: true,
        uploaderId: ownerId,
    }, { matterId, ownerId });
}
function extractionView(doc) {
    return {
        documentId: doc.id,
        status: doc.processingStatus,
        pages: list("extraction", doc.sandbox, doc.matterId)
            .filter((x) => x.documentId === doc.id)
            .map(({ storageKey, ...r }) => r),
    };
}
documentRouter.get("/documents/:id/extraction", (req, res) => {
    const doc = scoped(req.user, req.params.id, "document");
    requireMatter(req.user, doc.matterId, true);
    res.json(extractionView(doc));
});
documentRouter.post("/documents/:id/extract", (req, res) => {
    const doc = scoped(req.user, req.params.id, "document");
    requireMatter(req.user, doc.matterId, true);
    if (!["CLEAN", "SYNTHETIC_SAFE", "UNSCANNED_DEMO"].includes(doc.scanStatus))
        throw new HttpError(409, "The security scan must complete before extraction.");
    let job = list("job", doc.sandbox, doc.matterId).find((j) => j.type === "EXTRACT_DOCUMENT" && j.documentId === doc.id);
    if (!job)
        job = insert("job", doc.sandbox, {
            type: "EXTRACT_DOCUMENT",
            documentId: doc.id,
            status: "QUEUED",
            attempts: 0,
            actorId: req.user.id,
        }, { matterId: doc.matterId, ownerId: req.user.id });
    else if (["FAILED", "WAITING_CONFIGURATION", "CANCELLED"].includes(job.status))
        job = update(job.id, { status: "QUEUED", actorId: req.user.id });
    if (job.status !== "COMPLETED")
        update(doc.id, { processingStatus: "QUEUED" });
    audit(req.user, "document.extraction_requested", doc.matterId, {
        documentId: doc.id,
    });
    res.status(202).json({
        job: { id: job.id, status: job.status },
        ...extractionView(get(doc.id)),
    });
});
export async function processExtractionJobs() {
    const jobs = db
        .prepare("SELECT id FROM records WHERE kind='job' AND json_extract(data,'$.type')='EXTRACT_DOCUMENT' AND (json_extract(data,'$.status')='QUEUED' OR (json_extract(data,'$.status')='RUNNING' AND json_extract(data,'$.leaseUntil')<?)) LIMIT 3")
        .all(Date.now()).map((r) => get(r.id));
    for (const candidate of jobs) {
        const job = tx(() => {
            const j = get(candidate.id);
            if (j.status === "RUNNING" && j.leaseUntil > Date.now())
                return null;
            return update(j.id, {
                status: "RUNNING",
                leaseUntil: Date.now() + 90000,
                attempts: j.attempts + 1,
            });
        });
        if (!job)
            continue;
        const doc = get(job.documentId), actor = get(job.actorId);
        try {
            if (!doc || !actor)
                throw new HttpError(403, "Access unavailable");
            requireMatter(actor, doc.matterId, true);
            if (!["CLEAN", "SYNTHETIC_SAFE", "UNSCANNED_DEMO"].includes(doc.scanStatus))
                throw new HttpError(403, "Scan not complete");
            const binary = doc.mime === "application/pdf"
                ? process.env.PDFTOTEXT_PATH || "/opt/homebrew/bin/pdftotext"
                : process.env.TESSERACT_PATH || "/opt/homebrew/bin/tesseract";
            if (!existsSync(binary)) {
                update(job.id, {
                    status: "WAITING_CONFIGURATION",
                    error: "Configure PDFTOTEXT_PATH or TESSERACT_PATH for local text extraction.",
                });
                update(doc.id, { processingStatus: "WAITING_CONFIGURATION" });
                continue;
            }
            const args = doc.mime === "application/pdf"
                ? ["-layout", "-enc", "UTF-8", filePath(doc), "-"]
                : [filePath(doc), "stdout", "-l", "eng"];
            const { stdout } = await promisify(execFile)(binary, args, {
                timeout: 60000,
                maxBuffer: 2 * 1024 * 1024,
            });
            requireMatter(get(actor.id), doc.matterId, true);
            const pages = stdout
                .split("\f")
                .map((text, index) => ({ text: text.trim(), page: index + 1 }))
                .filter((item) => item.text);
            if (pages.length > 500)
                throw new Error("Too many pages");
            tx(() => {
                for (const previous of list("extraction", doc.sandbox, doc.matterId).filter((r) => r.documentId === doc.id))
                    db.prepare("DELETE FROM records WHERE id=?").run(previous.id);
                pages.forEach(({ text, page }) => insert("extraction", doc.sandbox, {
                    documentId: doc.id,
                    page,
                    text: text.slice(0, 60000),
                    method: doc.mime === "application/pdf" ? "PDF_TEXT" : "LOCAL_OCR",
                    reviewStatus: "UNVERIFIED",
                    notice: "Extracted text can be incorrect. Verify against the original; no legal deadline is inferred.",
                }, { matterId: doc.matterId, ownerId: actor.id }));
                update(doc.id, {
                    processingStatus: pages.length ? "EXTRACTED" : "NEEDS_MANUAL_REVIEW",
                });
                update(job.id, { status: "COMPLETED" });
                audit(actor, "document.text_extracted", doc.matterId, {
                    documentId: doc.id,
                    pages: pages.length,
                });
            });
        }
        catch {
            if (doc)
                update(doc.id, { processingStatus: "NEEDS_MANUAL_REVIEW" });
            update(job.id, {
                status: "FAILED",
                error: "Extraction failed or authorization changed. Review the original manually.",
            });
        }
    }
}
