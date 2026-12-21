-- Migration 0019: Phase 4 Gate 2A — Institutions Governance + Unified Taxonomies
-- Additive and idempotent. Additive columns on `institutions` (accreditation_notes,
-- is_published) are safely added in reconcileAdditiveSchemaColumns via PRAGMA table_info.

CREATE TABLE IF NOT EXISTS taxonomies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  taxonomy_type TEXT NOT NULL CHECK (
    taxonomy_type IN (
      'job_category',
      'agency_category',
      'state',
      'lga',
      'qualification',
      'job_type',
      'blog_category',
      'blog_tag'
    )
  ),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  parent_slug TEXT,
  description TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  hub_intro TEXT NOT NULL DEFAULT '',
  icon_name TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 100,
  is_active INTEGER NOT NULL DEFAULT 1,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_taxonomies_type_slug
  ON taxonomies(taxonomy_type, slug);

CREATE INDEX IF NOT EXISTS idx_taxonomies_type_active_order
  ON taxonomies(taxonomy_type, is_active, sort_order, name);
