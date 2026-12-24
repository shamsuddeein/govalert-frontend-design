import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { Client } from "@libsql/client";
import { jobSlug } from "../src/lib/jobSlug";
import { keywordMatches } from "../src/lib/notificationLogic";
import { hasVerificationEvidence } from "../src/lib/verification";
import { sendJobEmail, type EmailResult } from "./email";
import { detectEmDashFields } from "./workflow-gates";
import { resolveCanonicalStateName } from "../src/lib/stateHubs";

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";
export const APPROVED_TELEGRAM_CHANNEL = "@RecruitmentAlertch";

export type SocialPlatform = "facebook" | "linkedin" | "x";
export type NotificationChannel = "in_app" | "email";

export class NotificationSocialError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "BAD_REQUEST") {
    super(message);
    this.name = "NotificationSocialError";
    this.status = status;
    this.code = code;
  }
}

export function formatAlertRef(id: number): string {
  return `${id.toString().padStart(4, "0")}-GA`;
}

export function buildJobPageUrl(alertId: number, title: string): string {
  return `${SITE_ORIGIN}/jobs/${jobSlug(title, formatAlertRef(alertId))}`;
}

export function computeDeliveryBackoffSeconds(nextAttempt: number): number {
  // 60s -> 120s -> 240s -> 480s -> 960s (capped at 3600s)
  const clamped = Math.max(1, Math.min(10, Math.trunc(nextAttempt)));
  return Math.min(3600, 60 * 2 ** (clamped - 1));
}

function parseJsonStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((x) => String(x || "").trim()).filter(Boolean);
  }
  const s = String(raw || "").trim();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x || "").trim()).filter(Boolean);
    }
  } catch {
    // fallback comma split
  }
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

