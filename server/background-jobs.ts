import crypto from "node:crypto";
import type { Client, ResultSet, Row } from "@libsql/client";

export const SUPPORTED_JOB_TYPES = [
  "email_retry_queued",
  "media_usage_reconcile",
  "expired_invites_cleanup",
  "session_rate_limit_prune",
  "portal_health_digest",
  "portal_health_checks",
  "link_check_official_urls",
  "job_scheduled_publish",
  "blog_scheduled_publish",
  "job_auto_expire",
  "job_deadline_reminders",
  "notification_queue_drain",
  "backup_snapshot_record",
  "full_backup_upload",
] as const;

export type BackgroundJobType = (typeof SUPPORTED_JOB_TYPES)[number];

export const BACKGROUND_JOB_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "dead_letter",
  "cancelled",
] as const;

export type BackgroundJobStatus = (typeof BACKGROUND_JOB_STATUSES)[number];

export interface BackgroundJobRecord {
  id: number;
  jobType: BackgroundJobType;
  scheduledTaskKey: string | null;
  idempotencyKey: string | null;
  payload: Record<string, unknown>;
  status: BackgroundJobStatus;
  priority: number;
  attempts: number;
  maxAttempts: number;
  runAfter: string;
  lockedBy: string | null;
  lockedAt: string | null;
  leaseExpiresAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  result: Record<string, unknown> | null;
  lastError: string | null;
  triggeredBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScheduledTaskRecord {
  id: number;
  taskKey: string;
  name: string;
  description: string;
  jobType: BackgroundJobType;
  intervalMinutes: number;
  enabled: boolean;
  payload: Record<string, unknown>;
  lastRunAt: string | null;
  nextRunAt: string | null;
  lastJobId: number | null;
  lastStatus: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BackgroundJobStats {
  total: number;
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  deadLetter: number;
  cancelled: number;
  staleLeases: number;
}

export interface DefaultScheduledTaskSpec {
  taskKey: string;
  name: string;
  description: string;
  jobType: BackgroundJobType;
  intervalMinutes: number;
  enabled: boolean;
  payload: Record<string, unknown>;
}

export const DEFAULT_SCHEDULED_TASKS: readonly DefaultScheduledTaskSpec[] = [
  {
    taskKey: "email-delivery-retry",
    name: "Retry Queued & Failed Email Deliveries",
    description:
      "Claims up to 50 pending, queued, or failed subscriber emails in email_deliveries and dispatches via Resend.",
    jobType: "email_retry_queued",
    intervalMinutes: 15,
    enabled: true,
    payload: { limit: 50 },
  },
  {
    taskKey: "media-usage-reconcile",
    name: "Reconcile Media Asset Usages",
    description:
      "Scans live alerts, blog posts, agencies, and institutions to keep media_usages accurate.",
    jobType: "media_usage_reconcile",
    intervalMinutes: 360,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "expired-invites-cleanup",
    name: "Expire Overdue Staff Invitations",
    description:
      "Marks pending staff invitations past expires_at as expired so stale onboarding tokens cannot linger.",
    jobType: "expired_invites_cleanup",
    intervalMinutes: 60,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "session-rate-limit-prune",
    name: "Prune Expired Sessions & Rate Limits",
    description:
      "Deletes stale auth_sessions past expires_at and expired rate_limits buckets to keep SQLite compact.",
    jobType: "session_rate_limit_prune",
    intervalMinutes: 60,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "portal-health-digest",
    name: "Compute Portal & Operations Health Digest",
    description:
      "Records an internal diagnostic snapshot of active alerts, open deadlines, and agency counts without external broadcast.",
    jobType: "portal_health_digest",
    intervalMinutes: 1440,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "portal-health-monitor",
    name: "Active Portal Health Monitoring Sweep",
    description:
      "Performs SSRF-safe bounded HTTPS checks across active agency portals and records snapshot latency, change hashes, and health status.",
    jobType: "portal_health_checks",
    intervalMinutes: 360,
    enabled: true,
    payload: { limit: 15 },
  },
  {
    taskKey: "official-link-check-sweep",
    name: "Report-Only Official Link Checker",
    description:
      "Checks published recruitment official/apply URLs cleanly (report-only; never auto-unpublishes listings) and logs broken or redirected targets.",
    jobType: "link_check_official_urls",
    intervalMinutes: 720,
    enabled: true,
    payload: { limit: 20 },
  },
  {
    taskKey: "scheduled-publish-jobs",
    name: "Publish Scheduled Job Notices",
    description:
      "Re-checks trust gates & reviewer separation on scheduled job notices whose publish timestamp has arrived (never auto-broadcasts Telegram).",
    jobType: "job_scheduled_publish",
    intervalMinutes: 15,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "scheduled-publish-blogs",
    name: "Publish Scheduled Blog Guides",
    description:
      "Re-checks em-dash, cover & reviewer separation on scheduled blog drafts whose publish timestamp has arrived.",
    jobType: "blog_scheduled_publish",
    intervalMinutes: 15,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "auto-expire-closed-jobs",
    name: "Auto-Expire Past-Deadline Job Notices",
    description:
      "Marks open approved job alerts whose Africa/Lagos closing_date has passed as RECRUITMENT_CLOSED / expired idempotently.",
    jobType: "job_auto_expire",
    intervalMinutes: 60,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "deadline-reminders-sweep",
    name: "Send Closing-Date Reminders (6, 3, 1 Days)",
    description:
      "Sends deduplicated in-app & Resend email deadline reminders to saved/keyword subscribers without external Telegram broadcast.",
    jobType: "job_deadline_reminders",
    intervalMinutes: 360,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "notification-queue-drain",
    name: "Drain Due Email Notification Deliveries",
    description:
      "Retries due email deliveries with exponential backoff and moves exhausted rows to dead-letter; pauses automatically when RESEND_API_KEY is missing.",
    jobType: "notification_queue_drain",
    intervalMinutes: 15,
    enabled: true,
    payload: { limit: 50 },
  },
  {
    taskKey: "daily-backup-snapshot",
    name: "Record Daily Database Backup Snapshot",
    description:
      "Computes redacted table counts and SHA-256 backup verification digest into backup_snapshots without exposing secrets.",
    jobType: "backup_snapshot_record",
    intervalMinutes: 1440,
    enabled: true,
    payload: {},
  },
  {
    taskKey: "daily-full-encrypted-backup",
    name: "Upload Daily Full Encrypted Backup",
    description:
      "Builds the full database backup (people/settings included), encrypts it with AES-256-GCM and uploads it to the separate private R2 backup bucket. Reports skipped_not_configured until backup env is set.",
    jobType: "full_backup_upload",
    intervalMinutes: 1440,
    enabled: true,
    payload: {},
  },
];

export class BackgroundJobError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = "BackgroundJobError";
    this.code = code;
    this.status = status;
  }
}

