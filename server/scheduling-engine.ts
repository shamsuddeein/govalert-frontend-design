import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import type { AdminRole } from "./rbac";
import {
  recordContentVersion,
  sanitizeCsvCell,
  snapshotAlertRecord,
  snapshotBlogRecord,
} from "./content-versions";
import {
  checkIndependentReviewerGate,
  detectEmDashFields,
  evaluateAlertPublishChecklist,
  evaluateBlogPublishChecklist,
} from "./workflow-gates";
import { isSafePublicHttpsUrl } from "./institutions-taxonomies-service";
import { jobSlug } from "../src/lib/jobSlug";

export interface ApplicationTrack {
  label: string;
  url: string;
  steps?: string;
  method?: "portal" | "email" | "paper" | "online-and-paper";
}

export function lagosTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(now);
}

export function parseReminderWindows(raw: unknown): number[] {
  const parts = String(raw || "6,3,1")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const out: number[] = [];
  const seen = new Set<number>();
  for (const p of parts) {
    if (!/^\d{1,2}$/.test(p)) continue;
    const n = Number(p);
    if (n >= 1 && n <= 30 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out.length > 0 ? out.sort((a, b) => b - a) : [6, 3, 1];
}

export function parseApplicationTracks(raw: unknown): ApplicationTrack[] {
  if (!raw) return [];
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out: ApplicationTrack[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const label = String(r.label || "").trim();
    const url = String(r.url || "").trim();
    const steps = String(r.steps || "").trim();
    const methodRaw = String(r.method || "").trim();
    if (!label) continue;
    out.push({
      label,
      url,
      ...(steps ? { steps } : {}),
      ...(methodRaw && ["portal", "email", "paper", "online-and-paper"].includes(methodRaw)
        ? { method: methodRaw as ApplicationTrack["method"] }
        : {}),
    });
  }
  return out;
}

export function normalizeApplicationTracks(raw: unknown): {
  ok: true;
  tracks: ApplicationTrack[];
} | {
  ok: false;
  error: string;
} {
  if (raw === undefined || raw === null || raw === "") {
    return { ok: true, tracks: [] };
  }
  let list: unknown = raw;
  if (typeof raw === "string") {
    try {
      list = JSON.parse(raw);
    } catch {
      return { ok: false, error: "application_tracks must be valid JSON array." };
    }
  }
  if (!Array.isArray(list)) {
    return { ok: false, error: "application_tracks must be an array." };
  }
  if (list.length > 10) {
    return { ok: false, error: "At most 10 application tracks are supported per job." };
  }
  const normalized: ApplicationTrack[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Each application track must be an object." };
    }
    const r = item as Record<string, unknown>;
    const label = String(r.label || "").trim();
    const url = String(r.url || "").trim();
    const steps = String(r.steps || "").trim();
    const method = String(r.method || "portal").trim();
    if (!label) {
      return { ok: false, error: "Each application track requires a non-empty label." };
    }
    if (label.includes("\u2014") || steps.includes("\u2014")) {
      return { ok: false, error: "Application tracks must not contain em dashes (\u2014)." };
    }
    if (url) {
      try {
        const u = new URL(url);
        if (u.protocol !== "http:" && u.protocol !== "https:") {
          return { ok: false, error: `Track "${label}" URL must use http:// or https://.` };
        }
      } catch {
        return { ok: false, error: `Track "${label}" URL is invalid.` };
      }
    }
    if (!["portal", "email", "paper", "online-and-paper"].includes(method)) {
      return { ok: false, error: `Track "${label}" method "${method}" is invalid.` };
    }
    normalized.push({
      label: label.slice(0, 120),
      url: url.slice(0, 500),
      ...(steps ? { steps: steps.slice(0, 1000) } : {}),
      method: method as ApplicationTrack["method"],
    });
  }
  return { ok: true, tracks: normalized };
}

async function resolveStaffActorRole(
  client: Client,
  userId: number | null,
): Promise<AdminRole | null> {
  if (!userId) return null;
  const userRes = await client.execute({
    sql: `SELECT au.id, au.is_active, au.is_staff, au.is_superuser, sr.role
          FROM auth_user au
          LEFT JOIN staff_roles sr ON sr.user_id = au.id
          WHERE au.id = ?
          LIMIT 1`,
    args: [userId],
  });
  const row = userRes.rows[0] as Record<string, unknown> | undefined;
  if (!row || Number(row.is_active) !== 1 || Number(row.is_staff) !== 1) {
    return null;
  }
  if (Number(row.is_superuser) === 1) return "super_admin";
  const r = String(row.role || "").trim();
  if (
    r === "super_admin" ||
    r === "administrator" ||
    r === "editor" ||
    r === "content_manager" ||
    r === "read_only"
  ) {
    return r;
  }
  return "read_only";
}

function parseOfficialDomainsList(raw: unknown): string[] {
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
    // ignore malformed json
  }
  return [];
}

