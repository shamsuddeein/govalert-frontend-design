-- Migration 0021: Phase 5 Gate 1 — Schema Reconciliation & Operational Hardening
-- Additive, non-destructive, and safe to execute repeatedly via executeMultiple().
--
-- Ensures `web_users.email_alerts_enabled` (on pre-0000 legacy DBs) and
-- `push_subscriptions.{is_active, user_agent, updated_at}` (on both fresh and legacy DBs)
-- exist via `server/schema-migrations.ts` (`reconcileAdditiveSchemaColumns` / `applySqlMigrations`),
-- because SQLite lacks `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES web_users(id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  user_agent TEXT DEFAULT '',
  created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT DEFAULT (CURRENT_TIMESTAMP)
);