export type JobExecutionHandler = (
  payload: Record<string, unknown>,
  job: BackgroundJobRecord,
) => Promise<Record<string, unknown>>;

export type JobHandlerMap = Partial<Record<BackgroundJobType, JobExecutionHandler>>;

const JOB_TYPE_SET = new Set<string>(SUPPORTED_JOB_TYPES);

export function isSupportedJobType(value: string): value is BackgroundJobType {
  return JOB_TYPE_SET.has(value);
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function parseNullableJsonObject(raw: unknown): Record<string, unknown> | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return { value: parsed };
  } catch {
    return { raw };
  }
}

function strOrNull(val: unknown): string | null {
  return typeof val === "string" && val.length > 0 ? val : null;
}

function numOrNull(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function mapJobRow(row: Row): BackgroundJobRecord {
  const rawType = String(row.job_type ?? "");
  const jobType: BackgroundJobType = isSupportedJobType(rawType)
    ? rawType
    : "portal_health_digest";
  const rawStatus = String(row.status ?? "queued");
  const status = (BACKGROUND_JOB_STATUSES as readonly string[]).includes(rawStatus)
    ? (rawStatus as BackgroundJobStatus)
    : "queued";

  return {
    id: Number(row.id),
    jobType,
    scheduledTaskKey: strOrNull(row.scheduled_task_key),
    idempotencyKey: strOrNull(row.idempotency_key),
    payload: parseJsonObject(row.payload_json),
    status,
    priority: Number(row.priority ?? 100),
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 3),
    runAfter: String(row.run_after ?? ""),
    lockedBy: strOrNull(row.locked_by),
    lockedAt: strOrNull(row.locked_at),
    leaseExpiresAt: strOrNull(row.lease_expires_at),
    startedAt: strOrNull(row.started_at),
    finishedAt: strOrNull(row.finished_at),
    result: parseNullableJsonObject(row.result_json),
    lastError: strOrNull(row.last_error),
    triggeredBy: String(row.triggered_by ?? "System"),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function mapScheduleRow(row: Row): ScheduledTaskRecord {
  const rawType = String(row.job_type ?? "");
  const jobType: BackgroundJobType = isSupportedJobType(rawType)
    ? rawType
    : "portal_health_digest";

  return {
    id: Number(row.id),
    taskKey: String(row.task_key),
    name: String(row.name),
    description: String(row.description ?? ""),
    jobType,
    intervalMinutes: Number(row.interval_minutes ?? 60),
    enabled: Number(row.enabled ?? 1) === 1,
    payload: parseJsonObject(row.payload_json),
    lastRunAt: strOrNull(row.last_run_at),
    nextRunAt: strOrNull(row.next_run_at),
    lastJobId: numOrNull(row.last_job_id),
    lastStatus: String(row.last_status ?? "never"),
    updatedBy: String(row.updated_by ?? "System"),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function isSqliteBusyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code ?? "")
      : "";
  return (
    code === "SQLITE_BUSY" ||
    msg.includes("SQLITE_BUSY") ||
    msg.toLowerCase().includes("database is locked")
  );
}

const clientWriteQueue = new WeakMap<Client, Promise<unknown>>();

async function withBusyRetry<T>(fn: () => Promise<T>, maxRetries = 5): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      if (!isSqliteBusyError(err) || attempt > maxRetries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 15 * attempt));
    }
  }
}

