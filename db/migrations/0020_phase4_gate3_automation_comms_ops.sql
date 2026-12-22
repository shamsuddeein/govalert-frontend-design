-- Migration 0020: Phase 4 Gate 3 — Scoped Draft-Only API Keys, Signed Outbound Webhooks,
-- Webhook Delivery Logs, and Notification Templates
-- Additive and idempotent.

CREATE TABLE IF NOT EXISTS admin_api_keys (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key_prefix TEXT NOT NULL,
  key_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  allowed_ips_json TEXT NOT NULL DEFAULT '[]',
  rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
  created_by TEXT NOT NULL,
  revoked_at TEXT,
  revoked_by TEXT,
  expires_at TEXT,
  last_used_at TEXT,
  last_used_ip TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_admin_api_keys_prefix
  ON admin_api_keys(key_prefix, revoked_at);

CREATE TABLE IF NOT EXISTS outbound_webhooks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  target_url TEXT NOT NULL,
  events_json TEXT NOT NULL DEFAULT '[]',
  secret_encrypted TEXT NOT NULL,
  secret_prefix TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  last_triggered_at TEXT,
  last_status TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_outbound_webhooks_active
  ON outbound_webhooks(is_active, id);

CREATE TABLE IF NOT EXISTS webhook_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  webhook_id INTEGER NOT NULL REFERENCES outbound_webhooks(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (
    event_type IN ('job.published', 'job.expired', 'blog.published', 'agency.status_changed')
  ),
  idempotency_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  signature_header TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'delivered', 'failed', 'dead_letter')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  response_status INTEGER,
  response_body TEXT,
  last_error TEXT,
  next_retry_at TEXT,
  delivered_at TEXT,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_deliveries_idem
  ON webhook_deliveries(webhook_id, idempotency_key);
CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status
  ON webhook_deliveries(status, next_retry_at, id DESC);

CREATE TABLE IF NOT EXISTS notification_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_key TEXT NOT NULL UNIQUE,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'push', 'telegram', 'whatsapp')),
  name TEXT NOT NULL,
  subject_template TEXT NOT NULL DEFAULT '',
  body_template TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_notification_templates_channel
  ON notification_templates(channel, is_active, template_key);
