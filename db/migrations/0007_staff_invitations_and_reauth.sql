-- Migration 0007: Staff invitations table (non-super_admin DB check) for Gate 5.
-- Non-destructive & idempotent.

CREATE TABLE IF NOT EXISTS staff_invitations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('administrator', 'editor', 'content_manager', 'read_only')),
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  invited_by_id INTEGER NOT NULL,
  invited_by_username TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL,
  accepted_user_id INTEGER,
  accepted_at TEXT,
  revoked_by_id INTEGER,
  revoked_by_username TEXT,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_email_status
  ON staff_invitations(email, status);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_token_hash
  ON staff_invitations(token_hash);

CREATE INDEX IF NOT EXISTS idx_staff_invitations_status_expires
  ON staff_invitations(status, expires_at);
