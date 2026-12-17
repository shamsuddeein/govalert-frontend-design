-- Migration 0000: Complete baseline schema for RecruitmentAlert (SQLite / Turso libSQL)
-- Safe and idempotent: uses CREATE TABLE IF NOT EXISTS / CREATE INDEX IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS agencies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  acronym TEXT NOT NULL,
  official_domains TEXT,
  logo_url TEXT,
  category TEXT NOT NULL DEFAULT 'OTHER',
  is_active INTEGER NOT NULL DEFAULT 1,
  description TEXT,
  subscriber_count INTEGER NOT NULL DEFAULT 0,
  total_alerts_sent INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  slug TEXT NOT NULL UNIQUE,
  avg_confidence_score INTEGER NOT NULL DEFAULT 90,
  false_positives INTEGER NOT NULL DEFAULT 0,
  scam_domains_blocked INTEGER NOT NULL DEFAULT 0,
  vetted_score INTEGER NOT NULL DEFAULT 100
);
CREATE INDEX IF NOT EXISTS idx_agencies_slug ON agencies(slug);
CREATE INDEX IF NOT EXISTS idx_agencies_category ON agencies(category);

CREATE TABLE IF NOT EXISTS portals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  scrape_method TEXT NOT NULL DEFAULT 'REQUESTS',
  check_interval_minutes INTEGER NOT NULL DEFAULT 30,
  is_active INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'unknown',
  last_checked_at TEXT,
  last_successful_check_at TEXT,
  last_change_detected_at TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  uptime_percentage REAL NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  agency_id INTEGER REFERENCES agencies(id) ON DELETE CASCADE,
  confidence INTEGER,
  country TEXT DEFAULT 'NG',
  health_status TEXT DEFAULT 'UNKNOWN',
  poll_interval INTEGER,
  priority TEXT NOT NULL DEFAULT 'MEDIUM',
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  tags TEXT,
  location_state TEXT DEFAULT 'Federal'
);
CREATE INDEX IF NOT EXISTS idx_portals_agency ON portals(agency_id);
CREATE INDEX IF NOT EXISTS idx_portals_status ON portals(status);
CREATE INDEX IF NOT EXISTS idx_portals_last_checked ON portals(last_checked_at);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL DEFAULT 'RECRUITMENT_OPEN',
  title TEXT NOT NULL,
  positions TEXT,
  deadline TEXT,
  location_state TEXT,
  location TEXT,
  description TEXT,
  closing_date TEXT,
  requirements TEXT,
  source_url TEXT NOT NULL,
  content_excerpt TEXT,
  trust_score INTEGER NOT NULL DEFAULT 0,
  ai_classification TEXT NOT NULL DEFAULT 'UNCERTAIN',
  ai_confidence REAL NOT NULL DEFAULT 0.0,
  ai_red_flags TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  is_verified INTEGER NOT NULL DEFAULT 0,
  verified_at TEXT,
  admin_notes TEXT,
  recipients_count INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  report_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  agency_id INTEGER REFERENCES agencies(id) ON DELETE CASCADE,
  portal_id INTEGER REFERENCES portals(id) ON DELETE SET NULL,
  verified_by_id INTEGER,
  recruitment_event_id INTEGER,
  trust_score_overridden_at TEXT,
  trust_score_overridden_by_id INTEGER,
  decision_source TEXT DEFAULT 'AI_ASSISTED',
  trust_category TEXT,
  cover_image_url TEXT,
  apply_url TEXT,
  original_published_date TEXT,
  last_checked_at TEXT,
  positions_summary TEXT,
  intro TEXT
);
CREATE INDEX IF NOT EXISTS idx_alerts_agency ON alerts(agency_id);
CREATE INDEX IF NOT EXISTS idx_alerts_status ON alerts(status);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at);

CREATE TABLE IF NOT EXISTS recruitment_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL DEFAULT 'RECRUITMENT_OPEN',
  content_hash TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  portal_id INTEGER REFERENCES portals(id),
  status TEXT NOT NULL DEFAULT 'NEW',
  title TEXT,
  deadline TEXT,
  positions TEXT,
  fingerprint TEXT,
  previous_event_id INTEGER
);