function validateHttpSourceUrl(
  rawUrl: unknown,
  officialDomains: string[],
): { ok: true; url: string; domainMatched: boolean } | { ok: false; error: string } {
  const s = String(rawUrl || "").trim();
  if (!s) return { ok: false, error: "Source URL is required." };
  if (!isSafePublicHttpsUrl(s)) {
    return { ok: false, error: "Source URL must be a valid public https:// URL." };
  }
  try {
    const parsed = new URL(s);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const matched = officialDomains.some((dom) => {
      const clean = String(dom || "").toLowerCase().replace(/^www\./, "");
      return Boolean(clean) && (host === clean || host.endsWith(`.${clean}`));
    });
    return { ok: true, url: parsed.toString(), domainMatched: matched };
  } catch {
    return { ok: false, error: "Invalid Source URL." };
  }
}

export async function runScheduledJobPublishes(
  client: Client,
  opts: {
    now?: Date;
    requireCoverForPublish?: boolean;
    verifiedThreshold?: number;
    requireIndependentReviewer?: boolean;
    actor?: string;
  } = {},
): Promise<{
  checked: number;
  published: number;
  blocked: number;
  publishedIds: number[];
  blockedIds: number[];
}> {
  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const dueRes = await client.execute({
    sql: `SELECT a.*, ag.official_domains
          FROM alerts a
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          WHERE a.workflow_status = 'scheduled'
            AND a.scheduled_publish_at IS NOT NULL
            AND a.scheduled_publish_at <= ?
            AND a.status != 'APPROVED'
          ORDER BY a.scheduled_publish_at ASC, a.id ASC`,
    args: [nowIso],
  });

  let published = 0;
  let blocked = 0;
  const publishedIds: number[] = [];
  const blockedIds: number[] = [];
  const workerActor = opts.actor || "ScheduledPublisher";

  for (const rawRow of dueRes.rows as Array<Record<string, unknown>>) {
    const alertId = Number(rawRow.id);
    const reviewerId =
      rawRow.reviewed_by_id != null
        ? Number(rawRow.reviewed_by_id)
        : rawRow.created_by_id != null
          ? Number(rawRow.created_by_id)
          : null;
    const createdById =
      rawRow.created_by_id != null ? Number(rawRow.created_by_id) : null;
    const reviewerRole = await resolveStaffActorRole(client, reviewerId);

    const reviewerGate =
      reviewerId && reviewerRole
        ? checkIndependentReviewerGate({
            entityType: "alert",
            createdById,
            actingUserId: reviewerId,
            actingRole: reviewerRole,
            requireIndependentReviewer: Boolean(opts.requireIndependentReviewer),
          })
        : {
            allowed: false,
            code: "INDEPENDENT_REVIEWER_REQUIRED" as const,
            reason: "Scheduled job lacks an active reviewing staff account.",
          };

    const officialDomains = parseOfficialDomainsList(rawRow.official_domains);
    const srcCheck = validateHttpSourceUrl(rawRow.source_url, officialDomains);
    const checklist = await evaluateAlertPublishChecklist(client, {
      alert: {
        id: alertId,
        agencyId: rawRow.agency_id != null ? Number(rawRow.agency_id) : null,
        title: String(rawRow.title || ""),
        positions: rawRow.positions,
        positionsSummary: rawRow.positions_summary,
        requirements: rawRow.requirements,
        intro: rawRow.intro,
        description: rawRow.description,
        deadline: rawRow.deadline,
        closingDate: rawRow.closing_date,
        originalPublishedDate: rawRow.original_published_date,
        sourceUrl: rawRow.source_url,
        applyUrl: rawRow.apply_url,
        coverImageUrl: rawRow.cover_image_url,
        eventType: rawRow.event_type,
        trustScore: Number(rawRow.trust_score ?? 0),
        exceptionReason: rawRow.exception_reason,
      },
      domainMatched: srcCheck.ok && srcCheck.domainMatched,
      domainError: srcCheck.ok ? undefined : srcCheck.error,
      requireCoverForPublish: Boolean(opts.requireCoverForPublish),
      verifiedThreshold: opts.verifiedThreshold ?? 90,
      actorRole: reviewerRole ?? undefined,
      coverExceptionRequested: Boolean(String(rawRow.exception_reason || "").trim()),
      exceptionReason: String(rawRow.exception_reason || ""),
    });

    if (!reviewerGate.allowed || !checklist.canPublish) {
      blocked += 1;
      blockedIds.push(alertId);
      const reason = !reviewerGate.allowed
        ? reviewerGate.reason || "Reviewer check failed"
        : checklist.blockers.join("; ");
      await client.execute({
        sql: `UPDATE alerts
              SET workflow_status = 'in_review',
                  status = 'HELD',
                  admin_notes = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [`Scheduled publish blocked: ${reason}`, nowIso, alertId],
      });
      await client.execute({
        sql: `INSERT INTO audit_logs (action, details, actor, entity_type, entity_id, created_at)
              VALUES ('SCHEDULED_PUBLISH_BLOCKED', ?, ?, 'alert', ?, ?)`,
        args: [`alert:${alertId} blocked: ${reason}`, workerActor, String(alertId), nowIso],
      });
      continue;
    }

    const beforeSnapshot = snapshotAlertRecord(rawRow);
    const publisherName = String(rawRow.reviewed_by || rawRow.created_by || workerActor);
    const verifiedEligible = Boolean(checklist.trustBreakdown.verifiedEligible);
    const tx = await client.transaction("write");
    try {
      const upd = await tx.execute({
        sql: `UPDATE alerts
              SET status = 'APPROVED',
                  workflow_status = 'published',
                  is_verified = ?,
                  verified_by_id = CASE WHEN ? = 1 THEN COALESCE(verified_by_id, ?) ELSE NULL END,
                  verified_at = CASE WHEN ? = 1 THEN COALESCE(verified_at, ?) ELSE NULL END,
                  published_by_id = COALESCE(published_by_id, ?),
                  published_by = COALESCE(published_by, ?),
                  verification_checklist_json = ?,
                  updated_at = ?
              WHERE id = ? AND workflow_status = 'scheduled'
              RETURNING *`,
        args: [
          verifiedEligible ? 1 : 0,
          verifiedEligible ? 1 : 0,
          reviewerId,
          verifiedEligible ? 1 : 0,
          nowIso,
          reviewerId,
          publisherName,
          JSON.stringify(checklist),
          nowIso,
          alertId,
        ],
      });
      const updatedRow = upd.rows[0] as Record<string, unknown> | undefined;
      if (updatedRow) {
        await recordContentVersion(tx, {
          entityType: "alert",
          entityId: alertId,
          action: "SCHEDULED_PUBLISHED",
          actor: workerActor,
          reason: `Scheduled publish at ${String(rawRow.scheduled_publish_at || nowIso)}`,
          beforeSnapshot,
          afterSnapshot: snapshotAlertRecord(updatedRow),
        });
        await tx.execute({
          sql: `INSERT INTO audit_logs (action, details, actor, entity_type, entity_id, created_at)
                VALUES ('ALERT_SCHEDULED_PUBLISHED', ?, ?, 'alert', ?, ?)`,
          args: [
            `Published scheduled alert:${alertId} (${String(rawRow.title || "")}) without Telegram broadcast`,
            workerActor,
            String(alertId),
            nowIso,
          ],
        });
        published += 1;
        publishedIds.push(alertId);
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }

  return {
    checked: dueRes.rows.length,
    published,
    blocked,
    publishedIds,
    blockedIds,
  };
}

export async function runScheduledBlogPublishes(
  client: Client,
  opts: {
    now?: Date;
    requireCoverForPublish?: boolean;
    requireIndependentReviewer?: boolean;
    actor?: string;
  } = {},
): Promise<{
  checked: number;
  published: number;
  blocked: number;
  publishedIds: number[];
  blockedIds: number[];
}> {
  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const todayLagos = lagosTodayIso(nowDate);
  const dueRes = await client.execute({
    sql: `SELECT *
          FROM blog_posts
          WHERE workflow_status = 'scheduled'
            AND scheduled_publish_at IS NOT NULL
            AND scheduled_publish_at <= ?
            AND is_published = 0
          ORDER BY scheduled_publish_at ASC, id ASC`,
    args: [nowIso],
  });

  let published = 0;
  let blocked = 0;
  const publishedIds: number[] = [];
  const blockedIds: number[] = [];
  const workerActor = opts.actor || "ScheduledPublisher";

  for (const rawRow of dueRes.rows as Array<Record<string, unknown>>) {
    const postId = Number(rawRow.id);
    const reviewerId =
      rawRow.reviewed_by_id != null
        ? Number(rawRow.reviewed_by_id)
        : rawRow.created_by_id != null
          ? Number(rawRow.created_by_id)
          : null;
    const createdById =
      rawRow.created_by_id != null ? Number(rawRow.created_by_id) : null;
    const reviewerRole = await resolveStaffActorRole(client, reviewerId);

    const reviewerGate =
      reviewerId && reviewerRole
        ? checkIndependentReviewerGate({
            entityType: "blog_post",
            createdById:
              createdById ?? (reviewerRole === "editor" || reviewerRole === "content_manager" ? reviewerId : null),
            actingUserId: reviewerId,
            actingRole: reviewerRole,
            requireIndependentReviewer: Boolean(opts.requireIndependentReviewer),
          })
        : {
            allowed: false,
            reason: "Scheduled blog post lacks an active reviewing staff account.",
          };

    const checklist = evaluateBlogPublishChecklist({
      title: rawRow.title,
      excerpt: rawRow.excerpt,
      metaDescription: rawRow.meta_description,
      content: rawRow.content ?? rawRow.body,
      category: rawRow.category,
      coverImageUrl: rawRow.cover_image_url,
      requireCoverForPublish: Boolean(opts.requireCoverForPublish),
      actorRole: reviewerRole ?? undefined,
    });

    if (!reviewerGate.allowed || !checklist.canPublish) {
      blocked += 1;
      blockedIds.push(postId);
      const reason = !reviewerGate.allowed
        ? reviewerGate.reason || "Reviewer gate failed"
        : checklist.blockers.join("; ");
      await client.execute({
        sql: `UPDATE blog_posts SET workflow_status = 'in_review', updated_at = ? WHERE id = ?`,
        args: [nowIso, postId],
      });
      await client.execute({
        sql: `INSERT INTO audit_logs (action, details, actor, entity_type, entity_id, created_at)
              VALUES ('BLOG_SCHEDULED_PUBLISH_BLOCKED', ?, ?, 'blog_post', ?, ?)`,
        args: [`blog_post:${postId} blocked: ${reason}`, workerActor, String(postId), nowIso],
      });
      continue;
    }

    const beforeSnapshot = snapshotBlogRecord(rawRow);
    const tx = await client.transaction("write");
    try {
      const upd = await tx.execute({
        sql: `UPDATE blog_posts
              SET is_published = 1,
                  workflow_status = 'published',
                  published_date = CASE
                    WHEN published_date IS NULL OR TRIM(published_date) = '' THEN ?
                    ELSE published_date
                  END,
                  updated_at = ?
              WHERE id = ? AND workflow_status = 'scheduled'
              RETURNING *`,
        args: [todayLagos, nowIso, postId],
      });
      const updatedRow = upd.rows[0] as Record<string, unknown> | undefined;
      if (updatedRow) {
        await recordContentVersion(tx, {
          entityType: "blog_post",
          entityId: postId,
          action: "SCHEDULED_PUBLISHED",
          actor: workerActor,
          reason: `Scheduled publish at ${String(rawRow.scheduled_publish_at || nowIso)}`,
          beforeSnapshot,
          afterSnapshot: snapshotBlogRecord(updatedRow),
        });
        await tx.execute({
          sql: `INSERT INTO audit_logs (action, details, actor, entity_type, entity_id, created_at)
                VALUES ('BLOG_SCHEDULED_PUBLISHED', ?, ?, 'blog_post', ?, ?)`,
          args: [
            `Published scheduled blog:${postId} (${String(rawRow.slug || "")})`,
            workerActor,
            String(postId),
            nowIso,
          ],
        });
        published += 1;
        publishedIds.push(postId);
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }

  return {
    checked: dueRes.rows.length,
    published,
    blocked,
    publishedIds,
    blockedIds,
  };
}

export async function runAutoExpireAlerts(
  client: Client,
  opts: {
    now?: Date;
    enabled?: boolean;
    actor?: string;
  } = {},
): Promise<{
  skipped: boolean;
  expiredCount: number;
  expiredIds: number[];
  todayLagos: string;
}> {
  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const todayLagos = lagosTodayIso(nowDate);
  if (opts.enabled === false) {
    return { skipped: true, expiredCount: 0, expiredIds: [], todayLagos };
  }
  const workerActor = opts.actor || "AutoExpiryWorker";

  const dueRes = await client.execute({
    sql: `SELECT *
          FROM alerts
          WHERE status = 'APPROVED'
            AND event_type != 'RECRUITMENT_CLOSED'
            AND closing_date IS NOT NULL
            AND LENGTH(TRIM(closing_date)) >= 10
            AND SUBSTR(TRIM(closing_date), 1, 10) < ?`,
    args: [todayLagos],
  });

  const expiredIds: number[] = [];
  for (const row of dueRes.rows as Array<Record<string, unknown>>) {
    const alertId = Number(row.id);
    const closingDay = String(row.closing_date || "").slice(0, 10);
    const beforeSnapshot = snapshotAlertRecord(row);
    const tx = await client.transaction("write");
    try {
      const upd = await tx.execute({
        sql: `UPDATE alerts
              SET event_type = 'RECRUITMENT_CLOSED',
                  workflow_status = 'expired',
                  updated_at = ?
              WHERE id = ? AND status = 'APPROVED' AND event_type != 'RECRUITMENT_CLOSED'
              RETURNING *`,
        args: [nowIso, alertId],
      });
      const updated = upd.rows[0] as Record<string, unknown> | undefined;
      if (updated) {
        const evtId = `auto_expire_${alertId}_${closingDay}`;
        await tx.execute({
          sql: `INSERT OR IGNORE INTO recruitment_events
                (event_id, event_type, portal_id, status, title, deadline, created_at)
                VALUES (?, 'RECRUITMENT_CLOSED', ?, 'ARCHIVED', ?, ?, ?)`,
          args: [
            evtId,
            row.portal_id != null ? Number(row.portal_id) : null,
            String(row.title || ""),
            closingDay,
            nowIso,
          ],
        });
        await recordContentVersion(tx, {
          entityType: "alert",
          entityId: alertId,
          action: "AUTO_EXPIRED",
          actor: workerActor,
          reason: `Closing date ${closingDay} passed before ${todayLagos}`,
          beforeSnapshot,
          afterSnapshot: snapshotAlertRecord(updated),
        });
        await tx.execute({
          sql: `INSERT INTO audit_logs (action, details, actor, entity_type, entity_id, created_at)
                VALUES ('ALERT_AUTO_EXPIRED', ?, ?, 'alert', ?, ?)`,
          args: [
            `Auto-expired alert:${alertId} (closing_date=${closingDay})`,
            workerActor,
            String(alertId),
            nowIso,
          ],
        });
        expiredIds.push(alertId);
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback();
      throw err;
    }
  }

  return {
    skipped: false,
    expiredCount: expiredIds.length,
    expiredIds,
    todayLagos,
  };
}

function keywordMatchesAlert(queryText: string, searchable: string): boolean {
  const clean = queryText.trim().toLowerCase();
  if (!clean || clean === "all openings" || clean === "all") return true;
  const hay = searchable.toLowerCase();
  if (hay.includes(clean)) return true;
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  return tokens.length > 0 && tokens.every((t) => hay.includes(t));
}

export async function runDeadlineReminders(
  client: Client,
  opts: {
    now?: Date;
    windows?: number[];
    emailDigestEnabled?: boolean;
    actor?: string;
  } = {},
): Promise<{
  checkedAlerts: number;
  windows: number[];
  inAppSent: number;
  emailsQueued: number;
  duplicatesSkipped: number;
}> {
  const nowDate = opts.now ?? new Date();
  const nowIso = nowDate.toISOString();
  const todayLagos = lagosTodayIso(nowDate);
  const windows = (opts.windows && opts.windows.length > 0 ? opts.windows : [6, 3, 1]).filter(
    (w) => Number.isInteger(w) && w >= 1 && w <= 30,
  );
  const windowSet = new Set(windows);

  const alertRes = await client.execute({
    sql: `SELECT a.id, a.title, a.closing_date, a.deadline, a.positions, a.location_state,
                 ag.name AS agency_name, ag.acronym AS agency_acronym, ag.category AS agency_category
          FROM alerts a
          LEFT JOIN agencies ag ON ag.id = a.agency_id
          WHERE a.status = 'APPROVED'
            AND a.event_type != 'RECRUITMENT_CLOSED'
            AND a.closing_date IS NOT NULL
            AND LENGTH(TRIM(a.closing_date)) >= 10`,
  });

  const savedRowsRes = await client.execute({
    sql: `SELECT wsj.alert_id, au.id AS auth_user_id, LOWER(TRIM(au.email)) AS email,
                 COALESCE(wu.email_alerts_enabled, 1) AS email_alerts_enabled
          FROM web_users_saved_jobs wsj
          JOIN web_users wu ON wu.id = wsj.webuser_id
          JOIN auth_user au ON au.id = wu.user_id
          WHERE au.is_active = 1`,
  });

  const kwRowsRes = await client.execute({
    sql: `SELECT ks.email, ks.query_text,
                 au.id AS auth_user_id, au.is_active,
                 COALESCE(wu.email_alerts_enabled, 1) AS email_alerts_enabled
          FROM keyword_subscriptions ks
          LEFT JOIN auth_user au ON LOWER(TRIM(au.email)) = LOWER(TRIM(ks.email))
          LEFT JOIN web_users wu ON wu.user_id = au.id
          WHERE ks.is_active = 1`,
  });

  let checkedAlerts = 0;
  let inAppSent = 0;
  let emailsQueued = 0;
  let duplicatesSkipped = 0;

  for (const rawAlert of alertRes.rows as Array<Record<string, unknown>>) {
    const closingDay = String(rawAlert.closing_date || "").slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(closingDay)) continue;
    const diffDays = Math.round(
      (Date.parse(`${closingDay}T00:00:00Z`) - Date.parse(`${todayLagos}T00:00:00Z`)) / 86400000,
    );
    if (!windowSet.has(diffDays)) continue;

    checkedAlerts += 1;
    const alertId = Number(rawAlert.id);
    const title = String(rawAlert.title || "Recruitment Alert");
    const ref = `${alertId.toString().padStart(4, "0")}-GA`;
    const targetUrl = `/jobs/${jobSlug(title, ref)}`;
    const searchable = [
      title,
      rawAlert.agency_name,
      rawAlert.agency_acronym,
      rawAlert.agency_category,
      rawAlert.location_state,
      rawAlert.positions,
    ]
      .filter(Boolean)
      .join(" ");

    const userRecipients = new Map<number, { email: string; emailEnabled: boolean }>();
    const emailRecipientMeta = new Map<
      string,
      { userId: number | null; saved: boolean; keywords: string[] }
    >();

    for (const sr of savedRowsRes.rows as Array<Record<string, unknown>>) {
      if (Number(sr.alert_id) !== alertId) continue;
      const uid = Number(sr.auth_user_id);
      const email = String(sr.email || "").trim().toLowerCase();
      const emailEnabled = Number(sr.email_alerts_enabled ?? 1) === 1;
      if (uid > 0) userRecipients.set(uid, { email, emailEnabled });
      if (email && emailEnabled) {
        const prev = emailRecipientMeta.get(email) ?? {
          userId: uid > 0 ? uid : null,
          saved: false,
          keywords: [],
        };
        if (uid > 0 && prev.userId == null) prev.userId = uid;
        prev.saved = true;
        emailRecipientMeta.set(email, prev);
      }
    }

    for (const kr of kwRowsRes.rows as Array<Record<string, unknown>>) {
      const q = String(kr.query_text || "");
      if (!keywordMatchesAlert(q, searchable)) continue;
      const uid = kr.auth_user_id != null ? Number(kr.auth_user_id) : null;
      const isActive = kr.is_active == null ? true : Number(kr.is_active) === 1;
      if (!isActive) continue;
      const email = String(kr.email || "").trim().toLowerCase();
      const emailEnabled = Number(kr.email_alerts_enabled ?? 1) === 1;
      if (uid && uid > 0 && !userRecipients.has(uid)) {
        userRecipients.set(uid, { email, emailEnabled });
      }
      if (email && emailEnabled) {
        const prev = emailRecipientMeta.get(email) ?? {
          userId: uid && uid > 0 ? uid : null,
          saved: false,
          keywords: [],
        };
        if (uid && uid > 0 && prev.userId == null) prev.userId = uid;
        const normKw = q.trim().toLowerCase();
        if (normKw && !prev.keywords.includes(normKw)) prev.keywords.push(normKw);
        emailRecipientMeta.set(email, prev);
      }
    }

    const daysPhrase = diffDays === 1 ? "closes tomorrow" : `closes in ${diffDays} days`;

    for (const [uid] of userRecipients.entries()) {
      const recipientKey = `user:${uid}`;
      const tx = await client.transaction("write");
      try {
        const claimed = await tx.execute({
          sql: `INSERT OR IGNORE INTO notification_reminder_receipts
                (alert_id, user_id, recipient_key, window_days, channel, status, detail, created_at)
                VALUES (?, ?, ?, ?, 'in_app', 'sent', ?, ?)
                RETURNING id`,
          args: [alertId, uid, recipientKey, diffDays, `Deadline ${closingDay}`, nowIso],
        });
        if (claimed.rows.length === 0) {
          await tx.rollback();
          duplicatesSkipped += 1;
          continue;
        }
        await tx.execute({
          sql: `INSERT INTO web_notifications
                (user_id, alert_id, title, body, notification_type, target_url, is_read, created_at)
                VALUES (?, ?, ?, ?, 'DEADLINE_REMINDER', ?, 0, ?)`,
          args: [
            uid,
            alertId,
            `Deadline reminder: ${title}`,
            `${title} ${daysPhrase} (${closingDay}). Apply only through the verified official link on the job page.`,
            targetUrl,
            nowIso,
          ],
        });
        await tx.commit();
        inAppSent += 1;
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }
    }

    if (opts.emailDigestEnabled !== false) {
      for (const [email, meta] of emailRecipientMeta.entries()) {
        const recipientKey = `email:${email}`;
        const reasons = [
          ...(meta.saved ? ["saved"] : []),
          ...meta.keywords.map((kw) => `keyword:${kw}`),
          `deadline_reminder_${diffDays}d`,
        ];
        const tx = await client.transaction("write");
        try {
          const claimed = await tx.execute({
            sql: `INSERT OR IGNORE INTO notification_reminder_receipts
                  (alert_id, user_id, recipient_key, window_days, channel, status, detail, created_at)
                  VALUES (?, ?, ?, ?, 'email', 'queued', ?, ?)
                  RETURNING id`,
            args: [alertId, meta.userId, recipientKey, diffDays, `Queued reminder for ${closingDay}`, nowIso],
          });
          if (claimed.rows.length === 0) {
            await tx.rollback();
            duplicatesSkipped += 1;
            continue;
          }
          await tx.execute({
            sql: `INSERT INTO notification_deliveries
                  (alert_id, user_id, recipient_key, email, channel, match_reasons_json, status, detail, created_at, updated_at)
                  VALUES (?, ?, ?, ?, 'email', ?, 'queued', ?, ?, ?)
                  ON CONFLICT(alert_id, recipient_key, channel) DO NOTHING`,
            args: [
              alertId,
              meta.userId,
              `reminder:${diffDays}d:${email}`,
              email,
              JSON.stringify(reasons),
              `${title} ${daysPhrase} (${closingDay})`,
              nowIso,
              nowIso,
            ],
          });
          await tx.execute({
            sql: `INSERT OR IGNORE INTO email_deliveries
                  (alert_id, email, keyword, status, detail, created_at, updated_at)
                  VALUES (?, ?, ?, 'queued', ?, ?, ?)`,
            args: [
              alertId,
              email,
              `deadline_reminder_${diffDays}d`,
              `${title} ${daysPhrase} (${closingDay})`,
              nowIso,
              nowIso,
            ],
          });
          await tx.commit();
          emailsQueued += 1;
        } catch (err) {
          await tx.rollback().catch(() => {});
          throw err;
        }
      }
    }
  }

  return {
    checkedAlerts,
    windows,
    inAppSent,
    emailsQueued,
    duplicatesSkipped,
  };
}

export function parseCsvRecords(csvText: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = String(csvText || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) rows.push(row);
  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z0-9_]+/g, "_"));
  return rows.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = String(cols[idx] ?? "").trim();
    });
    return obj;
  });
}

export function buildAlertsExportCsv(rows: Array<Record<string, unknown>>): string {
  const headers = [
    "id",
    "ref",
    "title",
    "agency_id",
    "agency_name",
    "status",
    "workflow_status",
    "closing_date",
    "deadline",
    "original_published_date",
    "source_url",
    "apply_url",
    "location_state",
    "location",
    "trust_score",
    "scheduled_publish_at",
    "created_at",
  ];
  const lines = [headers.join(",")];
  for (const r of rows) {
    const id = Number(r.id);
    const ref = `${id.toString().padStart(4, "0")}-GA`;
    lines.push(
      headers
        .map((key) => {
          const val = key === "ref" ? ref : r[key];
          return sanitizeCsvCell(val ?? "");
        })
        .join(","),
    );
  }
  return lines.join("\n");
}

export function validateBulkJobDraftRow(
  raw: Record<string, unknown>,
  index: number,
  agencyDomains: string[],
): {
  index: number;
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized: {
    title: string;
    agency_id: number | null;
    source_url: string;
    apply_url: string | null;
    positions: string;
    requirements: string;
    description: string;
    deadline: string;
    closing_date: string | null;
    original_published_date: string | null;
    location_state: string | null;
    location: string | null;
    trust_score: number;
  };
} {
  const errors: string[] = [];
  const warnings: string[] = [];
  const title = String(raw.title || "").trim();
  const agencyIdRaw = raw.agency_id != null && String(raw.agency_id).trim() !== "" ? Number(raw.agency_id) : null;
  const agencyId = agencyIdRaw && Number.isFinite(agencyIdRaw) ? Math.trunc(agencyIdRaw) : null;
  const sourceUrl = String(raw.source_url || "").trim();
  const applyUrl = String(raw.apply_url || "").trim() || null;
  const positions = String(raw.positions || "").trim();
  const requirements = String(raw.requirements || "").trim();
  const description = String(raw.description || "").trim();
  const deadline = String(raw.deadline || "").trim();
  const closingDate = String(raw.closing_date || "").trim() || null;
  const originalPubDate = String(raw.original_published_date || "").trim() || null;
  const locationState = String(raw.location_state || "").trim() || null;
  const location = String(raw.location || "").trim() || null;
  const trustScore = Math.max(0, Math.min(100, Number(raw.trust_score ?? 50) || 50));

  if (!title || title.length < 4) errors.push("title must be at least 4 characters.");
  if (!sourceUrl) {
    errors.push("source_url is required.");
  } else {
    const src = validateHttpSourceUrl(sourceUrl, agencyDomains);
    if (!src.ok) errors.push(src.error);
    else if (agencyId && !src.domainMatched) {
      warnings.push("source_url host is not in agency's approved official_domains yet.");
    }
  }
  let normalizedApplyUrl = applyUrl;
  if (applyUrl) {
    const applyCheck = validateHttpSourceUrl(applyUrl, agencyDomains);
    if (!applyCheck.ok) {
      errors.push(`Invalid apply_url: ${applyCheck.error}`);
    } else {
      normalizedApplyUrl = applyCheck.url;
      if (agencyId && !applyCheck.domainMatched) {
        warnings.push("apply_url host is not in agency's approved official_domains yet.");
      }
    }
  }
  if (closingDate && !/^\d{4}-\d{2}-\d{2}$/.test(closingDate)) {
    errors.push("closing_date must be YYYY-MM-DD.");
  }
  if (originalPubDate && !/^\d{4}-\d{2}-\d{2}$/.test(originalPubDate)) {
    errors.push("original_published_date must be YYYY-MM-DD.");
  }
  const emDashes = detectEmDashFields({ title, positions, requirements, description, deadline });
  if (emDashes.length > 0) {
    errors.push(`Em dash (\u2014) forbidden in: ${emDashes.join(", ")}.`);
  }
  if (!originalPubDate) warnings.push("original_published_date missing (draft will stay HELD/PENDING).");

  return {
    index,
    valid: errors.length === 0,
    errors,
    warnings,
    normalized: {
      title,
      agency_id: agencyId,
      source_url: sourceUrl,
      apply_url: normalizedApplyUrl,
      positions,
      requirements,
      description,
      deadline,
      closing_date: closingDate,
      original_published_date: originalPubDate,
      location_state: locationState,
      location: location,
      trust_score: trustScore,
    },
  };
}

export function newCloneEventSuffix(): string {
  return crypto.randomBytes(4).toString("hex");
}