function stripEmDashes(input: unknown): string {
  return String(input || "")
    .replace(/\s*\u2014\s*/g, " - ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface AlertMatchInput {
  id: number;
  title: string;
  deadline?: string | null;
  closingDate?: string | null;
  positions?: string | null;
  location?: string | null;
  locationState?: string | null;
  description?: string | null;
  agencyId?: number | null;
  agencyName: string;
  agencyAcronym?: string | null;
  agencySlug?: string | null;
  agencyCategory?: string | null;
}

export interface InAppTarget {
  userId: number;
  recipientKey: string;
  reasons: string[];
  optedOut: boolean;
}

export interface EmailTarget {
  userId: number | null;
  recipientKey: string;
  email: string;
  keyword: string;
  reasons: string[];
  optedOut: boolean;
}

export async function matchJobSubscribers(
  client: Client,
  alert: AlertMatchInput,
): Promise<{
  inAppTargets: InAppTarget[];
  emailTargets: EmailTarget[];
  matchedSubscriptionIds: number[];
}> {
  const haystack = [
    alert.title,
    alert.agencyName,
    alert.agencyAcronym,
    alert.agencyCategory,
    alert.positions,
    alert.location,
    alert.locationState,
    alert.description,
  ]
    .filter(Boolean)
    .join(" ");

  const alertStateCanonical = resolveCanonicalStateName(alert.locationState || alert.location);
  const agencyTokens = new Set(
    [
      alert.agencyId ? String(alert.agencyId) : "",
      String(alert.agencyAcronym || "").toLowerCase(),
      String(alert.agencySlug || "").toLowerCase(),
      String(alert.agencyName || "").toLowerCase(),
    ].filter(Boolean),
  );

  // Load active auth users + web_users preferences (tolerate legacy web_users schema cleanly)
  const webUserColsRes = await client
    .execute("PRAGMA table_info(web_users)")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const wuColSet = new Set(webUserColsRes.rows.map((r) => String(r.name || "")));
  const hasEmailCol = wuColSet.has("email_alerts_enabled");
  const hasInAppCol = wuColSet.has("in_app_alerts_enabled");
  const hasPrefAgencies = wuColSet.has("preferred_agencies_json");
  const hasPrefStates = wuColSet.has("preferred_states_json");

  const usersRes = await client.execute({
    sql: `SELECT au.id AS auth_user_id,
                 LOWER(TRIM(au.email)) AS email,
                 wu.id AS web_user_id,
                 ${hasEmailCol ? "COALESCE(wu.email_alerts_enabled, 1)" : "1"} AS email_alerts_enabled,
                 ${hasInAppCol ? "COALESCE(wu.in_app_alerts_enabled, 1)" : "1"} AS in_app_alerts_enabled,
                 wu.categories_of_interest,
                 ${hasPrefAgencies ? "wu.preferred_agencies_json" : "'[]'"} AS preferred_agencies_json,
                 ${hasPrefStates ? "wu.preferred_states_json" : "'[]'"} AS preferred_states_json
          FROM auth_user au
          LEFT JOIN web_users wu ON wu.user_id = au.id
          WHERE au.is_active = 1`,
    args: [],
  });

  const savedSet = new Set<number>();
  const savedRes = await client
    .execute({
      sql: `SELECT wu.user_id
            FROM web_users_saved_jobs wsj
            JOIN web_users wu ON wu.id = wsj.webuser_id
            WHERE wsj.alert_id = ?`,
      args: [alert.id],
    })
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  for (const r of savedRes.rows as Array<Record<string, unknown>>) {
    if (r.user_id != null) savedSet.add(Number(r.user_id));
  }

  const inAppByUser = new Map<number, InAppTarget>();
  const emailByAddr = new Map<string, EmailTarget>();
  const userByEmail = new Map<string, { authUserId: number; emailOptOut: boolean }>();

  for (const row of usersRes.rows as Array<Record<string, unknown>>) {
    const authUserId = Number(row.auth_user_id);
    if (!authUserId) continue;
    const email = String(row.email || "").trim().toLowerCase();
    const emailOptOut = Number(row.email_alerts_enabled ?? 1) === 0;
    const inAppOptOut = Number(row.in_app_alerts_enabled ?? 1) === 0;
    if (email) {
      userByEmail.set(email, { authUserId, emailOptOut });
    }

    const reasons: string[] = [];
    if (savedSet.has(authUserId)) {
      reasons.push("saved");
    }

    const prefAgencies = parseJsonStringArray(row.preferred_agencies_json).map((a) =>
      a.toLowerCase(),
    );
    for (const a of prefAgencies) {
      if (agencyTokens.has(a)) {
        reasons.push(`agency:${a}`);
        break;
      }
    }

    const prefStates = parseJsonStringArray(row.preferred_states_json);
    for (const s of prefStates) {
      const targetState = resolveCanonicalStateName(s) || s.trim();
      if (
        targetState &&
        ((alertStateCanonical &&
          targetState.toLowerCase() === alertStateCanonical.toLowerCase()) ||
          String(alert.locationState || "").toLowerCase().includes(targetState.toLowerCase()) ||
          String(alert.location || "").toLowerCase().includes(targetState.toLowerCase()))
      ) {
        reasons.push(`state:${targetState}`);
        break;
      }
    }

    const prefCats = parseJsonStringArray(row.categories_of_interest);
    if (
      alert.agencyCategory &&
      prefCats.some((c) => c.toLowerCase() === String(alert.agencyCategory).toLowerCase())
    ) {
      reasons.push(`category:${alert.agencyCategory}`);
    }

    if (reasons.length === 0) {
      reasons.push("all_openings");
    }

    inAppByUser.set(authUserId, {
      userId: authUserId,
      recipientKey: `user:${authUserId}`,
      reasons: [...reasons],
      optedOut: inAppOptOut,
    });

    // Registered user saved/agency/state matches also qualify for email delivery
    const subscriberSignals = reasons.filter((r) => r !== "all_openings");
    if (email && subscriberSignals.length > 0) {
      emailByAddr.set(email, {
        userId: authUserId,
        recipientKey: `email:${email}`,
        email,
        keyword: subscriberSignals[0],
        reasons: [...subscriberSignals],
        optedOut: emailOptOut,
      });
    }
  }

  // Keyword subscriptions (active vs opted-out)
  const kwRows = await client
    .execute("SELECT id, email, query_text, is_active FROM keyword_subscriptions")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const matchedSubscriptionIds: number[] = [];

  for (const sub of kwRows.rows as Array<Record<string, unknown>>) {
    const email = String(sub.email || "").trim().toLowerCase();
    const queryText = String(sub.query_text || "").trim();
    if (!email || !queryText) continue;
    if (!keywordMatches(queryText, haystack)) continue;

    const subActive = Number(sub.is_active ?? 1) === 1;
    const linkedUser = userByEmail.get(email);
    const optedOut = !subActive || Boolean(linkedUser?.emailOptOut);

    if (subActive) matchedSubscriptionIds.push(Number(sub.id));

    const existing = emailByAddr.get(email);
    if (existing) {
      if (!existing.reasons.includes(`keyword:${queryText}`)) {
        existing.reasons.push(`keyword:${queryText}`);
      }
      if (optedOut && linkedUser?.emailOptOut) {
        existing.optedOut = true;
      } else if (!optedOut && existing.optedOut && !linkedUser?.emailOptOut) {
        existing.optedOut = false;
      }
      if (linkedUser?.authUserId) {
        const inApp = inAppByUser.get(linkedUser.authUserId);
        if (inApp && !inApp.reasons.includes(`keyword:${queryText}`)) {
          inApp.reasons.push(`keyword:${queryText}`);
        }
      }
    } else if (subActive || linkedUser?.emailOptOut) {
      emailByAddr.set(email, {
        userId: linkedUser?.authUserId ?? null,
        recipientKey: `email:${email}`,
        email,
        keyword: queryText,
        reasons: [`keyword:${queryText}`],
        optedOut,
      });
    }
  }

  return {
    inAppTargets: Array.from(inAppByUser.values()),
    emailTargets: Array.from(emailByAddr.values()),
    matchedSubscriptionIds,
  };
}

export interface QueueNotificationDispatchResult {
  dashboard_created: number;
  in_app_deduped: number;
  in_app_opted_out: number;
  email_matched: number;
  email_sent: number;
  email_queued: number;
  email_paused: number;
  email_failed: number;
  email_dead_lettered: number;
  email_opted_out: number;
  email_configured: boolean;
}

export async function queueAlertNotifications(
  client: Client,
  alert: AlertMatchInput,
  opts: {
    actor?: string;
    ipAddress?: string | null;
    emailDigestEnabled?: boolean;
    resendApiKey?: string;
    sendEmailFn?: (to: string, job: Parameters<typeof sendJobEmail>[1]) => Promise<EmailResult>;
    unsubscribeUrlBuilder?: (email: string) => string;
    drainImmediately?: boolean;
    now?: Date;
  } = {},
): Promise<QueueNotificationDispatchResult> {
  const apiKey = opts.resendApiKey !== undefined ? opts.resendApiKey : process.env.RESEND_API_KEY;
  const emailConfigured = Boolean(String(apiKey || "").trim());
  const emailAllowed = opts.emailDigestEnabled !== false && emailConfigured;
  const nowIso = (opts.now ?? new Date()).toISOString();
  const actor = opts.actor || "System";
  const url = buildJobPageUrl(alert.id, alert.title);
  const targetPath = url.replace(SITE_ORIGIN, "");
  const body = `${alert.agencyName} is recruiting.${alert.deadline ? ` Closing: ${alert.deadline}.` : ""}`;

  const result: QueueNotificationDispatchResult = {
    dashboard_created: 0,
    in_app_deduped: 0,
    in_app_opted_out: 0,
    email_matched: 0,
    email_sent: 0,
    email_queued: 0,
    email_paused: 0,
    email_failed: 0,
    email_dead_lettered: 0,
    email_opted_out: 0,
    email_configured: emailConfigured,
  };

  const { inAppTargets, emailTargets, matchedSubscriptionIds } = await matchJobSubscribers(
    client,
    alert,
  );

  if (matchedSubscriptionIds.length > 0) {
    const placeholders = matchedSubscriptionIds.map(() => "?").join(",");
    await client
      .execute({
        sql: `UPDATE keyword_subscriptions SET last_matched_at = ? WHERE id IN (${placeholders})`,
        args: [nowIso, ...matchedSubscriptionIds],
      })
      .catch(() => {});
  }

  for (const target of inAppTargets) {
    const tx = await client.transaction("write");
    try {
      const initialStatus = target.optedOut ? "skipped_opt_out" : "sent";
      const claimed = await tx.execute({
        sql: `INSERT OR IGNORE INTO notification_deliveries
              (alert_id, user_id, recipient_key, email, channel, match_reasons_json, status, attempts, detail, sent_at, created_at, updated_at)
              VALUES (?, ?, ?, NULL, 'in_app', ?, ?, ?, ?, ?, ?, ?)
              RETURNING id`,
        args: [
          alert.id,
          target.userId,
          target.recipientKey,
          JSON.stringify(target.reasons),
          initialStatus,
          target.optedOut ? 0 : 1,
          target.optedOut ? "User opted out of in-app alerts." : "Delivered to dashboard.",
          target.optedOut ? null : nowIso,
          nowIso,
          nowIso,
        ],
      });
      if (claimed.rows.length === 0) {
        await tx.rollback();
        result.in_app_deduped += 1;
        continue;
      }
      if (target.optedOut) {
        result.in_app_opted_out += 1;
        await tx.commit();
        continue;
      }
      const insNotif = await tx.execute({
        sql: `INSERT OR IGNORE INTO web_notifications
              (user_id, alert_id, title, body, notification_type, target_url, is_read, created_at)
              VALUES (?, ?, ?, ?, 'NEW_JOB', ?, 0, ?)`,
        args: [target.userId, alert.id, alert.title, body, targetPath, nowIso],
      });
      result.dashboard_created += Number(insNotif.rowsAffected || 0);
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  for (const target of emailTargets) {
    result.email_matched += 1;
    const tx = await client.transaction("write");
    try {
      const initialStatus = target.optedOut
        ? "skipped_opt_out"
        : emailAllowed
          ? "queued"
          : "paused";
      const detailText = target.optedOut
        ? "Subscriber opted out of email alerts."
        : !emailConfigured
          ? "RESEND_API_KEY not configured; email delivery paused."
          : opts.emailDigestEnabled === false
            ? "notifications.email_digest_enabled is false; paused."
            : "Queued for Resend delivery.";
      const claimed = await tx.execute({
        sql: `INSERT OR IGNORE INTO notification_deliveries
              (alert_id, user_id, recipient_key, email, channel, match_reasons_json, status, detail, created_at, updated_at)
              VALUES (?, ?, ?, ?, 'email', ?, ?, ?, ?, ?)
              RETURNING id`,
        args: [
          alert.id,
          target.userId,
          target.recipientKey,
          target.email,
          JSON.stringify(target.reasons),
          initialStatus,
          detailText,
          nowIso,
          nowIso,
        ],
      });
      if (claimed.rows.length === 0) {
        await tx.rollback();
        continue;
      }
      if (target.optedOut) {
        result.email_opted_out += 1;
        await tx.commit();
        continue;
      }
      await tx.execute({
        sql: `INSERT OR IGNORE INTO email_deliveries
              (alert_id, email, keyword, status, detail, match_reasons_json, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          alert.id,
          target.email,
          target.keyword,
          initialStatus === "paused" ? "queued" : "queued",
          detailText,
          JSON.stringify(target.reasons),
          nowIso,
          nowIso,
        ],
      });
      if (initialStatus === "paused") {
        result.email_paused += 1;
      } else {
        result.email_queued += 1;
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  if (opts.drainImmediately !== false && emailAllowed && result.email_queued > 0) {
    const drainRes = await drainNotificationQueue(client, {
      alertId: alert.id,
      limit: 50,
      emailDigestEnabled: opts.emailDigestEnabled,
      resendApiKey: apiKey,
      sendEmailFn: opts.sendEmailFn,
      unsubscribeUrlBuilder: opts.unsubscribeUrlBuilder,
      actor,
      ipAddress: opts.ipAddress ?? null,
      now: opts.now,
    });
    result.email_sent = drainRes.sent;
    result.email_failed = drainRes.failed;
    result.email_dead_lettered = drainRes.deadLettered;
    result.email_paused += drainRes.paused;
    result.email_queued = Math.max(0, result.email_queued - drainRes.attempted);
  }

  await client
    .execute({
      sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, created_at)
            VALUES ('JOB_NOTIFICATIONS_DISPATCHED', ?, ?, ?, 'alert', ?, ?)`,
      args: [
        `alert:${alert.id} dashboard:${result.dashboard_created} in_app_opt_out:${result.in_app_opted_out} email_matched:${result.email_matched} email_sent:${result.email_sent} email_queued:${result.email_queued} email_paused:${result.email_paused} email_failed:${result.email_failed} email_opt_out:${result.email_opted_out}`,
        actor,
        opts.ipAddress ?? null,
        String(alert.id),
        nowIso,
      ],
    })
    .catch(() => {});

  return result;
}

function lagosTodayDate(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export async function drainNotificationQueue(
  client: Client,
  opts: {
    alertId?: number;
    limit?: number;
    emailDigestEnabled?: boolean;
    resendApiKey?: string;
    sendEmailFn?: (to: string, job: Parameters<typeof sendJobEmail>[1]) => Promise<EmailResult>;
    unsubscribeUrlBuilder?: (email: string) => string;
    actor?: string;
    ipAddress?: string | null;
    now?: Date;
    maxQueueAgeDays?: number;
    maxReminderAgeHours?: number;
  } = {},
): Promise<{
  emailConfigured: boolean;
  emailDigestEnabled: boolean;
  attempted: number;
  sent: number;
  failed: number;
  deadLettered: number;
  paused: number;
  staleSkipped: number;
}> {
  const apiKey = opts.resendApiKey !== undefined ? opts.resendApiKey : process.env.RESEND_API_KEY;
  const emailConfigured = Boolean(String(apiKey || "").trim());
  const emailDigestEnabled = opts.emailDigestEnabled !== false;
  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const todayLagos = lagosTodayDate(nowDate);
  const maxQueueAgeDays = Math.max(1, Math.trunc(opts.maxQueueAgeDays ?? 7));
  const maxReminderAgeHours = Math.max(1, Math.trunc(opts.maxReminderAgeHours ?? 24));
  const staleQueueCutoffIso = new Date(
    nowDate.getTime() - maxQueueAgeDays * 86400 * 1000,
  ).toISOString();
  const staleReminderCutoffIso = new Date(
    nowDate.getTime() - maxReminderAgeHours * 3600 * 1000,
  ).toISOString();
  const limit = Math.max(1, Math.min(200, Math.trunc(opts.limit ?? 50)));
  const actor = opts.actor || "NotificationQueue";

  // Fail closed when RESEND_API_KEY is missing or email digest switch is off:
  // mark due email rows as `paused` cleanly and NEVER fake `sent`.
  if (!emailConfigured || !emailDigestEnabled) {
    const pauseReason = !emailConfigured
      ? "RESEND_API_KEY not configured; email delivery paused."
      : "notifications.email_digest_enabled is false; email delivery paused.";
    const pauseRes = await client.execute({
      sql: `UPDATE notification_deliveries
            SET status = 'paused',
                detail = ?,
                updated_at = ?
            WHERE channel = 'email'
              AND status IN ('queued', 'failed')
              ${opts.alertId ? "AND alert_id = ?" : ""}`,
      args: opts.alertId ? [pauseReason, nowIso, opts.alertId] : [pauseReason, nowIso],
    });
    return {
      emailConfigured,
      emailDigestEnabled,
      attempted: 0,
      sent: 0,
      failed: 0,
      deadLettered: 0,
      paused: Number(pauseRes.rowsAffected || 0),
      staleSkipped: 0,
    };
  }

  // Stale & closed-alert guard: expire queued/paused/failed deliveries before
  // claiming anything so historical paused backlogs, closed/expired/held jobs,
  // and >24h-old deadline reminders never blast users when cron runs.
  const staleClosedRes = await client.execute({
    sql: `UPDATE notification_deliveries
          SET status = 'skipped_opt_out',
              detail = 'Skipped stale delivery: alert closed, expired, or no longer approved.',
              updated_at = ?
          WHERE channel = 'email'
            AND status IN ('queued', 'paused', 'failed')
            ${opts.alertId ? "AND alert_id = ?" : ""}
            AND alert_id IN (
              SELECT id FROM alerts
              WHERE status != 'APPROVED'
                 OR event_type = 'RECRUITMENT_CLOSED'
                 OR workflow_status IN ('expired', 'archived')
                 OR (
                   closing_date IS NOT NULL
                   AND LENGTH(TRIM(closing_date)) >= 10
                   AND substr(TRIM(closing_date), 1, 10) < ?
                 )
            )`,
    args: opts.alertId ? [nowIso, opts.alertId, todayLagos] : [nowIso, todayLagos],
  });
  const staleAgeRes = await client.execute({
    sql: `UPDATE notification_deliveries
          SET status = 'skipped_opt_out',
              detail = 'Skipped stale delivery: queued item expired prior to dispatch window.',
              updated_at = ?
          WHERE channel = 'email'
            AND status IN ('queued', 'paused', 'failed')
            ${opts.alertId ? "AND alert_id = ?" : ""}
            AND (
              created_at < ?
              OR (recipient_key LIKE 'reminder:%' AND created_at < ?)
            )`,
    args: opts.alertId
      ? [nowIso, opts.alertId, staleQueueCutoffIso, staleReminderCutoffIso]
      : [nowIso, staleQueueCutoffIso, staleReminderCutoffIso],
  });
  let staleSkipped =
    Number(staleClosedRes.rowsAffected || 0) + Number(staleAgeRes.rowsAffected || 0);

  const sender = opts.sendEmailFn ?? sendJobEmail;
  const dueRes = await client.execute({
    sql: `SELECT nd.id, nd.alert_id, nd.user_id, nd.recipient_key, nd.email, nd.attempts, nd.max_attempts,
                 nd.match_reasons_json, nd.created_at AS queued_at,
                 a.title, a.deadline, a.status AS alert_status, a.event_type AS alert_event_type,
                 a.workflow_status AS alert_workflow_status, a.closing_date AS alert_closing_date,
                 ag.name AS agency_name,
                 COALESCE(wu.email_alerts_enabled, 1) AS email_alerts_enabled
          FROM notification_deliveries nd
          JOIN alerts a ON a.id = nd.alert_id
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          LEFT JOIN web_users wu ON wu.user_id = nd.user_id
          WHERE nd.channel = 'email'
            AND nd.status IN ('queued', 'paused', 'failed')
            AND nd.attempts < nd.max_attempts
            AND (nd.next_retry_at IS NULL OR nd.next_retry_at <= ?)
            ${opts.alertId ? "AND nd.alert_id = ?" : ""}
          ORDER BY nd.id ASC
          LIMIT ?`,
    args: opts.alertId ? [nowIso, opts.alertId, limit] : [nowIso, limit],
  });

  let attempted = 0;
  let sent = 0;
  let failed = 0;
  let deadLettered = 0;
  let paused = 0;

  for (const row of dueRes.rows as Array<Record<string, unknown>>) {
    const deliveryId = Number(row.id);
    const alertId = Number(row.alert_id);
    const emailAddr = String(row.email || "").trim().toLowerCase();
    if (!emailAddr) continue;

    // Defense-in-depth per-row check against closed/past-closing/stale queue entries
    const alertClosingDay = String(row.alert_closing_date || "").trim().slice(0, 10);
    const queuedAtStr = String(row.queued_at || "");
    const queuedAtMs = queuedAtStr ? Date.parse(queuedAtStr.includes("T") ? queuedAtStr : `${queuedAtStr.replace(" ", "T")}Z`) : NaN;
    const isReminderRow = String(row.recipient_key || "").startsWith("reminder:");
    const maxAgeMs = (isReminderRow ? maxReminderAgeHours * 3600 : maxQueueAgeDays * 86400) * 1000;
    const isAlertClosedOrUnapproved =
      String(row.alert_status || "") !== "APPROVED" ||
      String(row.alert_event_type || "") === "RECRUITMENT_CLOSED" ||
      ["expired", "archived"].includes(String(row.alert_workflow_status || "")) ||
      (/^\d{4}-\d{2}-\d{2}$/.test(alertClosingDay) && alertClosingDay < todayLagos);
    const isTooOld = Number.isFinite(queuedAtMs) && nowDate.getTime() - queuedAtMs > maxAgeMs;
    if (isAlertClosedOrUnapproved || isTooOld) {
      staleSkipped += 1;
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'skipped_opt_out', detail = ?, updated_at = ?
              WHERE id = ?`,
        args: [
          isAlertClosedOrUnapproved
            ? "Skipped stale delivery: alert closed, expired, or no longer approved."
            : "Skipped stale delivery: queued item expired prior to dispatch window.",
          nowIso,
          deliveryId,
        ],
      });
      continue;
    }

    // Re-check both web_users email_alerts_enabled and keyword_subscriptions opt-out before sending
    if (row.user_id != null && Number(row.email_alerts_enabled ?? 1) === 0) {
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'skipped_opt_out', detail = 'Opted out prior to send.', updated_at = ?
              WHERE id = ?`,
        args: [nowIso, deliveryId],
      });
      await client
        .execute({
          sql: "UPDATE email_deliveries SET status = 'skipped_opt_out', detail = 'Opted out prior to send.', updated_at = ? WHERE alert_id = ? AND LOWER(email) = ?",
          args: [nowIso, alertId, emailAddr],
        })
        .catch(() => {});
      continue;
    }

    const reasons = parseJsonStringArray(row.match_reasons_json);
    const kwReasons = reasons.filter((r) => r.startsWith("keyword:")).map((r) => r.slice(8).trim().toLowerCase());
    const hasNonKwPrefSignal =
      row.user_id != null &&
      Number(row.email_alerts_enabled ?? 1) === 1 &&
      reasons.some((r) => r === "saved" || r.startsWith("agency:") || r.startsWith("state:"));

    if (kwReasons.length > 0 || !hasNonKwPrefSignal) {
      const kwStatusRes = await client
        .execute({
          sql: "SELECT LOWER(TRIM(query_text)) AS q, is_active FROM keyword_subscriptions WHERE LOWER(TRIM(email)) = ?",
          args: [emailAddr],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      const activeKws = new Set<string>();
      for (const kr of kwStatusRes.rows) {
        if (Number(kr.is_active ?? 0) === 1) {
          activeKws.add(String(kr.q || ""));
        }
      }
      const anyMatchedKwStillActive =
        kwReasons.length > 0 ? kwReasons.some((q) => activeKws.has(q)) : activeKws.size > 0;
      if (!hasNonKwPrefSignal && !anyMatchedKwStillActive) {
        await client.execute({
          sql: `UPDATE notification_deliveries
                SET status = 'skipped_opt_out', detail = 'Keyword subscription unsubscribed prior to send.', updated_at = ?
                WHERE id = ?`,
          args: [nowIso, deliveryId],
        });
        await client
          .execute({
            sql: "UPDATE email_deliveries SET status = 'skipped_opt_out', detail = 'Keyword subscription unsubscribed prior to send.', updated_at = ? WHERE alert_id = ? AND LOWER(email) = ?",
            args: [nowIso, alertId, emailAddr],
          })
          .catch(() => {});
        continue;
      }
    }

    const claim = await client.execute({
      sql: `UPDATE notification_deliveries
            SET status = 'sending', updated_at = ?
            WHERE id = ? AND status IN ('queued', 'paused', 'failed')
            RETURNING id`,
      args: [nowIso, deliveryId],
    });
    if (claim.rows.length === 0) continue;

    attempted += 1;
    const keywordLabel = reasons.find((r) => r.startsWith("keyword:"))?.slice(8) || reasons[0];
    const sendResult = await sender(emailAddr, {
      title: String(row.title || "Recruitment Alert"),
      agencyName: String(row.agency_name || "Federal Agency"),
      url: buildJobPageUrl(alertId, String(row.title || "Recruitment Alert")),
      deadline: row.deadline ? String(row.deadline) : null,
      keyword: keywordLabel,
      unsubscribeUrl: opts.unsubscribeUrlBuilder ? opts.unsubscribeUrlBuilder(emailAddr) : undefined,
    });

    if (!sendResult.configured) {
      paused += 1;
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'paused', detail = ?, updated_at = ?
              WHERE id = ?`,
        args: [sendResult.detail || "Provider not configured.", nowIso, deliveryId],
      });
      continue;
    }

    const nextAttempts = Number(row.attempts ?? 0) + 1;
    const maxAttempts = Number(row.max_attempts ?? 5);

    if (sendResult.sent) {
      sent += 1;
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'sent',
                  attempts = ?,
                  next_retry_at = NULL,
                  last_error = NULL,
                  detail = 'Sent via Resend',
                  provider_message_id = ?,
                  sent_at = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [nextAttempts, sendResult.id || "sent", nowIso, nowIso, deliveryId],
      });
      await client
        .execute({
          sql: `UPDATE email_deliveries
                SET status = 'sent',
                    attempts = ?,
                    next_retry_at = NULL,
                    last_error = NULL,
                    error_detail = NULL,
                    detail = ?,
                    sent_at = ?,
                    updated_at = ?
                WHERE alert_id = ? AND LOWER(email) = ?`,
          args: [nextAttempts, sendResult.id || "sent", nowIso, nowIso, alertId, emailAddr],
        })
        .catch(() => {});
    } else if (nextAttempts >= maxAttempts) {
      deadLettered += 1;
      const errText = String(sendResult.detail || "Delivery failed").slice(0, 500);
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'dead_letter',
                  attempts = ?,
                  next_retry_at = NULL,
                  last_error = ?,
                  detail = 'Moved to dead-letter queue after max attempts.',
                  dead_lettered_at = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [nextAttempts, errText, nowIso, nowIso, deliveryId],
      });
      await client
        .execute({
          sql: `UPDATE email_deliveries
                SET status = 'dead_letter',
                    attempts = ?,
                    next_retry_at = NULL,
                    last_error = ?,
                    error_detail = ?,
                    dead_lettered_at = ?,
                    updated_at = ?
                WHERE alert_id = ? AND LOWER(email) = ?`,
          args: [nextAttempts, errText, errText, nowIso, nowIso, alertId, emailAddr],
        })
        .catch(() => {});
    } else {
      failed += 1;
      const errText = String(sendResult.detail || "Transient email error").slice(0, 500);
      const backoffSec = computeDeliveryBackoffSeconds(nextAttempts);
      const nextRetryIso = new Date(nowDate.getTime() + backoffSec * 1000).toISOString();
      await client.execute({
        sql: `UPDATE notification_deliveries
              SET status = 'failed',
                  attempts = ?,
                  next_retry_at = ?,
                  last_error = ?,
                  detail = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [
          nextAttempts,
          nextRetryIso,
          errText,
          `Retry #${nextAttempts} scheduled for ${nextRetryIso}`,
          nowIso,
          deliveryId,
        ],
      });
      await client
        .execute({
          sql: `UPDATE email_deliveries
                SET status = 'failed',
                    attempts = ?,
                    next_retry_at = ?,
                    last_error = ?,
                    error_detail = ?,
                    updated_at = ?
                WHERE alert_id = ? AND LOWER(email) = ?`,
          args: [nextAttempts, nextRetryIso, errText, errText, nowIso, alertId, emailAddr],
        })
        .catch(() => {});
    }
  }

  if (attempted > 0 || staleSkipped > 0) {
    await client
      .execute({
        sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, created_at)
              VALUES ('NOTIFICATION_QUEUE_DRAINED', ?, ?, ?, 'notification_delivery', ?)`,
        args: [
          `attempted:${attempted} sent:${sent} failed:${failed} dead_lettered:${deadLettered} paused:${paused} stale_skipped:${staleSkipped}`,
          actor,
          opts.ipAddress ?? null,
          nowIso,
        ],
      })
      .catch(() => {});
  }

  return {
    emailConfigured,
    emailDigestEnabled,
    attempted,
    sent,
    failed,
    deadLettered,
    paused,
    staleSkipped,
  };
}

export async function retryNotificationDelivery(
  client: Client,
  deliveryId: number,
  actor: string,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM notification_deliveries WHERE id = ? LIMIT 1",
    args: [deliveryId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new NotificationSocialError("Notification delivery not found.", 404, "NOT_FOUND");
  }
  if (row.status === "sent") {
    throw new NotificationSocialError("Delivery already sent.", 409, "ALREADY_SENT");
  }
  if (row.status === "skipped_opt_out") {
    throw new NotificationSocialError(
      "Cannot retry delivery for an opted-out subscriber.",
      409,
      "SUBSCRIBER_OPTED_OUT",
    );
  }
  const nowIso = new Date().toISOString();
  const nextMax = Math.max(Number(row.max_attempts ?? 5), Number(row.attempts ?? 0) + 1);
  const upd = await client.execute({
    sql: `UPDATE notification_deliveries
          SET status = 'queued',
              max_attempts = ?,
              next_retry_at = NULL,
              dead_lettered_at = NULL,
              detail = 'Re-queued manually by administrator.',
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [nextMax, nowIso, deliveryId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('NOTIFICATION_DELIVERY_RETRIED', ?, ?, ?, 'notification_delivery', ?, ?, ?, ?)`,
    args: [
      `Re-queued delivery:${deliveryId} channel:${String(row.channel)} from:${String(row.status)}`,
      actor,
      ipAddress,
      String(deliveryId),
      JSON.stringify({ status: row.status, attempts: row.attempts }),
      JSON.stringify({ status: updated.status, max_attempts: updated.max_attempts }),
      nowIso,
    ],
  });
  return updated;
}

export async function listNotificationQueueAndStats(
  client: Client,
  params: { status?: string; channel?: string; limit?: number; offset?: number } = {},
): Promise<{
  stats: {
    total: number;
    queued: number;
    paused: number;
    sent: number;
    failed: number;
    deadLetter: number;
    optedOut: number;
  };
  deliveries: Array<Record<string, unknown>>;
  count: number;
  limit: number;
  offset: number;
}> {
  const countsRes = await client.execute(`
    SELECT COUNT(*) AS total,
           SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) AS queued,
           SUM(CASE WHEN status = 'paused' THEN 1 ELSE 0 END) AS paused,
           SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
           SUM(CASE WHEN status = 'dead_letter' THEN 1 ELSE 0 END) AS dead_letter,
           SUM(CASE WHEN status = 'skipped_opt_out' THEN 1 ELSE 0 END) AS opted_out
    FROM notification_deliveries
  `);
  const c = (countsRes.rows[0] ?? {}) as Record<string, unknown>;
  const where: string[] = [];
  const args: Array<string | number> = [];
  if (params.status && params.status !== "all") {
    where.push("nd.status = ?");
    args.push(params.status);
  }
  if (params.channel && params.channel !== "all") {
    where.push("nd.channel = ?");
    args.push(params.channel);
  }
  const limit = Math.max(1, Math.min(100, Math.trunc(params.limit ?? 50)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const filteredCountRes = await client.execute({
    sql: `SELECT COUNT(*) AS count FROM notification_deliveries nd ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`,
    args: [...args],
  });
  const count = Number((filteredCountRes.rows[0] as Record<string, unknown> | undefined)?.count ?? 0);
  args.push(limit, offset);
  const rowsRes = await client.execute({
    sql: `SELECT nd.*, a.title AS alert_title
          FROM notification_deliveries nd
          LEFT JOIN alerts a ON a.id = nd.alert_id
          ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY nd.id DESC
          LIMIT ? OFFSET ?`,
    args,
  });

  return {
    stats: {
      total: Number(c.total ?? 0),
      queued: Number(c.queued ?? 0),
      paused: Number(c.paused ?? 0),
      sent: Number(c.sent ?? 0),
      failed: Number(c.failed ?? 0),
      deadLetter: Number(c.dead_letter ?? 0),
      optedOut: Number(c.opted_out ?? 0),
    },
    deliveries: rowsRes.rows as Array<Record<string, unknown>>,
    count,
    limit,
    offset,
  };
}

// ─── Telegram Queue (Draft -> Admin Approve -> Cover-Live Gate -> Send) ──────


export async function verifyAlertCoverLive(
  client: Client,
  alertId: number,
): Promise<{
  ok: true;
  alert: Record<string, unknown>;
  jobUrl: string;
} | {
  ok: false;
  code: string;
  error: string;
}> {
  const res = await client.execute({
    sql: `SELECT a.*, ag.name AS agency_name, ag.acronym AS agency_acronym
          FROM alerts a
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          WHERE a.id = ? LIMIT 1`,
    args: [alertId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    return { ok: false, code: "ALERT_NOT_FOUND", error: `Alert #${alertId} does not exist.` };
  }
  if (String(row.status || "") !== "APPROVED") {
    return {
      ok: false,
      code: "ALERT_NOT_APPROVED",
      error: "Telegram queue requires an APPROVED public alert.",
    };
  }
  const rawCoverUrl = String(row.cover_image_url || "").trim();
  if (!rawCoverUrl) {
    return {
      ok: false,
      code: "COVER_NOT_LIVE",
      error: "Cover-live gate failed: attach an active cover image before approving or sending Telegram.",
    };
  }

  // Strictly permit only first-party RecruitmentAlert covers (site-relative path or
  // exact https://[www.]recruitmentalert.com.ng/... URL). External URLs are rejected
  // outright to eliminate SSRF and third-party dependency risks.
  let localPath: string | null = null;
  if (rawCoverUrl.startsWith("/") && !rawCoverUrl.startsWith("//")) {
    localPath = rawCoverUrl.split(/[?#]/)[0];
  } else {
    let parsed: URL;
    try {
      parsed = new URL(rawCoverUrl);
    } catch {
      return {
        ok: false,
        code: "COVER_NOT_LIVE",
        error: "Cover-live gate failed: cover_image_url is not a valid RecruitmentAlert asset path.",
      };
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return {
        ok: false,
        code: "COVER_NOT_LIVE",
        error: "Cover-live gate failed: unsupported cover URL scheme.",
      };
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "recruitmentalert.com.ng") {
      return {
        ok: false,
        code: "COVER_NOT_LIVE",
        error: "Cover-live gate failed: external cover URLs are not permitted; use a RecruitmentAlert cover asset.",
      };
    }
    localPath = parsed.pathname;
  }

  const mediaMatch = localPath.match(/^\/api\/v1\/media\/([^/?#]+)\/([^/?#]+)$/);
  if (mediaMatch) {
    const kind = decodeURIComponent(mediaMatch[1]);
    const ownerKey = decodeURIComponent(mediaMatch[2]);
    const mediaRes = await client.execute({
      sql: `SELECT id, deleted_at, byte_size
            FROM media_assets
            WHERE kind = ? AND owner_key = ?
            LIMIT 1`,
      args: [kind, ownerKey],
    });
    const asset = mediaRes.rows[0] as Record<string, unknown> | undefined;
    if (!asset || asset.deleted_at != null || Number(asset.byte_size ?? 0) <= 0) {
      return {
        ok: false,
        code: "COVER_NOT_LIVE",
        error: "Cover-live gate failed: referenced media cover is quarantined or missing.",
      };
    }
    return {
      ok: true,
      alert: row,
      jobUrl: buildJobPageUrl(alertId, String(row.title || "")),
    };
  }

  // First-party static asset check (e.g. /jobs/0032-GA-v3.svg)
  if (localPath.includes("..") || localPath.includes("\\") || localPath.includes("\0")) {
    return {
      ok: false,
      code: "COVER_NOT_LIVE",
      error: "Cover-live gate failed: invalid static cover path.",
    };
  }
  const rel = localPath.replace(/^\/+/, "");
  if (!rel) {
    return {
      ok: false,
      code: "COVER_NOT_LIVE",
      error: "Cover-live gate failed: empty static cover path.",
    };
  }
  const staticRoots = [
    path.resolve(process.cwd(), "public"),
    path.resolve(process.cwd(), ".vercel", "output", "static"),
  ].filter((root) => existsSync(root));

  let staticLive = false;
  if (staticRoots.length > 0) {
    for (const root of staticRoots) {
      const candidate = path.resolve(root, rel);
      if (!candidate.startsWith(root + path.sep)) continue;
      try {
        const st = statSync(candidate);
        if (st.isFile() && st.size > 0) {
          staticLive = true;
          break;
        }
      } catch {
        // check next root
      }
    }
  }
  // Stage 4b: no static-cover allowlist fallback. Covers must be
  // DB media assets (checked above) or real files in the bundle.

  if (!staticLive) {
    return {
      ok: false,
      code: "COVER_NOT_LIVE",
      error: `Cover-live gate failed: static cover asset ${localPath} does not exist or is empty.`,
    };
  }

  return {
    ok: true,
    alert: row,
    jobUrl: buildJobPageUrl(alertId, String(row.title || "")),
  };
}

export function buildTelegramDraftMessage(alert: {
  id: number;
  title: string;
  agencyName: string;
  deadline?: string | null;
  closingDate?: string | null;
}): { messageText: string; targetUrl: string } {
  const targetUrl = buildJobPageUrl(alert.id, alert.title);
  const title = stripEmDashes(alert.title);
  const agency = stripEmDashes(alert.agencyName || "Public Agency");
  const deadline = stripEmDashes(alert.closingDate || alert.deadline || "");
  const lines = [
    `NEW RECRUITMENT NOTICE`,
    "",
    `Agency: ${agency}`,
    `Notice: ${title}`,
  ];
  if (deadline) lines.push(`Deadline: ${deadline}`);
  lines.push("Applying is free on the employer official portal.");
  lines.push("");
  lines.push(`See details and how to apply: ${targetUrl}`);
  return {
    messageText: lines.join("\n"),
    targetUrl,
  };
}

export function validateTelegramMessageContent(
  messageText: string,
  expectedJobUrl: string,
  channelHandle: string,
): { ok: true } | { ok: false; code: string; error: string } {
  if (channelHandle !== APPROVED_TELEGRAM_CHANNEL) {
    return {
      ok: false,
      code: "CHANNEL_FORBIDDEN",
      error: `Only ${APPROVED_TELEGRAM_CHANNEL} is authorised for Telegram broadcasts.`,
    };
  }
  const clean = String(messageText || "").trim();
  if (!clean || clean.length < 20) {
    return { ok: false, code: "EMPTY_MESSAGE", error: "Telegram draft message is too short." };
  }
  if (detectEmDashFields({ message_text: clean }).length > 0) {
    return { ok: false, code: "EM_DASH_FORBIDDEN", error: "Telegram message cannot contain em dashes." };
  }
  if (!clean.includes(expectedJobUrl)) {
    return {
      ok: false,
      code: "JOB_LINK_REQUIRED",
      error: `Telegram message must link to our job page (${expectedJobUrl}).`,
    };
  }
  // Never permit direct external official portal links in Telegram broadcast text.
  const urls = clean.match(/https?:\/\/[^\s)>\]]+/gi) || [];
  for (const raw of urls) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
      if (host !== "recruitmentalert.com.ng") {
        return {
          ok: false,
          code: "EXTERNAL_LINK_FORBIDDEN",
          error: `Telegram broadcast cannot contain external URLs (${host}); link only to recruitmentalert.com.ng.`,
        };
      }
    } catch {
      return { ok: false, code: "INVALID_URL", error: "Telegram message contains a malformed URL." };
    }
  }
  return { ok: true };
}

export async function createTelegramQueueDraft(
  client: Client,
  params: {
    alertId: number;
    messageText?: string;
    channelHandle?: string;
    actor: string;
    actorId: number | null;
    ipAddress?: string | null;
  },
): Promise<{ created: boolean; item: Record<string, unknown> }> {
  const channelHandle = String(params.channelHandle || APPROVED_TELEGRAM_CHANNEL).trim();
  if (channelHandle !== APPROVED_TELEGRAM_CHANNEL) {
    throw new NotificationSocialError(
      `Only ${APPROVED_TELEGRAM_CHANNEL} is authorised.`,
      400,
      "CHANNEL_FORBIDDEN",
    );
  }
  const coverCheck = await verifyAlertCoverLive(client, params.alertId);
  if (!coverCheck.ok) {
    throw new NotificationSocialError(coverCheck.error, 400, coverCheck.code);
  }

  const built = buildTelegramDraftMessage({
    id: params.alertId,
    title: String(coverCheck.alert.title || ""),
    agencyName: String(coverCheck.alert.agency_name || "Federal Agency"),
    deadline: coverCheck.alert.deadline ? String(coverCheck.alert.deadline) : null,
    closingDate: coverCheck.alert.closing_date ? String(coverCheck.alert.closing_date) : null,
  });
  const messageText = String(params.messageText || built.messageText).trim();
  const contentCheck = validateTelegramMessageContent(
    messageText,
    built.targetUrl,
    channelHandle,
  );
  if (!contentCheck.ok) {
    throw new NotificationSocialError(contentCheck.error, 400, contentCheck.code);
  }

  const idempotencyKey = `tg_alert_${params.alertId}`;
  const existing = await client.execute({
    sql: "SELECT * FROM telegram_queue WHERE idempotency_key = ? LIMIT 1",
    args: [idempotencyKey],
  });
  if (existing.rows.length > 0 && existing.rows[0].status !== "cancelled") {
    return {
      created: false,
      item: existing.rows[0] as Record<string, unknown>,
    };
  }

  const nowIso = new Date().toISOString();
  let item: Record<string, unknown>;
  if (existing.rows.length > 0 && existing.rows[0].status === "cancelled") {
    const upd = await client.execute({
      sql: `UPDATE telegram_queue
            SET message_text = ?, target_url = ?, status = 'draft',
                attempts = 0, last_error = NULL, approved_by_id = NULL, approved_by = NULL, approved_at = NULL,
                created_by_id = ?, created_by = ?, updated_at = ?
            WHERE id = ?
            RETURNING *`,
      args: [
        messageText,
        built.targetUrl,
        params.actorId,
        params.actor,
        nowIso,
        Number(existing.rows[0].id),
      ],
    });
    item = upd.rows[0] as Record<string, unknown>;
  } else {
    const ins = await client.execute({
      sql: `INSERT INTO telegram_queue
            (alert_id, idempotency_key, channel_handle, message_text, target_url, status, created_by_id, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
            RETURNING *`,
      args: [
        params.alertId,
        idempotencyKey,
        channelHandle,
        messageText,
        built.targetUrl,
        params.actorId,
        params.actor,
        nowIso,
        nowIso,
      ],
    });
    item = ins.rows[0] as Record<string, unknown>;
  }

  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, after_json, created_at)
          VALUES ('TELEGRAM_DRAFT_CREATED', ?, ?, ?, 'telegram_queue', ?, ?, ?)`,
    args: [
      `alert:${params.alertId} channel:${channelHandle} status:draft`,
      params.actor,
      params.ipAddress ?? null,
      String(item.id),
      JSON.stringify({ id: item.id, alert_id: params.alertId, status: "draft", target_url: built.targetUrl }),
      nowIso,
    ],
  });

  return { created: true, item };
}

export async function updateTelegramQueueDraft(
  client: Client,
  queueId: number,
  messageText: string,
  actor: string,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM telegram_queue WHERE id = ? LIMIT 1",
    args: [queueId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Telegram queue item not found.", 404, "NOT_FOUND");
  if (row.status === "sent") {
    throw new NotificationSocialError("Sent Telegram messages cannot be edited.", 409, "ALREADY_SENT");
  }
  const cleanText = String(messageText || "").trim();
  const contentCheck = validateTelegramMessageContent(
    cleanText,
    String(row.target_url || ""),
    String(row.channel_handle || APPROVED_TELEGRAM_CHANNEL),
  );
  if (!contentCheck.ok) {
    throw new NotificationSocialError(contentCheck.error, 400, contentCheck.code);
  }
  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: `UPDATE telegram_queue
          SET message_text = ?,
              status = CASE WHEN status = 'approved' THEN 'draft' ELSE status END,
              approved_by_id = CASE WHEN status = 'approved' THEN NULL ELSE approved_by_id END,
              approved_by = CASE WHEN status = 'approved' THEN NULL ELSE approved_by END,
              approved_at = CASE WHEN status = 'approved' THEN NULL ELSE approved_at END,
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [cleanText, nowIso, queueId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('TELEGRAM_DRAFT_UPDATED', ?, ?, ?, 'telegram_queue', ?, ?, ?, ?)`,
    args: [
      `queue:${queueId} edited`,
      actor,
      ipAddress,
      String(queueId),
      JSON.stringify({ message_text: row.message_text, status: row.status }),
      JSON.stringify({ message_text: updated.message_text, status: updated.status }),
      nowIso,
    ],
  });
  return updated;
}

export async function approveTelegramQueueItem(
  client: Client,
  queueId: number,
  actor: string,
  actorId: number | null,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM telegram_queue WHERE id = ? LIMIT 1",
    args: [queueId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Telegram queue item not found.", 404, "NOT_FOUND");
  if (row.status === "sent") {
    throw new NotificationSocialError("Telegram item already sent.", 409, "ALREADY_SENT");
  }
  if (row.status === "cancelled") {
    throw new NotificationSocialError("Cancelled Telegram item cannot be approved.", 409, "CANCELLED");
  }

  const alertId = Number(row.alert_id);
  const coverCheck = await verifyAlertCoverLive(client, alertId);
  if (!coverCheck.ok) {
    throw new NotificationSocialError(coverCheck.error, 400, coverCheck.code);
  }
  const contentCheck = validateTelegramMessageContent(
    String(row.message_text || ""),
    coverCheck.jobUrl,
    String(row.channel_handle || APPROVED_TELEGRAM_CHANNEL),
  );
  if (!contentCheck.ok) {
    throw new NotificationSocialError(contentCheck.error, 400, contentCheck.code);
  }

  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: `UPDATE telegram_queue
          SET status = 'approved',
              approved_by_id = ?,
              approved_by = ?,
              approved_at = ?,
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [actorId, actor, nowIso, nowIso, queueId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('TELEGRAM_DRAFT_APPROVED', ?, ?, ?, 'telegram_queue', ?, ?, ?, ?)`,
    args: [
      `queue:${queueId} alert:${alertId} approved`,
      actor,
      ipAddress,
      String(queueId),
      JSON.stringify({ status: row.status }),
      JSON.stringify({ status: "approved", approved_by: actor }),
      nowIso,
    ],
  });
  return updated;
}

export type TelegramSendFn = (
  channelId: string,
  text: string,
) => Promise<{ ok: true; messageId: number } | { ok: false; error: string }>;

export async function sendTelegramQueueItem(
  client: Client,
  queueId: number,
  actor: string,
  opts: {
    ipAddress?: string | null;
    botToken?: string;
    channelId?: string;
    sendFn?: TelegramSendFn;
    now?: Date;
  } = {},
): Promise<{ sent: boolean; alreadySent?: boolean; item: Record<string, unknown>; detail: string }> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM telegram_queue WHERE id = ? LIMIT 1",
    args: [queueId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Telegram queue item not found.", 404, "NOT_FOUND");
  if (row.status === "sent") {
    return {
      sent: true,
      alreadySent: true,
      item: row,
      detail: "Idempotent no-op: this Telegram alert was already sent.",
    };
  }
  if (row.status !== "approved" && row.status !== "failed") {
    throw new NotificationSocialError(
      `Telegram item must be approved by an administrator before sending (current status: ${String(row.status)}).`,
      400,
      "APPROVAL_REQUIRED",
    );
  }

  const alertId = Number(row.alert_id);
  const coverCheck = await verifyAlertCoverLive(client, alertId);
  if (!coverCheck.ok) {
    throw new NotificationSocialError(coverCheck.error, 400, coverCheck.code);
  }
  const contentCheck = validateTelegramMessageContent(
    String(row.message_text || ""),
    coverCheck.jobUrl,
    String(row.channel_handle || APPROVED_TELEGRAM_CHANNEL),
  );
  if (!contentCheck.ok) {
    throw new NotificationSocialError(contentCheck.error, 400, contentCheck.code);
  }

  const botToken = opts.botToken !== undefined ? opts.botToken : process.env.TELEGRAM_BOT_TOKEN;
  const channelId = opts.channelId !== undefined ? opts.channelId : process.env.TELEGRAM_CHANNEL_ID;
  if (!opts.sendFn && (!String(botToken || "").trim() || !String(channelId || "").trim())) {
    throw new NotificationSocialError(
      "Telegram broadcast is not configured: TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID must be set in environment.",
      503,
      "TELEGRAM_NOT_CONFIGURED",
    );
  }

  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const claim = await client.execute({
    sql: `UPDATE telegram_queue
          SET status = 'sending', updated_at = ?
          WHERE id = ? AND status IN ('approved', 'failed')
          RETURNING *`,
    args: [nowIso, queueId],
  });
  if (claim.rows.length === 0) {
    const latest = (
      await client.execute({ sql: "SELECT * FROM telegram_queue WHERE id = ? LIMIT 1", args: [queueId] })
    ).rows[0] as Record<string, unknown>;
    if (latest?.status === "sent") {
      return { sent: true, alreadySent: true, item: latest, detail: "Already sent." };
    }
    throw new NotificationSocialError("Telegram item is locked by another send operation.", 409, "CONFLICT");
  }

  let sendOut: { ok: true; messageId: number } | { ok: false; error: string };
  if (opts.sendFn) {
    sendOut = await opts.sendFn(String(channelId || APPROVED_TELEGRAM_CHANNEL), String(row.message_text));
  } else {
    try {
      const apiRes = await fetch(
        `https://api.telegram.org/bot${encodeURIComponent(String(botToken))}/sendMessage`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: channelId,
            text: String(row.message_text),
            disable_web_page_preview: true,
          }),
          signal: AbortSignal.timeout(8000),
        },
      );
      const bodyJson = (await apiRes.json().catch(() => ({}))) as {
        ok?: boolean;
        description?: string;
        result?: { message_id?: number };
      };
      if (!apiRes.ok || !bodyJson?.ok) {
        sendOut = {
          ok: false,
          error: String(bodyJson?.description || `Telegram HTTP ${apiRes.status}`).slice(0, 300),
        };
      } else {
        sendOut = { ok: true, messageId: Number(bodyJson.result?.message_id || 0) };
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      sendOut = { ok: false, error: msg.slice(0, 300) };
    }
  }

  const nextAttempts = Number(row.attempts ?? 0) + 1;
  if (sendOut.ok) {
    const upd = await client.execute({
      sql: `UPDATE telegram_queue
            SET status = 'sent',
                attempts = ?,
                telegram_message_id = ?,
                last_error = NULL,
                next_retry_at = NULL,
                sent_by = ?,
                sent_at = ?,
                updated_at = ?
            WHERE id = ?
            RETURNING *`,
      args: [nextAttempts, sendOut.messageId, actor, nowIso, nowIso, queueId],
    });
    const updated = upd.rows[0] as Record<string, unknown>;
    await client.execute({
      sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, created_at)
            VALUES ('TELEGRAM_BROADCAST_SENT', ?, ?, ?, 'telegram_queue', ?, ?)`,
      args: [
        `alert:${alertId} queue:${queueId} message_id:${sendOut.messageId} Sent via telegram_queue`,
        actor,
        opts.ipAddress ?? null,
        String(queueId),
        nowIso,
      ],
    });
    return { sent: true, item: updated, detail: "Sent to @RecruitmentAlertch." };
  }

  const backoffSec = computeDeliveryBackoffSeconds(nextAttempts);
  const nextRetryIso = new Date(nowDate.getTime() + backoffSec * 1000).toISOString();
  const updFail = await client.execute({
    sql: `UPDATE telegram_queue
          SET status = 'failed',
              attempts = ?,
              last_error = ?,
              next_retry_at = ?,
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [nextAttempts, sendOut.error, nextRetryIso, nowIso, queueId],
  });
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, created_at)
          VALUES ('TELEGRAM_BROADCAST_FAILED', ?, ?, ?, 'telegram_queue', ?, ?)`,
    args: [
      `alert:${alertId} queue:${queueId} error:${sendOut.error}`,
      actor,
      opts.ipAddress ?? null,
      String(queueId),
      nowIso,
    ],
  });
  return {
    sent: false,
    item: updFail.rows[0] as Record<string, unknown>,
    detail: `Telegram send failed: ${sendOut.error}`,
  };
}

export async function cancelTelegramQueueItem(
  client: Client,
  queueId: number,
  actor: string,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM telegram_queue WHERE id = ? LIMIT 1",
    args: [queueId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Telegram queue item not found.", 404, "NOT_FOUND");
  if (row.status === "sent") {
    throw new NotificationSocialError("Sent Telegram messages cannot be cancelled.", 409, "ALREADY_SENT");
  }
  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: "UPDATE telegram_queue SET status = 'cancelled', updated_at = ? WHERE id = ? RETURNING *",
    args: [nowIso, queueId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('TELEGRAM_QUEUE_CANCELLED', ?, ?, ?, 'telegram_queue', ?, ?, ?, ?)`,
    args: [
      `queue:${queueId} cancelled`,
      actor,
      ipAddress,
      String(queueId),
      JSON.stringify({ status: row.status }),
      JSON.stringify({ status: "cancelled" }),
      nowIso,
    ],
  });
  return updated;
}