async function withClientWriteRetry<T>(dbClient: Client, fn: () => Promise<T>): Promise<T> {
  const prev = clientWriteQueue.get(dbClient) ?? Promise.resolve();
  const task = prev.catch(() => undefined).then(() => withBusyRetry(fn));
  clientWriteQueue.set(dbClient, task);
  return task;
}

export function computeBackoffSeconds(attempts: number): number {
  const safeAttempts = Math.max(1, attempts);
  return Math.min(3600, 30 * 2 ** (safeAttempts - 1));
}

export function verifyCronAuthorization(
  authorizationHeader: string | null | undefined,
  configuredSecret: string | undefined,
): { ok: true } | { ok: false; status: number; code: string; error: string } {
  const secret = (configuredSecret ?? "").trim();
  if (secret.length < 16) {
    return {
      ok: false,
      status: 503,
      code: "CRON_SECRET_NOT_CONFIGURED",
      error: "Internal cron endpoint is disabled because CRON_SECRET is not configured.",
    };
  }
  const header = (authorizationHeader ?? "").trim();
  if (!header.toLowerCase().startsWith("bearer ")) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      error: "Missing Bearer authorization token.",
    };
  }
  const provided = header.slice(7).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(secret, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return {
      ok: false,
      status: 401,
      code: "UNAUTHORIZED",
      error: "Invalid cron authorization token.",
    };
  }
  return { ok: true };
}

export async function ensureScheduledTasksSeeded(
  dbClient: Client,
  now: Date = new Date(),
): Promise<void> {
  const nowIso = now.toISOString();
  await withClientWriteRetry(dbClient, async () => {
    for (const spec of DEFAULT_SCHEDULED_TASKS) {
      // Backup tasks are due on first seed so protection starts day one
      // instead of 24h after deploy; full backup handler reports
      // skipped_not_configured until private bucket env is set.
      const nextRunIso = new Date(
        spec.taskKey === "daily-backup-snapshot" ||
          spec.taskKey === "daily-full-encrypted-backup"
          ? now.getTime()
          : now.getTime() + spec.intervalMinutes * 60_000,
      ).toISOString();
      await dbClient.execute({
        sql: `INSERT OR IGNORE INTO scheduled_tasks (
                task_key, name, description, job_type, interval_minutes, enabled,
                payload_json, next_run_at, last_status, updated_by, created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'never', 'System', ?, ?)`,
        args: [
          spec.taskKey,
          spec.name,
          spec.description,
          spec.jobType,
          spec.intervalMinutes,
          spec.enabled ? 1 : 0,
          JSON.stringify(spec.payload),
          nextRunIso,
          nowIso,
          nowIso,
        ],
      });
    }
  });
}

export interface EnqueueBackgroundJobInput {
  jobType: string;
  idempotencyKey?: string | null;
  payload?: Record<string, unknown>;
  priority?: number;
  maxAttempts?: number;
  runAfter?: string | Date;
  triggeredBy?: string;
  scheduledTaskKey?: string | null;
  now?: Date;
}

