-- Migration 0008: Immutable content version history & append-only audit log protection (Gate 6).
-- Additive & idempotent. `audit_logs` structured diff columns are added safely by schema-migrations.ts.

CREATE TABLE IF NOT EXISTS content_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency')),
  entity_id INTEGER NOT NULL,
  version INTEGER NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT 'System',
  reason TEXT NOT NULL DEFAULT '',
  snapshot_json TEXT NOT NULL,
  changed_fields_json TEXT NOT NULL DEFAULT '[]',
  diff_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(entity_type, entity_id, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_content_versions_entity_ver
  ON content_versions(entity_type, entity_id, version);

CREATE INDEX IF NOT EXISTS idx_content_versions_entity_id
  ON content_versions(entity_type, entity_id, id DESC);

CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_update
  BEFORE UPDATE ON content_versions
  BEGIN
    SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_delete
  BEFORE DELETE ON content_versions
  BEGIN
    SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
  BEFORE UPDATE ON audit_logs
  BEGIN
    SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
  BEFORE DELETE ON audit_logs
  BEGIN
    SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE');
  END;