export async function listTelegramQueue(
  client: Client,
  params: { status?: string; limit?: number; offset?: number } = {},
): Promise<{
  stats: { draft: number; approved: number; sent: number; failed: number; cancelled: number };
  items: Array<Record<string, unknown>>;
  count: number;
  limit: number;
  offset: number;
}> {
  const countsRes = await client.execute(`
    SELECT SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
           SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
           SUM(CASE WHEN status = 'sent' THEN 1 ELSE 0 END) AS sent,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
           SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) AS cancelled
    FROM telegram_queue
  `);
  const c = (countsRes.rows[0] ?? {}) as Record<string, unknown>;
  const where = params.status && params.status !== "all" ? "WHERE tq.status = ?" : "";
  const limit = Math.max(1, Math.min(100, Math.trunc(params.limit ?? 50)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const filterArgs = params.status && params.status !== "all" ? [params.status] : [];
  const filteredCountRes = await client.execute({
    sql: `SELECT COUNT(*) AS count FROM telegram_queue tq ${where}`,
    args: filterArgs,
  });
  const count = Number((filteredCountRes.rows[0] as Record<string, unknown> | undefined)?.count ?? 0);
  const args = [...filterArgs, limit, offset];
  const rowsRes = await client.execute({
    sql: `SELECT tq.*, a.title AS alert_title, a.cover_image_url
          FROM telegram_queue tq
          LEFT JOIN alerts a ON a.id = tq.alert_id
          ${where}
          ORDER BY tq.id DESC
          LIMIT ? OFFSET ?`,
    args,
  });
  return {
    stats: {
      draft: Number(c.draft ?? 0),
      approved: Number(c.approved ?? 0),
      sent: Number(c.sent ?? 0),
      failed: Number(c.failed ?? 0),
      cancelled: Number(c.cancelled ?? 0),
    },
    items: rowsRes.rows as Array<Record<string, unknown>>,
    count,
    limit,
    offset,
  };
}

// ─── Social Drafts (Facebook, LinkedIn, X — Verified Fields Only, No Auto-Post)

const DOMAIN_LIKE_RE =
  /\b(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|ng|org|net|gov|edu|io|co|uk|ly|me|info|biz|app|dev|xyz|tv|ai)\b/i;

export async function requireVerifiedAlertForSocial(
  client: Client,
  alertId: number,
  verifiedThreshold = 90,
): Promise<{
  alert: Record<string, unknown>;
  verifiedSnapshot: Record<string, unknown>;
  jobUrl: string;
}> {
  const res = await client.execute({
    sql: `SELECT a.*, ag.name AS agency_name, ag.acronym AS agency_acronym, ag.official_domains
          FROM alerts a
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          WHERE a.id = ? LIMIT 1`,
    args: [alertId],
  });
  const row = res.rows[0] as Record<string, unknown> | undefined;
  if (!row) {
    throw new NotificationSocialError(`Alert #${alertId} not found.`, 404, "ALERT_NOT_FOUND");
  }
  const verified = hasVerificationEvidence({
    status: String(row.status || ""),
    trustScore: Number(row.trust_score ?? 0),
    isVerified: Number(row.is_verified ?? 0),
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    sourceUrl: row.source_url ? String(row.source_url) : null,
  });
  if (!verified || Number(row.trust_score ?? 0) < verifiedThreshold) {
    throw new NotificationSocialError(
      `Social drafts require an APPROVED, verified job alert (trust_score >= ${verifiedThreshold}).`,
      400,
      "ALERT_NOT_VERIFIED",
    );
  }
  const jobUrl = buildJobPageUrl(alertId, String(row.title || ""));
  const verifiedSnapshot = {
    alert_id: alertId,
    title: stripEmDashes(row.title),
    agency_name: stripEmDashes(row.agency_name || "Public Agency"),
    agency_acronym: stripEmDashes(row.agency_acronym || ""),
    positions: stripEmDashes(row.positions || ""),
    closing_date: row.closing_date ? String(row.closing_date) : null,
    deadline: stripEmDashes(row.deadline || ""),
    location_state: stripEmDashes(row.location_state || ""),
    trust_score: Number(row.trust_score ?? 0),
    verified_at: row.verified_at ? String(row.verified_at) : null,
    job_url: jobUrl,
  };
  return { alert: row, verifiedSnapshot, jobUrl };
}

export function validateSocialDraftCopy(
  platform: SocialPlatform,
  copyText: string,
  expectedJobUrl?: string,
): { ok: true } | { ok: false; code: string; error: string } {
  const clean = String(copyText || "").trim();
  if (!clean || clean.length < 15) {
    return { ok: false, code: "EMPTY_COPY", error: "Social draft copy cannot be empty." };
  }
  if (detectEmDashFields({ copy_text: clean }).length > 0) {
    return {
      ok: false,
      code: "EM_DASH_FORBIDDEN",
      error: "Social draft copy must not contain em dashes.",
    };
  }
  if (platform === "x") {
    if (clean.length > 280) {
      return {
        ok: false,
        code: "X_TOO_LONG",
        error: `X draft must be 280 characters or fewer (currently ${clean.length}).`,
      };
    }
    if (/https?:\/\/|www\./i.test(clean) || DOMAIN_LIKE_RE.test(clean)) {
      return {
        ok: false,
        code: "X_DOMAIN_FORBIDDEN",
        error: "X drafts must not contain clickable links or domain names.",
      };
    }
    return { ok: true };
  }

  // Facebook & LinkedIn: any URL inside copy must point only to our verified job page
  const urls = clean.match(/https?:\/\/[^\s)>\]]+/gi) || [];
  for (const raw of urls) {
    try {
      const host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
      if (host !== "recruitmentalert.com.ng") {
        return {
          ok: false,
          code: "EXTERNAL_URL_FORBIDDEN",
          error: `Social drafts cannot link externally (${host}); link only to recruitmentalert.com.ng.`,
        };
      }
    } catch {
      return { ok: false, code: "INVALID_URL", error: "Draft contains an invalid URL." };
    }
  }
  if (expectedJobUrl && !clean.includes(expectedJobUrl)) {
    return {
      ok: false,
      code: "JOB_LINK_REQUIRED",
      error: `Include the verified RecruitmentAlert link (${expectedJobUrl}).`,
    };
  }
  return { ok: true };
}