export async function enqueueBackgroundJob(
  dbClient: Client,
  input: EnqueueBackgroundJobInput,
): Promise<{ job: BackgroundJobRecord; deduplicated: boolean }> {
  const jobType = String(input.jobType ?? "").trim();
  if (!isSupportedJobType(jobType)) {
    throw new BackgroundJobError(
      "INVALID_JOB_TYPE",
      `Unsupported background job type '${jobType}'. Allowed: ${SUPPORTED_JOB_TYPES.join(", ")}`,
      400,
    );
  }

  const rawPayload = input.payload ?? {};
  if (typeof rawPayload !== "object" || rawPayload === null || Array.isArray(rawPayload)) {
    throw new BackgroundJobError(
      "INVALID_PAYLOAD",
      "Job payload must be a plain JSON object.",
      400,
    );
  }
  const payloadJson = JSON.stringify(rawPayload);
  if (Buffer.byteLength(payloadJson, "utf8") > 32768) {
    throw new BackgroundJobError(
      "PAYLOAD_TOO_LARGE",
      "Job payload exceeds 32 KB limit.",
      400,
    );
  }

  const priority =
    input.priority !== undefined ? Math.trunc(Number(input.priority)) : 100;
  if (!Number.isFinite(priority) || priority < 1 || priority > 1000) {
    throw new BackgroundJobError(
      "INVALID_PRIORITY",
      "Priority must be an integer between 1 and 1000.",
      400,
    );
  }

  const maxAttempts =
    input.maxAttempts !== undefined ? Math.trunc(Number(input.maxAttempts)) : 3;
  if (!Number.isFinite(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    throw new BackgroundJobError(
      "INVALID_MAX_ATTEMPTS",
      "maxAttempts must be an integer between 1 and 10.",
      400,
    );
  }

  let idempotencyKey: string | null = null;
  if (typeof input.idempotencyKey === "string") {
    const trimmed = input.idempotencyKey.trim();
    if (trimmed.length > 0) {
      if (trimmed.length > 180) {
        throw new BackgroundJobError(
          "INVALID_IDEMPOTENCY_KEY",
          "idempotencyKey must be at most 180 characters.",
          400,
        );
      }
      idempotencyKey = trimmed;
    }
  }

  const now = input.now ?? new Date();
  const nowIso = now.toISOString();
  let runAfterIso = nowIso;
  if (input.runAfter instanceof Date) {
    if (Number.isNaN(input.runAfter.getTime())) {
      throw new BackgroundJobError("INVALID_RUN_AFTER", "Invalid runAfter date.", 400);
    }
    runAfterIso = input.runAfter.toISOString();
  } else if (typeof input.runAfter === "string" && input.runAfter.trim()) {
    const parsed = new Date(input.runAfter.trim());
    if (Number.isNaN(parsed.getTime())) {
      throw new BackgroundJobError("INVALID_RUN_AFTER", "Invalid runAfter timestamp.", 400);
    }
    runAfterIso = parsed.toISOString();
  }

  const triggeredBy = String(input.triggeredBy ?? "System").trim().slice(0, 120) || "System";
  const scheduledTaskKey =
    typeof input.scheduledTaskKey === "string" && input.scheduledTaskKey.trim()
      ? input.scheduledTaskKey.trim().slice(0, 120)
      : null;

  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      if (idempotencyKey !== null) {
        const ins = await tx.execute({
          sql: `INSERT INTO background_jobs (
                  job_type, scheduled_task_key, idempotency_key, payload_json, status,
                  priority, attempts, max_attempts, run_after, triggered_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, 'queued', ?, 0, ?, ?, ?, ?, ?)
                ON CONFLICT(idempotency_key) DO NOTHING
                RETURNING *`,
          args: [
            jobType,
            scheduledTaskKey,
            idempotencyKey,
            payloadJson,
            priority,
            maxAttempts,
            runAfterIso,
            triggeredBy,
            nowIso,
            nowIso,
          ],
        });
        if (ins.rows.length > 0) {
          await tx.commit();
          return { job: mapJobRow(ins.rows[0]), deduplicated: false };
        }
        const existing = await tx.execute({
          sql: `SELECT * FROM background_jobs WHERE idempotency_key = ? LIMIT 1`,
          args: [idempotencyKey],
        });
        await tx.commit();
        if (existing.rows.length > 0) {
          return { job: mapJobRow(existing.rows[0]), deduplicated: true };
        }
        throw new BackgroundJobError(
          "IDEMPOTENCY_LOOKUP_FAILED",
          "Failed to resolve idempotent background job.",
          500,
        );
      }

      const ins = await tx.execute({
        sql: `INSERT INTO background_jobs (
                job_type, scheduled_task_key, idempotency_key, payload_json, status,
                priority, attempts, max_attempts, run_after, triggered_by, created_at, updated_at
              ) VALUES (?, ?, NULL, ?, 'queued', ?, 0, ?, ?, ?, ?, ?)
              RETURNING *`,
        args: [
          jobType,
          scheduledTaskKey,
          payloadJson,
          priority,
          maxAttempts,
          runAfterIso,
          triggeredBy,
          nowIso,
          nowIso,
        ],
      });
      await tx.commit();
      return { job: mapJobRow(ins.rows[0]), deduplicated: false };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function claimNextDueJob(
  dbClient: Client,
  workerId: string,
  options: { leaseSeconds?: number; now?: Date } = {},
): Promise<BackgroundJobRecord | null> {
  const safeWorkerId = workerId.trim() || `worker-${crypto.randomUUID()}`;
  const leaseSeconds = Math.max(5, Math.min(3600, options.leaseSeconds ?? 120));
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const leaseExpiresIso = new Date(now.getTime() + leaseSeconds * 1000).toISOString();

  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      // Dead-letter any expired running leases that have already exhausted max_attempts
      await tx.execute({
        sql: `UPDATE background_jobs
              SET status = 'dead_letter',
                  locked_by = NULL,
                  locked_at = NULL,
                  lease_expires_at = NULL,
                  finished_at = ?,
                  last_error = COALESCE(last_error, 'Worker lease expired after max attempts'),
                  updated_at = ?
              WHERE status = 'running'
                AND lease_expires_at IS NOT NULL
                AND lease_expires_at <= ?
                AND attempts >= max_attempts`,
        args: [nowIso, nowIso, nowIso],
      });

      const candidate = await tx.execute({
        sql: `SELECT id FROM background_jobs
              WHERE (
                (status = 'queued' AND run_after <= ?)
                OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ? AND attempts < max_attempts)
              )
              ORDER BY priority ASC, id ASC
              LIMIT 1`,
        args: [nowIso, nowIso],
      });

      if (candidate.rows.length === 0) {
        await tx.commit();
        return null;
      }

      const targetId = Number(candidate.rows[0].id);
      const claimed = await tx.execute({
        sql: `UPDATE background_jobs
              SET status = 'running',
                  attempts = attempts + 1,
                  locked_by = ?,
                  locked_at = ?,
                  lease_expires_at = ?,
                  started_at = COALESCE(started_at, ?),
                  updated_at = ?
              WHERE id = ?
                AND (
                  (status = 'queued' AND run_after <= ?)
                  OR (status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ? AND attempts < max_attempts)
                )
              RETURNING *`,
        args: [
          safeWorkerId,
          nowIso,
          leaseExpiresIso,
          nowIso,
          nowIso,
          targetId,
          nowIso,
          nowIso,
        ],
      });

      await tx.commit();
      if (claimed.rows.length === 0) {
        return null;
      }
      return mapJobRow(claimed.rows[0]);
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function completeBackgroundJob(
  dbClient: Client,
  params: {
    jobId: number;
    workerId: string;
    result?: Record<string, unknown>;
    now?: Date;
  },
): Promise<{ updated: boolean; job: BackgroundJobRecord | null }> {
  const nowIso = (params.now ?? new Date()).toISOString();
  const resultJson = JSON.stringify(params.result ?? {});

  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      const updated = await tx.execute({
        sql: `UPDATE background_jobs
              SET status = 'succeeded',
                  locked_by = NULL,
                  locked_at = NULL,
                  lease_expires_at = NULL,
                  finished_at = ?,
                  result_json = ?,
                  last_error = NULL,
                  updated_at = ?
              WHERE id = ?
                AND status = 'running'
                AND locked_by = ?
              RETURNING *`,
        args: [nowIso, resultJson, nowIso, params.jobId, params.workerId],
      });
      if (updated.rows.length === 0) {
        await tx.commit();
        return { updated: false, job: null };
      }
      const mapped = mapJobRow(updated.rows[0]);
      if (mapped.scheduledTaskKey) {
        await tx.execute({
          sql: `UPDATE scheduled_tasks
                SET last_status = 'succeeded', updated_at = ?
                WHERE task_key = ? AND last_job_id = ?`,
          args: [nowIso, mapped.scheduledTaskKey, mapped.id],
        });
      }
      await tx.commit();
      return { updated: true, job: mapped };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function failBackgroundJob(
  dbClient: Client,
  params: {
    jobId: number;
    workerId: string;
    error: string;
    now?: Date;
  },
): Promise<{
  updated: boolean;
  requeued: boolean;
  deadLettered: boolean;
  job: BackgroundJobRecord | null;
}> {
  const now = params.now ?? new Date();
  const nowIso = now.toISOString();
  const errText = String(params.error || "Unknown job failure").slice(0, 2000);

  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      const current = await tx.execute({
        sql: `SELECT * FROM background_jobs
              WHERE id = ? AND status = 'running' AND locked_by = ?
              LIMIT 1`,
        args: [params.jobId, params.workerId],
      });
      if (current.rows.length === 0) {
        await tx.commit();
        return { updated: false, requeued: false, deadLettered: false, job: null };
      }

      const row = current.rows[0];
      const attempts = Number(row.attempts ?? 1);
      const maxAttempts = Number(row.max_attempts ?? 3);
      const shouldRetry = attempts < maxAttempts;
      const nextStatus: BackgroundJobStatus = shouldRetry ? "queued" : "dead_letter";
      const nextRunAfter = shouldRetry
        ? new Date(now.getTime() + computeBackoffSeconds(attempts) * 1000).toISOString()
        : String(row.run_after ?? nowIso);
      const finishedAt = shouldRetry ? null : nowIso;

      const updated = await tx.execute({
        sql: `UPDATE background_jobs
              SET status = ?,
                  run_after = ?,
                  locked_by = NULL,
                  locked_at = NULL,
                  lease_expires_at = NULL,
                  finished_at = ?,
                  last_error = ?,
                  updated_at = ?
              WHERE id = ? AND status = 'running' AND locked_by = ?
              RETURNING *`,
        args: [
          nextStatus,
          nextRunAfter,
          finishedAt,
          errText,
          nowIso,
          params.jobId,
          params.workerId,
        ],
      });

      if (updated.rows.length === 0) {
        await tx.commit();
        return { updated: false, requeued: false, deadLettered: false, job: null };
      }

      const mapped = mapJobRow(updated.rows[0]);
      if (mapped.scheduledTaskKey) {
        await tx.execute({
          sql: `UPDATE scheduled_tasks
                SET last_status = ?, updated_at = ?
                WHERE task_key = ? AND last_job_id = ?`,
          args: [
            shouldRetry ? "retrying" : "dead_letter",
            nowIso,
            mapped.scheduledTaskKey,
            mapped.id,
          ],
        });
      }

      await tx.commit();
      return {
        updated: true,
        requeued: shouldRetry,
        deadLettered: !shouldRetry,
        job: mapped,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function retryBackgroundJob(
  dbClient: Client,
  jobId: number,
  actor: string,
  now: Date = new Date(),
): Promise<{ before: BackgroundJobRecord; after: BackgroundJobRecord }> {
  const nowIso = now.toISOString();
  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      const existing = await tx.execute({
        sql: `SELECT * FROM background_jobs WHERE id = ? LIMIT 1`,
        args: [jobId],
      });
      if (existing.rows.length === 0) {
        throw new BackgroundJobError("JOB_NOT_FOUND", "Background job not found.", 404);
      }
      const before = mapJobRow(existing.rows[0]);
      if (!["failed", "dead_letter", "cancelled"].includes(before.status)) {
        throw new BackgroundJobError(
          "JOB_NOT_RETRYABLE",
          `Cannot retry job in '${before.status}' status. Only failed, dead_letter, or cancelled jobs can be manually retried.`,
          409,
        );
      }
      const updated = await tx.execute({
        sql: `UPDATE background_jobs
              SET status = 'queued',
                  attempts = 0,
                  run_after = ?,
                  locked_by = NULL,
                  locked_at = NULL,
                  lease_expires_at = NULL,
                  finished_at = NULL,
                  last_error = NULL,
                  triggered_by = ?,
                  updated_at = ?
              WHERE id = ? AND status IN ('failed', 'dead_letter', 'cancelled')
              RETURNING *`,
        args: [nowIso, actor.slice(0, 120) || before.triggeredBy, nowIso, jobId],
      });
      if (updated.rows.length === 0) {
        throw new BackgroundJobError(
          "JOB_STATE_CHANGED",
          "Job state changed before retry could complete.",
          409,
        );
      }
      await tx.commit();
      return { before, after: mapJobRow(updated.rows[0]) };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function cancelBackgroundJob(
  dbClient: Client,
  jobId: number,
  actor: string,
  now: Date = new Date(),
): Promise<{ before: BackgroundJobRecord; after: BackgroundJobRecord }> {
  const nowIso = now.toISOString();
  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      const existing = await tx.execute({
        sql: `SELECT * FROM background_jobs WHERE id = ? LIMIT 1`,
        args: [jobId],
      });
      if (existing.rows.length === 0) {
        throw new BackgroundJobError("JOB_NOT_FOUND", "Background job not found.", 404);
      }
      const before = mapJobRow(existing.rows[0]);
      if (before.status !== "queued") {
        throw new BackgroundJobError(
          "JOB_NOT_CANCELLABLE",
          `Only queued jobs can be cancelled (current status: '${before.status}').`,
          409,
        );
      }
      const updated = await tx.execute({
        sql: `UPDATE background_jobs
              SET status = 'cancelled',
                  finished_at = ?,
                  last_error = ?,
                  updated_at = ?
              WHERE id = ? AND status = 'queued'
              RETURNING *`,
        args: [
          nowIso,
          `Cancelled by ${actor.slice(0, 80) || "Admin"}`,
          nowIso,
          jobId,
        ],
      });
      if (updated.rows.length === 0) {
        throw new BackgroundJobError(
          "JOB_STATE_CHANGED",
          "Job state changed before cancellation could apply.",
          409,
        );
      }
      await tx.commit();
      return { before, after: mapJobRow(updated.rows[0]) };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}

export async function enqueueDueScheduledTasks(
  dbClient: Client,
  options: { actor?: string; now?: Date } = {},
): Promise<{
  enqueued: BackgroundJobRecord[];
  deduplicatedCount: number;
  evaluatedTasks: number;
}> {
  const now = options.now ?? new Date();
  const nowIso = now.toISOString();
  const actor = options.actor ?? "CronScheduler";

  await ensureScheduledTasksSeeded(dbClient, now);

  const dueRes = await withClientWriteRetry(dbClient, () =>
    dbClient.execute({
      sql: `SELECT * FROM scheduled_tasks
            WHERE enabled = 1 AND (next_run_at IS NULL OR next_run_at <= ?)
            ORDER BY id ASC`,
      args: [nowIso],
    }),
  );

  const enqueued: BackgroundJobRecord[] = [];
  let deduplicatedCount = 0;

  for (const row of dueRes.rows) {
    const task = mapScheduleRow(row);
    const intervalMs = Math.max(1, task.intervalMinutes) * 60_000;
    const slot = Math.floor(now.getTime() / intervalMs);
    const nextRunIso = new Date((slot + 1) * intervalMs).toISOString();
    const slotKey = `sched:${task.taskKey}:${slot}`;

    const outcome = await withClientWriteRetry(dbClient, async () => {
      const tx = await dbClient.transaction("write");
      try {
        // Guard against concurrent cron ticks advancing the same schedule slot twice
        const advance = await tx.execute({
          sql: `UPDATE scheduled_tasks
                SET next_run_at = ?, updated_at = ?
                WHERE task_key = ? AND enabled = 1 AND (next_run_at IS NULL OR next_run_at <= ?)
                RETURNING task_key`,
          args: [nextRunIso, nowIso, task.taskKey, nowIso],
        });
        if (advance.rows.length === 0) {
          await tx.commit();
          return { inserted: false, job: null as BackgroundJobRecord | null, deduped: true };
        }

        const ins = await tx.execute({
          sql: `INSERT INTO background_jobs (
                  job_type, scheduled_task_key, idempotency_key, payload_json, status,
                  priority, attempts, max_attempts, run_after, triggered_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, 'queued', 50, 0, 3, ?, ?, ?, ?)
                ON CONFLICT(idempotency_key) DO NOTHING
                RETURNING *`,
          args: [
            task.jobType,
            task.taskKey,
            slotKey,
            JSON.stringify(task.payload),
            nowIso,
            actor,
            nowIso,
            nowIso,
          ],
        });

        if (ins.rows.length === 0) {
          await tx.commit();
          return { inserted: false, job: null as BackgroundJobRecord | null, deduped: true };
        }

        const job = mapJobRow(ins.rows[0]);
        await tx.execute({
          sql: `UPDATE scheduled_tasks
                SET last_run_at = ?, last_job_id = ?, last_status = 'queued', updated_at = ?
                WHERE task_key = ?`,
          args: [nowIso, job.id, nowIso, task.taskKey],
        });
        await tx.commit();
        return { inserted: true, job, deduped: false };
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }
    });

    if (outcome.inserted && outcome.job) {
      enqueued.push(outcome.job);
    } else if (outcome.deduped) {
      deduplicatedCount++;
    }
  }

  return {
    enqueued,
    deduplicatedCount,
    evaluatedTasks: dueRes.rows.length,
  };
}

export interface RunWorkerBatchResult {
  workerId: string;
  dueSchedulesEnqueued: number;
  processed: number;
  succeeded: number;
  requeued: number;
  deadLettered: number;
  jobs: Array<{
    id: number;
    jobType: BackgroundJobType;
    status: BackgroundJobStatus;
    attempts: number;
    error: string | null;
  }>;
}

export async function runWorkerBatch(
  dbClient: Client,
  options: {
    workerId?: string;
    maxJobs?: number;
    leaseSeconds?: number;
    includeDueSchedules?: boolean;
    actor?: string;
    handlers: JobHandlerMap;
    now?: Date;
  },
): Promise<RunWorkerBatchResult> {
  const workerId = options.workerId?.trim() || `worker-${crypto.randomUUID()}`;
  const maxJobs = Math.max(1, Math.min(25, options.maxJobs ?? 10));
  const now = options.now ?? new Date();

  let dueSchedulesEnqueued = 0;
  if (options.includeDueSchedules) {
    const schedRes = await enqueueDueScheduledTasks(dbClient, {
      actor: options.actor ?? "CronScheduler",
      now,
    });
    dueSchedulesEnqueued = schedRes.enqueued.length;
  }

  const jobsSummary: RunWorkerBatchResult["jobs"] = [];
  let succeeded = 0;
  let requeued = 0;
  let deadLettered = 0;

  for (let i = 0; i < maxJobs; i++) {
    const job = await claimNextDueJob(dbClient, workerId, {
      leaseSeconds: options.leaseSeconds ?? 120,
      now: new Date(),
    });
    if (!job) break;

    const handler = options.handlers[job.jobType];
    if (!handler) {
      const failRes = await failBackgroundJob(dbClient, {
        jobId: job.id,
        workerId,
        error: `No registered worker handler for jobType '${job.jobType}'.`,
      });
      if (failRes.requeued) requeued++;
      if (failRes.deadLettered) deadLettered++;
      jobsSummary.push({
        id: job.id,
        jobType: job.jobType,
        status: failRes.job?.status ?? "failed",
        attempts: failRes.job?.attempts ?? job.attempts,
        error: failRes.job?.lastError ?? "Missing handler",
      });
      continue;
    }

    try {
      const result = await handler(job.payload, job);
      const compRes = await completeBackgroundJob(dbClient, {
        jobId: job.id,
        workerId,
        result,
      });
      if (compRes.updated) {
        succeeded++;
        jobsSummary.push({
          id: job.id,
          jobType: job.jobType,
          status: compRes.job?.status ?? "succeeded",
          attempts: compRes.job?.attempts ?? job.attempts,
          error: null,
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const failRes = await failBackgroundJob(dbClient, {
        jobId: job.id,
        workerId,
        error: errMsg,
      });
      if (failRes.requeued) requeued++;
      if (failRes.deadLettered) deadLettered++;
      jobsSummary.push({
        id: job.id,
        jobType: job.jobType,
        status: failRes.job?.status ?? "failed",
        attempts: failRes.job?.attempts ?? job.attempts,
        error: failRes.job?.lastError ?? errMsg,
      });
    }
  }

  return {
    workerId,
    dueSchedulesEnqueued,
    processed: jobsSummary.length,
    succeeded,
    requeued,
    deadLettered,
    jobs: jobsSummary,
  };
}

export async function listBackgroundJobs(
  dbClient: Client,
  options: {
    status?: string;
    jobType?: string;
    limit?: number;
    offset?: number;
  } = {},
): Promise<{
  jobs: BackgroundJobRecord[];
  total: number;
  limit: number;
  offset: number;
}> {
  const limit = Math.max(1, Math.min(100, Math.trunc(options.limit ?? 30)));
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));

  const conditions: string[] = [];
  const args: Array<string | number> = [];

  if (options.status && options.status !== "all") {
    conditions.push("status = ?");
    args.push(options.status);
  }
  if (options.jobType && options.jobType !== "all") {
    conditions.push("job_type = ?");
    args.push(options.jobType);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const countRes: ResultSet = await dbClient.execute({
    sql: `SELECT COUNT(*) AS cnt FROM background_jobs ${where}`,
    args,
  });
  const total = Number(countRes.rows[0]?.cnt ?? 0);

  const rowsRes = await dbClient.execute({
    sql: `SELECT * FROM background_jobs ${where} ORDER BY id DESC LIMIT ? OFFSET ?`,
    args: [...args, limit, offset],
  });

  return {
    jobs: rowsRes.rows.map(mapJobRow),
    total,
    limit,
    offset,
  };
}

export async function getBackgroundJobStats(
  dbClient: Client,
  now: Date = new Date(),
): Promise<BackgroundJobStats> {
  const nowIso = now.toISOString();
  const res = await dbClient.execute({
    sql: `SELECT
            COUNT(*) AS total,
            SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) AS queued,
            SUM(CASE WHEN status = 'running' THEN 1 ELSE 0 END) AS running,
            SUM(CASE WHEN status = 'succeeded' THEN 1 ELSE 0 END) AS succeeded,
            SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
            SUM(CASE WHEN status = 'dead_letter' THEN 1 ELSE 0 END) AS dead_letter,
            SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled,
            SUM(CASE WHEN status = 'running' AND lease_expires_at IS NOT NULL AND lease_expires_at <= ? THEN 1 ELSE 0 END) AS stale_leases
          FROM background_jobs`,
    args: [nowIso],
  });
  const r = res.rows[0] ?? {};
  return {
    total: Number(r.total ?? 0),
    queued: Number(r.queued ?? 0),
    running: Number(r.running ?? 0),
    succeeded: Number(r.succeeded ?? 0),
    failed: Number(r.failed ?? 0),
    deadLetter: Number(r.dead_letter ?? 0),
    cancelled: Number(r.cancelled ?? 0),
    staleLeases: Number(r.stale_leases ?? 0),
  };
}

export async function listScheduledTasks(
  dbClient: Client,
): Promise<ScheduledTaskRecord[]> {
  await ensureScheduledTasksSeeded(dbClient);
  const res = await dbClient.execute(
    `SELECT * FROM scheduled_tasks ORDER BY id ASC`,
  );
  return res.rows.map(mapScheduleRow);
}

export async function updateScheduledTask(
  dbClient: Client,
  taskKey: string,
  updates: {
    enabled?: boolean;
    intervalMinutes?: number;
    actor: string;
    now?: Date;
  },
): Promise<{ before: ScheduledTaskRecord; after: ScheduledTaskRecord }> {
  await ensureScheduledTasksSeeded(dbClient, updates.now);
  const now = updates.now ?? new Date();
  const nowIso = now.toISOString();

  return withClientWriteRetry(dbClient, async () => {
    const tx = await dbClient.transaction("write");
    try {
      const existing = await tx.execute({
        sql: `SELECT * FROM scheduled_tasks WHERE task_key = ? LIMIT 1`,
        args: [taskKey],
      });
      if (existing.rows.length === 0) {
        throw new BackgroundJobError(
          "SCHEDULE_NOT_FOUND",
          `Scheduled task '${taskKey}' not found.`,
          404,
        );
      }
      const before = mapScheduleRow(existing.rows[0]);

      const nextEnabled =
        updates.enabled !== undefined ? Boolean(updates.enabled) : before.enabled;
      let nextInterval = before.intervalMinutes;
      if (updates.intervalMinutes !== undefined) {
        const n = Math.trunc(Number(updates.intervalMinutes));
        if (!Number.isFinite(n) || n < 5 || n > 10080) {
          throw new BackgroundJobError(
            "INVALID_INTERVAL",
            "intervalMinutes must be between 5 and 10080 (7 days).",
            400,
          );
        }
        nextInterval = n;
      }

      const nextRunAt = nextEnabled
        ? new Date(now.getTime() + nextInterval * 60_000).toISOString()
        : before.nextRunAt;

      const upd = await tx.execute({
        sql: `UPDATE scheduled_tasks
              SET enabled = ?,
                  interval_minutes = ?,
                  next_run_at = ?,
                  updated_by = ?,
                  updated_at = ?
              WHERE task_key = ?
              RETURNING *`,
        args: [
          nextEnabled ? 1 : 0,
          nextInterval,
          nextRunAt,
          updates.actor.slice(0, 120) || "Admin",
          nowIso,
          taskKey,
        ],
      });
      await tx.commit();
      return { before, after: mapScheduleRow(upd.rows[0]) };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  });
}
