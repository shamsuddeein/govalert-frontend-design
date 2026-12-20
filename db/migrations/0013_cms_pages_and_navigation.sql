-- RecruitmentAlert Migration 0013: Database-backed CMS Pages, FAQ, Homepage, SEO Hubs & Navigation/Footer
-- Additive & idempotent. `content_versions` CHECK constraint upgrade for
-- `cms_page` is safely reconciled by `reconcileAdditiveSchemaColumns()`.

CREATE TABLE IF NOT EXISTS cms_pages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  page_key TEXT NOT NULL UNIQUE,
  page_type TEXT NOT NULL DEFAULT 'page',
  route_path TEXT NOT NULL DEFAULT '/',
  nav_label TEXT NOT NULL DEFAULT '',
  eyebrow TEXT NOT NULL DEFAULT '',
  headline TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  content_json TEXT NOT NULL DEFAULT '{}',
  is_active INTEGER NOT NULL DEFAULT 1,
  checked_date TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cms_pages_key
  ON cms_pages(page_key);

CREATE INDEX IF NOT EXISTS idx_cms_pages_type_active
  ON cms_pages(page_type, is_active, page_key);