CREATE TABLE IF NOT EXISTS snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  content_hash TEXT NOT NULL,
  raw_content TEXT,
  status_code INTEGER NOT NULL DEFAULT 200,
  response_time_ms INTEGER NOT NULL DEFAULT 0,
  scrape_method_used TEXT DEFAULT 'REQUESTS',
  has_change INTEGER NOT NULL DEFAULT 0,
  triggered_alert INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  portal_id INTEGER REFERENCES portals(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS blog_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT,
  category TEXT DEFAULT 'Verification Guide',
  author TEXT DEFAULT 'RecruitmentAlert Editorial',
  read_time TEXT DEFAULT '4 min read',
  is_published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  body TEXT,
  meta_description TEXT,
  published_date TEXT,
  reading_time INTEGER DEFAULT 4,
  content TEXT,
  cover_image_url TEXT
);

CREATE TABLE IF NOT EXISTS media_assets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  owner_key TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  byte_size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_kind_key ON media_assets(kind, owner_key);

CREATE TABLE IF NOT EXISTS keyword_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  query_text TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_matched_at TEXT
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  details TEXT,
  actor TEXT DEFAULT 'System',
  ip_address TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS institutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  abbreviation TEXT,
  slug TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  category_order INTEGER NOT NULL,
  ownership TEXT,
  institution_type TEXT,
  state TEXT,
  lga TEXT,
  city TEXT,
  official_website TEXT,
  recruitment_url TEXT,
  recruitment_status TEXT NOT NULL DEFAULT 'unknown',
  source_url TEXT NOT NULL,
  source_name TEXT,
  last_checked_at TEXT,
  agency_slug TEXT,
  logo_url TEXT,
  review_status TEXT NOT NULL DEFAULT 'pending',
  quality_score INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_institutions_category ON institutions(category_order);
CREATE INDEX IF NOT EXISTS idx_institutions_state ON institutions(state);
CREATE INDEX IF NOT EXISTS idx_institutions_review ON institutions(review_status);

CREATE TABLE IF NOT EXISTS auth_user (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  first_name TEXT NOT NULL DEFAULT '',
  last_name TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  is_staff INTEGER NOT NULL DEFAULT 0,
  is_superuser INTEGER NOT NULL DEFAULT 0,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login TEXT,
  date_joined TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS web_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  phone TEXT DEFAULT '',
  categories_of_interest TEXT DEFAULT '[]',
  auth_provider TEXT DEFAULT 'email',
  google_sub TEXT DEFAULT '',
  email_alerts_enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS web_users_saved_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  webuser_id INTEGER NOT NULL,
  alert_id INTEGER NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_saved_jobs_user_alert ON web_users_saved_jobs(webuser_id, alert_id);

CREATE TABLE IF NOT EXISTS web_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  alert_id INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  notification_type TEXT NOT NULL DEFAULT 'NEW_JOB',
  target_url TEXT NOT NULL DEFAULT '',
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_web_notif_user ON web_notifications(user_id, is_read);
CREATE UNIQUE INDEX IF NOT EXISTS idx_web_notifications_user_alert ON web_notifications(user_id, alert_id) WHERE alert_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  telegram_id INTEGER UNIQUE,
  username TEXT,
  first_name TEXT,
  last_name TEXT,
  state TEXT NOT NULL DEFAULT 'ACTIVE',
  is_admin INTEGER NOT NULL DEFAULT 0,
  receive_alerts INTEGER NOT NULL DEFAULT 1,
  is_active INTEGER NOT NULL DEFAULT 1,
  joined_at TEXT DEFAULT CURRENT_TIMESTAMP,
  last_active_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS email_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alert_id INTEGER,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  error_detail TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_email_deliveries_status ON email_deliveries(status, alert_id);

CREATE TABLE IF NOT EXISTS analytics_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event TEXT NOT NULL,
  path TEXT NOT NULL,
  session_hash TEXT,
  visitor_hash TEXT,
  source TEXT,
  referrer_host TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  job_slug TEXT,
  category TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS analytics_events_created_idx ON analytics_events(created_at, event);

CREATE TABLE IF NOT EXISTS content_migrations (
  name TEXT PRIMARY KEY,
  detail TEXT,
  applied_at TEXT NOT NULL
);
