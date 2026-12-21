-- Migration 0017: Phase 4 Gate 1 — Analytics Search Terms, CEO Scorecard Revenue & DB Backups
-- Additive and idempotent.
--
-- Note: Additive column `analytics_events.search_term` is reconciled via PRAGMA table_info(...)
-- inside `reconcileAdditiveSchemaColumns()` in `server/schema-migrations.ts`.

CREATE TABLE IF NOT EXISTS ceo_revenue_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_date TEXT NOT NULL,
  source_label TEXT NOT NULL,
  amount_ngn REAL NOT NULL DEFAULT 0 CHECK (amount_ngn >= 0),
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_by_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_ceo_revenue_period
  ON ceo_revenue_entries(period_date DESC, id DESC);

CREATE TABLE IF NOT EXISTS backup_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  snapshot_key TEXT NOT NULL UNIQUE,
  trigger_mode TEXT NOT NULL CHECK (trigger_mode IN ('manual', 'scheduled')),
  status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'verified', 'failed')),
  format TEXT NOT NULL DEFAULT 'json_redacted_v1',
  table_count INTEGER NOT NULL DEFAULT 0,
  total_rows INTEGER NOT NULL DEFAULT 0,
  byte_size INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL,
  row_counts_json TEXT NOT NULL DEFAULT '{}',
  excluded_tables_json TEXT NOT NULL DEFAULT '[]',
  redacted_columns_json TEXT NOT NULL DEFAULT '[]',
  last_dry_run_at TEXT,
  last_dry_run_ok INTEGER,
  last_dry_run_detail TEXT,
  created_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_backup_snapshots_created
  ON backup_snapshots(created_at DESC, id DESC);
