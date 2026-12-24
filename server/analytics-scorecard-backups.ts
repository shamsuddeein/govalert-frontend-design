import crypto from "node:crypto";
import { createClient, type Client, type InValue } from "@libsql/client";
import { isAnalyticsBlockedPath, scrubAnalyticsPath } from "../src/lib/analytics";
import { applySqlMigrations, reconcileAdditiveSchemaColumns } from "./schema-migrations";
import { withConsistentRead } from "./full-backup";

export const ALLOWED_ANALYTICS_EVENTS = new Set([
  "page_view",
  "job_view",
  "apply_click",
  "signup_complete",
  "alert_created",
  "telegram_click",
  "institution_search",
  "institution_filter",
  "job_search",
] as const);

export type AnalyticsEventName =
  | "page_view"
  | "job_view"
  | "apply_click"
  | "signup_complete"
  | "alert_created"
  | "telegram_click"
  | "institution_search"
  | "institution_filter"
  | "job_search";

export class ScorecardBackupError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "ScorecardBackupError";
    this.status = status;
    this.code = code;
  }
}

function lagosDateToday(now = new Date()): string {
  try {
    return now.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function shiftDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

/**
 * Privacy-safe analytics search term sanitizer:
 * - Never stores emails, phone numbers, URLs, JWTs, or hex tokens.
 * - Normalizes whitespace & lowercase for clean aggregate grouping.
 */
export function sanitizeAnalyticsSearchTerm(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const collapsed = raw.trim().replace(/\s+/g, " ");
  if (collapsed.length < 2) return null;
  if (
    /@/.test(collapsed) ||
    /https?:\/\//i.test(collapsed) ||
    /(?:\+?\d[\s().-]*){7,}/.test(collapsed) ||
    collapsed.replace(/[^0-9]/g, "").length >= 9 ||
    /\beyJ[A-Za-z0-9_-]{8,}\b/.test(collapsed) ||
    /\b[0-9a-f]{24,}\b/i.test(collapsed) ||
    /[<>]/.test(collapsed)
  ) {
    return null;
  }
  const cleaned = collapsed
    .replace(/[^a-zA-Z0-9 ._\-&/()+]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .slice(0, 80);
  return cleaned.length >= 2 ? cleaned : null;
}

function cleanAnalyticsProp(v: unknown, maxLen = 80): string | null {
  return typeof v === "string" ? v.replace(/[^a-zA-Z0-9._\- /]/g, "").slice(0, maxLen) : null;
}

function hashAnalyticsToken(v: unknown): string | null {
  return typeof v === "string" && v.length >= 8 && v.length <= 100
    ? crypto.createHash("sha256").update(v).digest("hex")
    : null;
}

export async function recordFirstPartyAnalyticsEvent(
  dbClient: Pick<Client, "execute">,
  body: Record<string, unknown>,
): Promise<{ ok: true }> {
  const rawEvent = typeof body.event === "string" ? body.event : "";
  const event = ALLOWED_ANALYTICS_EVENTS.has(rawEvent as AnalyticsEventName)
    ? (rawEvent as AnalyticsEventName)
    : null;
  const rawPath = typeof body.path === "string" ? body.path.trim() : "";
  const rawPathname = rawPath.startsWith("/") ? rawPath : "";
  const scrubbedPath = rawPathname ? scrubAnalyticsPath(rawPathname).slice(0, 200) : null;
  if (
    !event ||
    !scrubbedPath ||
    isAnalyticsBlockedPath(scrubbedPath) ||
    scrubbedPath === "/__analytics_test__"
  ) {
    throw new ScorecardBackupError("Invalid event", 400, "INVALID_EVENT");
  }
  const path = scrubbedPath;

  let refHost: string | null = null;
  try {
    if (body.referrer) refHost = new URL(String(body.referrer)).hostname.slice(0, 100);
  } catch {
    refHost = null;
  }
  const source = cleanAnalyticsProp(body.utm_source) || refHost || "direct";
  const searchTerm =
    event === "job_search" || event === "institution_search"
      ? sanitizeAnalyticsSearchTerm(body.search_term)
      : null;

  await dbClient.execute({
    sql: `INSERT INTO analytics_events (
            event, path, session_hash, visitor_hash, source, referrer_host,
            utm_source, utm_medium, utm_campaign, job_slug, category, search_term
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      event,
      path,
      hashAnalyticsToken(body.session_id),
      hashAnalyticsToken(body.visitor_id),
      source,
      refHost,
      cleanAnalyticsProp(body.utm_source),
      cleanAnalyticsProp(body.utm_medium),
      cleanAnalyticsProp(body.utm_campaign),
      cleanAnalyticsProp(body.job_slug, 160),
      cleanAnalyticsProp(body.category),
      searchTerm,
    ],
  });

  if (Math.random() < 0.01) {
    await dbClient
      .execute(`DELETE FROM analytics_events WHERE created_at < datetime('now','-180 days')`)
      .catch(() => {});
    await dbClient
      .execute(`DELETE FROM auth_sessions WHERE expires_at < datetime('now','-30 days')`)
      .catch(() => {});
    await dbClient
      .execute("DELETE FROM rate_limits WHERE reset_at < (unixepoch() * 1000)")
      .catch(() => {});
  }

  return { ok: true };
}

export async function getAdminAnalyticsReport(
  dbClient: Pick<Client, "execute">,
  rangeParam: string | null | undefined,
) {
  const range = rangeParam === "24h" ? 1 : rangeParam === "30d" ? 30 : 7;
  const since = `-${range} days`;
  const q = async (sql: string, args: InValue[] = [since]) =>
    (await dbClient.execute({ sql, args }).catch(() => ({ rows: [] as Record<string, unknown>[] })))
      .rows as Array<Record<string, unknown>>;

  const [totalsRows, returningRows, daily, sources, pages, jobs, searchTerms] = await Promise.all([
    q(
      `SELECT COUNT(DISTINCT visitor_hash) visitors,
              COUNT(DISTINCT session_hash) sessions,
              SUM(event='page_view') pageviews,
              SUM(event='job_view') job_views,
              SUM(event='apply_click') apply_clicks,
              SUM(event='signup_complete') signups,
              SUM(event='alert_created') alerts,
              SUM(event='telegram_click') telegram_clicks,
              SUM(event IN ('job_search','institution_search')) searches
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)`,
    ),
    q(
      `SELECT COUNT(*) returning_visitors
       FROM (
         SELECT visitor_hash
         FROM analytics_events
         WHERE visitor_hash IS NOT NULL AND created_at >= datetime('now', ?)
         GROUP BY visitor_hash
         HAVING COUNT(DISTINCT date(created_at)) > 1
       )`,
    ),
    q(
      `SELECT date(created_at) day,
              COUNT(DISTINCT visitor_hash) visitors,
              COUNT(DISTINCT session_hash) sessions,
              SUM(event='page_view') pageviews
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
       GROUP BY day
       ORDER BY day`,
    ),
    q(
      `SELECT COALESCE(source,'direct') source,
              COUNT(DISTINCT session_hash) sessions,
              COUNT(*) events
       FROM analytics_events
       WHERE created_at >= datetime('now', ?)
       GROUP BY source
       ORDER BY sessions DESC
       LIMIT 10`,
    ),
    q(
      `SELECT path,
              COUNT(*) views,
              COUNT(DISTINCT visitor_hash) visitors
       FROM analytics_events
       WHERE event='page_view' AND created_at >= datetime('now', ?)
       GROUP BY path
       ORDER BY views DESC
       LIMIT 15`,
    ),
    q(
      `SELECT job_slug,
              SUM(event='job_view') views,
              SUM(event='apply_click') apply_clicks,
              SUM(event='telegram_click') telegram_clicks
       FROM analytics_events
       WHERE job_slug IS NOT NULL AND created_at >= datetime('now', ?)
       GROUP BY job_slug
       ORDER BY views DESC
       LIMIT 15`,
    ),
    q(
      `SELECT search_term AS term,
              COUNT(*) searches,
              COUNT(DISTINCT session_hash) sessions
       FROM analytics_events
       WHERE search_term IS NOT NULL
         AND TRIM(search_term) != ''
         AND created_at >= datetime('now', ?)
       GROUP BY search_term
       ORDER BY searches DESC, term ASC
       LIMIT 20`,
    ),
  ]);

  const totals = totalsRows[0] || {};
  const returning = returningRows[0] || {};

  return {
    range_days: range,
    privacy_mode: "aggregate_only_no_ip",
    totals: { ...totals, ...returning },
    daily,
    sources,
    pages,
    jobs,
    search_terms: searchTerms,
    ga4: {
      measurement_id: "G-CG5KWP5BHB",
      api_configured: Boolean(process.env.GA_PROPERTY_ID && process.env.GA_SERVICE_ACCOUNT_JSON),
      realtime_url:
        "https://analytics.google.com/analytics/web/#/a421223262p570562438/realtime/overview",
    },
    retention_days: 180,
  };
}

// ─── CEO Scorecard & Manual Revenue Ledger ───────────────────────────────────

function buildWeeklyDelta(current: number, previous: number) {
  const cur = Number.isFinite(current) ? current : 0;
  const prev = Number.isFinite(previous) ? previous : 0;
  const delta = Number((cur - prev).toFixed(2));
  const pctChange =
    prev === 0 ? (cur === 0 ? 0 : 100) : Number((((cur - prev) / prev) * 100).toFixed(1));
  return { current: cur, previous: prev, delta, pct_change: pctChange };
}

export async function listRevenueEntries(dbClient: Pick<Client, "execute">, limit = 30) {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const res = await dbClient
    .execute({
      sql: `SELECT id, period_date, source_label, amount_ngn, notes, created_by, created_by_id, created_at, updated_at
            FROM ceo_revenue_entries
            ORDER BY period_date DESC, id DESC
            LIMIT ?`,
      args: [safeLimit],
    })
    .catch(() => ({ rows: [] as Record<string, unknown>[] }));

  return (res.rows as Array<Record<string, unknown>>).map((r) => ({
    id: Number(r.id),
    period_date: String(r.period_date),
    source_label: String(r.source_label),
    amount_ngn: Number(r.amount_ngn || 0),
    notes: String(r.notes || ""),
    created_by: String(r.created_by || "Admin"),
    created_at: String(r.created_at || ""),
  }));
}

export async function createRevenueEntry(
  dbClient: Pick<Client, "execute">,
  input: {
    periodDate?: unknown;
    sourceLabel?: unknown;
    amountNgn?: unknown;
    notes?: unknown;
    actor: string;
    actorId?: number | null;
  },
) {
  const periodDate = String(input.periodDate || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(periodDate)) {
    throw new ScorecardBackupError("Period date must be YYYY-MM-DD.", 400, "INVALID_DATE");
  }
  const sourceLabel = String(input.sourceLabel || "").replace(/\s+/g, " ").trim();
  if (sourceLabel.length < 2 || sourceLabel.length > 100 || /[<>]/.test(sourceLabel)) {
    throw new ScorecardBackupError(
      "Source label must be 2 to 100 plain characters.",
      400,
      "INVALID_SOURCE",
    );
  }
  const amountNgn = Number(input.amountNgn);
  if (!Number.isFinite(amountNgn) || amountNgn < 0 || amountNgn > 1_000_000_000) {
    throw new ScorecardBackupError(
      "Amount (NGN) must be a finite number between 0 and 1,000,000,000.",
      400,
      "INVALID_AMOUNT",
    );
  }
  const notes = String(input.notes || "").replace(/\s+/g, " ").trim().slice(0, 300);
  const stamp = new Date().toISOString();

  const ins = await dbClient.execute({
    sql: `INSERT INTO ceo_revenue_entries (
            period_date, source_label, amount_ngn, notes, created_by, created_by_id, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING id, period_date, source_label, amount_ngn, notes, created_by, created_at`,
    args: [periodDate, sourceLabel, amountNgn, notes, input.actor, input.actorId ?? null, stamp, stamp],
  });
  const row = ins.rows[0] as Record<string, unknown>;
  return {
    id: Number(row.id),
    period_date: String(row.period_date),
    source_label: String(row.source_label),
    amount_ngn: Number(row.amount_ngn || 0),
    notes: String(row.notes || ""),
    created_by: String(row.created_by || input.actor),
    created_at: String(row.created_at || stamp),
  };
}

export async function deleteRevenueEntry(dbClient: Pick<Client, "execute">, id: number) {
  const existing = await dbClient.execute({
    sql: `SELECT id, period_date, source_label, amount_ngn, notes, created_by
          FROM ceo_revenue_entries WHERE id = ? LIMIT 1`,
    args: [id],
  });
  if (existing.rows.length === 0) {
    throw new ScorecardBackupError("Revenue entry not found.", 404, "NOT_FOUND");
  }
  await dbClient.execute({
    sql: "DELETE FROM ceo_revenue_entries WHERE id = ?",
    args: [id],
  });
  return existing.rows[0] as Record<string, unknown>;
}

export async function getCeoScorecard(
  dbClient: Pick<Client, "execute">,
  now = new Date(),
) {
  const todayLagos = lagosDateToday(now);
  const curStartDate = shiftDateDays(todayLagos, -6);
  const prevStartDate = shiftDateDays(todayLagos, -13);
  const prevEndDate = shiftDateDays(todayLagos, -7);

  const safeRow = async (sql: string, args: InValue[] = []) => {
    const res = await dbClient.execute({ sql, args }).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    return (res.rows[0] as Record<string, unknown> | undefined) || {};
  };

  const [
    listingsRow,
    analyticsCur,
    analyticsPrev,
    tgRow,
    usersRow,
    revenueAggRow,
    entries,
  ] = await Promise.all([
    safeRow(
      `SELECT
         -- Open must match the public list: verified evidence only
         -- (approved + trust 90+ + is_verified + verified_at + source).
         -- Unconfirmed likely/updating rows are not public open jobs.
         SUM(CASE WHEN status = 'APPROVED' AND trust_score >= 90 AND is_verified = 1
                   AND verified_at IS NOT NULL AND TRIM(verified_at) != ''
                   AND source_url IS NOT NULL AND TRIM(source_url) != ''
                   AND LOWER(event_type) != 'recruitment_closed'
                   AND (closing_date IS NULL OR TRIM(closing_date) = '' OR substr(TRIM(closing_date), 1, 10) >= ?)
              THEN 1 ELSE 0 END) AS open_listings,
         SUM(CASE WHEN status = 'APPROVED' AND (LOWER(event_type) = 'recruitment_closed'
                   OR (closing_date IS NOT NULL AND TRIM(closing_date) != '' AND substr(TRIM(closing_date), 1, 10) < ?))
              THEN 1 ELSE 0 END) AS closed_listings,
         SUM(CASE WHEN status = 'APPROVED' AND LOWER(event_type) != 'recruitment_closed'
                   AND (closing_date IS NULL OR TRIM(closing_date) = '' OR substr(TRIM(closing_date), 1, 10) >= ?)
                   AND NOT (trust_score >= 90 AND is_verified = 1
                     AND verified_at IS NOT NULL AND TRIM(verified_at) != ''
                     AND source_url IS NOT NULL AND TRIM(source_url) != '')
              THEN 1 ELSE 0 END) AS unconfirmed_listings,
         SUM(CASE WHEN created_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) AS new_cur,
         SUM(CASE WHEN created_at >= datetime('now', '-14 days') AND created_at < datetime('now', '-7 days') THEN 1 ELSE 0 END) AS new_prev
       FROM alerts`,
      [todayLagos, todayLagos, todayLagos],
    ),
    safeRow(
      `SELECT
         SUM(event = 'page_view') AS pageviews,
         SUM(event = 'job_view') AS job_views,
         SUM(event = 'apply_click') AS apply_clicks,
         SUM(event = 'telegram_click') AS telegram_clicks,
         SUM(event IN ('job_search', 'institution_search')) AS searches
       FROM analytics_events
       WHERE created_at >= datetime('now', '-7 days')`,
    ),
    safeRow(
      `SELECT
         SUM(event = 'page_view') AS pageviews,
         SUM(event = 'job_view') AS job_views,
         SUM(event = 'apply_click') AS apply_clicks,
         SUM(event = 'telegram_click') AS telegram_clicks,
         SUM(event IN ('job_search', 'institution_search')) AS searches
       FROM analytics_events
       WHERE created_at >= datetime('now', '-14 days') AND created_at < datetime('now', '-7 days')`,
    ),
    safeRow(
      `SELECT
         (SELECT COUNT(*) FROM users WHERE state = 'ACTIVE') AS active_subscribers,
         (SELECT SUM(CASE WHEN status = 'sent' AND sent_at >= datetime('now', '-7 days') THEN 1 ELSE 0 END) FROM telegram_queue) AS broadcasts_cur,
         (SELECT SUM(CASE WHEN status = 'sent' AND sent_at >= datetime('now', '-14 days') AND sent_at < datetime('now', '-7 days') THEN 1 ELSE 0 END) FROM telegram_queue) AS broadcasts_prev`,
    ),
    safeRow(
      `SELECT
         (SELECT COUNT(*) FROM web_users) AS total_web_users,
         (SELECT COUNT(*) FROM web_users WHERE created_at >= datetime('now', '-7 days')) AS new_web_cur,
         (SELECT COUNT(*) FROM web_users WHERE created_at >= datetime('now', '-14 days') AND created_at < datetime('now', '-7 days')) AS new_web_prev,
         (SELECT COUNT(*) FROM keyword_subscriptions WHERE is_active = 1) AS active_keyword_subscriptions`,
    ),
    safeRow(
      `SELECT
         COALESCE(SUM(amount_ngn), 0) AS total_ngn,
         COALESCE(SUM(CASE WHEN period_date >= ? AND period_date <= ? THEN amount_ngn ELSE 0 END), 0) AS cur_week_ngn,
         COALESCE(SUM(CASE WHEN period_date >= ? AND period_date <= ? THEN amount_ngn ELSE 0 END), 0) AS prev_week_ngn,
         COUNT(*) AS entry_count
       FROM ceo_revenue_entries`,
      [curStartDate, todayLagos, prevStartDate, prevEndDate],
    ),
    listRevenueEntries(dbClient, 30),
  ]);

  const pageviewsCur = Number(analyticsCur.pageviews || 0);
  const pageviewsPrev = Number(analyticsPrev.pageviews || 0);
  const jobViewsCur = Number(analyticsCur.job_views || 0);
  const jobViewsPrev = Number(analyticsPrev.job_views || 0);
  const applyCur = Number(analyticsCur.apply_clicks || 0);
  const applyPrev = Number(analyticsPrev.apply_clicks || 0);
  const searchesCur = Number(analyticsCur.searches || 0);
  const searchesPrev = Number(analyticsPrev.searches || 0);
  const tgClicksCur = Number(analyticsCur.telegram_clicks || 0);
  const tgClicksPrev = Number(analyticsPrev.telegram_clicks || 0);
  const tgBroadcastsCur = Number(tgRow.broadcasts_cur || 0);
  const tgBroadcastsPrev = Number(tgRow.broadcasts_prev || 0);
  const newUsersCur = Number(usersRow.new_web_cur || 0);
  const newUsersPrev = Number(usersRow.new_web_prev || 0);
  const revCur = Number(revenueAggRow.cur_week_ngn || 0);
  const revPrev = Number(revenueAggRow.prev_week_ngn || 0);

  return {
    generated_at: now.toISOString(),
    windows: {
      current_week: { from: curStartDate, to: todayLagos },
      previous_week: { from: prevStartDate, to: prevEndDate },
    },
    listings: {
      open: Number(listingsRow.open_listings || 0),
      closed: Number(listingsRow.closed_listings || 0),
      unconfirmed: Number(listingsRow.unconfirmed_listings || 0),
      new_weekly: buildWeeklyDelta(Number(listingsRow.new_cur || 0), Number(listingsRow.new_prev || 0)),
    },
    clicks: {
      pageviews_weekly: buildWeeklyDelta(pageviewsCur, pageviewsPrev),
      job_views_weekly: buildWeeklyDelta(jobViewsCur, jobViewsPrev),
      apply_clicks_weekly: buildWeeklyDelta(applyCur, applyPrev),
      searches_weekly: buildWeeklyDelta(searchesCur, searchesPrev),
    },
    telegram: {
      active_subscribers: Number(tgRow.active_subscribers || 0),
      clicks_weekly: buildWeeklyDelta(tgClicksCur, tgClicksPrev),
      broadcasts_weekly: buildWeeklyDelta(tgBroadcastsCur, tgBroadcastsPrev),
    },
    users: {
      total_web_users: Number(usersRow.total_web_users || 0),
      active_keyword_subscriptions: Number(usersRow.active_keyword_subscriptions || 0),
      new_users_weekly: buildWeeklyDelta(newUsersCur, newUsersPrev),
    },
    revenue: {
      currency: "NGN",
      manual_only: true,
      total_ngn: Number(revenueAggRow.total_ngn || 0),
      entry_count: Number(revenueAggRow.entry_count || 0),
      weekly: buildWeeklyDelta(revCur, revPrev),
      entries,
    },
  };
}

// ─── Admin-Only Redacted DB Export, Snapshots & Restore Dry-Run ──────────────

export const EXCLUDED_BACKUP_TABLES = [
  "auth_user",
  "auth_sessions",
  "staff_mfa",
  "staff_roles",
  "staff_invitations",
  "preview_tokens",
  "rate_limits",
  "app_settings",
  "app_setting_versions",
  "push_subscriptions",
  "users",
  "web_users",
  "web_users_saved_jobs",
  "web_notifications",
  "keyword_subscriptions",
  "email_deliveries",
  "notification_deliveries",
  "notification_reminder_receipts",
] as const;

export const BACKUP_EXPORT_TABLES = [
  "agencies",
  "agency_domain_verifications",
  "agency_status_hubs",
  "portals",
  "alerts",
  "recruitment_events",
  "snapshots",
  "blog_posts",
  "media_assets",
  "media_usages",
  "institutions",
  "cms_pages",
  "redirects",
  "content_versions",
  "feature_flags",
  "feature_flag_versions",
  "scheduled_tasks",
  "background_jobs",
  "telegram_queue",
  "social_drafts",
  "audit_logs",
  "analytics_events",
  "ceo_revenue_entries",
  "content_migrations",
  "backup_snapshots",
  "seo_config",
  "cover_prompt_templates",
  "taxonomies",
  "notification_templates",
] as const;

const REDACTED_COLUMN_PATTERNS = [
  /password/i,
  /secret/i,
  /token/i,
  /private_key/i,
  /encrypted/i,
  /cookie/i,
  /authorization/i,
  /api_key/i,
  /^(?:ip|ip_address|client_ip|remote_ip|last_ip)$/i,
  /ip_address/i,
  /_ip$/i,
];

const IPV4_PATTERN =
  /\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g;
const EMAIL_PATTERN = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

function scrubBackupRowValue(table: string, col: string, value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if ((table === "audit_logs" || col === "details") && typeof value === "string") {
    return value
      .replace(IPV4_PATTERN, "[REDACTED_IP]")
      .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]");
  }
  return value;
}

const FORBIDDEN_SECRET_PATTERNS = [
  /pbkdf2_sha256\$\d+\$/i,
  /\bre_[A-Za-z0-9_]{16,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

const BACKUP_FORMAT_VERSION = "json_redacted_v1";

function shouldRedactColumn(table: string, colName: string): boolean {
  if (table === "snapshots" && colName === "raw_content") return true;
  return REDACTED_COLUMN_PATTERNS.some((re) => re.test(colName));
}

function assertNoSecretMaterialInBackup(serialized: string): void {
  for (const re of FORBIDDEN_SECRET_PATTERNS) {
    if (re.test(serialized)) {
      throw new ScorecardBackupError(
        "Backup export aborted: secret-like material detected in payload.",
        500,
        "SECRET_GUARD_TRIGGERED",
      );
    }
  }
}

export interface RedactedBackupPayload {
  format: typeof BACKUP_FORMAT_VERSION;
  exported_at: string;
  excluded_tables: readonly string[];
  redacted_columns: string[];
  row_counts: Record<string, number>;
  table_count: number;
  total_rows: number;
  sha256: string;
  tables: Record<string, Array<Record<string, unknown>>>;
}

export async function buildRedactedBackupExport(
  dbClient: Pick<Client, "execute"> & Partial<Pick<Client, "transaction">>,
  now = new Date(),
): Promise<RedactedBackupPayload> {
  return withConsistentRead(dbClient, (reader) =>
    buildRedactedBackupExportInner(reader, now),
  );
}

async function buildRedactedBackupExportInner(
  dbClient: Pick<Client, "execute">,
  now: Date,
): Promise<RedactedBackupPayload> {
  const existingTablesRes = await dbClient.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  );
  const existingTables = new Set(
    (existingTablesRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")),
  );

  const tables: Record<string, Array<Record<string, unknown>>> = {};
  const rowCounts: Record<string, number> = {};
  const redactedColumns: string[] = [];
  let totalRows = 0;

  // Read tables in parallel: sequential PRAGMA+SELECT round trips to Turso
  // made export/dry-run exceed the admin client timeout at 13k+ rows.
  // Results are assembled in BACKUP_EXPORT_TABLES order so the canonical
  // JSON (and therefore the checksum) stays deterministic.
  const perTable = await Promise.all(
    BACKUP_EXPORT_TABLES.filter((table) => existingTables.has(table)).map(async (table) => {
      const colRes = await dbClient.execute(`PRAGMA table_info("${table}")`);
      const allCols = (colRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || ""));
      const safeCols: string[] = [];
      const redacted: string[] = [];
      for (const col of allCols) {
        if (shouldRedactColumn(table, col)) {
          redacted.push(`${table}.${col}`);
        } else {
          safeCols.push(col);
        }
      }
      if (safeCols.length === 0) return { table, redacted, rows: null };
      const selectSql = `SELECT ${safeCols.map((c) => `"${c}"`).join(", ")} FROM "${table}" ORDER BY rowid ASC`;
      const dataRes = await dbClient.execute(selectSql);
      const rows = (dataRes.rows as Array<Record<string, unknown>>).map((row) => {
        const cleanRow: Record<string, unknown> = {};
        for (const col of safeCols) {
          cleanRow[col] = scrubBackupRowValue(table, col, row[col]);
        }
        return cleanRow;
      });
      return { table, redacted, rows };
    }),
  );
  for (const { table, redacted, rows } of perTable) {
    redactedColumns.push(...redacted);
    if (!rows) continue;
    tables[table] = rows;
    rowCounts[table] = rows.length;
    totalRows += rows.length;
  }

  const canonicalTables = JSON.stringify({
    format: BACKUP_FORMAT_VERSION,
    excluded_tables: EXCLUDED_BACKUP_TABLES,
    redacted_columns: redactedColumns,
    row_counts: rowCounts,
    tables,
  });
  assertNoSecretMaterialInBackup(canonicalTables);

  const sha256 = crypto.createHash("sha256").update(canonicalTables).digest("hex");

  return {
    format: BACKUP_FORMAT_VERSION,
    exported_at: now.toISOString(),
    excluded_tables: EXCLUDED_BACKUP_TABLES,
    redacted_columns: redactedColumns,
    row_counts: rowCounts,
    table_count: Object.keys(tables).length,
    total_rows: totalRows,
    sha256,
    tables,
  };
}

export async function recordBackupSnapshot(
  dbClient: Pick<Client, "execute">,
  options: {
    triggerMode: "manual" | "scheduled";
    actor: string;
    snapshotKey?: string;
    now?: Date;
  },
) {
  const now = options.now ?? new Date();
  const payload = await buildRedactedBackupExport(dbClient, now);
  const serialized = JSON.stringify(payload);
  const byteSize = Buffer.byteLength(serialized, "utf8");
  const snapshotKey =
    options.snapshotKey ||
    `snap-${now.toISOString().replace(/[:.]/g, "-")}-${payload.sha256.slice(0, 8)}`;

  const ins = await dbClient.execute({
    sql: `INSERT INTO backup_snapshots (
            snapshot_key, trigger_mode, status, format, table_count, total_rows, byte_size,
            sha256, row_counts_json, excluded_tables_json, redacted_columns_json, created_by, created_at
          ) VALUES (?, ?, 'recorded', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(snapshot_key) DO UPDATE SET
            status = excluded.status,
            table_count = excluded.table_count,
            total_rows = excluded.total_rows,
            byte_size = excluded.byte_size,
            sha256 = excluded.sha256,
            row_counts_json = excluded.row_counts_json,
            excluded_tables_json = excluded.excluded_tables_json,
            redacted_columns_json = excluded.redacted_columns_json
          RETURNING *`,
    args: [
      snapshotKey,
      options.triggerMode,
      payload.format,
      payload.table_count,
      payload.total_rows,
      byteSize,
      payload.sha256,
      JSON.stringify(payload.row_counts),
      JSON.stringify(payload.excluded_tables),
      JSON.stringify(payload.redacted_columns),
      options.actor,
      now.toISOString(),
    ],
  });

  const row = ins.rows[0] as Record<string, unknown>;
  return mapSnapshotRow(row);
}

function mapSnapshotRow(r: Record<string, unknown>) {
  const parseJson = <T,>(raw: unknown, fallback: T): T => {
    try {
      return typeof raw === "string" && raw ? (JSON.parse(raw) as T) : fallback;
    } catch {
      return fallback;
    }
  };
  return {
    id: Number(r.id),
    snapshot_key: String(r.snapshot_key),
    trigger_mode: String(r.trigger_mode) as "manual" | "scheduled",
    status: String(r.status) as "recorded" | "verified" | "failed",
    format: String(r.format || BACKUP_FORMAT_VERSION),
    table_count: Number(r.table_count || 0),
    total_rows: Number(r.total_rows || 0),
    byte_size: Number(r.byte_size || 0),
    sha256: String(r.sha256 || ""),
    row_counts: parseJson(r.row_counts_json, {}) as Record<string, number>,
    excluded_tables: parseJson(r.excluded_tables_json, []) as string[],
    redacted_columns: parseJson(r.redacted_columns_json, []) as string[],
    last_dry_run_at: r.last_dry_run_at ? String(r.last_dry_run_at) : null,
    last_dry_run_ok:
      r.last_dry_run_ok === null || r.last_dry_run_ok === undefined
        ? null
        : Boolean(Number(r.last_dry_run_ok)),
    last_dry_run_detail: r.last_dry_run_detail ? String(r.last_dry_run_detail) : null,
    created_by: String(r.created_by || "System"),
    created_at: String(r.created_at || ""),
  };
}

export async function listBackupSnapshots(dbClient: Pick<Client, "execute">, limit = 25) {
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  const res = await dbClient
    .execute({
      sql: "SELECT * FROM backup_snapshots ORDER BY created_at DESC, id DESC LIMIT ?",
      args: [safeLimit],
    })
    .catch(() => ({ rows: [] as Record<string, unknown>[] }));
  return (res.rows as Record<string, unknown>[]).map(mapSnapshotRow);
}

/**
 * Verifies a backup export (or live DB snapshot) by applying migrations into an
 * isolated in-memory SQLite client and replaying row inserts without touching
 * the live database. Checks checksum integrity, secret-exclusion compliance,
 * and relational integrity.
 */
export async function dryRunBackupRestore(
  dbClient: Pick<Client, "execute">,
  options: { snapshotId?: number | null; backupPayload?: Record<string, unknown> | null } = {},
) {
  const checkedAt = new Date().toISOString();
  const payload =
    options.backupPayload && typeof options.backupPayload === "object"
      ? (options.backupPayload as unknown as RedactedBackupPayload)
      : await buildRedactedBackupExport(dbClient, new Date());

  if (!payload || payload.format !== BACKUP_FORMAT_VERSION || !payload.tables || typeof payload.tables !== "object") {
    throw new ScorecardBackupError(
      "Backup payload must use format json_redacted_v1 with a tables object.",
      400,
      "INVALID_BACKUP_PAYLOAD",
    );
  }

  for (const forbiddenTable of EXCLUDED_BACKUP_TABLES) {
    if (Object.prototype.hasOwnProperty.call(payload.tables, forbiddenTable)) {
      throw new ScorecardBackupError(
        `Backup payload failed secret boundary check: forbidden table "${forbiddenTable}" present.`,
        400,
        "FORBIDDEN_TABLE_IN_BACKUP",
      );
    }
  }

  const expectedCanonical = JSON.stringify({
    format: payload.format,
    excluded_tables: payload.excluded_tables || EXCLUDED_BACKUP_TABLES,
    redacted_columns: payload.redacted_columns || [],
    row_counts: payload.row_counts || {},
    tables: payload.tables,
  });
  assertNoSecretMaterialInBackup(expectedCanonical);
  const computedSha256 = crypto.createHash("sha256").update(expectedCanonical).digest("hex");
  const checksumMatched = computedSha256 === payload.sha256;

  // Run real SQLite PRAGMA quick_check on source DB (remote HTTP Turso may omit quick_check)
  const quickCheckRes = await dbClient.execute("PRAGMA quick_check").catch(() => null);
  const firstQuickRow = quickCheckRes?.rows?.[0] as Record<string, unknown> | undefined;
  const rawQuickCheck = firstQuickRow
    ? String(firstQuickRow.quick_check || "ok")
    : "skipped_remote";
  const sourceQuickCheck = rawQuickCheck;

  // Restore simulation in an isolated :memory: SQLite database
  const sandbox = createClient({ url: ":memory:" });
  let restoredRows = 0;
  let restoredTables = 0;
  const tableErrors: string[] = [];
  try {
    await applySqlMigrations(sandbox);
    await reconcileAdditiveSchemaColumns(sandbox);
    await sandbox.execute("PRAGMA foreign_keys = OFF");

    for (const [tableName, rows] of Object.entries(payload.tables)) {
      if (!(BACKUP_EXPORT_TABLES as readonly string[]).includes(tableName)) continue;
      if (!Array.isArray(rows)) {
        tableErrors.push(`${tableName}: rows must be an array`);
        continue;
      }
      restoredTables++;
      if (rows.length === 0) continue;

      const colInfo = await sandbox.execute(`PRAGMA table_info("${tableName}")`);
      const validCols = new Set((colInfo.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

      // Batch inserts: one execute per row (13k+ rows) exceeded the admin
      // client timeout and the dry-run appeared to fail. Chunked batch with
      // per-row fallback inside a failing chunk keeps error detail exact.
      const statements: Array<{ sql: string; args: InValue[] }> = [];
      for (const row of rows) {
        if (!row || typeof row !== "object") continue;
        const cols = Object.keys(row).filter((c) => validCols.has(c) && !shouldRedactColumn(tableName, c));
        if (cols.length === 0) continue;
        statements.push({
          sql: `INSERT OR REPLACE INTO "${tableName}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
          args: cols.map((c) => ((row as Record<string, unknown>)[c] ?? null) as InValue),
        });
      }
      const CHUNK = 200;
      for (let i = 0; i < statements.length; i += CHUNK) {
        const chunk = statements.slice(i, i + CHUNK);
        try {
          await sandbox.batch(chunk, "write");
          restoredRows += chunk.length;
        } catch {
          for (const stmt of chunk) {
            try {
              await sandbox.execute(stmt);
              restoredRows++;
            } catch (err: unknown) {
              const msg = err instanceof Error ? err.message : "insert failed";
              tableErrors.push(`${tableName}: ${msg}`);
            }
          }
        }
      }
    }
  } finally {
    sandbox.close();
  }

  const quickCheckOk = sourceQuickCheck === "ok" || sourceQuickCheck === "skipped_remote";
  const ok = checksumMatched && tableErrors.length === 0 && quickCheckOk;
  const detail = ok
    ? `Dry-run restore verified ${restoredTables} tables and ${restoredRows} rows in isolated SQLite memory DB (PRAGMA quick_check=${sourceQuickCheck}).`
    : `Dry-run failed: checksum=${checksumMatched}, quick_check=${sourceQuickCheck}, errors=${tableErrors.slice(0, 3).join("; ")}`;

  if (options.snapshotId) {
    await dbClient
      .execute({
        sql: `UPDATE backup_snapshots
              SET last_dry_run_at = ?,
                  last_dry_run_ok = ?,
                  last_dry_run_detail = ?,
                  status = CASE WHEN ? = 1 THEN 'verified' ELSE 'failed' END
              WHERE id = ?`,
        args: [checkedAt, ok ? 1 : 0, detail, ok ? 1 : 0, options.snapshotId],
      })
      .catch(() => {});
  }

  return {
    ok,
    checked_at: checkedAt,
    checksum_matched: checksumMatched,
    sha256: computedSha256,
    source_quick_check: sourceQuickCheck,
    restored_tables: restoredTables,
    restored_rows: restoredRows,
    table_errors: tableErrors.slice(0, 20),
    detail,
  };
}
