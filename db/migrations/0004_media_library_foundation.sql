-- Migration 0004: Media integrity foundation (media_usages + soft-delete/quarantine metadata).
-- Additive, non-destructive, local/test-verified, and safe to execute repeatedly via executeMultiple().
--
-- Note on SQLite ALTER TABLE: Existing `media_assets` tables created before 0004
-- receive the additive columns (`sha256`, `width`, `height`, `alt_text`, `source_url`,
-- `verification_status`, `uploaded_by`, `storage_provider`, `reconciled_at`,
-- `deleted_at`, `deleted_by`, `delete_reason`) via `reconcileAdditiveSchemaColumns()`
-- in `server/schema-migrations.ts` using `PRAGMA table_info(media_assets)`.

CREATE TABLE IF NOT EXISTS media_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT,
  width INTEGER,
  height INTEGER,
  alt_text TEXT,
  source_url TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified',
  uploaded_by TEXT,
  storage_provider TEXT NOT NULL DEFAULT 'turso',
  reconciled_at TEXT,
  deleted_at TEXT,
  deleted_by TEXT,
  delete_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(kind, owner_key)
);

CREATE TABLE IF NOT EXISTS media_usages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  media_kind TEXT NOT NULL,
  media_key TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  usage_role TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(media_kind, media_key, entity_type, entity_id, usage_role)
);

CREATE INDEX IF NOT EXISTS idx_media_usages_asset ON media_usages(media_kind, media_key);
CREATE INDEX IF NOT EXISTS idx_media_usages_entity ON media_usages(entity_type, entity_id);
