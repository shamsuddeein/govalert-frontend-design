-- Migration 0006: Redirect Manager (DB-backed internal 301/302/307/308 redirects).
-- Additive, non-destructive, idempotent, and safe to execute repeatedly via executeMultiple().
-- Architectural rule: All redirect targets must be strictly internal RecruitmentAlert paths.

CREATE TABLE IF NOT EXISTS redirects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_path TEXT NOT NULL UNIQUE,
  target_path TEXT NOT NULL,
  status_code INTEGER NOT NULL DEFAULT 301,
  redirect_type TEXT NOT NULL DEFAULT 'path',
  is_active INTEGER NOT NULL DEFAULT 1,
  is_legacy_seed INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT,
  updated_by TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_redirects_source_path
  ON redirects(source_path);
CREATE INDEX IF NOT EXISTS idx_redirects_active_type
  ON redirects(is_active, redirect_type);
CREATE INDEX IF NOT EXISTS idx_redirects_target_path
  ON redirects(target_path);
