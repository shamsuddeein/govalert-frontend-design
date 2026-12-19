-- Migration 0005: Typed operational settings, safe feature flags, and immutable version history.
-- Additive, non-destructive, idempotent, and safe to execute repeatedly via executeMultiple().
-- Production secrets MUST NEVER be stored in these tables (enforced by server-side allowlist + secret guard).

CREATE TABLE IF NOT EXISTS app_settings (
  setting_key TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  value_type TEXT NOT NULL,
  value_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  update_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS app_setting_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  setting_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  value_type TEXT NOT NULL,
  value_json TEXT NOT NULL,
  previous_value_json TEXT,
  changed_by TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(setting_key, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_setting_versions_key_ver
  ON app_setting_versions(setting_key, version);
CREATE INDEX IF NOT EXISTS idx_app_setting_versions_key
  ON app_setting_versions(setting_key, id DESC);

CREATE TABLE IF NOT EXISTS feature_flags (
  flag_key TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0,
  rollout_mode TEXT NOT NULL DEFAULT 'off',
  description TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  update_reason TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS feature_flag_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  flag_key TEXT NOT NULL,
  version INTEGER NOT NULL,
  enabled INTEGER NOT NULL,
  rollout_mode TEXT NOT NULL,
  previous_enabled INTEGER,
  previous_rollout_mode TEXT,
  changed_by TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(flag_key, version)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_feature_flag_versions_key_ver
  ON feature_flag_versions(flag_key, version);
CREATE INDEX IF NOT EXISTS idx_feature_flag_versions_key
  ON feature_flag_versions(flag_key, id DESC);

-- Append-only immutability guards on version history tables
CREATE TRIGGER IF NOT EXISTS trg_app_setting_versions_no_update
  BEFORE UPDATE ON app_setting_versions
  BEGIN
    SELECT RAISE(ABORT, 'SETTING_VERSION_HISTORY_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_app_setting_versions_no_delete
  BEFORE DELETE ON app_setting_versions
  BEGIN
    SELECT RAISE(ABORT, 'SETTING_VERSION_HISTORY_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_feature_flag_versions_no_update
  BEFORE UPDATE ON feature_flag_versions
  BEGIN
    SELECT RAISE(ABORT, 'FLAG_VERSION_HISTORY_IMMUTABLE');
  END;

CREATE TRIGGER IF NOT EXISTS trg_feature_flag_versions_no_delete
  BEFORE DELETE ON feature_flag_versions
  BEGIN
    SELECT RAISE(ABORT, 'FLAG_VERSION_HISTORY_IMMUTABLE');
  END;
