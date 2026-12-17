-- Migration 0001: Admin sessions, staff MFA, server-enforced RBAC,
-- independent agency domain verification, and shared persistent rate limits.
-- Non-destructive & idempotent.

CREATE TABLE IF NOT EXISTS auth_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  family_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT NOT NULL DEFAULT '',
  ip_address TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  replaced_by_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_family ON auth_sessions(family_id);

CREATE TABLE IF NOT EXISTS staff_mfa (
  user_id INTEGER PRIMARY KEY,
  secret_encrypted TEXT NOT NULL,
  is_enabled INTEGER NOT NULL DEFAULT 0,
  recovery_codes_json TEXT NOT NULL DEFAULT '[]',
  enabled_at TEXT,
  last_used_step INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS staff_roles (
  user_id INTEGER PRIMARY KEY,
  role TEXT NOT NULL,
  assigned_by INTEGER,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS agency_domain_verifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agency_id INTEGER NOT NULL,
  domain TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  submitted_by TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by TEXT,
  reviewed_at TEXT,
  evidence_url TEXT,
  evidence_notes TEXT,
  reason TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(agency_id, domain)
);
CREATE INDEX IF NOT EXISTS idx_adv_agency_status ON agency_domain_verifications(agency_id, status);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  reset_at INTEGER NOT NULL
);
