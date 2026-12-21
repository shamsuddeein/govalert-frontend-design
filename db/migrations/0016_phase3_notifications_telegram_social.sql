-- Migration 0016: Phase 3 Gate 3 — Notifications Queue, Telegram Queue & Social Drafts
-- Additive and idempotent.
--
-- Note: Additive columns on `web_users` (`preferred_agencies_json`,
-- `preferred_states_json`, `in_app_alerts_enabled`) and `email_deliveries`
-- (`max_attempts`, `next_retry_at`, `last_error`, `match_reasons_json`,
-- `dead_lettered_at`) are reconciled via PRAGMA table_info(...) inside
-- `reconcileAdditiveSchemaColumns()` in `server/schema-migrations.ts`.

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  user_id INTEGER,
  recipient_key TEXT NOT NULL,
  email TEXT,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
  match_reasons_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued', 'paused', 'sending', 'sent', 'failed', 'dead_letter', 'skipped_opt_out')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TEXT,
  last_error TEXT,
  detail TEXT,
  provider_message_id TEXT,
  sent_at TEXT,
  dead_lettered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_notif_deliveries_dedupe
  ON notification_deliveries(alert_id, recipient_key, channel);

CREATE INDEX IF NOT EXISTS idx_notif_deliveries_due
  ON notification_deliveries(status, channel, next_retry_at, id);

CREATE INDEX IF NOT EXISTS idx_notif_deliveries_alert
  ON notification_deliveries(alert_id, channel, status);

CREATE TABLE IF NOT EXISTS telegram_queue (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL UNIQUE,
  channel_handle TEXT NOT NULL DEFAULT '@RecruitmentAlertch',
  message_text TEXT NOT NULL,
  target_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'sending', 'sent', 'failed', 'cancelled')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  next_retry_at TEXT,
  telegram_message_id INTEGER,
  last_error TEXT,
  created_by_id INTEGER,
  created_by TEXT,
  approved_by_id INTEGER,
  approved_by TEXT,
  approved_at TEXT,
  sent_by TEXT,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_telegram_queue_status
  ON telegram_queue(status, next_retry_at, id);

CREATE INDEX IF NOT EXISTS idx_telegram_queue_alert
  ON telegram_queue(alert_id, status);

CREATE TABLE IF NOT EXISTS social_drafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('facebook', 'linkedin', 'x')),
  copy_text TEXT NOT NULL,
  target_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'approved', 'posted', 'rejected', 'archived')),
  verified_snapshot_json TEXT NOT NULL DEFAULT '{}',
  created_by_id INTEGER,
  created_by TEXT,
  approved_by_id INTEGER,
  approved_by TEXT,
  approved_at TEXT,
  rejection_reason TEXT,
  posted_url TEXT,
  posted_by TEXT,
  posted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_social_drafts_platform_status
  ON social_drafts(platform, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_social_drafts_alert
  ON social_drafts(alert_id, platform, status);
