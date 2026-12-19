-- Gate 7: Durable background jobs & scheduled tasks foundation
CREATE TABLE IF NOT EXISTS scheduled_tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_key TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  job_type TEXT NOT NULL,
  interval_minutes INTEGER NOT NULL DEFAULT 60,
  enabled INTEGER NOT NULL DEFAULT 1,
  payload_json TEXT NOT NULL DEFAULT '{}',
  last_run_at TEXT,
  next_run_at TEXT,
  last_job_id INTEGER,
  last_status TEXT NOT NULL DEFAULT 'never',
  updated_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE TABLE IF NOT EXISTS background_jobs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  job_type TEXT NOT NULL,
  scheduled_task_key TEXT,
  idempotency_key TEXT UNIQUE,
  payload_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'queued',
  priority INTEGER NOT NULL DEFAULT 100,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 3,
  run_after TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  locked_by TEXT,
  locked_at TEXT,
  lease_expires_at TEXT,
  started_at TEXT,
  finished_at TEXT,
  result_json TEXT,
  last_error TEXT,
  triggered_by TEXT NOT NULL DEFAULT 'System',
  created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
  updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);

CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_due
  ON scheduled_tasks(enabled, next_run_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_background_jobs_idempotency
  ON background_jobs(idempotency_key);

CREATE INDEX IF NOT EXISTS idx_background_jobs_due
  ON background_jobs(status, run_after, priority, id);

CREATE INDEX IF NOT EXISTS idx_background_jobs_lease
  ON background_jobs(status, lease_expires_at);

CREATE INDEX IF NOT EXISTS idx_background_jobs_task
  ON background_jobs(scheduled_task_key, created_at);