export function buildSocialDraftCopy(
  platform: SocialPlatform,
  snap: Record<string, unknown>,
  jobUrl: string,
): string {
  const title = stripEmDashes(snap.title);
  const agency = stripEmDashes(snap.agency_name || "Federal Agency");
  const acronym = stripEmDashes(snap.agency_acronym);
  const positions = stripEmDashes(snap.positions);
  const closing = stripEmDashes(snap.closing_date || snap.deadline);

  if (platform === "x") {
    const shortAgency = acronym || agency;
    const parts = [
      `${title}`,
      `${shortAgency} recruitment open.`,
      closing ? `Closes ${closing}.` : "",
      "Applying is free on the employer portal.",
      `Search RecruitmentAlert Nigeria for steps and link.`,
    ].filter(Boolean);
    let candidate = parts.join(" ");
    if (candidate.length > 280) {
      candidate = `${title.slice(0, 120)} (${shortAgency})${closing ? `, closes ${closing}` : ""}. Free official portal application. Search RecruitmentAlert Nigeria for details.`;
    }
    return candidate.slice(0, 280);
  }

  if (platform === "linkedin") {
    const lines = [
      `${title} (${agency})`,
      positions ? `Openings: ${positions}` : "",
      closing ? `Closing date: ${closing}` : "",
      "Official application is free. Verified against the agency portal with step-by-step instructions:",
      jobUrl,
    ].filter(Boolean);
    return lines.join("\n\n");
  }

  // facebook
  const lines = [
    `${title}`,
    `Agency: ${agency}`,
    positions ? `Roles: ${positions}` : "",
    closing ? `Closing Date: ${closing}` : "",
    "Never pay anyone for a recruitment form or slot. Full eligibility and official apply link:",
    jobUrl,
  ].filter(Boolean);
  return lines.join("\n");
}

