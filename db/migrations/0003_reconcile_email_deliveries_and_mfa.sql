-- Migration 0003: Reconcile email_deliveries and staff_mfa schema definitions.
-- Additive, non-destructive, and safe to execute repeatedly via executeMultiple().
--
-- Note on SQLite ALTER TABLE: SQLite has no `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
-- For existing databases bootstrapped before this migration:
--   - `email_deliveries` may be missing `keyword`, `detail`, `error_detail`, `attempts`, or `updated_at`.
--   - `staff_mfa` may be missing `pending_secret_encrypted`.
-- `server/schema-migrations.ts` (`reconcileAdditiveSchemaColumns` / `applySqlMigrations`)
-- and the runtime table guards in `server/api.ts` inspect `PRAGMA table_info(...)`
-- and add only the missing columns idempotently without touching existing rows.

CREATE TABLE IF NOT EXISTS email_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER,
  email TEXT NOT NULL,
  keyword TEXT,
  status TEXT NOT NULL DEFAULT 'queued',
  detail TEXT,
  error_detail TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_email_deliveries_status ON email_deliveries(status, alert_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_deliveries_alert_email ON email_deliveries(alert_id, email) WHERE alert_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS staff_mfa (
  user_id INTEGER PRIMARY KEY,
  secret_encrypted TEXT NOT NULL,
  pending_secret_encrypted TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  recovery_codes_json TEXT NOT NULL DEFAULT '[]',
  enabled_at TEXT,
  last_used_step INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
