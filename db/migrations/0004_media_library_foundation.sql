-- Migration 0004: Media integrity foundation (media_usages + soft-delete/quarantine metadata).
-- Additive, non-destructive, local/test-verified, and safe to execute repeatedly via executeMultiple().
--
-- Note on SQLite ALTER TABLE and triggers:
-- Existing `media_assets` tables created by 0000_complete_schema.sql do not yet have `deleted_at`
-- until `reconcileAdditiveSchemaColumns()` (`server/schema-migrations.ts`) adds the additive
-- columns via `PRAGMA table_info(media_assets)` and creates the DB-level integrity triggers:
--   - `trg_media_usages_require_active_asset_ins`
--   - `trg_media_usages_require_active_asset_upd`
--   - `trg_media_assets_block_quarantine_in_use`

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

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_kind_key
  ON media_assets(kind, owner_key);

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

-- Deduplicate any pre-existing legacy media_usages rows before enforcing uniqueness
DELETE FROM media_usages
WHERE id NOT IN (
  SELECT MIN(id)
  FROM media_usages
  GROUP BY media_kind, media_key, entity_type, entity_id, usage_role
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_usages_unique
  ON media_usages(media_kind, media_key, entity_type, entity_id, usage_role);
CREATE INDEX IF NOT EXISTS idx_media_usages_asset ON media_usages(media_kind, media_key);
CREATE INDEX IF NOT EXISTS idx_media_usages_entity ON media_usages(entity_type, entity_id);
