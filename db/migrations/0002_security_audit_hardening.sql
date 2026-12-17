-- Security audit hardening. Apply only after Preview validation and backup.
-- SQLite cannot add most FK/CHECK constraints in place; schema.ts declares them for rebuilt DBs.
-- pending_secret_encrypted is added idempotently by runtime schema ensure (SQLite ALTER has no IF NOT EXISTS).
CREATE UNIQUE INDEX IF NOT EXISTS idx_web_notifications_user_alert ON web_notifications(user_id, alert_id) WHERE alert_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_deliveries_alert_email ON email_deliveries(alert_id, email) WHERE alert_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_push_user_active ON push_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
