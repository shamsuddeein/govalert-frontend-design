-- Phase 5 Gate 5: Active Portal Monitoring & Report-Only Official Link Checker
-- Non-destructive additive migration creating snapshots (if absent on legacy DBs) and link_checks.

CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_hash TEXT NOT NULL,
  raw_content TEXT,
  status_code INTEGER NOT NULL DEFAULT 200,
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  scrape_method_used TEXT DEFAULT 'REQUESTS',
  has_change INTEGER NOT NULL DEFAULT 0,
  triggered_alert INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
  portal_id INTEGER REFERENCES portals(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_snapshots_portal
  ON snapshots(portal_id, created_at, id);

CREATE TABLE IF NOT EXISTS link_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_type TEXT NOT NULL DEFAULT 'alert',
  entity_id INTEGER NOT NULL,
  target_url TEXT NOT NULL,
  check_kind TEXT NOT NULL DEFAULT 'official_link',
  status TEXT NOT NULL,
  http_status INTEGER,
  final_url TEXT,
  redirect_count INTEGER NOT NULL DEFAULT 0,
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  checked_by TEXT NOT NULL DEFAULT 'system',
  checked_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_link_checks_entity
  ON link_checks(entity_type, entity_id, checked_at, id);

CREATE INDEX IF NOT EXISTS idx_link_checks_status
  ON link_checks(status, checked_at, id);
