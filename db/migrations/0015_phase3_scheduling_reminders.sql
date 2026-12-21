-- Migration 0015: Phase 3 Scheduling, Auto-Expiry & Deadline Reminder Receipts
-- Additive and idempotent.
--
-- Note: Additive columns `alerts.application_tracks_json` and
-- `alerts.cloned_from_alert_id` are reconciled via PRAGMA table_info(...)
-- inside `reconcileAdditiveSchemaColumns()` in `server/schema-migrations.ts`.

CREATE TABLE IF NOT EXISTS notification_reminder_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  user_id INTEGER,
  recipient_key TEXT NOT NULL,
  window_days INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
  status TEXT NOT NULL DEFAULT 'queued',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_receipts_unique
  ON notification_reminder_receipts(alert_id, recipient_key, window_days, channel);

CREATE INDEX IF NOT EXISTS idx_reminder_receipts_alert
  ON notification_reminder_receipts(alert_id, window_days);
