-- Migration 0018: Phase 4 Gate 2 — Dynamic SEO Config, Sitemap Controls, IndexNow & Cover Prompt Templates
-- Additive and idempotent.

CREATE TABLE IF NOT EXISTS seo_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  robots_txt TEXT NOT NULL,
  llms_txt TEXT NOT NULL,
  sitemap_include_jobs INTEGER NOT NULL DEFAULT 1,
  sitemap_include_agencies INTEGER NOT NULL DEFAULT 1,
  sitemap_include_blog INTEGER NOT NULL DEFAULT 1,
  sitemap_include_state_hubs INTEGER NOT NULL DEFAULT 1,
  sitemap_excluded_paths_json TEXT NOT NULL DEFAULT '[]',
  sitemap_priorities_json TEXT NOT NULL DEFAULT '{"home":"1.0","jobs":"0.9","agencies":"0.8","blog":"0.85","state_hubs":"0.8","static":"0.6"}',
  sitemap_changefreqs_json TEXT NOT NULL DEFAULT '{"home":"daily","jobs":"daily","agencies":"weekly","blog":"weekly","state_hubs":"daily","static":"monthly"}',
  last_sitemap_generated_at TEXT,
  last_sitemap_url_count INTEGER NOT NULL DEFAULT 0,
  indexnow_enabled INTEGER NOT NULL DEFAULT 0,
  indexnow_host TEXT NOT NULL DEFAULT 'www.recruitmentalert.com.ng',
  indexnow_last_submitted_at TEXT,
  indexnow_last_status TEXT,
  indexnow_last_url_count INTEGER NOT NULL DEFAULT 0,
  google_verification_code TEXT NOT NULL DEFAULT 'kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk',
  bing_verification_code TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT 'System',
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE TABLE IF NOT EXISTS cover_prompt_templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  template_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  target_kind TEXT NOT NULL CHECK (target_kind IN ('job-cover', 'blog-cover', 'both')),
  style_preset TEXT NOT NULL DEFAULT 'clean-flat-editorial',
  prompt_template TEXT NOT NULL,
  title_template TEXT NOT NULL DEFAULT '{{agency_name}} Recruitment {{year}}',
  accent_color TEXT NOT NULL DEFAULT '#0a5c38',
  bg_color TEXT NOT NULL DEFAULT '#f8f9fa',
  is_active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_cover_prompt_templates_kind
  ON cover_prompt_templates(target_kind, is_active, template_key);
