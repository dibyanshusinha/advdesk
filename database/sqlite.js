import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
export class HttpError extends Error {
    status;
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
export const dataDir = resolve(process.env.DATA_DIR || "database/data");
mkdirSync(dataDir, { recursive: true, mode: 0o700 });
export const db = new DatabaseSync(resolve(dataDir, "advdesk.sqlite"));
const moduleDir = dirname(fileURLToPath(import.meta.url));
db.exec(readFileSync(resolve(moduleDir, "migrations/001_core.sql"), "utf8"));
function unpack(r) {
    return r
        ? {
            ...JSON.parse(r.data),
            id: r.id,
            sandbox: r.sandbox,
            kind: r.kind,
            matterId: r.matter_id,
            ownerId: r.owner_id,
            version: r.version,
            createdAt: r.created_at,
            updatedAt: r.updated_at,
        }
        : undefined;
}
export function get(id) {
    return unpack(db.prepare("SELECT * FROM records WHERE id=?").get(id));
}
export function list(kind, sandbox, matterId) {
    return (matterId === undefined
        ? db
            .prepare("SELECT * FROM records WHERE kind=? AND sandbox=? ORDER BY created_at,id")
            .all(kind, sandbox)
        : db
            .prepare("SELECT * FROM records WHERE kind=? AND sandbox=? AND matter_id=? ORDER BY created_at,id")
            .all(kind, sandbox, matterId)).map(unpack);
}
const reserved = new Set([
    "id",
    "sandbox",
    "kind",
    "matterId",
    "ownerId",
    "version",
    "createdAt",
    "updatedAt",
]);
function clean(data) {
    return Object.fromEntries(Object.entries(data).filter(([k]) => !reserved.has(k)));
}
export function insert(kind, sandbox, data, meta = {}) {
    const id = meta.id || randomUUID(), now = new Date().toISOString();
    db.prepare("INSERT INTO records(id,sandbox,kind,matter_id,owner_id,data,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)").run(id, sandbox, kind, meta.matterId || null, meta.ownerId || null, JSON.stringify(clean(data)), now, now);
    return get(id);
}
export function update(id, patch) {
    const row = get(id);
    if (!row)
        throw new HttpError(404, "Record not found");
    db.prepare("UPDATE records SET data=?,version=version+1,updated_at=? WHERE id=?").run(JSON.stringify({ ...clean(row), ...clean(patch) }), new Date().toISOString(), id);
    return get(id);
}
export function remove(id) {
    db.prepare("DELETE FROM records WHERE id=?").run(id);
}
let depth = 0;
export function tx(fn) {
    const nested = depth > 0;
    if (!nested)
        db.exec("BEGIN IMMEDIATE");
    depth++;
    try {
        const result = fn();
        if (result instanceof Promise)
            throw new Error("Transactions must be synchronous");
        if (!nested)
            db.exec("COMMIT");
        return result;
    }
    catch (e) {
        if (!nested)
            db.exec("ROLLBACK");
        throw e;
    }
    finally {
        depth--;
    }
}
export function audit(user, action, matterId, details = {}) {
    return insert("audit", user.sandbox, { actorId: user.id, action, details }, { matterId, ownerId: user.id });
}
export function scoped(user, id, kind) {
    const row = get(id);
    if (!row || row.sandbox !== user.sandbox || (kind && row.kind !== kind))
        throw new HttpError(404, "Record not found");
    return row;
}
