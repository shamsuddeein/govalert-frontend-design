-- Migration 0014: Phase 3 Workflow Attribution, Verification Evidence & Signed Preview Tokens
-- Additive and idempotent.
--
-- Note: SQLite does not support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
-- New workflow and evidence columns on `alerts` and `blog_posts` are reconciled
-- idempotently by `reconcileAdditiveSchemaColumns()` in `server/schema-migrations.ts`
-- via `PRAGMA table_info(...)`, preserving all existing production rows.

CREATE TABLE IF NOT EXISTS preview_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post')),
  entity_id INTEGER NOT NULL,
  created_by_id INTEGER,
  created_by TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  last_accessed_at TEXT,
  access_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_preview_tokens_hash
  ON preview_tokens(token_hash);

CREATE INDEX IF NOT EXISTS idx_preview_tokens_entity
  ON preview_tokens(entity_type, entity_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_preview_tokens_expires
  ON preview_tokens(expires_at, revoked_at);