export async function generateSocialDrafts(
  client: Client,
  params: {
    alertId: number;
    platforms?: SocialPlatform[];
    verifiedThreshold?: number;
    actor: string;
    actorId: number | null;
    ipAddress?: string | null;
  },
): Promise<{ drafts: Array<Record<string, unknown>> }> {
  const { verifiedSnapshot, jobUrl } = await requireVerifiedAlertForSocial(
    client,
    params.alertId,
    params.verifiedThreshold ?? 90,
  );
  const targets: SocialPlatform[] =
    params.platforms && params.platforms.length > 0
      ? params.platforms
      : ["facebook", "linkedin", "x"];
  const nowIso = new Date().toISOString();
  const created: Array<Record<string, unknown>> = [];

  for (const platform of targets) {
    const copyText = buildSocialDraftCopy(platform, verifiedSnapshot, jobUrl);
    const valid = validateSocialDraftCopy(platform, copyText, jobUrl);
    if (!valid.ok) {
      throw new NotificationSocialError(valid.error, 400, valid.code);
    }
    const ins = await client.execute({
      sql: `INSERT INTO social_drafts
            (alert_id, platform, copy_text, target_url, status, verified_snapshot_json, created_by_id, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)
            RETURNING *`,
      args: [
        params.alertId,
        platform,
        copyText,
        jobUrl,
        JSON.stringify(verifiedSnapshot),
        params.actorId,
        params.actor,
        nowIso,
        nowIso,
      ],
    });
    const row = ins.rows[0] as Record<string, unknown>;
    created.push(row);
    await client.execute({
      sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, after_json, created_at)
            VALUES ('SOCIAL_DRAFT_CREATED', ?, ?, ?, 'social_draft', ?, ?, ?)`,
      args: [
        `alert:${params.alertId} platform:${platform} status:draft`,
        params.actor,
        params.ipAddress ?? null,
        String(row.id),
        JSON.stringify({ id: row.id, platform, alert_id: params.alertId, status: "draft" }),
        nowIso,
      ],
    });
  }
  return { drafts: created };
}

export async function createOrUpdateSocialDraft(
  client: Client,
  params: {
    draftId?: number;
    alertId: number;
    platform: SocialPlatform;
    copyText: string;
    verifiedThreshold?: number;
    actor: string;
    actorId: number | null;
    ipAddress?: string | null;
  },
): Promise<Record<string, unknown>> {
  const { verifiedSnapshot, jobUrl } = await requireVerifiedAlertForSocial(
    client,
    params.alertId,
    params.verifiedThreshold ?? 90,
  );
  const valid = validateSocialDraftCopy(params.platform, params.copyText, jobUrl);
  if (!valid.ok) {
    throw new NotificationSocialError(valid.error, 400, valid.code);
  }
  const cleanCopy = String(params.copyText).trim();
  const nowIso = new Date().toISOString();

  if (params.draftId) {
    const existingRes = await client.execute({
      sql: "SELECT * FROM social_drafts WHERE id = ? LIMIT 1",
      args: [params.draftId],
    });
    const row = existingRes.rows[0] as Record<string, unknown> | undefined;
    if (!row) throw new NotificationSocialError("Social draft not found.", 404, "NOT_FOUND");
    if (row.status === "posted") {
      throw new NotificationSocialError("Posted social items cannot be modified.", 409, "ALREADY_POSTED");
    }
    const upd = await client.execute({
      sql: `UPDATE social_drafts
            SET copy_text = ?,
                target_url = ?,
                verified_snapshot_json = ?,
                status = 'draft',
                approved_by_id = NULL,
                approved_by = NULL,
                approved_at = NULL,
                updated_at = ?
            WHERE id = ?
            RETURNING *`,
      args: [cleanCopy, jobUrl, JSON.stringify(verifiedSnapshot), nowIso, params.draftId],
    });
    const updated = upd.rows[0] as Record<string, unknown>;
    await client.execute({
      sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
            VALUES ('SOCIAL_DRAFT_UPDATED', ?, ?, ?, 'social_draft', ?, ?, ?, ?)`,
      args: [
        `draft:${params.draftId} platform:${params.platform}`,
        params.actor,
        params.ipAddress ?? null,
        String(params.draftId),
        JSON.stringify({ copy_text: row.copy_text, status: row.status }),
        JSON.stringify({ copy_text: updated.copy_text, status: updated.status }),
        nowIso,
      ],
    });
    return updated;
  }

  const ins = await client.execute({
    sql: `INSERT INTO social_drafts
          (alert_id, platform, copy_text, target_url, status, verified_snapshot_json, created_by_id, created_by, created_at, updated_at)
          VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)
          RETURNING *`,
    args: [
      params.alertId,
      params.platform,
      cleanCopy,
      jobUrl,
      JSON.stringify(verifiedSnapshot),
      params.actorId,
      params.actor,
      nowIso,
      nowIso,
    ],
  });
  const created = ins.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, after_json, created_at)
          VALUES ('SOCIAL_DRAFT_CREATED', ?, ?, ?, 'social_draft', ?, ?, ?)`,
    args: [
      `alert:${params.alertId} platform:${params.platform} manual draft`,
      params.actor,
      params.ipAddress ?? null,
      String(created.id),
      JSON.stringify({ id: created.id, platform: params.platform, alert_id: params.alertId, status: "draft" }),
      nowIso,
    ],
  });
  return created;
}

export async function approveSocialDraft(
  client: Client,
  draftId: number,
  params: {
    verifiedThreshold?: number;
    actor: string;
    actorId: number | null;
    ipAddress?: string | null;
  },
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM social_drafts WHERE id = ? LIMIT 1",
    args: [draftId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Social draft not found.", 404, "NOT_FOUND");
  if (row.status === "posted") {
    throw new NotificationSocialError("Social draft already marked posted.", 409, "ALREADY_POSTED");
  }
  const alertId = Number(row.alert_id);
  const { jobUrl } = await requireVerifiedAlertForSocial(
    client,
    alertId,
    params.verifiedThreshold ?? 90,
  );
  const platform = String(row.platform) as SocialPlatform;
  const valid = validateSocialDraftCopy(platform, String(row.copy_text || ""), jobUrl);
  if (!valid.ok) {
    throw new NotificationSocialError(valid.error, 400, valid.code);
  }
  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: `UPDATE social_drafts
          SET status = 'approved',
              approved_by_id = ?,
              approved_by = ?,
              approved_at = ?,
              rejection_reason = NULL,
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [params.actorId, params.actor, nowIso, nowIso, draftId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('SOCIAL_DRAFT_APPROVED', ?, ?, ?, 'social_draft', ?, ?, ?, ?)`,
    args: [
      `draft:${draftId} platform:${platform} approved`,
      params.actor,
      params.ipAddress ?? null,
      String(draftId),
      JSON.stringify({ status: row.status }),
      JSON.stringify({ status: "approved", approved_by: params.actor }),
      nowIso,
    ],
  });
  return updated;
}

export async function rejectSocialDraft(
  client: Client,
  draftId: number,
  reason: string,
  actor: string,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM social_drafts WHERE id = ? LIMIT 1",
    args: [draftId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Social draft not found.", 404, "NOT_FOUND");
  if (row.status === "posted") {
    throw new NotificationSocialError("Posted social items cannot be rejected.", 409, "ALREADY_POSTED");
  }
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 3) {
    throw new NotificationSocialError("Rejection reason is required.", 400, "REASON_REQUIRED");
  }
  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: `UPDATE social_drafts
          SET status = 'rejected', rejection_reason = ?, updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [cleanReason, nowIso, draftId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('SOCIAL_DRAFT_REJECTED', ?, ?, ?, 'social_draft', ?, ?, ?, ?)`,
    args: [
      `draft:${draftId} rejected: ${cleanReason}`,
      actor,
      ipAddress,
      String(draftId),
      JSON.stringify({ status: row.status }),
      JSON.stringify({ status: "rejected", rejection_reason: cleanReason }),
      nowIso,
    ],
  });
  return updated;
}

export function validatePostedSocialUrl(
  platform: SocialPlatform,
  postedUrlRaw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const s = String(postedUrlRaw || "").trim();
  if (!s) return { ok: false, error: "posted_url is required." };
  let parsed: URL;
  try {
    parsed = new URL(s);
  } catch {
    return { ok: false, error: "posted_url must be a valid https:// URL." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, error: "posted_url must use https://." };
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  const allowed: Record<SocialPlatform, string[]> = {
    facebook: ["facebook.com", "fb.com", "m.facebook.com", "web.facebook.com"],
    linkedin: ["linkedin.com"],
    x: ["x.com", "twitter.com", "mobile.twitter.com"],
  };
  const validHost = allowed[platform].some((h) => host === h || host.endsWith(`.${h}`));
  if (!validHost) {
    return {
      ok: false,
      error: `posted_url host "${host}" does not match platform ${platform}.`,
    };
  }
  return { ok: true, url: parsed.toString() };
}

export async function markSocialDraftPosted(
  client: Client,
  draftId: number,
  postedUrlRaw: string,
  actor: string,
  ipAddress: string | null = null,
): Promise<Record<string, unknown>> {
  const existingRes = await client.execute({
    sql: "SELECT * FROM social_drafts WHERE id = ? LIMIT 1",
    args: [draftId],
  });
  const row = existingRes.rows[0] as Record<string, unknown> | undefined;
  if (!row) throw new NotificationSocialError("Social draft not found.", 404, "NOT_FOUND");
  if (row.status !== "approved") {
    throw new NotificationSocialError(
      `Only approved social drafts can record a posted URL (current status: ${String(row.status)}).`,
      400,
      "APPROVAL_REQUIRED",
    );
  }
  const platform = String(row.platform) as SocialPlatform;
  const check = validatePostedSocialUrl(platform, postedUrlRaw);
  if (!check.ok) {
    throw new NotificationSocialError(check.error, 400, "INVALID_POSTED_URL");
  }
  const nowIso = new Date().toISOString();
  const upd = await client.execute({
    sql: `UPDATE social_drafts
          SET status = 'posted',
              posted_url = ?,
              posted_by = ?,
              posted_at = ?,
              updated_at = ?
          WHERE id = ?
          RETURNING *`,
    args: [check.url, actor, nowIso, nowIso, draftId],
  });
  const updated = upd.rows[0] as Record<string, unknown>;
  await client.execute({
    sql: `INSERT INTO audit_logs (action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, created_at)
          VALUES ('SOCIAL_DRAFT_POSTED_RECORDED', ?, ?, ?, 'social_draft', ?, ?, ?, ?)`,
    args: [
      `draft:${draftId} platform:${platform} posted_url:${check.url}`,
      actor,
      ipAddress,
      String(draftId),
      JSON.stringify({ status: row.status }),
      JSON.stringify({ status: "posted", posted_url: check.url, posted_by: actor }),
      nowIso,
    ],
  });
  return updated;
}

export async function listSocialDrafts(
  client: Client,
  params: { platform?: string; status?: string; limit?: number; offset?: number } = {},
): Promise<{
  stats: { draft: number; approved: number; posted: number; rejected: number };
  drafts: Array<Record<string, unknown>>;
  count: number;
  limit: number;
  offset: number;
}> {
  const countsRes = await client.execute(`
    SELECT SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft,
           SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved,
           SUM(CASE WHEN status = 'posted' THEN 1 ELSE 0 END) AS posted,
           SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected
    FROM social_drafts
  `);
  const c = (countsRes.rows[0] ?? {}) as Record<string, unknown>;
  const where: string[] = [];
  const args: Array<string | number> = [];
  if (params.platform && params.platform !== "all") {
    where.push("sd.platform = ?");
    args.push(params.platform);
  }
  if (params.status && params.status !== "all") {
    where.push("sd.status = ?");
    args.push(params.status);
  }
  const limit = Math.max(1, Math.min(100, Math.trunc(params.limit ?? 50)));
  const offset = Math.max(0, Math.trunc(params.offset ?? 0));
  const filteredCountRes = await client.execute({
    sql: `SELECT COUNT(*) AS count FROM social_drafts sd ${where.length ? `WHERE ${where.join(" AND ")}` : ""}`,
    args: [...args],
  });
  const count = Number((filteredCountRes.rows[0] as Record<string, unknown> | undefined)?.count ?? 0);
  args.push(limit, offset);
  const rowsRes = await client.execute({
    sql: `SELECT sd.*, a.title AS alert_title, ag.name AS agency_name
          FROM social_drafts sd
          LEFT JOIN alerts a ON a.id = sd.alert_id
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
          ORDER BY sd.id DESC
          LIMIT ? OFFSET ?`,
    args,
  });
  return {
    stats: {
      draft: Number(c.draft ?? 0),
      approved: Number(c.approved ?? 0),
      posted: Number(c.posted ?? 0),
      rejected: Number(c.rejected ?? 0),
    },
    drafts: rowsRes.rows as Array<Record<string, unknown>>,
    count,
    limit,
    offset,
  };
}
