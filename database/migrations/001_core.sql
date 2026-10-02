PRAGMA journal_mode=WAL;
PRAGMA foreign_keys=ON;
PRAGMA busy_timeout=10000;
CREATE TABLE IF NOT EXISTS records (
 id TEXT PRIMARY KEY,
 sandbox TEXT NOT NULL,
 kind TEXT NOT NULL,
 matter_id TEXT,
 owner_id TEXT,
 data TEXT NOT NULL CHECK(json_valid(data)),
 version INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL,
 updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS records_scope_kind ON records(sandbox,kind,matter_id);
CREATE INDEX IF NOT EXISTS records_owner ON records(sandbox,owner_id);
CREATE UNIQUE INDEX IF NOT EXISTS one_pending_invitation ON records(sandbox,matter_id) WHERE kind='invitation' AND json_extract(data,'$.status')='PENDING';
CREATE UNIQUE INDEX IF NOT EXISTS one_active_assignment ON records(sandbox,matter_id) WHERE kind='assignment' AND json_extract(data,'$.status')='ACTIVE';
CREATE UNIQUE INDEX IF NOT EXISTS unique_phone_identity ON records(sandbox,json_extract(data,'$.phone')) WHERE kind='user' AND json_extract(data,'$.phone') IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unique_provider_order ON records(json_extract(data,'$.providerOrderId')) WHERE kind='payment' AND json_extract(data,'$.providerOrderId') IS NOT NULL;
CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL);
INSERT OR IGNORE INTO schema_migrations VALUES (1,datetime('now'));
