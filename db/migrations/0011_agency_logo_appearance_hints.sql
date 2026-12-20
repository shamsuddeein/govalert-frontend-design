-- RecruitmentAlert Migration 0011: Agency Logo Appearance Hints
-- SQLite / libSQL does not support ALTER TABLE ... ADD COLUMN IF NOT EXISTS.
-- Additive columns on `agencies` (`logo_needs_dark_chip`, `logo_is_wide`) are
-- reconciled safely and idempotently by `reconcileAdditiveSchemaColumns()` in
-- server/schema-migrations.ts using PRAGMA table_info(agencies).

CREATE INDEX IF NOT EXISTS idx_agencies_active_slug ON agencies(is_active, slug);
