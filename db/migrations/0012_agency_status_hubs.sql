-- RecruitmentAlert Migration 0012: Database-backed Agency & Candidate Status Hubs
-- Additive & idempotent. `content_versions` CHECK constraint upgrade for
-- `agency_status_hub` is safely reconciled by `reconcileAdditiveSchemaColumns()`.

CREATE TABLE IF NOT EXISTS agency_status_hubs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agency_id INTEGER REFERENCES agencies(id) ON DELETE SET NULL,
  agency_slug TEXT NOT NULL UNIQUE,
  checked_date TEXT NOT NULL,
  checked_label TEXT NOT NULL,
  headline TEXT NOT NULL,
  summary TEXT NOT NULL,
  last_exercise TEXT NOT NULL DEFAULT '',
  official_portal_label TEXT NOT NULL DEFAULT '',
  official_portal_url TEXT NOT NULL DEFAULT '',
  how_to_check TEXT NOT NULL DEFAULT '',
  warning TEXT NOT NULL DEFAULT '',
  next_step TEXT NOT NULL DEFAULT '',
  applications_open INTEGER NOT NULL DEFAULT 0,
  fee_answer TEXT,
  status_heading TEXT,
  candidate_hub INTEGER NOT NULL DEFAULT 0,
  candidate_alert_heading TEXT,
  candidate_alert_text TEXT,
  portal_safety_text TEXT,
  closing_safety_text TEXT,
  seo_title TEXT,
  seo_description TEXT,
  guide_links_json TEXT NOT NULL DEFAULT '[]',
  key_dates_json TEXT NOT NULL DEFAULT '[]',
  fees_json TEXT NOT NULL DEFAULT '[]',
  official_links_json TEXT NOT NULL DEFAULT '[]',
  steps_json TEXT NOT NULL DEFAULT '[]',
  cover_image TEXT,
  cover_alt TEXT,
  faqs_json TEXT NOT NULL DEFAULT '[]',
  related_slugs_json TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_agency_status_hubs_slug
  ON agency_status_hubs(agency_slug);

CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_active
  ON agency_status_hubs(is_active, agency_slug);

CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_agency_id
  ON agency_status_hubs(agency_id);
