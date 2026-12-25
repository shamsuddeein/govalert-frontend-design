import crypto from "crypto";
import { db, client, agencies, agencyStatusHubs, portals, alerts, blogPosts, auditLogs, keywordSubscriptions, snapshots, recruitmentEvents } from "../db/index";
import { eq, desc, asc, like, and, sql, or } from "drizzle-orm";
import { bot, broadcastAlert , broadcastMessage} from "./telegram";
import { jobSlug } from "../src/lib/jobSlug";
import { hasVerificationEvidence } from "../src/lib/verification";
import { isValidEmail } from "../src/lib/validation";
import { facetCounts, locationMatches, normalizeLocationLabel, searchMatches } from "../src/lib/jobFilters";
import { keywordMatches, escapeHtml } from "../src/lib/notificationLogic";
import { agencyLogoIsInitialsFallback } from "../src/lib/logoFallback";
import type { AgencyStatusUpdate } from "../src/lib/agencyStatusTypes";
import { isRegistrationPaused } from "../src/lib/pausedRegistration";
import institutionSeed from "../data/institutions.json";
import {
  INSTITUTION_CATEGORIES,
  validateInstitution,
  institutionSlug,
  publishingTier,
  normalizeStateKey,
  normalizeInstitutionState,
  normalizeInstitutionStates,
  institutionStateQueryVariants,
} from "../src/lib/institutions";
import { sendJobEmail, sendContactEmail, sendPasswordResetEmail, sendPlainTestEmail } from "./email";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  BACKUP_EXPORT_TABLES,
  EXCLUDED_BACKUP_TABLES,
  ScorecardBackupError,
  buildRedactedBackupExport,
  createRevenueEntry,
  deleteRevenueEntry,
  dryRunBackupRestore,
  getAdminAnalyticsReport,
  getCeoScorecard,
  listBackupSnapshots,
  listRevenueEntries,
  recordBackupSnapshot,
  recordFirstPartyAnalyticsEvent,
} from "./analytics-scorecard-backups";
import {
  FullBackupError,
  fullBackupConfigStatus,
  runFullBackupUpload,
} from "./full-backup";
import { handleSitemapRequest } from "./sitemap";
import {
  SeoCoverError,
  createCoverTemplate,
  deleteCoverTemplate,
  generateCoverVariants,
  getPublicSeoVerification,
  getSeoConfig,
  listCoverTemplates,
  saveGeneratedCoverToMedia,
  submitIndexNowUrls,
  updateCoverTemplate,
  updateSeoConfig,
} from "./seo-cover-service";
import {
  InstitutionTaxonomyError,
  TAXONOMY_TYPES,
  TAXONOMY_TYPE_LABELS,
  batchPublishEligibleTierA,
  createInstitution,
  createTaxonomy,
  deleteInstitution,
  deleteTaxonomy,
  detectInstitutionDuplicates,
  exportInstitutions,
  getInstitutionDataQualityReport,
  getPublicTaxonomiesReadOnly,
  hasDisallowedHtmlOrEmDash,
  importLgaTaxonomies,
  invalidateTaxonomyCache,
  isPrivateOrReservedHost,
  isSafePublicHttpsUrl,
  listAdminTaxonomies,
  mapInstitutionRow,
  mergeInstitutions,
  updateInstitution,
  updateTaxonomy,
} from "./institutions-taxonomies-service";
import {
  AutomationCommsError,
  ALLOWED_AUTOMATION_SCOPES,
  TEMPLATE_CHANNELS,
  VALID_WEBHOOK_EVENTS,
  authenticateAutomationApiKey,
  buildOpenApiSpecJson,
  createAdminApiKey,
  createOutboundWebhook,
  deleteOutboundWebhook,
  dispatchOutboundWebhookEvent,
  exportKeywordSubscriptionsCsv,
  getAdminUserDetail,
  listAdminApiKeys,
  listNotificationTemplates,
  listOutboundWebhooks,
  listWebhookDeliveries,
  renderNotificationTemplate,
  retryWebhookDelivery,
  revokeAdminApiKey,
  testSendNotificationTemplate,
  toggleKeywordSubscriptionAdmin,
  updateNotificationTemplate,
  updateOutboundWebhook,
} from "./automation-comms-service";
import {
  checkAlertOfficialLinksById,
  checkPortalHealthById,
  ensureMonitoringTables,
  listLinkCheckReport,
  runAlertLinkCheckBatch,
  runPortalHealthBatch,
} from "./portal-monitoring-service";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_ACCESS_TTL_SECONDS,
  ADMIN_REFRESH_COOKIE,
  ADMIN_REFRESH_TTL_SECONDS,
  ADMIN_STEP_UP_COOKIE,
  ADMIN_STEP_UP_TTL_SECONDS,
  appendSetCookies,
  buildAdminSessionCookies,
  buildAdminStepUpCookie,
  buildClearAdminSessionCookies,
  buildClearAdminStepUpCookie,
  buildClearPublicSessionCookies,
  buildPublicSessionCookies,
  PUBLIC_ACCESS_COOKIE,
  PUBLIC_ACCESS_TTL_SECONDS,
  PUBLIC_REFRESH_COOKIE,
  PUBLIC_REFRESH_TTL_SECONDS,
  buildOtpAuthUri,
  consumeRecoveryCode,
  createMfaChallengeToken,
  createStepUpToken,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpSecret,
  getValidatedJwtSecret,
  hashPassword,
  hashToken,
  isSecureRequest,
  parseCookies,
  validateMutationOrigin,
  validateStaffPassword,
  verifyMfaChallengeToken,
  verifyPassword,
  verifyStepUpToken,
  verifyTotpCode,
  type RecoveryCodeEntry,
  type StepUpMethod,
} from "./auth-security";
import {
  addApprovedDomain,
  extractCandidateDomainFromSourceUrl,
  normalizeOfficialDomainCandidate,
  removeApprovedDomain,
  VALID_DOMAIN_STATUSES,
  VALID_REVIEW_TRANSITIONS,
  type DomainVerificationStatus,
} from "./domain-verification";
import {
  ADMIN_ROLES,
  ADMIN_ROLE_LABELS,
  INVITABLE_STAFF_ROLES,
  getPermissionsForRole,
  hasAdminPermission,
  isValidAdminRole,
  resolveAdminRoutePermission,
  resolveEffectiveAdminRole,
  type AdminPermission,
  type AdminRole,
} from "./rbac";
import {
  StaffInviteError,
  acceptStaffInvitation,
  createStaffInvitation,
  listStaffInvitations,
  previewStaffInvitationByToken,
  promoteWebUserToStaff,
  revokeStaffInvitation,
} from "./staff-invitations";
import {
  ensureContentMigrated,
  ensureContentSchema,
  extractRasterFromSvgWrapper,
  getMedia,
  getMediaMeta,
  mediaStorage,
  storeMedia,
  parseUploadedImage,
  MEDIA_KINDS,
  type MediaKind,
} from "./content-system";
import { mediaDeliveryMode, mediaStorageMode, r2ClientFromEnv } from "./r2-media";
import { getCachedOrLoad, invalidateReadCache } from "./read-cache";
import {
  applyVercelCacheTags,
  entityCacheTag,
  INTERNAL_CACHE_PURGE_HEADER,
  isPublicCacheableResponse,
  mergeCachePurgePlans,
  mutationCachePurgePlan,
  parseCachePurgePlanSignal,
  publicApiCacheTags,
  purgeMutationCache,
  serializeCachePurgePlan,
  workerContentCachePurgePlan,
  type CachePurgePlan,
} from "./cache-tags";
import {
  MediaKeyConflictError,
  MediaValidationError,
  buildEntityUsageSyncStatements,
  isMediaKind,
  isValidMediaOwnerKey,
  parseMediaUrl,
  validateMediaUpload,
  type MediaVerificationStatus,
  type ValidatedImageUpload,
} from "./media-storage";
import {
  SettingPermissionError,
  SettingValidationError,
  SettingVersionConflictError,
  SettingsFlagsStore,
  assertNoSecretInSettingInput,
  getFeatureFlagDefinition,
  getSettingDefinition,
  type SettingCategory,
} from "./settings-flags";
import {
  RedirectConflictError,
  RedirectValidationError,
  type RedirectType,
} from "./redirects";
import { redirectManager } from "./redirects-instance";
import {
  ContentVersionError,
  VALID_VERSIONED_ENTITIES,
  buildAuditLogsCsv,
  computeObjectDiff,
  ensureContentVersioningSchema,
  listContentVersions,
  recordContentVersion,
  restoreContentVersion,
  sanitizeForAuditJson,
  snapshotAgencyRecord,
  snapshotAgencyStatusHubRecord,
  snapshotAlertRecord,
  snapshotBlogRecord,
  snapshotCmsPageRecord,
  type AuditDiffPayload,
  type VersionedEntityType,
} from "./content-versions";
import {
  ALL_DEFAULT_CMS_PAGES,
  getDefaultCmsPage,
  isSafeCmsLinkUrl,
  mergeCmsPageWithFallback,
  type CmsPageType,
} from "../src/lib/cmsDefaults";
import {
  dedupeBlogPosts,
  inspectBlogDuplicates,
  inspectMediaDuplicates,
  quarantineDuplicateMedia,
} from "./content-dedupe";
import {
  BackgroundJobError,
  SUPPORTED_JOB_TYPES,
  cancelBackgroundJob,
  enqueueBackgroundJob,
  ensureScheduledTasksSeeded,
  getBackgroundJobStats,
  listBackgroundJobs,
  listScheduledTasks,
  retryBackgroundJob,
  runWorkerBatch,
  updateScheduledTask,
  verifyCronAuthorization,
  type JobHandlerMap,
} from "./background-jobs";
import {
  checkIndependentReviewerGate,
  computeTrustScoreBreakdown,
  evaluateAlertPublishChecklist,
  evaluateBlogPublishChecklist,
  issuePreviewToken,
  listPreviewTokens,
  normalizeDuplicateTitleKey,
  redactPreviewToken,
  revokePreviewToken,
  verifyPreviewToken,
  type WorkflowStatus,
} from "./workflow-gates";
import {
  buildAlertsExportCsv,
  normalizeApplicationTracks,
  parseApplicationTracks,
  parseCsvRecords,
  parseReminderWindows,
  runAutoExpireAlerts,
  runDeadlineReminders,
  runScheduledBlogPublishes,
  runScheduledJobPublishes,
  validateBulkJobDraftRow,
} from "./scheduling-engine";
import {
  NotificationSocialError,
  approveSocialDraft,
  approveTelegramQueueItem,
  cancelTelegramQueueItem,
  createOrUpdateSocialDraft,
  createTelegramQueueDraft,
  drainNotificationQueue,
  generateSocialDrafts,
  listNotificationQueueAndStats,
  listSocialDrafts,
  listTelegramQueue,
  markSocialDraftPosted,
  queueAlertNotifications,
  rejectSocialDraft,
  retryNotificationDelivery,
  sendTelegramQueueItem,
  updateTelegramQueueDraft,
  type SocialPlatform,
} from "./notifications-social";

const settingsFlagsStore = new SettingsFlagsStore(client);

async function getVerifiedTrustThreshold(): Promise<number> {
  try {
    const rec = await settingsFlagsStore.getSetting("editorial.default_trust_threshold_verified");
    const n = Number(rec.value);
    if (Number.isInteger(n) && n >= 80 && n <= 100) return n;
  } catch {
    // Fallback to default verified floor
  }
  return 90;
}

async function isCoverRequiredForPublish(): Promise<boolean> {
  try {
    const rec = await settingsFlagsStore.getSetting("editorial.require_cover_for_publish");
    return rec.value === true;
  } catch {
    return false;
  }
}

async function getRequireIndependentReviewer(): Promise<boolean> {
  try {
    const rec = await settingsFlagsStore.getSetting("editorial.require_independent_reviewer");
    return rec.value === true;
  } catch {
    return false;
  }
}

async function getAutoExpireEnabled(): Promise<boolean> {
  try {
    const rec = await settingsFlagsStore.getSetting("editorial.auto_expire_closed_alerts");
    return rec.value !== false;
  } catch {
    return true;
  }
}

async function getReminderWindowsDays(): Promise<number[]> {
  try {
    const rec = await settingsFlagsStore.getSetting("notifications.reminder_windows_days");
    return parseReminderWindows(rec.value);
  } catch {
    return [6, 3, 1];
  }
}

async function getEmailDigestEnabled(): Promise<boolean> {
  try {
    const rec = await settingsFlagsStore.getSetting("notifications.email_digest_enabled");
    return rec.value !== false;
  } catch {
    return true;
  }
}

function handleSettingsFlagsError(err: unknown): Response | null {
  if (err instanceof SettingPermissionError) {
    return jsonResponse({ error: err.message, code: err.code }, 403);
  }
  if (err instanceof SettingVersionConflictError) {
    return jsonResponse({ error: err.message, code: err.code, current_version: err.currentVersion }, 409);
  }
  if (err instanceof SettingValidationError) {
    return jsonResponse({ error: err.message, code: err.code }, err.status);
  }
  return null;
}

const DUMMY_PBKDF2_HASH = `pbkdf2_sha256$600000$dummySalt00000000000000$${"A".repeat(43)}=`;
const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VALID_ALERT_STATUSES = ["PENDING", "APPROVED", "REJECTED", "HELD", "SUPERSEDED"] as const;

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";
// Google ID tokens are only accepted when issued for THIS client
// (aud check). Client IDs are public identifiers, not secrets; the
// fallback matches the frontend default in src/lib/googleAuth.tsx so
// login keeps working if the env var is unset, and GOOGLE_CLIENT_ID
// overrides it when the OAuth client changes.
const GOOGLE_CLIENT_ID =
  process.env.GOOGLE_CLIENT_ID ||
  process.env.VITE_GOOGLE_CLIENT_ID ||
  "161621432417-5tghsaflem2av3tm1njlmt252d04eahr.apps.googleusercontent.com";
function jobPageUrl(id: number, title?: string | null): string {
  return `${SITE_ORIGIN}/jobs/${jobSlug(title, formatRef(id))}`;
}

function formatRef(id: number): string {
  return `${id.toString().padStart(4, "0")}-GA`;
}

// Strict email shape + caps for public forms (bug hunt 2026-12-12:
// keyword subscriptions accepted "not-an-email" and 5,000-char queries).
// Generic in-memory rate limit for public POSTs (per serverless instance;
// a speed bump against flooding, same model as the login throttle).
const rateBuckets = new Map<string, number[]>();
function clientIp(request: Request): string {
  const vercelFwd = (request.headers.get("x-vercel-forwarded-for") || "").split(",").pop()?.trim() || "";
  return /^[0-9a-fA-F:.]{3,45}$/.test(vercelFwd) ? vercelFwd.toLowerCase() : "unknown";
}
function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= max) { rateBuckets.set(key, recent); return true; }
  recent.push(now); rateBuckets.set(key, recent);
  if (rateBuckets.size > 10000) for (const [k, v] of rateBuckets) if (!v.some((t) => now - t < windowMs)) rateBuckets.delete(k);
  return false;
}
function isValidCalendarIsoDate(raw: string): boolean {
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}
function isSafeExternalHttpUrl(raw: unknown): boolean {
  const s = String(raw || "").trim();
  return !s || isSafePublicHttpsUrl(s);
}
function isSafeImageRef(raw: unknown): boolean {
  const s = String(raw || "").trim();
  if (!s) return true;
  if (s.startsWith("/api/v1/media/") || s.startsWith("/agencies/") || s.startsWith("/jobs/") || s.startsWith("/blog/")) {
    return !s.includes("..");
  }
  return isSafeExternalHttpUrl(s);
}
function isSafePushEndpoint(raw: string): boolean {
  const s = String(raw || "").trim();
  return Boolean(s) && s.length <= 2048 && isSafeExternalHttpUrl(s);
}
function parseJsonStringArray(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(String);
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
function slugifyClean(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
function lagosDateOf(value?: string | null): string | null {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const normalized = /(Z|[+-]\d{2}:?\d{2})$/.test(raw) ? raw : `${raw.replace(" ", "T")}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(parsed);
}
function signUnsubscribeToken(email: string): string {
  const exp = Math.floor(Date.now()/1000) + 90*24*3600;
  const sig = crypto.createHmac("sha256", requireJwtSecret()).update(`unsub:v2:${email.toLowerCase().trim()}:${exp}`).digest("base64url");
  return `${exp}.${sig}`;
}
function verifyUnsubscribeToken(email: string, token: string): boolean {
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!sig || !Number.isFinite(exp) || exp < Math.floor(Date.now()/1000)) return false;
  const expected = crypto.createHmac("sha256", requireJwtSecret()).update(`unsub:v2:${email.toLowerCase().trim()}:${exp}`).digest("base64url");
  const a=Buffer.from(sig), b=Buffer.from(expected);
  return a.length===b.length && crypto.timingSafeEqual(a,b);
}
function escapeLike(value: string): string { return value.replace(/[\%_]/g, (c) => `\${c}`); }
function buildUnsubscribeUrl(email: string): string {
  const norm = email.toLowerCase().trim();
  try {
    const token = signUnsubscribeToken(norm);
    return `${SITE_ORIGIN}/api/v1/keyword-subscriptions/unsubscribe?email=${encodeURIComponent(norm)}&token=${encodeURIComponent(token)}`;
  } catch {
    return `${SITE_ORIGIN}/contact`;
  }
}
let auditDiffSchemaPromise: Promise<boolean> | null = null;
async function ensureAuditDiffSchema(): Promise<boolean> {
  if (!auditDiffSchemaPromise) {
    auditDiffSchemaPromise = (async () => {
      await ensureContentVersioningSchema(client);
      await reconcileAdditiveSchemaColumns(client);
      return true;
    })().catch((err) => {
      auditDiffSchemaPromise = null;
      console.warn("Audit diff schema reconciliation failed:", err);
      return false;
    });
  }
  return auditDiffSchemaPromise;
}

async function recordAdminAudit(
  action: string,
  details: string,
  actor: string,
  ip: string,
  diffMeta?: AuditDiffPayload,
): Promise<void> {
  try {
    await ensureAuditDiffSchema();
    const beforeSanitized = diffMeta?.before
      ? (sanitizeForAuditJson(diffMeta.before) as Record<string, unknown>)
      : null;
    const afterSanitized = diffMeta?.after
      ? (sanitizeForAuditJson(diffMeta.after) as Record<string, unknown>)
      : null;
    const computedDiff = diffMeta?.diff
      ? diffMeta.diff
      : beforeSanitized || afterSanitized
        ? computeObjectDiff(beforeSanitized, afterSanitized).diff
        : null;
    const entityType = diffMeta?.entityType ? String(diffMeta.entityType).slice(0, 64) : null;
    const entityId =
      diffMeta?.entityId !== undefined && diffMeta?.entityId !== null
        ? String(diffMeta.entityId).slice(0, 128)
        : null;

    await db.insert(auditLogs).values({
      action,
      details: redactPreviewToken(details),
      actor,
      ipAddress: ip,
      entityType,
      entityId,
      beforeJson: beforeSanitized ? JSON.stringify(beforeSanitized) : null,
      afterJson: afterSanitized ? JSON.stringify(afterSanitized) : null,
      diffJson: computedDiff && Object.keys(computedDiff).length > 0 ? JSON.stringify(computedDiff) : null,
      createdAt: new Date().toISOString(),
    });
  } catch (err) {
    console.warn("Audit log write failed:", action, err);
  }
}

function isMediaInactiveTriggerError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /MEDIA_ASSET_INACTIVE_OR_MISSING/i.test(msg);
}
// Never leak internal error detail to clients; log server-side only.
function serverError(err: unknown): Response {
  console.error("API error:", redactPreviewToken(err));
  return jsonResponse({ error: "Something went wrong. Please try again." }, 500);
}
// closing_date is an ISO calendar date or null — never prose. FPE's
// stored value is the advert's "six weeks…" wording; that belongs in
// deadline/closing_date_text, not a field consumers parse as a date.
function isoClosingDate(v: unknown): string | null {
  const m = String(v || "").match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}
function closingDateText(v: unknown): string | null {
  const t = String(v || "").trim();
  return t && !isoClosingDate(t) ? t : null;
}
function parseRef(ref: string): number | null {
  const match = ref.match(/^(\d+)/);
  return match ? parseInt(match[1], 10) : null;
}

// A listing is closed when the advert event says so OR its confirmed
// closing date has passed (Africa/Lagos calendar day). Deriving this
// in one place keeps list, detail, filters and agency counts honest —
// an expired opening must never read as open anywhere.
function lagosToday(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}
function isClosedAlert(eventType?: string | null, closingDate?: string | null, todayStr?: string): boolean {
  if (eventType === "RECRUITMENT_CLOSED") return true;
  const iso = isoClosingDate(closingDate);
  return Boolean(iso && iso < (todayStr || lagosToday()));
}
// Public verification label — EVIDENCE, not score alone (Owner rule
// 2026-12-12). "verified" requires ALL of: editorial approval (APPROVED),
// trust score 90+, the stored is_verified evidence flag, a verified_at
// timestamp, and a direct official source URL. A high score by itself
// never makes a listing verified; missing evidence downgrades to
// "likely". Pending/held/rejected listings are never public at all.
type EvidenceRow = { eventType?: string | null; closingDate?: string | null; trustScore?: number | null; status?: string | null; isVerified?: boolean | number | null; verifiedAt?: string | null; sourceUrl?: string | null };
function isPubliclyVerified(row: EvidenceRow): boolean {
  return hasVerificationEvidence(row);
}
function publicJobStatus(row: EvidenceRow): string {
  if (isClosedAlert(row.eventType, row.closingDate)) return "closed";
  if (isPubliclyVerified(row)) return "verified";
  if ((row.trustScore ?? 0) >= 70) return "likely";
  return "updating";
}
// Essential fields before an alert may go public. Drafts (PENDING/HELD)
// may be incomplete; APPROVED may not.
function missingEssentials(a: { title?: unknown; sourceUrl?: unknown; closingDate?: unknown; deadline?: unknown; originalPublishedDate?: unknown; description?: unknown; intro?: unknown }): string[] {
  const missing: string[] = [];
  if (!String(a.title || "").trim()) missing.push("title");
  if (!String(a.sourceUrl || "").trim()) missing.push("official source URL");
  if (!String(a.closingDate || "").trim() && !String(a.deadline || "").trim()) missing.push("closing date/deadline");
  if (!String(a.originalPublishedDate || "").trim()) missing.push("advert published date");
  if (!String(a.description || "").trim() && !String(a.intro || "").trim()) missing.push("description/intro");
  return missing;
}

// ─── Admin dashboard summary loaders ────────────────────────────────────
// The dashboard used to fire five separate admin API calls (plus layout
// auth + alert-stats poll), each paying serverless + auth/RBAC + Turso
// round-trips. These loaders run server-side in parallel behind one
// /admin/bootstrap request. Aggregate components are cached 30s in-process
// (staff-only counts/recent titles, never personalised) and invalidated by
// any successful admin mutation; see invalidateReadCachesForMutation.
const ADMIN_SUMMARY_CACHE_MS = 30_000;

async function loadAdminAlertStats() {
  return getCachedOrLoad("admin:alert-stats", ADMIN_SUMMARY_CACHE_MS, async () => {
    const allAlerts = await db
      .select({
        status: alerts.status,
        verifiedAt: alerts.verifiedAt,
        updatedAt: alerts.updatedAt,
        createdAt: alerts.createdAt,
      })
      .from(alerts);
    const pending = allAlerts.filter((a) => a.status === "PENDING");
    const approved = allAlerts.filter((a) => a.status === "APPROVED");
    const rejected = allAlerts.filter((a) => a.status === "REJECTED");
    const today = lagosToday();
    const approvedToday = approved.filter(
      (a) => lagosDateOf(a.verifiedAt) === today || (lagosDateOf(a.updatedAt) === today && lagosDateOf(a.createdAt) === today),
    );
    const rejectedToday = rejected.filter((a) => lagosDateOf(a.updatedAt) === today);
    let oldestPendingAgeHours = 0;
    if (pending.length > 0) {
      const oldestTime = pending.reduce((min, a) => {
        const raw = String(a.createdAt || "").trim();
        const norm = raw ? (/(Z|[+-]\d{2}:?\d{2})$/.test(raw) ? raw : `${raw.replace(" ", "T")}Z`) : "";
        const t = norm ? Date.parse(norm) : Date.now();
        return !Number.isNaN(t) && t < min ? t : min;
      }, Date.now());
      oldestPendingAgeHours = Math.max(0, Math.round((Date.now() - oldestTime) / (1000 * 3600)));
    }
    return {
      pending_count: pending.length,
      approved_today: approvedToday.length,
      rejected_today: rejectedToday.length,
      approved_total: approved.length,
      rejected_total: rejected.length,
      held_count: allAlerts.filter((a) => a.status === "HELD").length,
      superseded_count: allAlerts.filter((a) => a.status === "SUPERSEDED").length,
      avg_review_time_minutes: null,
      oldest_pending_age_hours: oldestPendingAgeHours,
    };
  });
}

async function loadAdminUserStats() {
  return getCachedOrLoad("admin:user-stats", ADMIN_SUMMARY_CACHE_MS, async () => {
    const todayInLagos = lagosToday();
    const [authUserRes, tgUserRes, kwSubRes] = await Promise.all([
      client.execute({
        sql: `SELECT COUNT(*) AS total,
                     COALESCE(SUM(CASE WHEN is_active THEN 1 ELSE 0 END), 0) AS active,
                     COALESCE(SUM(CASE WHEN substr(date_joined, 1, 10) = ? THEN 1 ELSE 0 END), 0) AS new_today
              FROM auth_user`,
        args: [todayInLagos],
      }).catch(() => ({ rows: [{ total: 0, active: 0, new_today: 0 }] })),
      client.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN state = 'ACTIVE' THEN 1 ELSE 0 END), 0) AS active
         FROM users`,
      ).catch(() => ({ rows: [{ total: 0, active: 0 }] })),
      client.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(CASE WHEN is_active THEN 1 ELSE 0 END), 0) AS active
         FROM keyword_subscriptions`,
      ).catch(() => ({ rows: [{ total: 0, active: 0 }] })),
    ]);
    const web = authUserRes.rows[0] as any;
    const tg = tgUserRes.rows[0] as any;
    const kw = kwSubRes.rows[0] as any;
    return {
      total_web_users: Number(web?.total || 0),
      active_web_users: Number(web?.active || 0),
      new_web_users_today: Number(web?.new_today || 0),
      total_telegram_subscribers: Number(tg?.total || 0),
      active_telegram_subscribers: Number(tg?.active || 0),
      total_keyword_subscribers: Number(kw?.total || 0),
      active_keyword_subscriptions: Number(kw?.active || 0),
      visitor_stats: {
        active_online_visitors: null,
        visitors_today: null,
        page_views_today: null,
        all_time_visitors: null,
        has_data: false,
      },
    };
  });
}

async function loadAdminContentAudit() {
  return getCachedOrLoad("admin:content-audit", ADMIN_SUMMARY_CACHE_MS, async () => {
    // Only the columns the audit reads; the old handler selected every
    // column of every alert/agency (full descriptions included).
    const [all, agencyRows] = await Promise.all([
      db.select({
        id: alerts.id,
        status: alerts.status,
        eventType: alerts.eventType,
        title: alerts.title,
        sourceUrl: alerts.sourceUrl,
        closingDate: alerts.closingDate,
        deadline: alerts.deadline,
        originalPublishedDate: alerts.originalPublishedDate,
        description: alerts.description,
        intro: alerts.intro,
        trustScore: alerts.trustScore,
        isVerified: alerts.isVerified,
        verifiedAt: alerts.verifiedAt,
        agencyId: alerts.agencyId,
      }).from(alerts),
      db.select({ id: agencies.id, acronym: agencies.acronym, logoUrl: agencies.logoUrl }).from(agencies),
    ]);
    const agencyById = new Map(agencyRows.map((a: any) => [a.id, a]));
    const issues: any[] = [];
    const seenSource = new Map<string, number>();
    const today = lagosToday();
    for (const a of all.filter((x: any) => x.status === "APPROVED")) {
      const ref = formatRef(a.id);
      const agency: any = a.agencyId ? agencyById.get(a.agencyId) : null;
      const closed = isClosedAlert(a.eventType, a.closingDate, today);
      if (!closed && !isPubliclyVerified(a)) issues.push({ ref, risk: "medium", issue: "Unconfirmed listing: excluded from public open jobs until verification evidence is complete" });
      if (agencyLogoIsInitialsFallback(agency?.acronym, agency?.logoUrl)) issues.push({ ref, risk: "medium", issue: "Agency has no official logo (initials fallback)" });
      const missing = missingEssentials(a);
      if (missing.length) issues.push({ ref, risk: closed ? "medium" : "high", issue: `Missing essential: ${missing.join(", ")}` });
      try { const u = new URL(a.sourceUrl); if (u.pathname === "/" || u.pathname === "") issues.push({ ref, risk: closed ? "medium" : "high", issue: "Source URL is an agency homepage, not the exact announcement" }); } catch { issues.push({ ref, risk: "high", issue: "Source URL is not a valid URL" }); }
      const isoClose = isoClosingDate(a.closingDate);
      if (isoClose && isoClose < today && a.eventType !== "RECRUITMENT_CLOSED") issues.push({ ref, risk: "medium", issue: "Closing date passed (shown closed automatically; confirm event type)" });
      if ((a.trustScore ?? 0) >= 90 && !isPubliclyVerified(a) && !isClosedAlert(a.eventType, a.closingDate, today)) issues.push({ ref, risk: "high", issue: "Trust score 90+ but verification evidence incomplete, public label downgraded to likely" });
      const src = String(a.sourceUrl || "").trim().toLowerCase().replace(/\/+$/, "");
      if (src && seenSource.has(src)) issues.push({ ref, risk: "medium", issue: `Duplicate source URL with ${formatRef(seenSource.get(src)!)}` });
      if (src) seenSource.set(src, a.id);
    }
    const approvedRows = all.filter((x: any) => x.status === "APPROVED");
    return {
      checked_at: new Date().toISOString(),
      published: approvedRows.filter((x: any) => ["verified", "closed"].includes(publicJobStatus(x))).length,
      approved_total: approvedRows.length,
      open_verified: approvedRows.filter((x: any) => publicJobStatus(x) === "verified").length,
      closed: approvedRows.filter((x: any) => publicJobStatus(x) === "closed").length,
      // Approved but not public: verification evidence incomplete, so the
      // listing is held from public open jobs. Naming them reconciles
      // Approved Total vs Published instead of leaving a mystery gap.
      approved_not_public: approvedRows
        .filter((x: any) => !["verified", "closed"].includes(publicJobStatus(x)))
        .map((x: any) => ({
          id: x.id,
          ref: formatRef(x.id),
          title: x.title,
          public_status: publicJobStatus(x),
        })),
      issues,
      note: "Internal evidence audit. External source reachability is checked in hunt runs; some official sites block automated checks (403) while working in a browser.",
    };
  });
}

async function loadAdminAgencyCount(): Promise<number> {
  return getCachedOrLoad("admin:agency-count", ADMIN_SUMMARY_CACHE_MS, async () => {
    const res = await client.execute("SELECT COUNT(*) AS total FROM agencies");
    return Number((res.rows[0] as any)?.total || 0);
  });
}

async function loadAdminRecentAlerts() {
  return getCachedOrLoad("admin:recent-alerts", ADMIN_SUMMARY_CACHE_MS, async () => {
    const rows = await db
      .select({
        id: alerts.id,
        title: alerts.title,
        status: alerts.status,
        createdAt: alerts.createdAt,
        agencyName: agencies.name,
        agencyAcronym: agencies.acronym,
      })
      .from(alerts)
      .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
      .orderBy(desc(alerts.createdAt))
      .limit(5);
    return rows.map((a) => ({
      id: a.id,
      title: a.title,
      status: a.status,
      created_at: a.createdAt,
      agency_name: a.agencyName || "Federal Agency",
      agency: { name: a.agencyName || "Federal Agency", acronym: a.agencyAcronym || "MDA" },
    }));
  });
}

// Telegram delivery record + duplicate prevention, stored in the
// existing audit_logs table (no schema change). A broadcast is only
// reported sent when Telegram returned a message id; that record also
// blocks accidental duplicate announcements for the same alert.
async function telegramAlreadySent(alertId: number): Promise<boolean> {
  const res = await client.execute({
    sql: `SELECT id FROM audit_logs WHERE action = 'TELEGRAM_BROADCAST_SENT' AND (details LIKE ? OR details LIKE ?) LIMIT 1`,
    args: [`%alert:${alertId} %`, `%alert:${alertId}`],
  }).catch(() => ({ rows: [] as any[] }));
  return res.rows.length > 0;
}
async function recordTelegram(
  alertId: number,
  result: { sent: boolean; dryRun: boolean; messageId: number | null; detail: string },
  actor = "Admin publish",
  ipAddress: string | null = null,
) {
  if (result.dryRun) return;
  await db.insert(auditLogs).values({
    action: result.sent ? "TELEGRAM_BROADCAST_SENT" : "TELEGRAM_BROADCAST_FAILED",
    details: `alert:${alertId} message_id:${result.messageId ?? "none"} ${result.detail}`,
    actor,
    ipAddress,
    createdAt: new Date().toISOString(),
  }).catch(() => {});
}
async function broadcastOnce(
  alertId: number,
  title: string,
  agencyName: string,
  url: string,
  trustScore: number,
  deadline?: string | null,
  force = false,
  actor = "Admin publish",
  ipAddress: string | null = null,
) {
  if (!force && (await telegramAlreadySent(alertId))) {
    return { sent: false, dryRun: false, messageId: null, detail: "Duplicate prevented: this alert was already broadcast to Telegram (delivery record exists). Pass force_broadcast to resend deliberately." };
  }
  const result = await broadcastAlert(title, agencyName, url, trustScore, { deadline });
  await recordTelegram(alertId, result, actor, ipAddress);
  return result;
}


// ─── Job notifications: dashboard + keyword email ─────────────────────
// On a job's first transition to APPROVED: every active registered user
// gets one in-dashboard notification, and every active keyword
// subscription matching the job gets one email. Both are deduplicated
// per (alert, user/email) so re-publishing never double-notifies.
// Email needs RESEND_API_KEY; without it deliveries stay "queued"
// (honest, retryable via POST /api/v1/admin/notifications/retry-email)
// instead of being reported sent.
let notificationTablesPromise: Promise<void> | null = null;
async function ensureNotificationTables() {
  if (!notificationTablesPromise) {
    notificationTablesPromise = (async () => {
      await ensureWebTables();
      const cols = await client.execute("PRAGMA table_info(web_notifications)");
      if (!cols.rows.some((r: any) => r.name === "alert_id")) {
        await client.execute("ALTER TABLE web_notifications ADD COLUMN alert_id integer");
      }
      await client.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_web_notifications_user_alert ON web_notifications(user_id, alert_id) WHERE alert_id IS NOT NULL");
      await client.execute(`CREATE TABLE IF NOT EXISTS email_deliveries (
        id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        alert_id integer NOT NULL,
        email text NOT NULL,
        keyword text,
        status text NOT NULL DEFAULT 'queued',
        detail text,
        error_detail text,
        attempts integer NOT NULL DEFAULT 0,
        created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at datetime DEFAULT CURRENT_TIMESTAMP,
        sent_at datetime,
        UNIQUE(alert_id, email)
      )`);
      await reconcileAdditiveSchemaColumns(client);
    })().catch((err) => {
      notificationTablesPromise = null;
      throw err;
    });
  }
  return notificationTablesPromise;
}

export type NotificationDispatchResult = {
  dashboard_created: number;
  email_matched: number;
  email_sent: number;
  email_queued: number;
  email_paused?: number;
  email_failed: number;
  email_dead_lettered?: number;
  email_opted_out?: number;
  in_app_opted_out?: number;
  email_configured: boolean;
};

async function dispatchJobNotifications(
  alert: { id: number; title: string; deadline?: string | null; closingDate?: string | null; positions?: string | null; location?: string | null; locationState?: string | null; description?: string | null; agencyId?: number | null },
  agencyName: string,
  actor = "Admin publish",
  ipAddress: string | null = null,
): Promise<NotificationDispatchResult> {
  try {
    await ensureNotificationTables();
    const emailDigestSetting = await settingsFlagsStore
      .getSetting("notifications.email_digest_enabled")
      .catch(() => null);
    const emailDigestEnabled = emailDigestSetting?.value !== false;
    let agencyAcronym: string | null = null;
    let agencySlug: string | null = null;
    let agencyCategory: string | null = null;
    if (alert.agencyId) {
      const [ag] = await db.select().from(agencies).where(eq(agencies.id, alert.agencyId)).limit(1);
      if (ag) {
        agencyAcronym = ag.acronym;
        agencySlug = ag.slug;
        agencyCategory = ag.category;
      }
    }
    const res = await queueAlertNotifications(
      client,
      {
        id: alert.id,
        title: alert.title,
        deadline: alert.deadline,
        closingDate: alert.closingDate,
        positions: alert.positions,
        location: alert.location,
        locationState: alert.locationState,
        description: alert.description,
        agencyId: alert.agencyId ?? null,
        agencyName,
        agencyAcronym,
        agencySlug,
        agencyCategory,
      },
      {
        actor,
        ipAddress,
        emailDigestEnabled,
        unsubscribeUrlBuilder: buildUnsubscribeUrl,
        drainImmediately: true,
      },
    );
    return {
      dashboard_created: res.dashboard_created,
      email_matched: res.email_matched,
      email_sent: res.email_sent,
      email_queued: res.email_queued,
      email_paused: res.email_paused,
      email_failed: res.email_failed,
      email_dead_lettered: res.email_dead_lettered,
      email_opted_out: res.email_opted_out,
      in_app_opted_out: res.in_app_opted_out,
      email_configured: res.email_configured,
    };
  } catch (err) {
    console.error("dispatchJobNotifications failed:", err);
    return {
      dashboard_created: 0,
      email_matched: 0,
      email_sent: 0,
      email_queued: 0,
      email_failed: 0,
      email_configured: Boolean(String(process.env.RESEND_API_KEY || "").trim()),
    };
  }
}

// Official source URL validation for published alerts. The URL must be an
// exact https announcement/apply page — never empty, never the generic
// gov.ng homepage. When the agency has registered official domains, the
// host must match one of them (agency-specific registry: e.g. NNPC's
// careers.nnpcgroup.com is valid; .gov.ng is NOT a universal requirement).
// A small allowlist covers shared official announcement boards (FCC job
// listings) that agencies publish through. When the agency has no
// registered domains, the URL is accepted but flagged for review in the
// response — never silently treated as domain-verified.
const SHARED_OFFICIAL_HOSTS = ["fcc.gov.ng"];
function validateOfficialSourceUrl(rawUrl: unknown, officialDomains: string[]): { ok: true; url: string; domainMatched: boolean } | { ok: false; error: string } {
  const url = String(rawUrl || "").trim();
  if (!url) return { ok: false, error: "Official source URL is required. Every published alert must link its exact official announcement page." };
  let parsed: URL;
  try { parsed = new URL(url); } catch { return { ok: false, error: "Official source URL is not a valid URL." }; }
  if (parsed.protocol !== "https:") return { ok: false, error: "Official source URL must use https." };
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (parsed.pathname === "/" || parsed.pathname === "" || /^\/(index|home)(\.[a-z]+)?\/?$/i.test(parsed.pathname)) {
    return { ok: false, error: "An agency homepage is not an official source. Link the exact announcement page." };
  }
  const AGGREGATORS = ["blogspot.com", "wordpress.com", "facebook.com", "x.com", "twitter.com", "t.me", "whatsapp.com"];
  if (AGGREGATORS.some((d) => host === d || host.endsWith("." + d))) {
    return { ok: false, error: `Source host ${host} is a social/aggregator site, not an official announcement page.` };
  }
  const domains = officialDomains.map((d) => d.toLowerCase().replace(/^www\./, "").trim()).filter(Boolean);
  const matched = [...domains, ...SHARED_OFFICIAL_HOSTS].some((d) => host === d || host.endsWith("." + d));
  if (!matched) {
    if (domains.length > 0) {
      return { ok: false, error: `Source host ${host} does not match this agency's registered official domains (${domains.join(", ")}). Submit and approve the domain in Agency Domain Verification first if it is genuinely official.` };
    }
    return { ok: false, error: `This agency has no approved official domains yet (source host: ${host}). Save as a PENDING draft and have an authorized administrator approve the domain in Agency Domain Verification before publishing.` };
  }
  return { ok: true, url, domainMatched: matched };
}

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  const body = JSON.stringify(data);
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Declared length lets the cache-purge wrapper inspect small
      // mutation responses (saved slug/status) without stream guessing.
      "Content-Length": String(Buffer.byteLength(body, "utf8")),
      "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      ...headers,
    },
  });
}

function jsonResponseWithCookies(data: unknown, status: number, cookies: string[], extraHeaders: Record<string, string> = {}): Response {
  const res = jsonResponse(data, status, extraHeaders);
  const headers = new Headers(res.headers);
  appendSetCookies(headers, cookies);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

// Portal health is only ever reported from a real check record. There is
// no scheduled monitoring worker yet, so a portal with no recorded check
// is "unknown" (not checked yet) — never defaulted to online.
function normalizePortalStatus(p?: { status?: string | null; healthStatus?: string | null; consecutiveFailures?: number | null; isActive?: boolean | null; lastCheckedAt?: string | null }): "online" | "maintenance" | "offline" | "unknown" {
  if (!p || !p.lastCheckedAt) return "unknown";
  const st = (p.status || p.healthStatus || "").toLowerCase();
  if (st === "offline" || (p.consecutiveFailures !== null && p.consecutiveFailures !== undefined && p.consecutiveFailures >= 3)) {
    return "offline";
  }
  if (st === "maintenance" || st === "captcha" || st === "blocked") {
    return "maintenance";
  }
  if (st === "online") {
    return "online";
  }
  if (p.isActive === false) return "offline";
  return "unknown";
}

function safeStatusJsonArray<T = unknown>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  const s = String(raw || "").trim();
  if (!s) return [];
  try {
    const parsed = JSON.parse(s);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function mapDbStatusHubRowToPublic(row: Record<string, unknown>) {
  return {
    checkedDate: String(row.checked_date ?? row.checkedDate ?? ""),
    checkedLabel: String(row.checked_label ?? row.checkedLabel ?? ""),
    headline: String(row.headline || ""),
    summary: String(row.summary || ""),
    lastExercise: String(row.last_exercise ?? row.lastExercise ?? ""),
    officialPortalLabel: String(row.official_portal_label ?? row.officialPortalLabel ?? ""),
    officialPortalUrl: String(row.official_portal_url ?? row.officialPortalUrl ?? ""),
    howToCheck: String(row.how_to_check ?? row.howToCheck ?? ""),
    warning: String(row.warning || ""),
    nextStep: String(row.next_step ?? row.nextStep ?? ""),
    applicationsOpen:
      row.applications_open !== undefined
        ? Boolean(row.applications_open)
        : Boolean(row.applicationsOpen ?? false),
    feeAnswer: (row.fee_answer ?? row.feeAnswer) ? String(row.fee_answer ?? row.feeAnswer) : undefined,
    statusHeading: (row.status_heading ?? row.statusHeading) ? String(row.status_heading ?? row.statusHeading) : undefined,
    candidateHub:
      row.candidate_hub !== undefined
        ? Boolean(row.candidate_hub)
        : Boolean(row.candidateHub ?? false),
    candidateAlertHeading:
      (row.candidate_alert_heading ?? row.candidateAlertHeading)
        ? String(row.candidate_alert_heading ?? row.candidateAlertHeading)
        : undefined,
    candidateAlertText:
      (row.candidate_alert_text ?? row.candidateAlertText)
        ? String(row.candidate_alert_text ?? row.candidateAlertText)
        : undefined,
    portalSafetyText:
      (row.portal_safety_text ?? row.portalSafetyText)
        ? String(row.portal_safety_text ?? row.portalSafetyText)
        : undefined,
    closingSafetyText:
      (row.closing_safety_text ?? row.closingSafetyText)
        ? String(row.closing_safety_text ?? row.closingSafetyText)
        : undefined,
    seoTitle: (row.seo_title ?? row.seoTitle) ? String(row.seo_title ?? row.seoTitle) : undefined,
    seoDescription:
      (row.seo_description ?? row.seoDescription)
        ? String(row.seo_description ?? row.seoDescription)
        : undefined,
    guideLinks: safeStatusJsonArray<{ slug: string; label: string }>(
      row.guide_links ?? row.guide_links_json ?? row.guideLinksJson,
    ),
    keyDates: safeStatusJsonArray<{ label: string; value: string; note?: string }>(
      row.key_dates ?? row.key_dates_json ?? row.keyDatesJson,
    ),
    fees: safeStatusJsonArray<{ label: string; value: string }>(
      row.fees ?? row.fees_json ?? row.feesJson,
    ),
    officialLinks: safeStatusJsonArray<{ label: string; url: string; note: string }>(
      row.official_links ?? row.official_links_json ?? row.officialLinksJson,
    ),
    steps: safeStatusJsonArray<string>(row.steps ?? row.steps_json ?? row.stepsJson),
    coverImage: (row.cover_image ?? row.coverImage) ? String(row.cover_image ?? row.coverImage) : undefined,
    coverAlt: (row.cover_alt ?? row.coverAlt) ? String(row.cover_alt ?? row.coverAlt) : undefined,
    faqs: safeStatusJsonArray<{ question: string; answer: string }>(
      row.faqs ?? row.faqs_json ?? row.faqsJson,
    ),
    relatedSlugs: safeStatusJsonArray<string>(
      row.related_slugs ?? row.related_slugs_json ?? row.relatedSlugsJson,
    ),
  };
}

function mapDbStatusHubRowToAdmin(row: Record<string, unknown>) {
  const base = mapDbStatusHubRowToPublic(row);
  return {
    id: Number(row.id),
    agency_id: row.agency_id != null ? Number(row.agency_id) : null,
    agency_name: row.agency_name ? String(row.agency_name) : "",
    agency_acronym: row.agency_acronym ? String(row.agency_acronym) : "",
    agency_slug: String(row.agency_slug || ""),
    checked_date: base.checkedDate,
    checked_label: base.checkedLabel,
    headline: base.headline,
    summary: base.summary,
    last_exercise: base.lastExercise,
    official_portal_label: base.officialPortalLabel,
    official_portal_url: base.officialPortalUrl,
    how_to_check: base.howToCheck,
    warning: base.warning,
    next_step: base.nextStep,
    applications_open: base.applicationsOpen,
    fee_answer: base.feeAnswer || "",
    status_heading: base.statusHeading || "",
    candidate_hub: base.candidateHub,
    candidate_alert_heading: base.candidateAlertHeading || "",
    candidate_alert_text: base.candidateAlertText || "",
    portal_safety_text: base.portalSafetyText || "",
    closing_safety_text: base.closingSafetyText || "",
    seo_title: base.seoTitle || "",
    seo_description: base.seoDescription || "",
    guide_links: base.guideLinks,
    key_dates: base.keyDates,
    fees: base.fees,
    official_links: base.officialLinks,
    steps: base.steps,
    cover_image: base.coverImage || "",
    cover_alt: base.coverAlt || "",
    faqs: base.faqs,
    related_slugs: base.relatedSlugs,
    is_active: row.is_active !== undefined ? Boolean(row.is_active) : true,
    updated_by: String(row.updated_by || "System"),
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
  };
}

function isValidIsoCalendarDate(raw: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function normalizeAndValidateStatusHubInput(
  body: Record<string, unknown>,
  existing?: Record<string, unknown> | null,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const isCreate = !existing;
  const rawSlug =
    body.agency_slug !== undefined
      ? slugifyClean(String(body.agency_slug || "").trim())
      : existing
        ? String(existing.agency_slug || "").trim().toLowerCase()
        : "";
  if (!rawSlug || !VALID_SLUG_RE.test(rawSlug)) {
    return { ok: false, error: "agency_slug must use lowercase letters, numbers, and hyphens only." };
  }

  const checkedDate =
    body.checked_date !== undefined
      ? String(body.checked_date || "").trim()
      : String(existing?.checked_date || "");
  if (!checkedDate || !isValidIsoCalendarDate(checkedDate)) {
    return { ok: false, error: "checked_date must be a valid YYYY-MM-DD date." };
  }

  const checkedLabel =
    body.checked_label !== undefined
      ? String(body.checked_label || "").trim()
      : String(existing?.checked_label || "");
  if (!checkedLabel) return { ok: false, error: "checked_label is required." };

  const headline =
    body.headline !== undefined
      ? String(body.headline || "").trim()
      : String(existing?.headline || "");
  if (!headline) return { ok: false, error: "headline is required." };

  const summary =
    body.summary !== undefined
      ? String(body.summary || "").trim()
      : String(existing?.summary || "");
  if (!summary) return { ok: false, error: "summary is required." };

  const lastExercise =
    body.last_exercise !== undefined
      ? String(body.last_exercise || "").trim()
      : String(existing?.last_exercise || "");
  const officialPortalLabel =
    body.official_portal_label !== undefined
      ? String(body.official_portal_label || "").trim()
      : String(existing?.official_portal_label || "");
  const officialPortalUrl =
    body.official_portal_url !== undefined
      ? String(body.official_portal_url || "").trim()
      : String(existing?.official_portal_url || "");
  if (officialPortalUrl && !isSafeExternalHttpUrl(officialPortalUrl)) {
    return { ok: false, error: "official_portal_url must be a valid http(s) URL." };
  }

  const howToCheck =
    body.how_to_check !== undefined
      ? String(body.how_to_check || "").trim()
      : String(existing?.how_to_check || "");
  const warning =
    body.warning !== undefined
      ? String(body.warning || "").trim()
      : String(existing?.warning || "");
  const nextStep =
    body.next_step !== undefined
      ? String(body.next_step || "").trim()
      : String(existing?.next_step || "");

  const applicationsOpen =
    body.applications_open !== undefined
      ? Boolean(body.applications_open)
      : existing
        ? Boolean(existing.applications_open)
        : false;
  const candidateHub =
    body.candidate_hub !== undefined
      ? Boolean(body.candidate_hub)
      : existing
        ? Boolean(existing.candidate_hub)
        : false;
  const isActive =
    body.is_active !== undefined
      ? Boolean(body.is_active)
      : existing
        ? Boolean(existing.is_active)
        : true;

  const optText = (key: string, prevKey: string): string | null => {
    if (body[key] !== undefined) {
      const s = String(body[key] ?? "").trim();
      return s || null;
    }
    if (existing && existing[prevKey] != null) {
      const s = String(existing[prevKey]).trim();
      return s || null;
    }
    return null;
  };

  const coverImage = optText("cover_image", "cover_image");
  if (coverImage && !isSafeImageRef(coverImage)) {
    return { ok: false, error: "Invalid cover_image URL." };
  }

  const parseArrayField = (key: string, fallbackJson: unknown): unknown[] | null => {
    if (body[key] === undefined) {
      return isCreate ? [] : safeStatusJsonArray(fallbackJson);
    }
    if (Array.isArray(body[key])) return body[key] as unknown[];
    if (typeof body[key] === "string") {
      try {
        const parsed = JSON.parse(String(body[key]));
        return Array.isArray(parsed) ? parsed : null;
      } catch {
        return null;
      }
    }
    return null;
  };

  const rawGuideLinks = parseArrayField("guide_links", existing?.guide_links_json);
  const rawKeyDates = parseArrayField("key_dates", existing?.key_dates_json);
  const rawFees = parseArrayField("fees", existing?.fees_json);
  const rawOfficialLinks = parseArrayField("official_links", existing?.official_links_json);
  const rawSteps = parseArrayField("steps", existing?.steps_json);
  const rawFaqs = parseArrayField("faqs", existing?.faqs_json);
  const rawRelatedSlugs = parseArrayField("related_slugs", existing?.related_slugs_json);

  if (
    !rawGuideLinks ||
    !rawKeyDates ||
    !rawFees ||
    !rawOfficialLinks ||
    !rawSteps ||
    !rawFaqs ||
    !rawRelatedSlugs
  ) {
    return { ok: false, error: "Structured status hub fields (guide_links, key_dates, fees, official_links, steps, faqs, related_slugs) must be JSON arrays." };
  }

  const guideLinks: Array<{ slug: string; label: string }> = [];
  for (const item of rawGuideLinks) {
    const o = item as Record<string, unknown>;
    const slug = slugifyClean(String(o?.slug || "").trim());
    const label = String(o?.label || "").trim();
    if (!slug || !VALID_SLUG_RE.test(slug) || !label) {
      return { ok: false, error: "Each guide_links entry requires a valid slug and label." };
    }
    guideLinks.push({ slug, label });
  }

  const keyDates: Array<{ label: string; value: string; note?: string }> = [];
  for (const item of rawKeyDates) {
    const o = item as Record<string, unknown>;
    const label = String(o?.label || "").trim();
    const value = String(o?.value || "").trim();
    const note = o?.note ? String(o.note).trim() : "";
    if (!label || !value) {
      return { ok: false, error: "Each key_dates entry requires label and value." };
    }
    keyDates.push(note ? { label, value, note } : { label, value });
  }

  const fees: Array<{ label: string; value: string }> = [];
  for (const item of rawFees) {
    const o = item as Record<string, unknown>;
    const label = String(o?.label || "").trim();
    const value = String(o?.value || "").trim();
    if (!label || !value) {
      return { ok: false, error: "Each fees entry requires label and value." };
    }
    fees.push({ label, value });
  }

  const officialLinks: Array<{ label: string; url: string; note: string }> = [];
  for (const item of rawOfficialLinks) {
    const o = item as Record<string, unknown>;
    const label = String(o?.label || "").trim();
    const linkUrl = String(o?.url || "").trim();
    const note = String(o?.note || "").trim();
    if (!label || !linkUrl || !isSafeExternalHttpUrl(linkUrl)) {
      return { ok: false, error: "Each official_links entry requires a label and a valid http(s) url." };
    }
    officialLinks.push({ label, url: linkUrl, note });
  }

  const steps = rawSteps.map((s) => String(s || "").trim()).filter(Boolean);

  const faqs: Array<{ question: string; answer: string }> = [];
  for (const item of rawFaqs) {
    const o = item as Record<string, unknown>;
    const question = String(o?.question || "").trim();
    const answer = String(o?.answer || "").trim();
    if (!question || !answer) {
      return { ok: false, error: "Each faqs entry requires question and answer." };
    }
    faqs.push({ question, answer });
  }

  const relatedSlugs: string[] = [];
  for (const s of rawRelatedSlugs) {
    const cleaned = slugifyClean(String(s || "").trim());
    if (!cleaned || !VALID_SLUG_RE.test(cleaned)) {
      return { ok: false, error: `Invalid related_slugs entry: ${String(s)}` };
    }
    if (cleaned !== rawSlug && !relatedSlugs.includes(cleaned)) {
      relatedSlugs.push(cleaned);
    }
  }

  return {
    ok: true,
    data: {
      agency_slug: rawSlug,
      checked_date: checkedDate,
      checked_label: checkedLabel,
      headline,
      summary,
      last_exercise: lastExercise,
      official_portal_label: officialPortalLabel,
      official_portal_url: officialPortalUrl,
      how_to_check: howToCheck,
      warning,
      next_step: nextStep,
      applications_open: applicationsOpen,
      fee_answer: optText("fee_answer", "fee_answer"),
      status_heading: optText("status_heading", "status_heading"),
      candidate_hub: candidateHub,
      candidate_alert_heading: optText("candidate_alert_heading", "candidate_alert_heading"),
      candidate_alert_text: optText("candidate_alert_text", "candidate_alert_text"),
      portal_safety_text: optText("portal_safety_text", "portal_safety_text"),
      closing_safety_text: optText("closing_safety_text", "closing_safety_text"),
      seo_title: optText("seo_title", "seo_title"),
      seo_description: optText("seo_description", "seo_description"),
      guide_links_json: JSON.stringify(guideLinks),
      key_dates_json: JSON.stringify(keyDates),
      fees_json: JSON.stringify(fees),
      official_links_json: JSON.stringify(officialLinks),
      steps_json: JSON.stringify(steps),
      cover_image: coverImage,
      cover_alt: optText("cover_alt", "cover_alt"),
      faqs_json: JSON.stringify(faqs),
      related_slugs_json: JSON.stringify(relatedSlugs),
      is_active: isActive,
    },
  };
}

const VALID_CMS_PAGE_TYPES = new Set<CmsPageType>(["navigation", "homepage", "faq", "seo_hub", "page"]);
const VALID_CMS_KEY_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

function mapDbCmsPageRowToApi(row: Record<string, unknown>) {
  let contentObj: Record<string, unknown> = {};
  try {
    const parsed = JSON.parse(String(row.content_json || "{}"));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      contentObj = parsed as Record<string, unknown>;
    }
  } catch {
    contentObj = {};
  }
  return {
    id: Number(row.id),
    page_key: String(row.page_key || ""),
    page_type: String(row.page_type || "page") as CmsPageType,
    route_path: String(row.route_path || "/"),
    nav_label: String(row.nav_label || ""),
    eyebrow: String(row.eyebrow || ""),
    headline: String(row.headline || ""),
    subtitle: String(row.subtitle || ""),
    seo_title: String(row.seo_title || ""),
    seo_description: String(row.seo_description || ""),
    content: contentObj,
    is_active: Number(row.is_active ?? 1) === 1,
    checked_date: String(row.checked_date || ""),
    updated_by: String(row.updated_by || "System"),
    created_at: String(row.created_at || ""),
    updated_at: String(row.updated_at || ""),
  };
}

function validateCmsContentObject(
  pageType: CmsPageType,
  rawContent: unknown,
): { ok: true; content: Record<string, unknown> } | { ok: false; error: string } {
  let obj: unknown = rawContent;
  if (typeof rawContent === "string") {
    try {
      obj = rawContent.trim() ? JSON.parse(rawContent) : {};
    } catch {
      return { ok: false, error: "content JSON is malformed." };
    }
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { ok: false, error: "content must be a JSON object." };
  }
  const serialized = JSON.stringify(obj);
  if (serialized.length > 250_000) {
    return { ok: false, error: "content exceeds maximum 250 KB limit." };
  }
  if (/(?:javascript|vbscript|data:text\/html):/i.test(serialized)) {
    return { ok: false, error: "content contains unsafe URI schemes." };
  }

  const record = obj as Record<string, unknown>;
  if (pageType === "navigation") {
    const validateLinks = (arr: unknown, field: string): string | null => {
      if (arr === undefined) return null;
      if (!Array.isArray(arr)) return `${field} must be an array of { label, to } objects.`;
      for (const item of arr) {
        const l = item as Record<string, unknown>;
        const label = String(l?.label || "").trim();
        const to = String(l?.to || "").trim();
        if (!label || !to) return `Each entry in ${field} requires label and to.`;
        if (!isSafeCmsLinkUrl(to, true)) {
          return `Unsafe link destination '${to}' in ${field}. Use internal '/...' paths or https:// URLs.`;
        }
      }
      return null;
    };
    const e1 = validateLinks(record.primaryLinks, "primaryLinks");
    if (e1) return { ok: false, error: e1 };
    const e2 = validateLinks(record.mobileSupportLinks, "mobileSupportLinks");
    if (e2) return { ok: false, error: e2 };
    if (record.footerColumns !== undefined) {
      if (!Array.isArray(record.footerColumns)) {
        return { ok: false, error: "footerColumns must be an array." };
      }
      for (const col of record.footerColumns) {
        const c = col as Record<string, unknown>;
        if (!String(c?.heading || "").trim()) {
          return { ok: false, error: "Each footer column requires a heading." };
        }
        const ce = validateLinks(c?.links, `footerColumns[${String(c.heading)}]`);
        if (ce) return { ok: false, error: ce };
      }
    }
  } else if (pageType === "faq" && record.faqs !== undefined) {
    if (!Array.isArray(record.faqs)) {
      return { ok: false, error: "faqs must be an array of { q, a } entries." };
    }
    for (const faq of record.faqs) {
      const f = faq as Record<string, unknown>;
      if (!String(f?.q || "").trim() || !String(f?.a || "").trim()) {
        return { ok: false, error: "Each FAQ item requires both question (q) and answer (a)." };
      }
    }
  }

  return { ok: true, content: record };
}

function normalizeAndValidateCmsPageInput(
  body: Record<string, unknown>,
  existing?: Record<string, unknown> | null,
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  const isCreate = !existing;
  const pageKey =
    body.page_key !== undefined
      ? String(body.page_key || "").trim().toLowerCase()
      : existing
        ? String(existing.page_key || "").trim().toLowerCase()
        : "";
  if (!pageKey || !VALID_CMS_KEY_RE.test(pageKey)) {
    return { ok: false, error: "page_key must use lowercase letters, numbers, hyphens, or underscores." };
  }

  const rawPageType =
    body.page_type !== undefined
      ? String(body.page_type || "").trim().toLowerCase()
      : existing
        ? String(existing.page_type || "page").trim().toLowerCase()
        : "page";
  if (!VALID_CMS_PAGE_TYPES.has(rawPageType as CmsPageType)) {
    return { ok: false, error: "page_type must be navigation, homepage, faq, seo_hub, or page." };
  }
  const pageType = rawPageType as CmsPageType;

  const routePath =
    body.route_path !== undefined
      ? String(body.route_path || "").trim()
      : String(existing?.route_path || (pageType === "navigation" ? "/" : `/${pageKey}`));
  if (
    !routePath.startsWith("/") ||
    routePath.startsWith("//") ||
    routePath.includes("\\") ||
    /[\\\s\r\n<>"]/.test(routePath)
  ) {
    return { ok: false, error: "route_path must be a safe internal '/' path without backslashes." };
  }

  const headline =
    body.headline !== undefined
      ? String(body.headline || "").trim()
      : String(existing?.headline || "");
  if (!headline) {
    return { ok: false, error: "headline is required." };
  }

  const checkedDate =
    body.checked_date !== undefined
      ? String(body.checked_date || "").trim()
      : String(existing?.checked_date || "");
  if (checkedDate && !isValidIsoCalendarDate(checkedDate)) {
    return { ok: false, error: "checked_date must be empty or a valid YYYY-MM-DD date." };
  }

  const rawContentInput =
    body.content !== undefined
      ? body.content
      : body.content_json !== undefined
        ? body.content_json
        : isCreate
          ? {}
          : String(existing?.content_json || "{}");
  const validatedContent = validateCmsContentObject(pageType, rawContentInput);
  if (!validatedContent.ok) return validatedContent;

  const isActive =
    body.is_active !== undefined
      ? Boolean(body.is_active)
      : existing
        ? Boolean(Number(existing.is_active ?? 1))
        : true;

  return {
    ok: true,
    data: {
      page_key: pageKey,
      page_type: pageType,
      route_path: routePath,
      nav_label:
        body.nav_label !== undefined
          ? String(body.nav_label || "").trim()
          : String(existing?.nav_label || ""),
      eyebrow:
        body.eyebrow !== undefined
          ? String(body.eyebrow || "").trim()
          : String(existing?.eyebrow || ""),
      headline,
      subtitle:
        body.subtitle !== undefined
          ? String(body.subtitle || "").trim()
          : String(existing?.subtitle || ""),
      seo_title:
        body.seo_title !== undefined
          ? String(body.seo_title || "").trim()
          : String(existing?.seo_title || ""),
      seo_description:
        body.seo_description !== undefined
          ? String(body.seo_description || "").trim()
          : String(existing?.seo_description || ""),
      content_json: JSON.stringify(validatedContent.content),
      is_active: isActive,
      checked_date: checkedDate,
    },
  };
}

// Agency crests: a stored logo_url pointing at logo.clearbit.com is
// treated as unset on the public surface. Clearbit is a third-party logo
// service this site does not control, so a stored Clearbit URL must not
// become a hotlinked crest; the client falls back to the emerald
// monogram instead. Any other stored URL (self-hosted or official) is
// passed through unchanged. Admin responses are not affected.
function publicAgencyLogoUrl(logoUrl?: string | null): string {
  const url = (logoUrl || "").trim();
  if (!url) return "";
  try {
    if (new URL(url).hostname.toLowerCase() === "logo.clearbit.com") return "";
  } catch {
    // Not a parseable URL - pass it through and let the client fall back
    // to the monogram if the image fails to load.
  }
  return url;
}



// official_domains is stored as a JSON array string (older rows may hold
// a plain comma-separated list). The API always serialises it as a real
// array so clients never have to parse a string that looks like JSON.
function parseOfficialDomains(stored?: string | null): string[] {
  if (!stored) return [];
  const raw = stored.trim();
  if (!raw) return [];
  if (raw.startsWith("[")) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map((d) => String(d).trim()).filter(Boolean);
    } catch {
      // fall through to the comma split below
    }
  }
  return raw.split(",").map((d) => d.trim()).filter(Boolean);
}

// Values for a brand-new portal row. The live portals table predates
// db/schema.ts (it comes from the old Django schema), and several of its
// columns are NOT NULL with no database default even though schema.ts
// models them as nullable. Supplying explicit nulls for notes, tags,
// confidence, poll_interval or the check timestamps therefore fails the
// insert with a NOT NULL constraint error — which is exactly what broke
// saving a Portal URL for agencies that had no portal yet. Every column
// gets a concrete value here instead — but never a fabricated health
// claim: a new portal starts UNKNOWN / not checked, with no uptime.
function newPortalValues(agencyName: string, url: string, agencyId: number) {
  const now = new Date().toISOString();
  return {
    name: `${agencyName} Portal`,
    url,
    scrapeMethod: "REQUESTS",
    checkIntervalMinutes: 30,
    isActive: true,
    // Honest initial state: this portal has never been checked. The live
    // table's NOT NULL columns get concrete values that make no health
    // claim (empty timestamps, 0 uptime/response); every reader treats
    // status "unknown" / empty lastCheckedAt as "Not checked yet".
    status: "unknown",
    lastCheckedAt: "",
    lastSuccessfulCheckAt: "",
    lastChangeDetectedAt: "",
    consecutiveFailures: 0,
    uptimePercentage: 0,
    notes: "",
    createdAt: now,
    updatedAt: now,
    agencyId,
    confidence: 0,
    country: "NG",
    healthStatus: "UNKNOWN",
    pollInterval: 30,
    priority: "MEDIUM",
    responseTimeMs: 0,
    tags: "[]",
    locationState: "Federal",
  };
}

// Fail closed: without a strong, non-placeholder JWT_SECRET from the environment,
// tokens are neither signed nor verified. Reads process.env dynamically so rotated
// secrets and placeholder checks take effect without stale module-level caching.
function requireJwtSecret(): string {
  return getValidatedJwtSecret(process.env);
}

function getMfaEncryptionKey(): string {
  const dedicated = (process.env.MFA_ENCRYPTION_KEY || "").trim();
  if (dedicated.length >= 32) return dedicated;
  return requireJwtSecret();
}

// In-memory login throttle: at most 10 failed attempts per IP+username in
// 15 minutes. Serverless state is per-instance, so this is a speed bump
// against credential stuffing, not a hard wall.
const LOGIN_MAX_FAILURES = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginFailures = new Map<string, number[]>();

function loginThrottleKey(request: Request, username: string): string {
  return `${clientIp(request)}|${username}`;
}

function pruneLoginFailures(key: string, now: number): number[] {
  const recent = (loginFailures.get(key) || []).filter((t) => now - t < LOGIN_WINDOW_MS);
  if (recent.length > 0) loginFailures.set(key, recent);
  else loginFailures.delete(key);
  return recent;
}

function isLoginThrottled(key: string): boolean {
  return pruneLoginFailures(key, Date.now()).length >= LOGIN_MAX_FAILURES;
}

function recordLoginFailure(key: string): void {
  const now = Date.now();
  const recent = pruneLoginFailures(key, now);
  recent.push(now);
  loginFailures.set(key, recent);
  // Bound memory: drop stale keys if the map grows unexpectedly.
  if (loginFailures.size > 10000) {
    for (const k of loginFailures.keys()) pruneLoginFailures(k, now);
  }
}

interface TokenPayload {
  userId: number;
  email: string;
  username: string;
  isStaff: boolean;
  isSuperuser: boolean;
  ver?: number;
  fam?: string;
  jti?: string;
  iat?: number;
  exp: number;
  type: "access" | "refresh";
  aud: "public" | "admin";
}

let authTokenVersionPromise: Promise<boolean> | null = null;
async function ensureAuthTokenVersionColumn(): Promise<boolean> {
  if (!authTokenVersionPromise) {
    authTokenVersionPromise = (async () => {
      const cols = await client.execute("PRAGMA table_info(auth_user)").catch(() => ({ rows: [] as any[] }));
      if (cols.rows.length === 0) return false;
      if (!cols.rows.some((r: any) => r.name === "token_version")) {
        await client.execute("ALTER TABLE auth_user ADD COLUMN token_version integer NOT NULL DEFAULT 0");
      }
      return true;
    })().catch((err) => {
      authTokenVersionPromise = null;
      console.warn("Could not ensure auth_user.token_version:", err);
      return false;
    });
  }
  return authTokenVersionPromise;
}

let adminSecurityTablesPromise: Promise<boolean> | null = null;
async function ensureAdminSecurityTables(): Promise<boolean> {
  if (!adminSecurityTablesPromise) {
    adminSecurityTablesPromise = (async () => {
      await client.batch([
        {
          sql: `CREATE TABLE IF NOT EXISTS auth_sessions (
            id integer PRIMARY KEY AUTOINCREMENT,
            user_id integer NOT NULL,
            family_id text NOT NULL,
            token_hash text NOT NULL UNIQUE,
            user_agent text NOT NULL DEFAULT '',
            ip_address text NOT NULL DEFAULT '',
            expires_at text NOT NULL,
            revoked_at text,
            replaced_by_hash text,
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            last_used_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_auth_sessions_family ON auth_sessions(family_id)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS staff_mfa (
            user_id integer PRIMARY KEY,
            secret_encrypted text NOT NULL,
            pending_secret_encrypted text,
            is_enabled integer NOT NULL DEFAULT 0,
            recovery_codes_json text NOT NULL DEFAULT '[]',
            enabled_at text,
            last_used_step integer,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS agency_domain_verifications (
            id integer PRIMARY KEY AUTOINCREMENT,
            agency_id integer NOT NULL,
            domain text NOT NULL,
            status text NOT NULL DEFAULT 'pending',
            submitted_by text NOT NULL,
            submitted_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            reviewed_by text,
            reviewed_at text,
            evidence_url text,
            evidence_notes text,
            reason text,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(agency_id, domain)
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_adv_agency_status ON agency_domain_verifications(agency_id, status)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS staff_roles (
            user_id integer PRIMARY KEY,
            role text NOT NULL,
            assigned_by integer,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS rate_limits (
            bucket_key text PRIMARY KEY,
            count integer NOT NULL DEFAULT 0,
            reset_at integer NOT NULL
          )`,
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS staff_invitations (
            id integer PRIMARY KEY AUTOINCREMENT,
            email text NOT NULL,
            role text NOT NULL CHECK (role IN ('administrator', 'editor', 'content_manager', 'read_only')),
            token_hash text NOT NULL UNIQUE,
            status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
            invited_by_id integer NOT NULL,
            invited_by_username text NOT NULL,
            note text NOT NULL DEFAULT '',
            expires_at text NOT NULL,
            accepted_user_id integer,
            accepted_at text,
            revoked_by_id integer,
            revoked_by_username text,
            revoked_at text,
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_staff_invitations_email_status ON staff_invitations(email, status)",
          args: [],
        },
        {
          sql: "CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON staff_invitations(token_hash)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_staff_invitations_status_expires ON staff_invitations(status, expires_at)",
          args: [],
        },
      ]);
      await reconcileAdditiveSchemaColumns(client);
      return true;
    })().catch((err) => {
      adminSecurityTablesPromise = null;
      console.warn("Could not ensure admin security tables:", err);
      return false;
    });
  }
  return adminSecurityTablesPromise;
}

/**
 * Atomic shared DB-backed rate limiter (persists across serverless isolates via Turso/libSQL)
 * with opportunistic expired-row pruning and in-memory fallback.
 */
async function checkPersistentRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
): Promise<boolean> {
  const now = Date.now();
  const nextReset = now + windowMs;
  try {
    await ensureAdminSecurityTables();
    const res = await client.execute({
      sql: `INSERT INTO rate_limits (bucket_key, count, reset_at)
            VALUES (?, 1, ?)
            ON CONFLICT(bucket_key) DO UPDATE SET
              count = CASE WHEN reset_at <= ? THEN 1 ELSE count + 1 END,
              reset_at = CASE WHEN reset_at <= ? THEN ? ELSE reset_at END
            RETURNING count`,
      args: [key, nextReset, now, now, nextReset],
    });
    if (Math.random() < 0.02) {
      await client.execute({ sql: "DELETE FROM rate_limits WHERE reset_at < ?", args: [now] }).catch(() => {});
    }
    const count = Number((res.rows[0] as any)?.count || 1);
    return count > maxRequests;
  } catch {
    return rateLimited(key, maxRequests, windowMs);
  }
}

function getBodySizeLimitBytes(pathname: string): number {
  if (pathname === "/api/v1/admin/institutions/import") return 6 * 1024 * 1024; // 6 MB bulk seed
  if (
    pathname.startsWith("/api/v1/admin/alerts") ||
    pathname.startsWith("/api/v1/admin/agencies") ||
    pathname.startsWith("/api/v1/admin/status-hubs") ||
    pathname.startsWith("/api/v1/admin/blog") ||
    pathname.startsWith("/api/v1/admin/media") ||
    pathname === "/api/v1/automation/media"
  ) {
    return 2.5 * 1024 * 1024; // 2.5 MB media-bearing JSON
  }
  return 256 * 1024; // 256 KB standard JSON endpoints
}

async function checkRequestBodySize(request: Request, pathname: string, method: string): Promise<Response | null> {
  if (method !== "POST" && method !== "PUT" && method !== "PATCH") return null;
  const maxBytes = getBodySizeLimitBytes(pathname);
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declared = parseInt(contentLengthHeader, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return jsonResponse(
        { error: `Payload too large. Maximum allowed size for this endpoint is ${Math.round(maxBytes / 1024)} KB.` },
        413,
      );
    }
  }
  try {
    const buf = await request.clone().arrayBuffer();
    if (buf.byteLength > maxBytes) {
      return jsonResponse(
        { error: `Payload too large. Maximum allowed size for this endpoint is ${Math.round(maxBytes / 1024)} KB.` },
        413,
      );
    }
  } catch {
    // non-readable or empty body
  }
  return null;
}

async function getEffectiveRoleForStaff(userId: number, isSuperuser: boolean): Promise<AdminRole> {
  await ensureAdminSecurityTables();
  const res = await client.execute({
    sql: "SELECT role FROM staff_roles WHERE user_id = ? LIMIT 1",
    args: [userId],
  }); // fail closed on DB error
  const storedRole = (res.rows[0] as any)?.role ? String((res.rows[0] as any).role) : null;
  return resolveEffectiveAdminRole({ isSuperuser, storedRole });
}

async function submitPendingDomainVerification(params: {
  agencyId: number;
  rawDomain: string;
  submittedBy: string;
  evidenceUrl?: string | null;
  evidenceNotes?: string | null;
}): Promise<{ ok: true; domain: string; status: DomainVerificationStatus; id: number } | { ok: false; error: string }> {
  const norm = normalizeOfficialDomainCandidate(params.rawDomain);
  if (!norm.ok) return norm;
  await ensureAdminSecurityTables();
  const domain = norm.domain;
  const nowIso = new Date().toISOString();
  const evidenceUrl = params.evidenceUrl ? String(params.evidenceUrl).trim().slice(0, 500) : null;
  const evidenceNotes = params.evidenceNotes ? String(params.evidenceNotes).trim().slice(0, 1000) : null;

  const existing = await client.execute({
    sql: "SELECT id, status FROM agency_domain_verifications WHERE agency_id = ? AND domain = ? LIMIT 1",
    args: [params.agencyId, domain],
  });
  const row: any = existing.rows[0];
  if (row) {
    if (String(row.status) === "approved") {
      return { ok: true, domain, status: "approved", id: Number(row.id) };
    }
    await client.execute({
      sql: `UPDATE agency_domain_verifications
            SET status = 'pending',
                submitted_by = ?,
                submitted_at = ?,
                reviewed_by = NULL,
                reviewed_at = NULL,
                evidence_url = COALESCE(?, evidence_url),
                evidence_notes = COALESCE(?, evidence_notes),
                reason = NULL,
                updated_at = ?
            WHERE id = ?`,
      args: [params.submittedBy, nowIso, evidenceUrl, evidenceNotes, nowIso, Number(row.id)],
    });
    return { ok: true, domain, status: "pending", id: Number(row.id) };
  }

  const inserted = await client.execute({
    sql: `INSERT INTO agency_domain_verifications
            (agency_id, domain, status, submitted_by, submitted_at, evidence_url, evidence_notes, updated_at)
          VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)
          RETURNING id`,
    args: [params.agencyId, domain, params.submittedBy, nowIso, evidenceUrl, evidenceNotes, nowIso],
  });
  return { ok: true, domain, status: "pending", id: Number((inserted.rows[0] as any)?.id || 0) };
}

function generateTokens(
  user: { id: number; email: string; username: string; is_staff?: boolean | number; is_superuser?: boolean | number; token_version?: number | null },
  options: { isAdminSession?: boolean; familyId?: string } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  const isStaff = Boolean(user.is_staff);
  const isSuperuser = Boolean(user.is_superuser);
  const ver = Number(user.token_version || 0);
  const accessTtl = options.isAdminSession ? ADMIN_ACCESS_TTL_SECONDS : PUBLIC_ACCESS_TTL_SECONDS;
  const refreshTtl = options.isAdminSession ? ADMIN_REFRESH_TTL_SECONDS : PUBLIC_REFRESH_TTL_SECONDS;

  const accessPayload: TokenPayload = {
    userId: Number(user.id),
    email: String(user.email || ""),
    username: String(user.username || ""),
    isStaff: options.isAdminSession ? isStaff : false,
    isSuperuser: options.isAdminSession ? isSuperuser : false,
    ver,
    aud: options.isAdminSession ? "admin" : "public",
    ...(options.familyId ? { fam: options.familyId } : {}),
    jti: crypto.randomBytes(12).toString("hex"),
    iat: now,
    exp: now + accessTtl,
    type: "access",
  };

  const refreshPayload: TokenPayload = {
    userId: Number(user.id),
    email: String(user.email || ""),
    username: String(user.username || ""),
    isStaff: options.isAdminSession ? isStaff : false,
    isSuperuser: options.isAdminSession ? isSuperuser : false,
    ver,
    aud: options.isAdminSession ? "admin" : "public",
    ...(options.familyId ? { fam: options.familyId } : {}),
    jti: crypto.randomBytes(16).toString("hex"),
    iat: now,
    exp: now + refreshTtl,
    type: "refresh",
  };

  const sign = (payload: TokenPayload) => {
    const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = crypto
      .createHmac("sha256", requireJwtSecret())
      .update(`${header}.${body}`)
      .digest("base64url");
    return `${header}.${body}.${signature}`;
  };

  return {
    access: sign(accessPayload),
    refresh: sign(refreshPayload),
  };
}

async function createTrackedSession(
  user: { id: number; email: string; username: string; is_staff?: boolean | number; is_superuser?: boolean | number; token_version?: number | null },
  request: Request,
  audience: "public" | "admin",
  existingFamilyId?: string,
) {
  await ensureAdminSecurityTables();
  const familyId = existingFamilyId || crypto.randomBytes(16).toString("hex");
  const tokens = generateTokens(user, { isAdminSession: audience === "admin", familyId });
  const tokenHash = hashToken(tokens.refresh);
  const nowIso = new Date().toISOString();
  const expiresIso = new Date(Date.now() + (audience === "admin" ? ADMIN_REFRESH_TTL_SECONDS : PUBLIC_REFRESH_TTL_SECONDS) * 1000).toISOString();
  const ua = (request.headers.get("user-agent") || "").slice(0, 240);
  const ip = clientIp(request);
  await client.execute({
    sql: `INSERT INTO auth_sessions (user_id, family_id, token_hash, user_agent, ip_address, expires_at, created_at, last_used_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [Number(user.id), familyId, tokenHash, ua, ip, expiresIso, nowIso, nowIso],
  });
  return {
    access: tokens.access,
    refresh: tokens.refresh,
    familyId,
    tokenHash,
    cookies: audience === "admin" ? buildAdminSessionCookies(tokens.access, tokens.refresh, isSecureRequest(request)) : buildPublicSessionCookies(tokens.access, tokens.refresh, isSecureRequest(request)),
  };
}

async function createTrackedAdminSession(user: any, request: Request, existingFamilyId?: string) { return createTrackedSession(user, request, "admin", existingFamilyId); }
function verifyToken(token: string, expectedType?: "access" | "refresh", expectedAudience?: "public" | "admin"): TokenPayload | null {
  try {
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const parsedHeader = JSON.parse(Buffer.from(header, "base64url").toString("utf-8")) as { alg?: unknown; typ?: unknown };
    if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "JWT") {
      return null;
    }
    const expectedSig = crypto
      .createHmac("sha256", requireJwtSecret())
      .update(`${header}.${body}`)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as TokenPayload;
    if (typeof payload.exp !== "number" || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (expectedType && payload.type !== expectedType) return null;
    if (payload.aud !== "public" && payload.aud !== "admin") return null;
    if (expectedAudience && payload.aud !== expectedAudience) return null;
    if (!payload.fam) return null;
    return payload;
  } catch {
    return null;
  }
}

interface PasswordResetPayload {
  uid: number;
  ver: number;
  exp: number;
  purpose: "pwreset";
}

function createPasswordResetToken(userId: number, tokenVersion: number): string {
  const payload: PasswordResetPayload = {
    uid: userId,
    ver: tokenVersion,
    exp: Math.floor(Date.now() / 1000) + 30 * 60, // 30 minutes
    purpose: "pwreset",
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${requireJwtSecret()}:pwreset`)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

function verifyPasswordResetToken(token: string): PasswordResetPayload | null {
  try {
    if (!token || token.length > 512) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", `${requireJwtSecret()}:pwreset`)
      .update(body)
      .digest("base64url");
    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as PasswordResetPayload;
    if (
      payload.purpose !== "pwreset" ||
      typeof payload.uid !== "number" ||
      typeof payload.ver !== "number" ||
      typeof payload.exp !== "number" ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

async function getAuthUser(request: Request, audienceOverride?: "public" | "admin"): Promise<{ id: number; email: string; username: string; firstName: string; lastName: string; isStaff: boolean; isSuperuser: boolean; fam: string; tokenVersion: number; staffRole: AdminRole | null } | null> {
  const pathname = new URL(request.url).pathname.replace(/\/$/, "") || "/";
  const audience = audienceOverride || (pathname.startsWith("/api/v1/admin/") || false ? "admin" : "public");
  const authHeader = request.headers.get("authorization") || "";
  const cookies = parseCookies(request.headers.get("cookie"));
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : String(cookies[audience === "admin" ? ADMIN_ACCESS_COOKIE : PUBLIC_ACCESS_COOKIE] || "").trim();
  if (!token) return null;
  const payload = verifyToken(token, "access", audience);
  if (!payload) return null;
  try {
    const [tokenVersionOk] = await Promise.all([
      ensureAuthTokenVersionColumn(),
      ensureAdminSecurityTables(),
    ]);
    if (!tokenVersionOk) return null; // fail closed
    const res = await client.execute({
      sql: `SELECT u.id, u.email, u.username, u.first_name, u.last_name, u.is_staff, u.is_superuser, u.is_active, u.token_version,
                   (SELECT sr.role FROM staff_roles sr WHERE sr.user_id = u.id ORDER BY sr.updated_at DESC LIMIT 1) AS stored_staff_role
            FROM auth_user u
            WHERE u.id = ?
              AND EXISTS (
                SELECT 1 FROM auth_sessions s
                WHERE s.family_id = ?
                  AND s.user_id = u.id
                  AND s.revoked_at IS NULL
                  AND s.expires_at > ?
              )
            LIMIT 1`,
      args: [payload.userId, payload.fam!, new Date().toISOString()],
    });
    const u: any = res.rows[0];
    if (!u || u.is_active === 0) return null;
    if (Number(u.token_version || 0) !== Number(payload.ver || 0)) return null;
    if (audience === "admin" && !u.is_staff) return null;
    if (audience === "public" && (u.is_staff || u.is_superuser)) return null;
    const isStaff = audience === "admin" && Boolean(u.is_staff);
    const isSuperuser = audience === "admin" && Boolean(u.is_superuser);
    const staffRole = Boolean(u.is_staff)
      ? resolveEffectiveAdminRole({
          isSuperuser: Boolean(u.is_superuser),
          storedRole: u.stored_staff_role ? String(u.stored_staff_role) : null,
        })
      : null;
    return {
      id: Number(u.id),
      email: String(u.email || ""),
      username: String(u.username || ""),
      firstName: String(u.first_name || ""),
      lastName: String(u.last_name || ""),
      isStaff,
      isSuperuser,
      fam: String(payload.fam || ""),
      tokenVersion: Number(u.token_version || 0),
      staffRole,
    };
  } catch { return null; }
}
async function requireStaffAuth(request: Request): Promise<{ id: number; email: string; username: string; firstName: string; lastName: string; isStaff: boolean; isSuperuser: boolean; fam: string; tokenVersion: number; staffRole: AdminRole | null } | Response> {
  const authUser = await getAuthUser(request, "admin");
  if (!authUser) return jsonResponse({ error: "Authentication required." }, 401);
  if (!authUser.isStaff) return jsonResponse({ error: "Staff access required." }, 403);
  return authUser;
}

type StaffAuthContext = {
  id: number;
  email: string;
  username: string;
  isStaff: boolean;
  isSuperuser: boolean;
  fam: string;
  tokenVersion: number;
  role: AdminRole;
  permissions: AdminPermission[];
};

async function requireStepUpAuth(
  request: Request,
  staffAuth: StaffAuthContext,
  operationLabel: string,
): Promise<Response | null> {
  await ensureAdminSecurityTables();
  const cookies = parseCookies(request.headers.get("cookie"));
  const headerToken = String(request.headers.get("x-admin-step-up") || "").trim();
  const cookieToken = String(cookies[ADMIN_STEP_UP_COOKIE] || "").trim();
  const stepUpToken = headerToken || cookieToken;

  const mfaRes = await client.execute({
    sql: "SELECT is_enabled, enabled_at FROM staff_mfa WHERE user_id = ? LIMIT 1",
    args: [staffAuth.id],
  });
  const mfaRow: any = mfaRes.rows[0];
  const mfaEnabled = Boolean(mfaRow && Number(mfaRow.is_enabled) === 1);

  const reject = async (reason: string) => {
    await recordAdminAudit(
      "ADMIN_STEP_UP_REQUIRED",
      `op:${operationLabel} user:${staffAuth.id} mfa:${mfaEnabled}`,
      staffAuth.username,
      clientIp(request),
    );
    return jsonResponse(
      {
        error: reason,
        detail: reason,
        code: "STEP_UP_REQUIRED",
        mfa_enabled: mfaEnabled,
      },
      403,
    );
  };

  if (!stepUpToken) {
    return reject("Recent re-authentication (step-up verification) is required for this sensitive operation.");
  }
  const payload = verifyStepUpToken(stepUpToken, requireJwtSecret());
  if (
    !payload ||
    payload.uid !== staffAuth.id ||
    payload.ver !== staffAuth.tokenVersion ||
    payload.fam !== staffAuth.fam
  ) {
    return reject("Step-up verification has expired or is invalid for this session. Please verify again.");
  }
  if (mfaEnabled) {
    if (!payload.mfaAtIssue || payload.method === "password") {
      return reject("MFA step-up verification is required because two-factor authentication is enabled on your account.");
    }
    if (mfaRow?.enabled_at) {
      const enabledEpoch = Math.floor(Date.parse(String(mfaRow.enabled_at)) / 1000);
      if (Number.isFinite(enabledEpoch) && payload.iat < enabledEpoch) {
        return reject("MFA configuration changed after your last verification. Please re-verify.");
      }
    }
  }
  return null;
}

function handleStaffInviteError(err: unknown): Response | null {
  if (err instanceof StaffInviteError) {
    return jsonResponse({ error: err.message, detail: err.message, code: err.code }, err.status);
  }
  return null;
}
async function getOrCreateWebUser(authUserId: number, _email: string) {
  const webUserRes = await client.execute({
    sql: "SELECT * FROM web_users WHERE user_id = ? LIMIT 1",
    args: [authUserId],
  });
  if (webUserRes.rows.length > 0) {
    return webUserRes.rows[0];
  }
  await client.execute({
    sql: `INSERT OR IGNORE INTO web_users (phone, categories_of_interest, created_at, updated_at, user_id, auth_provider, google_sub)
          VALUES ('', '[]', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?, 'email', '')`,
    args: [authUserId],
  }).catch(() => undefined);
  const newWebUserRes = await client.execute({
    sql: "SELECT * FROM web_users WHERE user_id = ? LIMIT 1",
    args: [authUserId],
  });
  return newWebUserRes.rows[0];
}

let hasEnsuredWebTables = false;
async function ensureWebTables() {
  if (hasEnsuredWebTables) return;
  try {
    await client.execute(`
      CREATE TABLE IF NOT EXISTS "web_notifications" (
        "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
        "user_id" integer NOT NULL REFERENCES "auth_user" ("id") DEFERRABLE INITIALLY DEFERRED,
        "title" varchar(255) NOT NULL,
        "body" text NOT NULL,
        "notification_type" varchar(50) NOT NULL DEFAULT 'NEW_JOB',
        "target_url" varchar(500) NOT NULL DEFAULT '',
        "is_read" bool NOT NULL DEFAULT 0,
        "created_at" datetime NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await client.execute(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER REFERENCES web_users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        user_agent TEXT DEFAULT '',
        created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
        updated_at TEXT DEFAULT (CURRENT_TIMESTAMP)
      )
    `);
    await reconcileAdditiveSchemaColumns(client).catch(() => {});
    hasEnsuredWebTables = true;
  } catch (err) {
    console.warn("Failed to ensure web_notifications table:", err);
  }
}

let hasEnsuredPrivateSector = false;
// Nigerian Breweries (0039-GA) is a private company programme; it was
// created before a Private Sector category existed and landed in
// Energy and Resources. Correct the agency row idempotently.
//
// The same listing also shipped with three data errors, corrected
// here the same idempotent way (each UPDATE only fires while the
// wrong value is still present, and bumps updated_at so the sitemap
// lastmod moves with the fix):
// - location_state unset (API fell back to the portal's "Federal") —
//   wrong for a private programme whose
//   own location text says geographical mobility within and outside
//   Nigeria; the truthful value is "Nationwide".
// - no agency logo — the genuine logo from nbplc.com is now
//   self-hosted at /agencies/nb.svg (see src/lib/agencyLogos.ts).
// - the description/intro opened with the same intro twice in
//   near-identical paragraphs; merged into one paragraph keeping
//   every fact (HEINEKEN company, private programme, free to apply).
const NB_DUPLICATED_INTRO =
  "Private graduate programme: Nigerian Breweries Plc is recruiting Supply Chain Management Trainees for 2026. This is a private company programme, not a government job. Application is free on the official careers page.\n\nPrivate graduate programme: Nigerian Breweries Plc (a HEINEKEN company) has opened its Supply Chain Management Trainee Programme for 2026. This is a private company programme, not a government job.";
const NB_MERGED_INTRO =
  "Private graduate programme: Nigerian Breweries Plc (a HEINEKEN company) has opened its Supply Chain Management Trainee Programme for 2026. This is a private company programme, not a government job. Application is free on the official careers page.";
async function ensurePrivateSectorCategory() {
  if (hasEnsuredPrivateSector) return;
  try {
    await client.execute({
      sql: "UPDATE agencies SET category = 'Private Sector', updated_at = CURRENT_TIMESTAMP WHERE slug = 'nigerian-breweries' AND category != 'Private Sector'",
      args: [],
    });
    await client.execute({
      sql: "UPDATE agencies SET logo_url = '/agencies/nb.svg', updated_at = CURRENT_TIMESTAMP WHERE slug = 'nigerian-breweries' AND (logo_url IS NULL OR logo_url = '')",
      args: [],
    });
    // Bauchi JSC (0040-GA) shipped with the generic "BAUC" initials
    // tile. Its genuine official logo (coat of arms, the site logo
    // on jsc.bu.gov.ng) is now self-hosted at
    // /agencies/bauchi-jsc.svg — permanent agency-logo rule,
    // Human Owner 2026-12-12 (see src/lib/agencyLogos.ts).
    await client.execute({
      sql: "UPDATE agencies SET logo_url = '/agencies/bauchi-jsc.svg', updated_at = CURRENT_TIMESTAMP WHERE slug = 'bauchi-jsc' AND (logo_url IS NULL OR logo_url = '')",
      args: [],
    });
    // Fortune University + OgunTEACh (0041/0042-GA) shipped with
    // initials tiles. Genuine official logos now self-hosted —
    // permanent agency-logo rule (see src/lib/agencyLogos.ts).
    await client.execute({
      sql: "UPDATE agencies SET logo_url = '/agencies/fortune-university.svg', updated_at = CURRENT_TIMESTAMP WHERE slug = 'fortune-university' AND (logo_url IS NULL OR logo_url = '')",
      args: [],
    });
    await client.execute({
      sql: "UPDATE agencies SET logo_url = '/agencies/ogunteach.svg', updated_at = CURRENT_TIMESTAMP WHERE slug = 'ogunteach' AND (logo_url IS NULL OR logo_url = '')",
      args: [],
    });
    await client.execute({
      sql: "UPDATE alerts SET location_state = 'Nationwide', updated_at = CURRENT_TIMESTAMP WHERE id = 39 AND (location_state IS NULL OR location_state = 'Federal') AND location LIKE '%geographical mobility%'",
      args: [],
    });
    const nb = await client.execute({
      sql: "SELECT description, intro FROM alerts WHERE id = 39 LIMIT 1",
      args: [],
    });
    const row = nb.rows[0] as { description?: string; intro?: string } | undefined;
    if (row && typeof row.description === "string" && row.description.startsWith(NB_DUPLICATED_INTRO)) {
      await client.execute({
        sql: "UPDATE alerts SET description = ?, intro = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 39",
        args: [
          NB_MERGED_INTRO + row.description.slice(NB_DUPLICATED_INTRO.length),
          typeof row.intro === "string" && row.intro.startsWith(NB_DUPLICATED_INTRO)
            ? NB_MERGED_INTRO + row.intro.slice(NB_DUPLICATED_INTRO.length)
            : row.intro ?? null,
        ],
      });
    }
    // Scrub any token-shaped example string in public blog tutorials (audit P1).
    await client.execute({
      sql: `UPDATE blog_posts
            SET content = REPLACE(REPLACE(COALESCE(content, ''), '7192847192:AAH9f2kLskP19823k_ExampleTokenHere', 'YOUR_BOT_TOKEN'), '<YOUR_TELEGRAM_BOT_TOKEN>', 'YOUR_BOT_TOKEN'),
                body = REPLACE(REPLACE(COALESCE(body, ''), '7192847192:AAH9f2kLskP19823k_ExampleTokenHere', 'YOUR_BOT_TOKEN'), '<YOUR_TELEGRAM_BOT_TOKEN>', 'YOUR_BOT_TOKEN'),
                updated_at = CURRENT_TIMESTAMP
            WHERE content LIKE '%7192847192:AAH9f2kLskP19823k_ExampleTokenHere%'
               OR body LIKE '%7192847192:AAH9f2kLskP19823k_ExampleTokenHere%'
               OR content LIKE '%<YOUR_TELEGRAM_BOT_TOKEN>%'
               OR body LIKE '%<YOUR_TELEGRAM_BOT_TOKEN>%'`,
      args: [],
    }).catch(() => undefined);

    // Channel-only Telegram: remove retired bot handle from DB blog rows.
    await client.execute({
      sql: `UPDATE blog_posts
            SET content = REPLACE(REPLACE(COALESCE(content, ''), ', and one bot: \`@govalerts_bot\`', ''), 'govalerts_bot', 'your_alerts_bot'),
                body = REPLACE(REPLACE(COALESCE(body, ''), ', and one bot: \`@govalerts_bot\`', ''), 'govalerts_bot', 'your_alerts_bot'),
                excerpt = REPLACE(COALESCE(excerpt, ''), '@govalerts_bot', '@RecruitmentAlertch'),
                updated_at = CURRENT_TIMESTAMP
            WHERE content LIKE '%govalerts_bot%' OR body LIKE '%govalerts_bot%' OR excerpt LIKE '%govalerts_bot%'`,
      args: [],
    }).catch(() => undefined);
    // Payment article: sync NDA academy-fee exception into DB row if missing.
    const ndaException = "\n\n### 5. One real exception: academy admission, not a job\n\nAdmission into the Nigerian Defence Academy Regular Course is education, not employment, and it charges an official application fee: ₦7,100 for the 79 Regular Course, paid only through Remita on the official portal. See the checked details on our [NDA recruitment status page](/agencies/nda). That fee never goes to a person, agent or WhatsApp number, and it does not make any other agency's fee request real.\n";
    await client.execute({
      sql: `UPDATE blog_posts
            SET content = REPLACE(COALESCE(content, ''), '\n### Sources', ? || '\n### Sources'),
                body = REPLACE(COALESCE(body, ''), '\n### Sources', ? || '\n### Sources'),
                updated_at = CURRENT_TIMESTAMP
            WHERE slug = 'why-legitimate-nigerian-government-jobs-never-ask-for-payment'
              AND COALESCE(content, '') NOT LIKE '%Nigerian Defence Academy%'
              AND COALESCE(content, '') LIKE '%### Sources%'`,
      args: [ndaException, ndaException],
    }).catch(() => undefined);
    // Customs portal: checked main domain beats stale updates subdomain.
    await client.execute({
      sql: `UPDATE portals SET url = 'https://www.customs.gov.ng', updated_at = CURRENT_TIMESTAMP
            WHERE url LIKE '%updates.customs.gov.ng%'
              AND agency_id IN (SELECT id FROM agencies WHERE slug = 'ncs')`,
      args: [],
    }).catch(() => undefined);

    // Fix misclassified agency categories identified in Content Voice Audit.
    await client.execute({
      sql: "UPDATE agencies SET category = 'Technology & Telecoms', updated_at = CURRENT_TIMESTAMP WHERE slug IN ('ncc', 'nitda', 'nimc') AND category IN ('Civil Service', 'Energy and Resources', 'OTHER')",
      args: [],
    }).catch(() => undefined);
    await client.execute({
      sql: "UPDATE agencies SET category = 'Environment & Agriculture', updated_at = CURRENT_TIMESTAMP WHERE slug IN ('fmenv', 'fmard') AND category IN ('Civil Service', 'OTHER')",
      args: [],
    }).catch(() => undefined);
    await client.execute({
      sql: "UPDATE agencies SET category = 'Judiciary & Legal', updated_at = CURRENT_TIMESTAMP WHERE slug IN ('scn', 'njc', 'bauchi-jsc') AND category IN ('Civil Service', 'OTHER')",
      args: [],
    }).catch(() => undefined);
    await client.execute({
      sql: "UPDATE agencies SET category = 'Security and Law Enforcement', updated_at = CURRENT_TIMESTAMP WHERE slug IN ('ncs', 'naf') AND category = 'Civil Service'",
      args: [],
    }).catch(() => undefined);
    // International and development employers (UNICEF, WFP, IPA and
    // UNOPS) sat in "Other" (UNOPS in "Energy and Resources"), so 14
    // of 30 jobs filtered under Other. They are one accurate group.
    await client.execute({
      sql: "UPDATE agencies SET category = 'International & Development', updated_at = CURRENT_TIMESTAMP WHERE slug IN ('unicef', 'wfp', 'ipa', 'unops') AND category IN ('Other', 'OTHER', 'Energy and Resources')",
      args: [],
    }).catch(() => undefined);

    // Light human-voice polish on live alert rows where exact old phrases remain.
    await client.execute({
      sql: `UPDATE alerts
            SET description = REPLACE(COALESCE(description, ''), 'five days only', 'You have only five days.'),
                updated_at = CURRENT_TIMESTAMP
            WHERE description LIKE '%five days only%'`,
      args: [],
    }).catch(() => undefined);
    hasEnsuredPrivateSector = true;
  } catch (err) {
    console.warn("Failed to ensure Private Sector category:", err);
  }
}

let hasEnsuredBugHuntCleanup = false;
// Bug-hunt probes (2026-12-12) created junk rows through the then-
// unvalidated public forms: 2 keyword subscriptions (invalid email /
// 5,000-char query) and test account user 16 (nobody@example.invalid,
// non-staff). Delete exactly those, idempotently, on first request.
async function ensureBugHuntCleanup() {
  if (hasEnsuredBugHuntCleanup) return;
  try {
    await client.execute("DELETE FROM keyword_subscriptions WHERE email NOT LIKE '%@%.%' OR LENGTH(query_text) > 100");
    await client.execute("DELETE FROM web_users WHERE user_id = 16 AND EXISTS (SELECT 1 FROM auth_user WHERE id = 16 AND email = 'nobody@example.invalid' AND is_staff = 0)");
    await client.execute("DELETE FROM auth_user WHERE id = 16 AND email = 'nobody@example.invalid' AND is_staff = 0");
    hasEnsuredBugHuntCleanup = true;
  } catch (err) { console.warn("Bug-hunt cleanup failed:", err); }
}
const LEGACY_TOMBSTONED_INSTITUTION_SLUGS = [
  "consumer-protection-council",
  "department-of-petroleum-resources",
  "federal-inland-revenue-service",
  "petroleum-products-pricing-regulatory-agency",
  "nigeria-correctional-service",
  "state-security-service",
  "nigerian-integrated-water-resources-management-commission",
  "broadcasting-organisation-of-nigeria",
  "environmental-health-officers-registration-council-of-nigeria",
  "federal-environmental-protection-agency",
  "national-economic-reconstruction-fund",
  "national-petroleum-investment-management-services",
  "national-planning-commission",
  "nigeria-prisons-service",
  "nigerian-gas-company",
  "nigerian-national-petroleum-corporation",
  "power-holding-company-of-nigeria",
] as const;

let runtimeTablesPromise: Promise<void> | null = null;
function ensureRuntimeTablesOnce(): Promise<void> {
  if (!runtimeTablesPromise) {
    runtimeTablesPromise = (async () => {
      await client.batch([
        {
          sql: `CREATE TABLE IF NOT EXISTS analytics_events (
            id integer PRIMARY KEY AUTOINCREMENT,
            event text NOT NULL,
            path text NOT NULL,
            session_hash text,
            visitor_hash text,
            source text,
            referrer_host text,
            utm_source text,
            utm_medium text,
            utm_campaign text,
            job_slug text,
            category text,
            search_term text,
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS analytics_events_created_idx ON analytics_events(created_at, event)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS ceo_revenue_entries (
            id integer PRIMARY KEY AUTOINCREMENT,
            period_date text NOT NULL,
            source_label text NOT NULL,
            amount_ngn real NOT NULL DEFAULT 0 CHECK (amount_ngn >= 0),
            notes text NOT NULL DEFAULT '',
            created_by text NOT NULL,
            created_by_id integer,
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_ceo_revenue_period ON ceo_revenue_entries(period_date DESC, id DESC)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS backup_snapshots (
            id integer PRIMARY KEY AUTOINCREMENT,
            snapshot_key text NOT NULL UNIQUE,
            trigger_mode text NOT NULL CHECK (trigger_mode IN ('manual', 'scheduled')),
            status text NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'verified', 'failed')),
            format text NOT NULL DEFAULT 'json_redacted_v1',
            table_count integer NOT NULL DEFAULT 0,
            total_rows integer NOT NULL DEFAULT 0,
            byte_size integer NOT NULL DEFAULT 0,
            sha256 text NOT NULL,
            row_counts_json text NOT NULL DEFAULT '{}',
            excluded_tables_json text NOT NULL DEFAULT '[]',
            redacted_columns_json text NOT NULL DEFAULT '[]',
            last_dry_run_at text,
            last_dry_run_ok integer,
            last_dry_run_detail text,
            created_by text NOT NULL DEFAULT 'System',
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_backup_snapshots_created ON backup_snapshots(created_at DESC, id DESC)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS institutions (
            id integer PRIMARY KEY AUTOINCREMENT,
            name text NOT NULL,
            abbreviation text,
            slug text NOT NULL UNIQUE,
            category text NOT NULL,
            category_order integer NOT NULL,
            ownership text,
            state text,
            lga text,
            city text,
            official_website text,
            recruitment_url text,
            recruitment_status text NOT NULL DEFAULT 'unknown',
            source_url text NOT NULL,
            source_name text,
            last_checked_at text,
            agency_slug text,
            logo_url text,
            review_status text NOT NULL DEFAULT 'pending',
            quality_score integer NOT NULL DEFAULT 0,
            institution_type text,
            created_at text DEFAULT CURRENT_TIMESTAMP,
            updated_at text DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_institutions_review_cat ON institutions(review_status, category_order, name)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_institutions_state ON institutions(state)",
          args: [],
        },
      ]);
      await client.execute("ALTER TABLE institutions ADD COLUMN institution_type text").catch(() => {});
    })().catch((err) => {
      runtimeTablesPromise = null;
      console.warn("Runtime table init warning:", err);
    });
  }
  return runtimeTablesPromise;
}

async function ensureInstitutionsSeededOnce(): Promise<void> {
  const existingCountRes = await client.execute("SELECT COUNT(*) AS c FROM institutions").catch(() => ({ rows: [{ c: 0 }] as any[] }));
  const existingCount = Number((existingCountRes.rows[0] as any)?.c || 0);
  if (existingCount === 0 && Array.isArray(institutionSeed) && institutionSeed.length > 0) {
    const validItems = (institutionSeed as any[]).filter((x) => !validateInstitution(x).length);
    const statements: { sql: string; args: any[] }[] = [];
    for (let i = 0; i < validItems.length; i += 80) {
      const chunk = validItems.slice(i, i + 80);
      const vals = chunk.map(() => "(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'approved',?,?)").join(",");
      const args: any[] = [];
      for (const x of chunk) {
        const cat = INSTITUTION_CATEGORIES.find((c) => c.key === x.category)!;
        const quality = 40 + (x.official_website ? 25 : 0) + (x.state ? 15 : 0) + (x.city ? 10 : 0) + (x.abbreviation ? 10 : 0);
        args.push(
          x.name,
          x.abbreviation || null,
          x.slug || institutionSlug(x.name, x.state, x.category),
          x.category,
          cat.order,
          x.ownership || null,
          x.state || null,
          x.lga || null,
          x.city || null,
          x.official_website || null,
          x.recruitment_url || null,
          x.source_url,
          x.source_name || null,
          x.last_checked || "2026-12-16",
          x.agency_slug || null,
          quality,
          x.institution_type || null,
        );
      }
      statements.push({
        sql: `INSERT OR IGNORE INTO institutions(name,abbreviation,slug,category,category_order,ownership,state,lga,city,official_website,recruitment_url,source_url,source_name,last_checked_at,agency_slug,review_status,quality_score,institution_type) VALUES${vals}`,
        args,
      });
    }
    if (statements.length > 0) {
      await client.batch(statements).catch((err) => console.warn("Institution seed batch warning:", err));
    }
  }
  // One-time cleanup of legacy tombstoned institution slugs & probe analytics rows
  const placeholders = LEGACY_TOMBSTONED_INSTITUTION_SLUGS.map(() => "?").join(",");
  await client.execute({
    sql: `UPDATE institutions SET review_status = 'rejected' WHERE slug IN (${placeholders}) AND review_status != 'rejected'`,
    args: [...LEGACY_TOMBSTONED_INSTITUTION_SLUGS],
  }).catch(() => {});
  await client.execute("DELETE FROM analytics_events WHERE path = '/__analytics_test__'").catch(() => {});
}


async function ensureNyscAgency() {
  await client.execute({
    sql: `INSERT INTO agencies (name, acronym, slug, official_domains, logo_url, category, is_active, description, vetted_score, subscriber_count, total_alerts_sent, avg_confidence_score, false_positives, scam_domains_blocked, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, 100, 0, 0, 90, 0, 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      ON CONFLICT(slug) DO UPDATE SET official_domains = excluded.official_domains,
        logo_url = CASE WHEN agencies.logo_url IS NULL OR agencies.logo_url = '' THEN excluded.logo_url ELSE agencies.logo_url END,
        description = CASE WHEN agencies.description IS NULL OR agencies.description = '' THEN excluded.description ELSE agencies.description END,
        is_active = 1, updated_at = CURRENT_TIMESTAMP`,
    args: ["National Youth Service Corps", "NYSC", "nysc", JSON.stringify(["nysc.gov.ng", "portal.nysc.org.ng"]), "/agencies/nysc.svg", "Education", "NYSC mobilises Nigerian graduates for one year of national service: mobilisation, registration, call-up letter, exemption, relocation and orientation camp."],
  });
  const row = await client.execute({ sql: "SELECT id FROM agencies WHERE slug = 'nysc' LIMIT 1", args: [] });
  const agencyId = (row.rows[0] as any)?.id;
  if (agencyId) {
    const existing = await client.execute({ sql: "SELECT id FROM portals WHERE agency_id = ? LIMIT 1", args: [agencyId] });
    if (!existing.rows.length) {
      await client.execute({
        sql: `INSERT INTO portals (name, url, agency_id, is_active, status, scrape_method, check_interval_minutes, last_checked_at, last_successful_check_at, last_change_detected_at, consecutive_failures, uptime_percentage, notes, created_at, updated_at, confidence, country, health_status, poll_interval, priority, response_time_ms, tags, location_state)
          VALUES (?, ?, ?, 1, 'unknown', 'REQUESTS', 30, '', '', '', 0, 0, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 0, 'NG', 'UNKNOWN', 30, 'MEDIUM', 0, '[]', 'Federal')`,
        args: ["National Youth Service Corps", "https://portal.nysc.org.ng/nysc/", agencyId],
      });
    }
  }
}

const STARTUP_PATCH_MARKER = "startup-patches-v7";
let startupPatchesPromise: Promise<void> | null = null;
function ensureStartupDataPatches(): Promise<void> {
  if (!startupPatchesPromise) {
    startupPatchesPromise = (async () => {
      // Cold-start fast path: marker present means runtime tables and
      // patches already ran (marker is written last), so one SELECT
      // replaces the runtime-table creation batch on every cold instance.
      const done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [STARTUP_PATCH_MARKER],
      }).catch(() => ({ rows: [] as any[] }));
      if (done.rows.length > 0) return;
      await ensureRuntimeTablesOnce();

      await ensurePrivateSectorCategory();
      await ensureNyscAgency();
      await ensureBugHuntCleanup();
      await ensureInstitutionsSeededOnce();
      await client.execute({
        sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
        args: [STARTUP_PATCH_MARKER, "private-sector-bughunt-and-institutions-init", new Date().toISOString()],
      }).catch(() => {});
    })().catch((err) => {
      startupPatchesPromise = null;
      console.warn("Startup data patches failed:", err);
    });
  }
  return startupPatchesPromise;
}

let phase4SchemaPromiseLocal: Promise<void> | null = null;
const ensurePhase4Schema = (): Promise<void> => {
  if (!phase4SchemaPromiseLocal) {
    phase4SchemaPromiseLocal = reconcileAdditiveSchemaColumns(client)
      .then(() => undefined)
      .catch(() => {
        phase4SchemaPromiseLocal = null;
      });
  }
  return phase4SchemaPromiseLocal;
};

const NO_STORE_CDN_HEADERS: Record<string, string> = {
  "Cache-Control": "private, no-store",
  "CDN-Cache-Control": "no-store",
  "Vercel-CDN-Cache-Control": "no-store",
};

async function handleApiRequestInternal(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/$/, "") || "/";
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return jsonResponse({ ok: true });
  }

  // Enforce endpoint-appropriate request body size limits before parsing any payload
  const sizeLimitError = await checkRequestBodySize(request, pathname, method);
  if (sizeLimitError) return sizeLimitError;

  // Enforce CSRF / Origin / Sec-Fetch-Site / Content-Type guard on state-changing
  // admin and auth mutations (defends HttpOnly cookie auth against cross-site CSRF).
  if (method === "GET" && ["/api/v1/institutions","/api/v1/agencies","/api/v1/jobs","/api/v1/blog"].includes(pathname) && rateLimited(`public-list|${clientIp(request)}`, 300, 60000)) {
    return jsonResponse({ detail: "Too many requests. Please try again later." }, 429);
  }
  if ((method === "POST" || method === "PUT" || method === "PATCH") && (request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    const text = await request.clone().text().catch(() => "");
    if (text.trim()) { try { const parsed = JSON.parse(text); if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return jsonResponse({ detail: "JSON object body required." }, 400); } catch { return jsonResponse({ detail: "Malformed JSON body." }, 400); } }
  }
  if (
    method !== "GET" &&
    method !== "HEAD" &&
    pathname.startsWith("/api/") &&
    pathname !== "/api/telegram/webhook" &&
    pathname !== "/api/v1/keyword-subscriptions/unsubscribe" &&
    pathname !== "/api/v1/internal/cron/tick" &&
    !pathname.startsWith("/api/v1/automation/")
  ) {
    const csrfCheck = validateMutationOrigin(request, ALLOWED_CORS_ORIGINS);
    if (!csrfCheck.ok) {
      await recordAdminAudit("ADMIN_CSRF_BLOCKED", `${method} ${pathname} ${csrfCheck.reason || ""}`, "anonymous", clientIp(request));
      return jsonResponse({ detail: csrfCheck.reason || "Cross-origin request blocked." }, csrfCheck.status || 403);
    }
  }

  // Uploaded/migrated images — compatibility endpoint. Database bytes are
  // retained during R2 transition; R2 redirect only when delivery mode is
  // explicitly enabled and the asset migration was verified.
  if (pathname.startsWith("/api/v1/media/") && (method === "GET" || method === "HEAD")) {
    const parts = pathname.replace("/api/v1/media/", "").split("/");
    let kind = "";
    let key = "";
    try {
      kind = decodeURIComponent(parts[0] || "");
      key = decodeURIComponent(parts.slice(1).join("/") || "");
    } catch {
      return jsonResponse({ error: "Invalid media path." }, 400);
    }
    if (!(MEDIA_KINDS as readonly string[]).includes(kind) || !key) {
      return jsonResponse({ error: "Unknown media." }, 404);
    }
    // s-maxage lets the edge cache the R2 redirect / SVG response itself,
    // so repeat image loads per PoP skip the function + Turso meta query.
    // Versioned URLs are content-addressed; unversioned keep a 1-day edge
    // TTL with SWR so a replaced logo still refreshes behind stale serves.
    const cacheControl = url.searchParams.has("v")
      ? "public, max-age=31536000, s-maxage=31536000, immutable"
      : "public, max-age=86400, s-maxage=86400, stale-while-revalidate=86400";
    const ifNoneMatch = request.headers.get("if-none-match");
    if (mediaDeliveryMode() === "r2" && url.searchParams.get("og") !== "1") {
      const meta = await getMediaMeta(kind, key);
      if (!meta) return jsonResponse({ error: "Media not found." }, 404);
      // SVG keeps database handling for raster-unwrap/OG behaviour.
      if (meta.mimeType !== "image/svg+xml" && meta.publicUrl && meta.migrationVerifiedAt) {
        const mediaTag = entityCacheTag("media", `${kind}-${key}`);
        return new Response(null, {
          status: 302,
          headers: {
            Location: meta.publicUrl,
            "Cache-Control": cacheControl,
            "X-Content-Type-Options": "nosniff",
            // Tag the cached redirect itself so a media replace/delete
            // purge reaches it; versioned URLs stay immutable by URL.
            ...(mediaTag ? { "Vercel-Cache-Tag": `${mediaTag},media` } : {}),
          },
        });
      }
    }
    if (ifNoneMatch) {
      const meta = await getMediaMeta(kind, key);
      if (!meta) return jsonResponse({ error: "Media not found." }, 404);
      if (meta.mimeType && meta.mimeType !== "image/svg+xml" && meta.updatedAt) {
        const fastEtag = `"${crypto.createHash("sha1").update(`${meta.mimeType}:${meta.updatedAt}`).digest("hex").slice(0, 16)}"`;
        if (ifNoneMatch === fastEtag) {
          return new Response(null, {
            status: 304,
            headers: {
              ETag: fastEtag,
              "Cache-Control": cacheControl,
              "X-Content-Type-Options": "nosniff",
              "Content-Security-Policy": "default-src 'none'; sandbox",
            },
          });
        }
      }
    }
    const media = await getMedia(kind, key);
    if (!media) return jsonResponse({ error: "Media not found." }, 404);
    const wantsOg = url.searchParams.get("og") === "1";
    let serveMime = media.mimeType;
    let serveBase64 = media.dataBase64;
    if (serveMime === "image/svg+xml") {
      const unwrapped = extractRasterFromSvgWrapper(
        Buffer.from(serveBase64, "base64").toString("utf8"),
      );
      if (unwrapped) {
        serveMime = unwrapped.mimeType;
        serveBase64 = unwrapped.dataBase64;
      } else if (wantsOg) {
        // Social crawlers (WhatsApp, Telegram, Facebook, X) do not render SVG
        // og:image previews — redirect pure vector SVGs to the PNG share card.
        return Response.redirect(`${SITE_ORIGIN}/og-share.png`, 302);
      }
    }
    const etag = `"${crypto.createHash("sha1").update(`${serveMime}:${media.updatedAt || media.dataBase64.slice(0, 64)}`).digest("hex").slice(0, 16)}"`;
    if (ifNoneMatch === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": cacheControl,
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
        },
      });
    }
    const bytes = Buffer.from(serveBase64, "base64");
    return new Response(method === "HEAD" ? null : bytes, {
      status: 200,
      headers: {
        "Content-Type": serveMime,
        "Content-Length": String(bytes.length),
        ETag: etag,
        // Versioned URLs (?v=) make long caching safe; unversioned
        // requests revalidate within a day.
        "Cache-Control": cacheControl,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }

  // Admin System: schema additions + one-time content migration run
  // lazily on first request (idempotent; see server/content-system.ts).
  // Auth/session checks must not wait on content migration/startup patches
  // (cold-start Turso round trips made unauthenticated admin pages sit on
  // "Checking staff session" when /auth/me 401'd into /auth/refresh).
  if (!pathname.startsWith("/api/v1/admin/auth/")) {
    await Promise.all([ensureContentMigrated(), ensureStartupDataPatches()]);
  }

  // Scoped Draft-Only Automation API (Owner Decision #8: Bearer API key auth only, NEVER cookie auth)
  if (pathname.startsWith("/api/v1/automation/")) {
    const authHdr = request.headers.get("authorization");
    const keyHdr = request.headers.get("x-api-key");
    const ip = clientIp(request);

    try {
      if (pathname === "/api/v1/automation/settings" && method === "GET") {
        await authenticateAutomationApiKey(client, {
          authorizationHeader: authHdr,
          xApiKeyHeader: keyHdr,
          requiredScope: "settings:read",
          clientIp: ip,
        });
        const [cfg, taxonomies] = await Promise.all([
          settingsFlagsStore.getPublicSiteConfig({ isStaff: false }),
          getPublicTaxonomiesReadOnly(client),
        ]);
        return jsonResponse({ ...cfg, taxonomies });
      }

      if (pathname === "/api/v1/automation/jobs" && method === "POST") {
        const keyAuth = await authenticateAutomationApiKey(client, {
          authorizationHeader: authHdr,
          xApiKeyHeader: keyHdr,
          requiredScope: "jobs:write",
          clientIp: ip,
        });
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        if (
          body.status !== undefined &&
          String(body.status).toUpperCase().trim() === "APPROVED"
        ) {
          return jsonResponse(
            {
              error: "Automation API keys are draft-only and cannot publish or approve jobs.",
              code: "DRAFT_ONLY_KEY",
            },
            403,
          );
        }
        const rawTitle = String(body.title || "").replace(/\s+/g, " ").trim();
        const agencyId = Number(body.agency_id || 0);
        const descriptionText = String(body.description || body.intro || "").trim();
        const requirementsText = String(body.requirements || "").trim();
        if (
          rawTitle.length < 4 ||
          hasDisallowedHtmlOrEmDash(rawTitle) ||
          hasDisallowedHtmlOrEmDash(descriptionText) ||
          hasDisallowedHtmlOrEmDash(requirementsText)
        ) {
          return jsonResponse(
            { error: "Valid title (4+ chars) and copy without em dashes or unsafe HTML required." },
            400,
          );
        }
        if (!Number.isInteger(agencyId) || agencyId <= 0) {
          return jsonResponse({ error: "Valid agency_id required." }, 400);
        }
        const agencyRows = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
        if (agencyRows.length === 0) {
          return jsonResponse({ error: "Target agency not found." }, 404);
        }
        const sourceUrl = String(body.source_url || "").trim();
        if (!isSafeExternalHttpUrl(sourceUrl) || !sourceUrl) {
          return jsonResponse({ error: "Valid HTTPS source_url required." }, 400);
        }
        const applyUrl = body.apply_url ? String(body.apply_url).trim() : sourceUrl;
        if (!isSafeExternalHttpUrl(applyUrl)) {
          return jsonResponse({ error: "Valid HTTPS apply_url required." }, 400);
        }
        const actorLabel = `api_key:${keyAuth.name}`;
        const [inserted] = await db
          .insert(alerts)
          .values({
            agencyId,
            title: rawTitle,
            eventType: String(body.event_type || "RECRUITMENT_OPEN").trim(),
            positions: String(body.positions || "Various Positions").trim(),
            deadline: String(body.deadline || "").trim() || null,
            closingDate: body.closing_date ? String(body.closing_date).trim() : null,
            originalPublishedDate: body.original_published_date
              ? String(body.original_published_date).trim()
              : null,
            locationState: String(body.location_state || "Federal").trim(),
            location: String(body.location || "Nigeria").trim(),
            description: String(body.description || body.intro || "").trim() || null,
            requirements: String(body.requirements || "").trim() || null,
            applyUrl,
            sourceUrl,
            status: "PENDING",
            workflowStatus: "draft",
            trustScore: 0,
            isVerified: false,
            createdBy: actorLabel,
            adminNotes: `Draft submitted via API key (${keyAuth.key_prefix})`,
          })
          .returning();
        await recordAdminAudit(
          "AUTOMATION_JOB_DRAFT_CREATED",
          `id=${inserted.id} key=${keyAuth.key_prefix}`,
          actorLabel,
          ip,
          { entityType: "alert", entityId: String(inserted.id) },
        );
        return jsonResponse(
          {
            ok: true,
            id: inserted.id,
            status: "PENDING",
            workflow_status: "draft",
            draft_only: true,
          },
          201,
        );
      }

      if (pathname === "/api/v1/automation/blog" && method === "POST") {
        const keyAuth = await authenticateAutomationApiKey(client, {
          authorizationHeader: authHdr,
          xApiKeyHeader: keyHdr,
          requiredScope: "blog:write",
          clientIp: ip,
        });
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        if (body.is_published === true || String(body.workflow_status || "").toLowerCase() === "published") {
          return jsonResponse(
            {
              error: "Automation API keys are draft-only and cannot publish blog posts.",
              code: "DRAFT_ONLY_KEY",
            },
            403,
          );
        }
        const title = String(body.title || "").replace(/\s+/g, " ").trim();
        const content = String(body.content || body.body || "").trim();
        if (title.length < 4 || title.includes("—") || content.includes("—") || content.length < 20) {
          return jsonResponse(
            { error: "Valid blog title and content (20+ chars, no em dashes) required." },
            400,
          );
        }
        const slugBase = String(body.slug || title)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 90);
        const uniqueSlug = `${slugBase}-${Date.now().toString(36).slice(-4)}`;
        const actorLabel = `api_key:${keyAuth.name}`;
        const [created] = await db
          .insert(blogPosts)
          .values({
            title,
            slug: uniqueSlug,
            excerpt: String(body.excerpt || "").trim().slice(0, 300),
            metaDescription: String(body.meta_description || "").trim().slice(0, 160),
            body: content,
            content,
            category: String(body.category || "Recruitment Updates").trim(),
            author: String(body.author || "RecruitmentAlert Editorial").trim(),
            isPublished: false,
            workflowStatus: "draft",
            createdBy: actorLabel,
          })
          .returning();
        await recordAdminAudit(
          "AUTOMATION_BLOG_DRAFT_CREATED",
          `id=${created.id} slug=${uniqueSlug} key=${keyAuth.key_prefix}`,
          actorLabel,
          ip,
          { entityType: "blog_post", entityId: String(created.id) },
        );
        return jsonResponse(
          {
            ok: true,
            id: created.id,
            slug: uniqueSlug,
            is_published: false,
            workflow_status: "draft",
            draft_only: true,
          },
          201,
        );
      }

      if (pathname === "/api/v1/automation/media" && method === "POST") {
        const keyAuth = await authenticateAutomationApiKey(client, {
          authorizationHeader: authHdr,
          xApiKeyHeader: keyHdr,
          requiredScope: "media:upload",
          clientIp: ip,
        });
        const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
        const kind = String(body.kind || "").trim();
        if (kind !== "job-cover" && kind !== "blog-cover") {
          return jsonResponse(
            {
              error: "Automation uploads support 'job-cover' or 'blog-cover' only.",
              code: "FORBIDDEN_MEDIA_KIND",
            },
            400,
          );
        }
        const ownerKey = String(body.owner_key || "")
          .trim()
          .replace(/[^A-Za-z0-9._-]/g, "-")
          .slice(0, 80);
        const dataUrl = String(body.data_url || "").trim();
        const validated = validateMediaUpload(dataUrl, kind);
        if (!validated.ok || ownerKey.length < 2) {
          return jsonResponse(
            { error: validated.ok ? "owner_key required" : validated.error },
            400,
          );
        }
        const stored = await mediaStorage.put({
          kind,
          ownerKey,
          mimeType: validated.mimeType,
          dataBase64: validated.dataBase64,
          altText: body.alt_text ? String(body.alt_text).trim().slice(0, 200) : null,
          verificationStatus: "unverified",
          uploadedBy: `api_key:${keyAuth.name}`,
        });
        const mediaUrl = `/api/v1/media/${kind}/${encodeURIComponent(stored.ownerKey)}?v=${encodeURIComponent(stored.updatedAt)}`;
        await recordAdminAudit(
          "AUTOMATION_MEDIA_UPLOADED",
          `kind=${kind} key=${stored.ownerKey} api_key=${keyAuth.key_prefix}`,
          `api_key:${keyAuth.name}`,
          ip,
          { entityType: "media_asset", entityId: String(stored.id) },
        );
        return jsonResponse({ ok: true, id: stored.id, url: mediaUrl, verification_status: "unverified" }, 201);
      }

      return jsonResponse({ error: "Automation endpoint not found" }, 404);
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      if (err instanceof MediaValidationError) {
        return jsonResponse({ error: err.message, code: err.code }, 400);
      }
      if (err instanceof MediaKeyConflictError) {
        return jsonResponse({ error: err.message, code: err.code }, 409);
      }
      return serverError(err);
    }
  }

  // Admin routes require a signed-in staff account + server-enforced RBAC permission.
  let currentStaffAuth: StaffAuthContext | null = null;
  if (
    pathname.startsWith("/api/v1/admin/") &&
    pathname !== "/api/v1/admin/auth/login" &&
    pathname !== "/api/v1/admin/auth/refresh" &&
    pathname !== "/api/v1/admin/auth/mfa/verify" &&
    pathname !== "/api/v1/admin/auth/logout" &&
    pathname !== "/api/v1/admin/auth/invite-preview" &&
    pathname !== "/api/v1/admin/auth/invite-accept"
  ) {
    const staffAuth = await requireStaffAuth(request);
    if (staffAuth instanceof Response) return staffAuth;
    const role = await getEffectiveRoleForStaff(staffAuth.id, staffAuth.isSuperuser);
    const permissions = getPermissionsForRole(role);
    currentStaffAuth = { ...staffAuth, isSuperuser: role === "super_admin", role, permissions };

    const requiredPermission = resolveAdminRoutePermission(pathname, method);
    if (requiredPermission && !hasAdminPermission(role, requiredPermission)) {
      await recordAdminAudit(
        "ADMIN_ACCESS_DENIED",
        `${method} ${pathname} role:${role} required:${requiredPermission}`,
        staffAuth.username,
        clientIp(request),
      );
      return jsonResponse(
        {
          detail: `Forbidden: role "${ADMIN_ROLE_LABELS[role]}" does not have permission "${requiredPermission}".`,
          role,
          required_permission: requiredPermission,
        },
        403,
      );
    }
  }


  // Admin dashboard bootstrap: one request replaces the dashboard's five
  // parallel calls (user stats, alert stats, full agencies list for a
  // count, all alerts for latest 5, content audit). Each section is
  // permission-filtered server-side; a section the role cannot read is
  // null/empty, never leaked. Partial failure returns the sections that
  // loaded plus an errors map instead of failing the whole dashboard.
  if (pathname === "/api/v1/admin/bootstrap" && method === "GET") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const can = (perm: string) => staffAuth.permissions.includes(perm as never);
    const sections = await Promise.allSettled([
      can("users:read") ? loadAdminUserStats() : Promise.resolve(null),
      can("alerts:read") ? loadAdminAlertStats() : Promise.resolve(null),
      can("agencies:read") ? loadAdminAgencyCount() : Promise.resolve(null),
      can("alerts:read") ? loadAdminRecentAlerts() : Promise.resolve([]),
      can("dashboard:read") ? loadAdminContentAudit() : Promise.resolve(null),
    ]);
    const names = ["user_stats", "alert_stats", "agency_count", "recent_alerts", "content_audit"] as const;
    const body: Record<string, unknown> = {
      user: {
        id: staffAuth.id,
        username: staffAuth.username,
        email: staffAuth.email,
        is_staff: true,
        is_superuser: staffAuth.isSuperuser,
        role: staffAuth.role,
        role_label: ADMIN_ROLE_LABELS[staffAuth.role],
        permissions: staffAuth.permissions,
      },
      errors: {},
    };
    sections.forEach((section, i) => {
      if (section.status === "fulfilled") {
        body[names[i]] = section.value;
      } else {
        body[names[i]] = names[i] === "recent_alerts" ? [] : null;
        (body.errors as Record<string, string>)[names[i]] = "Section failed to load.";
        console.error(`Admin bootstrap section ${names[i]} failed:`, redactPreviewToken(section.reason));
      }
    });
    return jsonResponse(body, 200, { "Cache-Control": "private, no-store" });
  }

  // First-party analytics collector (privacy safe, no raw IP or PII; schema reconciled once per cold start)
  if (pathname === "/api/v1/analytics/collect" && method === "POST") {
    const ua = request.headers.get("user-agent") || "";
    if (/bot|crawler|spider|headless|lighthouse|pingdom|uptimerobot/i.test(ua)) {
      return jsonResponse({ ok: true, ignored: "bot" });
    }
    if (rateLimited(`analytics:${clientIp(request)}`, 120, 60000)) {
      return jsonResponse({ error: "Too many events" }, 429);
    }
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      return jsonResponse(await recordFirstPartyAnalyticsEvent(client, body));
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/analytics" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const report = await getAdminAnalyticsReport(client, url.searchParams.get("range"));
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // CEO Scorecard & Manual Revenue Ledger (Phase 4 Gate 1 — revenue read/write admin-only)
  if (pathname === "/api/v1/admin/scorecard" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const scorecard = await getCeoScorecard(client);
      return jsonResponse(scorecard);
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/scorecard/revenue" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const entries = await listRevenueEntries(client, 30);
      return jsonResponse({ currency: "NGN", entries });
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/scorecard/revenue" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const entry = await createRevenueEntry(client, {
        periodDate: body.period_date,
        sourceLabel: body.source_label,
        amountNgn: body.amount_ngn,
        notes: body.notes,
        actor: staffAuth.username,
        actorId: staffAuth.id,
      });
      await recordAdminAudit(
        "CEO_REVENUE_ADDED",
        `${entry.period_date} ${entry.source_label} NGN ${entry.amount_ngn}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "ceo_revenue_entry", entityId: String(entry.id), after: entry },
      );
      return jsonResponse({ ok: true, entry }, 201);
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (/^\/api\/v1\/admin\/scorecard\/revenue\/\d+$/.test(pathname) && method === "DELETE") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = Number(pathname.split("/").pop());
    try {
      await ensurePhase4Schema();
      const removed = await deleteRevenueEntry(client, id);
      await recordAdminAudit(
        "CEO_REVENUE_DELETED",
        `id:${id} ${String(removed.source_label || "")} NGN ${String(removed.amount_ngn || 0)}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "ceo_revenue_entry", entityId: String(id), before: removed },
      );
      return jsonResponse({ ok: true, deleted_id: id });
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Admin-Only Redacted DB Backups, Snapshots & Restore Dry-Run (Phase 4 Gate 1)
  if (pathname === "/api/v1/admin/backups" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const snapshotsList = await listBackupSnapshots(client, 30);
      return jsonResponse({
        snapshots: snapshotsList,
        export_tables: BACKUP_EXPORT_TABLES,
        excluded_tables: EXCLUDED_BACKUP_TABLES,
        format: "json_redacted_v1",
      });
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/backups/export" && method === "GET") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    try {
      await ensurePhase4Schema();
      const payload = await buildRedactedBackupExport(client);
      const serialized = JSON.stringify(payload, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      await recordAdminAudit(
        "BACKUP_EXPORTED",
        `tables=${payload.table_count} rows=${payload.total_rows} sha256=${payload.sha256.slice(0, 16)}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "backup",
          entityId: stamp,
          after: {
            table_count: payload.table_count,
            total_rows: payload.total_rows,
            sha256: payload.sha256,
            excluded_tables: payload.excluded_tables,
          },
        },
      );
      return new Response(serialized, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="recruitmentalert-backup-${stamp}.json"`,
          "Cache-Control": "no-store, private",
          "X-Backup-Sha256": payload.sha256,
        },
      });
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/backups/snapshot" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    try {
      await ensurePhase4Schema();
      const snapshot = await recordBackupSnapshot(client, {
        triggerMode: "manual",
        actor: staffAuth.username,
      });
      await recordAdminAudit(
        "BACKUP_SNAPSHOT_RECORDED",
        `key=${snapshot.snapshot_key} rows=${snapshot.total_rows} sha256=${snapshot.sha256.slice(0, 16)}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "backup_snapshot", entityId: String(snapshot.id), after: snapshot },
      );
      return jsonResponse({ ok: true, snapshot }, 201);
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/backups/dry-run" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const snapshotId =
      body.snapshot_id !== undefined && body.snapshot_id !== null
        ? Number(body.snapshot_id)
        : null;
    const backupPayload =
      body.backup_payload && typeof body.backup_payload === "object"
        ? (body.backup_payload as Record<string, unknown>)
        : null;
    try {
      await ensurePhase4Schema();
      const result = await dryRunBackupRestore(client, {
        snapshotId: Number.isFinite(snapshotId) ? snapshotId : null,
        backupPayload,
      });
      await recordAdminAudit(
        "BACKUP_RESTORE_DRY_RUN",
        `ok=${result.ok} tables=${result.restored_tables} rows=${result.restored_rows} sha256=${result.sha256.slice(0, 16)}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "backup_dry_run",
          entityId: snapshotId ? String(snapshotId) : result.sha256.slice(0, 16),
          after: result,
        },
      );
      return jsonResponse(result, result.ok ? 200 : 422);
    } catch (err: any) {
      if (err instanceof ScorecardBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/backups/full/status" && method === "GET") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    return jsonResponse({ full_backup: fullBackupConfigStatus() });
  }
  if (pathname === "/api/v1/admin/backups/full/run" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    try {
      await ensurePhase4Schema();
      const result = await runFullBackupUpload(client);
      await recordAdminAudit(
        "FULL_BACKUP_UPLOADED",
        `key=${result.object_key} rows=${result.total_rows} sha256=${result.plaintext_sha256.slice(0, 16)}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "full_backup", entityId: result.object_key, after: result },
      );
      return jsonResponse(result, 201);
    } catch (err: any) {
      if (err instanceof FullBackupError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Dynamic SEO, Sitemap, Robots/llms, IndexNow & Cover Prompt Templates (Phase 4 Gate 2)
  if (pathname === "/api/v1/admin/seo" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const config = await getSeoConfig(client);
      return jsonResponse({ config });
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/seo" && method === "PATCH") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateSeoConfig(client, body, staffAuth.username);
      await recordAdminAudit(
        "SEO_CONFIG_UPDATED",
        `updated_by=${staffAuth.username} indexnow=${after.indexnow_enabled}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "seo_config",
          entityId: "1",
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, config: after });
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/seo/sitemap/regenerate" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    try {
      await ensurePhase4Schema();
      const resp = await handleSitemapRequest({ recordStats: true });
      const xmlText = await resp.text();
      const config = await getSeoConfig(client);
      await recordAdminAudit(
        "SEO_SITEMAP_REGENERATED",
        `urls=${config.last_sitemap_url_count}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "sitemap",
          entityId: "1",
          after: {
            url_count: config.last_sitemap_url_count,
            generated_at: config.last_sitemap_generated_at,
          },
        },
      );
      return jsonResponse({
        ok: true,
        url_count: config.last_sitemap_url_count,
        generated_at: config.last_sitemap_generated_at,
        preview_bytes: Buffer.byteLength(xmlText, "utf8"),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/seo/indexnow/submit" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const result = await submitIndexNowUrls(client, { urls: body.urls });
      await recordAdminAudit(
        "SEO_INDEXNOW_SUBMITTED",
        `count=${result.submitted_count} status=${result.status_label}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "indexnow", entityId: "1", after: result },
      );
      return jsonResponse(result);
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/covers/templates" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const templates = await listCoverTemplates(client);
      return jsonResponse({ templates });
    } catch (err: any) {
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/covers/templates" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const template = await createCoverTemplate(client, body, staffAuth.username);
      await recordAdminAudit(
        "COVER_TEMPLATE_CREATED",
        `key=${template.template_key}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "cover_prompt_template",
          entityId: String(template.id),
          after: template as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, template }, 201);
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (/^\/api\/v1\/admin\/covers\/templates\/\d+$/.test(pathname) && method === "PATCH") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = Number(pathname.split("/").pop());
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateCoverTemplate(client, id, body, staffAuth.username);
      await recordAdminAudit(
        "COVER_TEMPLATE_UPDATED",
        `key=${after.template_key}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "cover_prompt_template",
          entityId: String(id),
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, template: after });
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (/^\/api\/v1\/admin\/covers\/templates\/\d+$/.test(pathname) && method === "DELETE") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = Number(pathname.split("/").pop());
    try {
      await ensurePhase4Schema();
      const removed = await deleteCoverTemplate(client, id);
      await recordAdminAudit(
        "COVER_TEMPLATE_DELETED",
        `key=${removed.template_key}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "cover_prompt_template",
          entityId: String(id),
          before: removed as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, deleted_id: id });
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/covers/generate" && method === "POST") {
    try {
      await ensurePhase4Schema();
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const result = await generateCoverVariants(client, {
        templateKey: body.template_key,
        targetKind: body.target_kind,
        employerName: body.employer_name,
        headlineText: body.headline_text,
        year: body.year,
        mode: body.mode,
      });
      return jsonResponse(result);
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }
  if (pathname === "/api/v1/admin/covers/save" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const saved = await saveGeneratedCoverToMedia(client, mediaStorage, {
        targetKind: body.target_kind,
        ownerKey: body.owner_key,
        templateKey: body.template_key,
        altText: body.alt_text,
        dataUrl: body.data_url,
        actor: staffAuth.username,
      });
      await recordAdminAudit(
        "COVER_VARIANT_SAVED",
        `kind=${saved.asset.kind} key=${saved.asset.ownerKey} url=${saved.url}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "media_asset",
          entityId: String(saved.asset.id),
          after: {
            id: saved.asset.id,
            kind: saved.asset.kind,
            ownerKey: saved.asset.ownerKey,
            url: saved.url,
            verificationStatus: saved.asset.verificationStatus,
          },
        },
      );
      return jsonResponse({ ok: true, asset: saved.asset, url: saved.url }, 201);
    } catch (err: any) {
      if (err instanceof SeoCoverError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Institutions database (read-only paginated GETs; schema & seed initialized once at startup)
  const buildInstitutionWhere = (opts: {
    reviewStatus?: string | null;
    category?: string;
    state?: string;
    search?: string;
  }) => {
    const clauses: string[] = [];
    const args: any[] = [];
    if (opts.reviewStatus) {
      clauses.push("review_status = ?");
      args.push(opts.reviewStatus);
    }
    if (opts.category) {
      clauses.push("category = ?");
      args.push(opts.category);
    }
    if (opts.state) {
      // Match every raw spelling of the canonical state (e.g. filter
      // "Oyo" also matches rows stored as "Ibadan"; "FCT Abuja" matches
      // FCT / Abuja / Federal Capital Territory).
      const variants = institutionStateQueryVariants(opts.state);
      if (variants.length > 0) {
        clauses.push(
          `LOWER(TRIM(COALESCE(state, ''))) IN (${variants.map(() => "?").join(", ")})`,
        );
        args.push(...variants);
      }
    }
    if (opts.search) {
      const pattern = `%${escapeLike(opts.search.trim().toLowerCase())}%`;
      clauses.push("(LOWER(name) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(abbreviation, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(city, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(state, '')) LIKE ? ESCAPE '\\' OR LOWER(slug) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(agency_slug, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(official_website, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(lga, '')) LIKE ? ESCAPE '\\')");
      args.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }
    return {
      whereSql: clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "",
      args,
    };
  };

  if (pathname === "/api/v1/institutions" && method === "GET") {
    try {
      const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
      const category = (url.searchParams.get("category") || "").trim();
      const state = (url.searchParams.get("state") || "").trim();
      const tierFilter = (url.searchParams.get("tier") || url.searchParams.get("publishing_tier") || "").toUpperCase().trim();
      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(url.searchParams.get("page_size") || "50", 10) || 50));
      const offset = (page - 1) * pageSize;

      // Cache all approved institutions sorted in SQL order once for 10 min;
      // any category, state, tier, search, or page combination filters in ~2ms
      // without hitting Turso repeatedly. Admin CRUD invalidates "institutions:".
      const dataset = await getCachedOrLoad("institutions:approved-dataset", 600_000, async () => {
        const allRes = await client.execute(
          "SELECT * FROM institutions WHERE review_status = 'approved' ORDER BY category_order, name",
        );
        const counts: Record<string, number> = {};
        const tier_counts: Record<string, number> = { A: 0, B: 0, C: 0 };
        const stateSet = new Set<string>();
        const rows = (allRes.rows as any[]).map((r) => {
          const tier = publishingTier(r);
          counts[r.category] = (counts[r.category] || 0) + 1;
          tier_counts[tier]++;
          const canonicalState = normalizeInstitutionState(r.state);
          if (canonicalState) stateSet.add(canonicalState);
          const item = { ...r, publishing_tier: tier };
          const stateLower = String(r.state || "").trim().toLowerCase();
          const searchHaystack = `${r.name || ""}\n${r.abbreviation || ""}\n${r.city || ""}\n${r.state || ""}\n${r.slug || ""}\n${r.agency_slug || ""}\n${r.official_website || ""}\n${r.lga || ""}`.toLowerCase();
          return { item, stateLower, searchHaystack, tier, category: String(r.category || "") };
        });
        return {
          rows,
          total: rows.length,
          counts,
          tier_counts,
          states: normalizeInstitutionStates(stateSet),
        };
      });

      const stateVariants = state ? new Set(institutionStateQueryVariants(state)) : null;
      const searchLower = search ? search.toLowerCase() : "";
      const validTier = tierFilter && ["A", "B", "C"].includes(tierFilter) ? tierFilter : "";

      const filtered =
        !category && !stateVariants && !searchLower && !validTier
          ? dataset.rows
          : dataset.rows.filter((entry) => {
              if (category && entry.category !== category) return false;
              if (stateVariants && stateVariants.size > 0 && !stateVariants.has(entry.stateLower)) {
                return false;
              }
              if (validTier && entry.tier !== validTier) return false;
              if (searchLower && !entry.searchHaystack.includes(searchLower)) return false;
              return true;
            });

      const matchedCount = filtered.length;
      const pagedResults = filtered.slice(offset, offset + pageSize).map((e) => e.item);

      return jsonResponse(
        {
          results: pagedResults,
          count: matchedCount,
          total: dataset.total,
          page,
          page_size: pageSize,
          total_pages: Math.max(1, Math.ceil(matchedCount / pageSize)),
          counts: dataset.counts,
          tier_counts: dataset.tier_counts,
          states: dataset.states,
          categories: INSTITUTION_CATEGORIES,
        },
        200,
        {
          "Cache-Control": "public, max-age=60, s-maxage=900, stale-while-revalidate=3600",
          "CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
          "Vercel-CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
        },
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/import" && method === "POST") {
    try {
      await ensurePhase4Schema();
      const body = await request.json().catch(() => ({}));
      if (body.source !== "bundled" && !Array.isArray(body.items)) return jsonResponse({ error: "items[] or {source:'bundled'} required." }, 400);
      const items = Array.isArray(body.items) ? body.items : institutionSeed;
      if (items.length > 5000) return jsonResponse({ error: "Import limited to 5000 institutions per request." }, 400);
      const importStatements: { sql: string; args: any[] }[] = [];
      const seenInBatch = new Map<string, { stateKey: string; category: string }>();
      let imported = 0;
      let held = 0;
      let disambiguated = 0;
      const errors: any[] = [];
      const reviewStatus = body.approve === true ? "approved" : "pending";

      for (const raw of items) {
        const x: any = raw;
        const errs = validateInstitution(x);
        for (const field of ["official_website","recruitment_url","source_url","logo_url"]) if (x?.[field] && !isSafeExternalHttpUrl(x[field]) && !isSafeImageRef(x[field])) errs.push(`${field} must be a safe https URL`);
        if (errs.length) {
          held++;
          errors.push({ name: x?.name || "(missing)", errors: errs });
          continue;
        }
        const cat = INSTITUTION_CATEGORIES.find((c) => c.key === x.category)!;
        const incomingStateKey = normalizeStateKey(x.state);
        let slug = String(x.slug || "").trim() || institutionSlug(x.name, x.state);

        // Collision safety: NEVER overwrite an existing institution (either already in DB
        // or earlier in this same import batch) that belongs to a different state or category.
        const batchMatch = seenInBatch.get(slug);
        const existingRow: { stateKey: string; category: string } | null = batchMatch
          ? batchMatch
          : await (async () => {
              const res = await client.execute({
                sql: "SELECT id, name, state, category FROM institutions WHERE slug = ? LIMIT 1",
                args: [slug],
              });
              const r: any = res.rows[0];
              return r ? { stateKey: normalizeStateKey(r.state), category: String(r.category || "") } : null;
            })();
        if (existingRow) {
          const sameState = existingRow.stateKey === incomingStateKey;
          const sameCategory = existingRow.category === x.category;
          if (!sameState || !sameCategory) {
            const candidate = institutionSlug(x.name, x.state, sameCategory ? null : x.category);
            let finalSlug = candidate !== slug ? candidate : `${slug}-${x.category}`;
            let suffix = 2;
            while (true) {
              const batchCheck = seenInBatch.get(finalSlug);
              const collisionRow: { stateKey: string; category: string } | null = batchCheck
                ? batchCheck
                : await (async () => {
                    const checkRes = await client.execute({
                      sql: "SELECT id, state, category FROM institutions WHERE slug = ? LIMIT 1",
                      args: [finalSlug],
                    });
                    const r: any = checkRes.rows[0];
                    return r ? { stateKey: normalizeStateKey(r.state), category: String(r.category || "") } : null;
                  })();
              if (!collisionRow) break;
              if (
                collisionRow.stateKey === incomingStateKey &&
                collisionRow.category === x.category
              ) {
                break;
              }
              finalSlug = `${candidate}-${suffix++}`;
            }
            slug = finalSlug;
            disambiguated++;
          }
        }
        seenInBatch.set(slug, { stateKey: incomingStateKey, category: x.category });

        const quality =
          40 +
          (x.official_website ? 25 : 0) +
          (x.state ? 15 : 0) +
          (x.city ? 10 : 0) +
          (x.abbreviation ? 10 : 0);

        importStatements.push({
          sql: `INSERT INTO institutions(
                  name, abbreviation, slug, category, category_order, ownership, state, lga, city,
                  official_website, recruitment_url, recruitment_status, source_url, source_name,
                  last_checked_at, agency_slug, logo_url, review_status, quality_score, updated_at, institution_type
                ) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)
                ON CONFLICT(slug) DO UPDATE SET
                  name=excluded.name,
                  abbreviation=excluded.abbreviation,
                  category=excluded.category,
                  category_order=excluded.category_order,
                  ownership=excluded.ownership,
                  state=excluded.state,
                  lga=excluded.lga,
                  city=excluded.city,
                  official_website=excluded.official_website,
                  recruitment_url=excluded.recruitment_url,
                  source_url=excluded.source_url,
                  source_name=excluded.source_name,
                  last_checked_at=excluded.last_checked_at,
                  agency_slug=excluded.agency_slug,
                  quality_score=excluded.quality_score,
                  institution_type=excluded.institution_type,
                  updated_at=CURRENT_TIMESTAMP`,
          args: [
            x.name,
            x.abbreviation || null,
            slug,
            x.category,
            cat.order,
            x.ownership || null,
            x.state || null,
            x.lga || null,
            x.city || null,
            x.official_website || null,
            x.recruitment_url || null,
            "unknown",
            x.source_url,
            x.source_name || null,
            x.last_checked || "2026-12-16",
            x.agency_slug || null,
            x.logo_url || null,
            reviewStatus,
            quality,
            x.institution_type || x.type || null,
          ],
        });
        imported++;
      }
      if (importStatements.length) await client.batch(importStatements);
      await recordAdminAudit(
        "INSTITUTIONS_IMPORTED",
        `imported:${imported} held:${held} disambiguated:${disambiguated}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ imported, held, disambiguated, errors: errors.slice(0, 50) });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const search = (url.searchParams.get("search") || "").trim().slice(0, 100);
      const category = (url.searchParams.get("category") || "").trim();
      const state = (url.searchParams.get("state") || "").trim();
      const reviewStatus = (url.searchParams.get("review_status") || "").toLowerCase().trim();
      const tierFilter = (url.searchParams.get("tier") || url.searchParams.get("publishing_tier") || "").toUpperCase().trim();
      const publishedFilter = (url.searchParams.get("published") || "").toLowerCase().trim();
      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(url.searchParams.get("page_size") || "50", 10) || 50));
      const offset = (page - 1) * pageSize;

      const { whereSql, args } = buildInstitutionWhere({
        reviewStatus: ["approved", "pending", "rejected"].includes(reviewStatus) ? reviewStatus : null,
        category,
        state,
        search,
      });

      const facetRes = await client.execute(
        "SELECT name, category, ownership, state, official_website, agency_slug, source_url, review_status, COALESCE(is_published, 0) AS is_published FROM institutions",
      );
      const allFacets = facetRes.rows as any[];
      const counts: Record<string, number> = {};
      const tier_counts: Record<string, number> = { A: 0, B: 0, C: 0 };
      const status_counts: Record<string, number> = { approved: 0, pending: 0, rejected: 0 };
      let published_count = 0;
      const stateSet = new Set<string>();
      for (const r of allFacets) {
        counts[r.category] = (counts[r.category] || 0) + 1;
        tier_counts[publishingTier(r)]++;
        const st = String(r.review_status || "pending");
        status_counts[st] = (status_counts[st] || 0) + 1;
        if (Number(r.is_published ?? 0) === 1) published_count++;
        const canonicalState = normalizeInstitutionState(r.state);
        if (canonicalState) stateSet.add(canonicalState);
      }

      let pagedResults: any[] = [];
      let matchedCount = 0;

      if ((tierFilter && ["A", "B", "C"].includes(tierFilter)) || publishedFilter === "published" || publishedFilter === "unpublished") {
        const matchedRes = await client.execute({
          sql: `SELECT * FROM institutions ${whereSql} ORDER BY category_order, name`,
          args,
        });
        let filtered = (matchedRes.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);
        if (tierFilter && ["A", "B", "C"].includes(tierFilter)) {
          filtered = filtered.filter((r) => r.publishing_tier === tierFilter);
        }
        if (publishedFilter === "published") {
          filtered = filtered.filter((r) => r.is_published);
        } else if (publishedFilter === "unpublished") {
          filtered = filtered.filter((r) => !r.is_published);
        }
        matchedCount = filtered.length;
        pagedResults = filtered.slice(offset, offset + pageSize);
      } else {
        const [countRes, pageRes] = await Promise.all([
          client.execute({ sql: `SELECT COUNT(*) AS c FROM institutions ${whereSql}`, args }),
          client.execute({
            sql: `SELECT * FROM institutions ${whereSql} ORDER BY category_order, name LIMIT ? OFFSET ?`,
            args: [...args, pageSize, offset],
          }),
        ]);
        matchedCount = Number((countRes.rows[0] as any)?.c || 0);
        pagedResults = (pageRes.rows as Array<Record<string, unknown>>).map(mapInstitutionRow);
      }

      return jsonResponse({
        results: pagedResults,
        count: matchedCount,
        total: allFacets.length,
        published_count,
        page,
        page_size: pageSize,
        total_pages: Math.max(1, Math.ceil(matchedCount / pageSize)),
        counts,
        tier_counts,
        status_counts,
        states: normalizeInstitutionStates(stateSet),
        categories: INSTITUTION_CATEGORIES,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/duplicates" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const groups = await detectInstitutionDuplicates(client);
      return jsonResponse({ groups, total_groups: groups.length });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/merge" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const result = await mergeInstitutions(client, {
        keeperId: Number(body.keeper_id),
        duplicateIds: Array.isArray(body.duplicate_ids)
          ? body.duplicate_ids.map((v) => Number(v))
          : [],
        actor: staffAuth.username,
      });
      await recordAdminAudit(
        "INSTITUTIONS_MERGED",
        `keeper=${result.keeper.id} merged=[${result.merged_ids.join(",")}]`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "institution",
          entityId: String(result.keeper.id),
          before: {
            keeper: result.before_keeper,
            duplicates: result.before_duplicates,
          },
          after: result.keeper as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({
        ok: true,
        keeper: result.keeper,
        merged_ids: result.merged_ids,
      });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/quality-report" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const report = await getInstitutionDataQualityReport(client);
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/batch-publish-tier-a" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const ids = Array.isArray(body.ids) ? body.ids.map((n) => Number(n)) : undefined;
      const dryRun = body.dry_run === true;
      const result = await batchPublishEligibleTierA(client, { ids, dryRun });
      if (!dryRun && result.published_count > 0) {
        await recordAdminAudit(
          "INSTITUTIONS_BATCH_PUBLISHED_TIER_A",
          `published=${result.published_count} skipped_thin=${result.skipped_thin_count}`,
          staffAuth.username,
          clientIp(request),
          {
            entityType: "institution_batch",
            entityId: "tier_a",
            after: result,
          },
        );
      }
      return jsonResponse({ ok: true, dry_run: dryRun, ...result });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions/export" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const rawFmt = (url.searchParams.get("format") || "csv").toLowerCase().trim();
      const format: "csv" | "json" = rawFmt === "json" ? "json" : "csv";
      const exported = await exportInstitutions(
        client,
        {
          search: (url.searchParams.get("search") || "").trim().slice(0, 100),
          category: (url.searchParams.get("category") || "").trim(),
          state: (url.searchParams.get("state") || "").trim(),
          review_status: (url.searchParams.get("review_status") || "").trim(),
          tier: (url.searchParams.get("tier") || "").trim(),
        },
        format,
      );
      return new Response(exported.body, {
        status: 200,
        headers: {
          "Content-Type": exported.contentType,
          "Content-Disposition": `attachment; filename="${exported.filename}"`,
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Export-Count": String(exported.count),
        },
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/institutions" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const created = await createInstitution(client, body, staffAuth.username);
      await recordAdminAudit(
        "INSTITUTION_CREATED",
        `id=${created.id} slug=${created.slug} tier=${created.publishing_tier} published=${created.is_published}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "institution",
          entityId: String(created.id),
          after: created as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, institution: created }, 201);
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/institutions\/(\d+)$/) && method === "PATCH") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/institutions\/(\d+)$/)![1], 10);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateInstitution(client, id, body, staffAuth.username);
      await recordAdminAudit(
        "INSTITUTION_UPDATED",
        `institution:${id} slug=${after.slug} status=${after.review_status} published=${after.is_published}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "institution",
          entityId: String(id),
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, institution: after });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/institutions\/(\d+)$/) && method === "DELETE") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/institutions\/(\d+)$/)![1], 10);
    try {
      await ensurePhase4Schema();
      const removed = await deleteInstitution(client, id);
      await recordAdminAudit(
        "INSTITUTION_DELETED",
        `institution:${id} slug=${removed.slug} name=${removed.name}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "institution",
          entityId: String(id),
          before: removed as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, deleted_id: id });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Public read-only taxonomies endpoint & Admin Taxonomies CRUD (Phase 4 Gate 2A)
  if (pathname === "/api/v1/taxonomies" && method === "GET") {
    try {
      const rawType = String(url.searchParams.get("type") || "").trim().toLowerCase();
      const rawParent = String(url.searchParams.get("parent_slug") || "").trim().toLowerCase();
      const normalizedType = (TAXONOMY_TYPES as readonly string[]).includes(rawType) ? rawType : "all";
      const validParent = !rawParent || /^[a-z0-9][a-z0-9_-]{0,79}$/.test(rawParent);
      const loadTaxonomies = () =>
        getPublicTaxonomiesReadOnly(client, {
          type: rawType || null,
          parentSlug: rawParent || null,
        });
      const results = validParent
        ? await getCachedOrLoad(
            `taxonomies:${normalizedType}:${rawParent || "*"}`,
            900_000,
            loadTaxonomies,
            { shouldCache: (rows) => Array.isArray(rows) && rows.length > 0 },
          )
        : await loadTaxonomies();
      const cacheHeaders: Record<string, string> =
        !validParent || results.length === 0
          ? NO_STORE_CDN_HEADERS
          : {
              "Cache-Control": "public, max-age=300, s-maxage=900, stale-while-revalidate=3600",
              "CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
              "Vercel-CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
            };
      return jsonResponse(
        {
          results,
          count: results.length,
          types: TAXONOMY_TYPES,
          type_labels: TAXONOMY_TYPE_LABELS,
        },
        200,
        cacheHeaders,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/taxonomies" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const activeRaw = (url.searchParams.get("active") || "all").toLowerCase().trim();
      const active: "all" | "active" | "inactive" =
        activeRaw === "active" || activeRaw === "inactive" ? activeRaw : "all";
      const res = await listAdminTaxonomies(client, {
        type: url.searchParams.get("type"),
        parentSlug: url.searchParams.get("parent_slug"),
        search: url.searchParams.get("search"),
        active,
        page: url.searchParams.get("page") ? parseInt(url.searchParams.get("page") || "1", 10) : null,
        pageSize: url.searchParams.get("page_size") ? parseInt(url.searchParams.get("page_size") || "50", 10) : null,
      });
      return jsonResponse({
        ...res,
        types: TAXONOMY_TYPES,
        type_labels: TAXONOMY_TYPE_LABELS,
      });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/taxonomies/import-lgas" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const result = await importLgaTaxonomies(client, body.items, staffAuth.username);
      await recordAdminAudit(
        "TAXONOMY_LGA_IMPORT",
        `created=${result.created} skipped=${result.skipped_existing} errors=${result.errors.length} total_lgas=${result.total_lgas}`,
        staffAuth.username,
        clientIp(request),
        { entityType: "taxonomy", entityId: "lga-import", after: { ...result } },
      );
      return jsonResponse({ ok: true, ...result });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/taxonomies" && method === "POST") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const created = await createTaxonomy(client, body, staffAuth.username);
      await recordAdminAudit(
        "TAXONOMY_CREATED",
        `type=${created.taxonomy_type} slug=${created.slug}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "taxonomy",
          entityId: String(created.id),
          after: created as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, taxonomy: created }, 201);
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/taxonomies\/(\d+)$/) && method === "PATCH") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/taxonomies\/(\d+)$/)![1], 10);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateTaxonomy(client, id, body, staffAuth.username);
      await recordAdminAudit(
        "TAXONOMY_UPDATED",
        `type=${after.taxonomy_type} slug=${after.slug}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "taxonomy",
          entityId: String(id),
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, taxonomy: after });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/taxonomies\/(\d+)$/) && method === "DELETE") {
    const staffAuth = currentStaffAuth;
    if (!staffAuth) return jsonResponse({ detail: "Authentication required" }, 401);
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/taxonomies\/(\d+)$/)![1], 10);
    try {
      await ensurePhase4Schema();
      const removed = await deleteTaxonomy(client, id);
      await recordAdminAudit(
        "TAXONOMY_DELETED",
        `type=${removed.taxonomy_type} slug=${removed.slug}`,
        staffAuth.username,
        clientIp(request),
        {
          entityType: "taxonomy",
          entityId: String(id),
          before: removed as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, deleted_id: id });
    } catch (err: any) {
      if (err instanceof InstitutionTaxonomyError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // ─── 1. Public Agencies Endpoints ──────────────────────────────────────────
  if (pathname === "/api/v1/agencies" && method === "GET") {
    try {
      const today = lagosToday();
      const payload = await getCachedOrLoad(`agencies:list:${today}`, 900_000, async () => {
        const [allAgencies, allPortals, allAlerts] = await Promise.all([
          db
            .select({
              id: agencies.id,
              name: agencies.name,
              acronym: agencies.acronym,
              slug: agencies.slug,
              logoUrl: agencies.logoUrl,
              logoNeedsDarkChip: agencies.logoNeedsDarkChip,
              logoIsWide: agencies.logoIsWide,
              description: agencies.description,
              category: agencies.category,
              officialDomains: agencies.officialDomains,
            })
            .from(agencies)
            .where(eq(agencies.isActive, true)),
          db
            .select({
              agencyId: portals.agencyId,
              url: portals.url,
              isActive: portals.isActive,
              status: portals.status,
              healthStatus: portals.healthStatus,
            })
            .from(portals),
          db
            .select({
              agencyId: alerts.agencyId,
              eventType: alerts.eventType,
              closingDate: alerts.closingDate,
            })
            .from(alerts)
            .where(eq(alerts.status, "APPROVED")),
        ]);

        const portalsByAgency = new Map<number, typeof allPortals>();
        for (const p of allPortals) {
          if (p.agencyId == null) continue;
          const list = portalsByAgency.get(p.agencyId) || [];
          list.push(p);
          portalsByAgency.set(p.agencyId, list);
        }
        const openCounts = new Map<number, number>();
        for (const a of allAlerts) {
          if (a.agencyId == null || isClosedAlert(a.eventType, a.closingDate, today)) continue;
          openCounts.set(a.agencyId, (openCounts.get(a.agencyId) || 0) + 1);
        }

        const results = allAgencies.map((agency) => {
          const agencyPortals = portalsByAgency.get(agency.id) || [];
          const mainPortal =
            agencyPortals.find(
              (p) =>
                p.isActive &&
                (p.status?.toLowerCase() === "online" || p.healthStatus?.toLowerCase() === "online"),
            ) ||
            agencyPortals.find((p) => p.isActive) ||
            agencyPortals[0];

          return {
            id: agency.id,
            name: agency.name,
            acronym: agency.acronym,
            slug: agency.slug,
            logo_url: publicAgencyLogoUrl(agency.logoUrl),
            logo_needs_dark_chip: Boolean(agency.logoNeedsDarkChip),
            logo_is_wide: Boolean(agency.logoIsWide),
            description: agency.description || "Official Nigerian government institution.",
            category: agency.category,
            portal_url: mainPortal ? mainPortal.url : "",
            jobs_available: openCounts.get(agency.id) || 0,
            official_domains: parseOfficialDomains(agency.officialDomains),
          };
        });

        return { results, count: results.length };
      });

      return jsonResponse(payload);
    } catch (err: any) {
      console.error("Error in /api/v1/agencies:", err);
      return jsonResponse({ error: "Failed to fetch agencies" }, 500);
    }
  }

  if (pathname.startsWith("/api/v1/agencies/") && method === "GET") {
    let rawKey = "";
    try {
      rawKey = decodeURIComponent(pathname.replace("/api/v1/agencies/", "").split("/")[0]).trim();
    } catch {
      return jsonResponse({ detail: "Invalid agency key" }, 400);
    }
    try {
      const lower = rawKey.toLowerCase();
      const today = lagosToday();
      const payload = await getCachedOrLoad(
        `agencies:detail:${lower}:${today}`,
        600_000,
        async () => {
          const [agency] = await db
            .select()
            .from(agencies)
            .where(
              and(
                eq(agencies.isActive, true),
                or(sql`LOWER(${agencies.slug}) = ${lower}`, sql`LOWER(${agencies.acronym}) = ${lower}`),
              ),
            )
            .limit(1);
          if (!agency) return null;

          let hubTransientError = false;
          const [agencyPortals, agencyAlerts, hubRes] = await Promise.all([
            db
              .select({
                url: portals.url,
                isActive: portals.isActive,
                status: portals.status,
                healthStatus: portals.healthStatus,
              })
              .from(portals)
              .where(eq(portals.agencyId, agency.id)),
            db
              .select({
                eventType: alerts.eventType,
                closingDate: alerts.closingDate,
              })
              .from(alerts)
              .where(and(eq(alerts.agencyId, agency.id), eq(alerts.status, "APPROVED"))),
            client
              .execute({
                sql: "SELECT * FROM agency_status_hubs WHERE LOWER(agency_slug) = LOWER(?) LIMIT 1",
                args: [agency.slug],
              })
              .catch((err) => {
                if (/no such table/i.test(String(err?.message || err))) return null;
                hubTransientError = true;
                return null;
              }),
          ]);
          const activeJobs = agencyAlerts.filter((a) => !isClosedAlert(a.eventType, a.closingDate, today));
          const mainPortal =
            agencyPortals.find(
              (p) => p.isActive && (p.status?.toLowerCase() === "online" || p.healthStatus?.toLowerCase() === "online"),
            ) ||
            agencyPortals.find((p) => p.isActive) ||
            agencyPortals[0];

          let statusHubPayload: ReturnType<typeof mapDbStatusHubRowToPublic> | AgencyStatusUpdate | null = null;
          let statusHubDisabled = false;
          let relatedStatusLinks: Array<{ slug: string; label: string }> = [];
          try {
            const hubRow = hubRes?.rows?.[0] as Record<string, unknown> | undefined;
            if (hubRow) {
              if (Number(hubRow.is_active ?? 1) === 1) {
                const dbHub = mapDbStatusHubRowToPublic(hubRow);
                statusHubPayload = dbHub;
                const relSlugs = dbHub.relatedSlugs || [];
                if (relSlugs.length > 0) {
                  let hubMap: Record<string, { name?: string; acronym?: string }> = {};
                  try {
                    hubMap = await getCachedOrLoad("agencies:hub-map", 600_000, async () => {
                      let allActiveRows: Array<Record<string, unknown>> = [];
                      try {
                        const res = await client.execute(
                          `SELECT h.agency_slug, a.name AS agency_name, a.acronym AS agency_acronym
                           FROM agency_status_hubs h
                           LEFT JOIN agencies a ON LOWER(a.slug) = LOWER(h.agency_slug)
                           WHERE h.is_active = 1`,
                        );
                        allActiveRows = res.rows as Array<Record<string, unknown>>;
                      } catch (err: any) {
                        if (/no such table/i.test(String(err?.message || err))) {
                          allActiveRows = [];
                        } else {
                          throw err;
                        }
                      }
                      const map: Record<string, { name?: string; acronym?: string }> = {};
                      for (const r of allActiveRows) {
                        const s = String(r.agency_slug || "").toLowerCase();
                        if (s) {
                          map[s] = {
                            name: r.agency_name ? String(r.agency_name) : undefined,
                            acronym: r.agency_acronym ? String(r.agency_acronym) : undefined,
                          };
                        }
                      }
                      return map;
                    });
                  } catch {
                    hubTransientError = true;
                  }
                  relatedStatusLinks = relSlugs
                    .map((rel) => rel.toLowerCase())
                    .filter((rel) => rel !== agency.slug.toLowerCase() && Boolean(hubMap[rel]))
                    .map((rel) => {
                      const meta = hubMap[rel];
                      const fallbackName =
                        meta?.name && meta?.acronym
                          ? `${meta.name} (${meta.acronym})`
                          : meta?.name || rel.toUpperCase();
                      return {
                        slug: rel,
                        label: `${fallbackName} recruitment status`,
                      };
                    });
                }
              } else {
                statusHubDisabled = true;
              }
            } else {
              // Cutover stage 4: no DB hub row means no status hub.
              statusHubPayload = null;
            }
          } catch {
            hubTransientError = true;
            statusHubPayload = statusHubPayload ?? null;
          }

          return {
            _transientError: hubTransientError,
            data: {
              id: agency.id,
              name: agency.name,
              acronym: agency.acronym,
              slug: agency.slug,
              logo_url: publicAgencyLogoUrl(agency.logoUrl),
              logo_needs_dark_chip: Boolean(agency.logoNeedsDarkChip),
              logo_is_wide: Boolean(agency.logoIsWide),
              description: agency.description || "Official Nigerian government institution.",
              category: agency.category,
              portal_url: mainPortal ? mainPortal.url : "",
              jobs_available: activeJobs.length,
              official_domains: parseOfficialDomains(agency.officialDomains),
              recruitment_history: [],
              status_hub: statusHubPayload,
              status_hub_disabled: statusHubDisabled,
              related_status_links: relatedStatusLinks,
            },
          };
        },
        { shouldCache: (val) => val !== null && !val._transientError },
      );

      if (!payload) return jsonResponse({ detail: "Agency not found" }, 404, NO_STORE_CDN_HEADERS);
      return jsonResponse(
        payload.data,
        200,
        payload._transientError ? NO_STORE_CDN_HEADERS : undefined,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 2. Public Jobs (Alerts) Endpoints ──────────────────────────────────────
  if (pathname === "/api/v1/jobs" && method === "GET") {
    try {
      const statusFilter = url.searchParams.get("status");
      const categoryFilter = url.searchParams.get("category");
      const queryFilter = url.searchParams.get("search");
      const agencyFilter = url.searchParams.get("agency") || url.searchParams.get("agency_slug");
      const locationFilter = url.searchParams.get("location");
      const ordering = url.searchParams.get("ordering");
      const ALLOWED_STATUS = ["open", "closed", "verified", "likely", "closing_soon", "new_opening", "all"];
      if (statusFilter && !ALLOWED_STATUS.includes(statusFilter)) return jsonResponse({ detail: `Unknown status filter. Allowed: ${ALLOWED_STATUS.join(", ")}` }, 400);
      if (ordering && !["published_at", "-published_at", "title", "deadline"].includes(ordering)) return jsonResponse({ detail: "Unknown ordering. Allowed: published_at, -published_at, title, deadline" }, 400);
      const pageRaw = url.searchParams.get("page");
      const sizeRaw = url.searchParams.get("page_size") || url.searchParams.get("limit");
      if (pageRaw !== null && !/^[1-9]\d*$/.test(pageRaw)) return jsonResponse({ detail: "page must be a positive integer." }, 400);
      if (sizeRaw !== null && !/^[1-9]\d*$/.test(sizeRaw)) return jsonResponse({ detail: "page_size must be a positive integer." }, 400);
      const page = pageRaw ? parseInt(pageRaw, 10) : 1;
      const pageSize = Math.min(100, sizeRaw ? parseInt(sizeRaw, 10) : 100);

      const todayStr = lagosToday();
      const cachedJobsBase = await getCachedOrLoad(`jobs:approved-base:${todayStr}`, 300_000, async () => {
        const [rawRows, closingWindowSetting] = await Promise.all([
          db
            .select({
              id: alerts.id,
              title: alerts.title,
              positions: alerts.positions,
              deadline: alerts.deadline,
              status: alerts.status,
              eventType: alerts.eventType,
              sourceUrl: alerts.sourceUrl,
              trustScore: alerts.trustScore,
              isVerified: alerts.isVerified,
              verifiedAt: alerts.verifiedAt,
              createdAt: alerts.createdAt,
              locationState: alerts.locationState,
              location: alerts.location,
              closingDate: alerts.closingDate,
              agencyName: agencies.name,
              agencyAcronym: agencies.acronym,
              agencySlug: agencies.slug,
              agencyCategory: agencies.category,
              agencyLogoUrl: agencies.logoUrl,
              agencyLogoNeedsDarkChip: agencies.logoNeedsDarkChip,
              agencyLogoIsWide: agencies.logoIsWide,
              coverImageUrl: alerts.coverImageUrl,
              seoTitle: alerts.seoTitle,
              seoDescription: alerts.seoDescription,
              positionsSummary: alerts.positionsSummary,
              applicationTracksJson: alerts.applicationTracksJson,
              description: alerts.description,
              portalStatus: portals.status,
              portalLastChecked: portals.lastCheckedAt,
              portalUptime: portals.uptimePercentage,
              portalLocationState: portals.locationState,
            })
            .from(alerts)
            .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
            .leftJoin(portals, eq(alerts.portalId, portals.id))
            .where(eq(alerts.status, "APPROVED"))
            .orderBy(desc(alerts.createdAt)),
          settingsFlagsStore.getSetting("site.closing_soon_window_days").catch(() => null),
        ]);

        const closingSoonDays =
          typeof closingWindowSetting?.value === "number" &&
          closingWindowSetting.value >= 1 &&
          closingWindowSetting.value <= 30
            ? closingWindowSetting.value
            : 14;

        // Deduplicate approved listings sharing the exact same source URL or
        // agency + normalized title (keeps newest/highest-id row, preferring open over closed).
        const dedupedByKey = new Map<string, (typeof rawRows)[number]>();
        for (const r of rawRows) {
          const normUrl = String(r.sourceUrl || "").trim().toLowerCase().replace(/\/+$/, "");
          const normTitle = `${r.agencySlug || r.agencyAcronym || ""}|${String(r.title || "").trim().toLowerCase().replace(/\s+/g, " ")}`;
          const key = normUrl || normTitle || String(r.id);
          const existing = dedupedByKey.get(key);
          if (!existing) {
            dedupedByKey.set(key, r);
          } else {
            const existingClosed = isClosedAlert(existing.eventType, existing.closingDate);
            const curClosed = isClosedAlert(r.eventType, r.closingDate);
            if (existingClosed && !curClosed) {
              dedupedByKey.set(key, r);
            }
          }
        }

        // Compute registrationPaused once and drop the bulky raw description body from cached rows.
        const rows = Array.from(dedupedByKey.values()).map(({ description, ...rest }) => ({
          ...rest,
          registrationPaused: isRegistrationPaused(description),
        }));

        const withinDays = (iso: string | null, days: number) => {
          if (!iso) return false;
          const diff = (Date.parse(iso) - Date.parse(todayStr)) / 86400000;
          return diff >= 0 && diff <= days;
        };
        const counts = {
          total: rows.filter((r) => ["verified", "closed"].includes(publicJobStatus(r))).length,
          open: rows.filter((r) => publicJobStatus(r) === "verified").length,
          closed: rows.filter((r) => publicJobStatus(r) === "closed").length,
          verified: rows.filter((r) => publicJobStatus(r) === "verified").length,
          likely: rows.filter((r) => publicJobStatus(r) === "likely").length,
          closing_soon: rows.filter(
            (r) =>
              publicJobStatus(r) === "verified" &&
              withinDays(isoClosingDate(r.closingDate), closingSoonDays),
          ).length,
          new_opening: rows.filter(
            (r) =>
              publicJobStatus(r) === "verified" &&
              r.createdAt &&
              (Date.now() - Date.parse(r.createdAt)) / 86400000 <= 7,
          ).length,
        };
        const publicRows = rows.filter((r) => ["verified", "closed"].includes(publicJobStatus(r)));
        const facets = {
          categories: facetCounts(publicRows.map((r) => r.agencyCategory)),
          locations: facetCounts(
            publicRows.map((r) => normalizeLocationLabel(r.locationState || r.portalLocationState)),
          ),
          agencies: facetCounts(publicRows.map((r) => r.agencyAcronym)),
        };

        return { rows, closingSoonDays, counts, facets };
      });

      const { rows, closingSoonDays, counts, facets } = cachedJobsBase;
      let filtered = rows;

      if (agencyFilter) {
        const a = agencyFilter.toLowerCase();
        filtered = filtered.filter(
          (r) =>
            r.agencyAcronym?.toLowerCase() === a ||
            r.agencySlug?.toLowerCase() === a ||
            r.agencyName?.toLowerCase() === a
        );
      }
      if (categoryFilter && categoryFilter !== "all") {
        filtered = filtered.filter((r) => r.agencyCategory?.toLowerCase() === categoryFilter.toLowerCase());
      }
      if (queryFilter && queryFilter.trim()) {
        filtered = filtered.filter((r) =>
          searchMatches(queryFilter, [r.title, r.agencyName, r.agencyAcronym, r.agencyCategory, r.locationState, r.location, r.positions, r.positionsSummary])
        );
      }

      if (locationFilter) {
        filtered = filtered.filter((r) => locationMatches(locationFilter, r.locationState || r.portalLocationState, null, r.location));
      }
      if (!statusFilter || statusFilter === "all") {
        // Unconfirmed listings (likely/updating) are not open jobs and
        // must not appear in the default list or inflate its total.
        // Their direct page stays reachable with its warning.
        filtered = filtered.filter((r) => ["verified", "closed"].includes(publicJobStatus(r)));
      }
      if (statusFilter) {
        const inDays = (iso: string | null, days: number) => {
          if (!iso) return false;
          const diff = (Date.parse(iso) - Date.parse(todayStr)) / 86400000;
          return diff >= 0 && diff <= days;
        };
        filtered = filtered.filter((r) => {
          const st = publicJobStatus(r);
          if (statusFilter === "closed") return st === "closed";
          if (statusFilter === "open") return st === "verified"; // open = verified only; likely/updating are unconfirmed, not counted open
          if (statusFilter === "verified") return st === "verified";
          if (statusFilter === "likely") return st === "likely";
          if (statusFilter === "closing_soon") return st !== "closed" && inDays(isoClosingDate(r.closingDate), closingSoonDays);
          if (statusFilter === "new_opening") {
            if (st === "closed" || !r.createdAt) return false;
            return (Date.now() - Date.parse(r.createdAt)) / 86400000 <= 7;
          }
          return true;
        });
      }
      // Sort: open listings always precede closed listings unless filtering closed-only.
      // Default ordering (!ordering or "deadline") puts closing-soonest open jobs first
      // so closing-today openings are never buried below newer or closed listings.
      const compareUrgency = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
        const ac = isClosedAlert(a.eventType, a.closingDate) ? 1 : 0;
        const bc = isClosedAlert(b.eventType, b.closingDate) ? 1 : 0;
        if (ac !== bc) return ac - bc;
        const ad = isoClosingDate(a.closingDate);
        const bd = isoClosingDate(b.closingDate);
        if (ac === 0) {
          if (ad && bd) {
            const cmp = ad.localeCompare(bd);
            if (cmp !== 0) return cmp;
          } else if (ad) {
            return -1;
          } else if (bd) {
            return 1;
          }
          return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
        }
        // Both closed: most recently closed / published first
        if (ad && bd) {
          const cmp = bd.localeCompare(ad);
          if (cmp !== 0) return cmp;
        }
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
      };

      if (ordering === "published_at") {
        filtered = [...filtered].sort((a, b) => {
          const ac = isClosedAlert(a.eventType, a.closingDate) ? 1 : 0;
          const bc = isClosedAlert(b.eventType, b.closingDate) ? 1 : 0;
          if (ac !== bc) return ac - bc;
          return String(a.createdAt || "").localeCompare(String(b.createdAt || ""));
        });
      } else if (ordering === "-published_at") {
        filtered = [...filtered].sort((a, b) => {
          const ac = isClosedAlert(a.eventType, a.closingDate) ? 1 : 0;
          const bc = isClosedAlert(b.eventType, b.closingDate) ? 1 : 0;
          if (ac !== bc) return ac - bc;
          return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
        });
      } else if (ordering === "title") {
        filtered = [...filtered].sort((a, b) => {
          const ac = isClosedAlert(a.eventType, a.closingDate) ? 1 : 0;
          const bc = isClosedAlert(b.eventType, b.closingDate) ? 1 : 0;
          if (ac !== bc) return ac - bc;
          return a.title.localeCompare(b.title);
        });
      } else {
        filtered = [...filtered].sort(compareUrgency);
      }
      const total = filtered.length;
      const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

      const results = pageRows.map((row) => ({
        ref: formatRef(row.id),
        title: row.title,
        agency_name: row.agencyName || "Federal Ministry",
        agency_acronym: row.agencyAcronym || "MDA",
        agency_slug: row.agencySlug || "mda",
        deadline: row.deadline || null,
        status: publicJobStatus(row),
        positions: row.positions || null,
        published_at: row.createdAt || new Date().toISOString(),
        category: row.agencyCategory || "General",
        // Real location where it is known; the portal's state is the
        // fallback, and "Federal" only when nothing more precise exists.
        // (The old code hard-coded "Federal" for every job, including
        // state-college recruitments.)
        location_state: row.locationState || row.portalLocationState || "Federal",
        location: row.location || null,
        closing_date: isoClosingDate(row.closingDate),
        closing_date_text: closingDateText(row.closingDate),
        official_url: row.sourceUrl,
        cover_image: row.coverImageUrl || null,
        agency_logo_url: publicAgencyLogoUrl(row.agencyLogoUrl),
        agency_logo_needs_dark_chip: Boolean(row.agencyLogoNeedsDarkChip),
        agency_logo_is_wide: Boolean(row.agencyLogoIsWide),
        positions_summary: row.positionsSummary || null,
        seo_title: row.seoTitle || null,
        seo_description: row.seoDescription || null,
        application_tracks: parseApplicationTracks(row.applicationTracksJson),
        registration_paused: row.registrationPaused,
      }));

      return jsonResponse({ results, count: total, counts, facets });
    } catch (err: any) {
      console.error("Error in /api/v1/jobs:", err);
      return serverError(err);
    }
  }

  // ─── 3. Single Job Detail & Verification ──────────────────────────────────
  if (pathname.startsWith("/api/v1/jobs/") && method === "GET") {
    const parts = pathname.replace("/api/v1/jobs/", "").split("/");
    const ref = parts[0];
    const isVerification = parts[1] === "verification";
    const id = parseRef(ref);

    if (!id) return jsonResponse({ detail: "Invalid job reference" }, 400);

    try {
      const previewRequested = url.searchParams.get("preview") === "1";
      const previewTokenRaw = String(url.searchParams.get("preview_token") || "").trim();
      const previewHeaders: Record<string, string> = {
        "Cache-Control": "no-store, private",
        "X-Robots-Tag": "noindex, nofollow",
        Vary: "Cookie",
      };
      const queryJobRow = async () => {
        const [found] = await db
          .select({
            id: alerts.id,
            title: alerts.title,
            positions: alerts.positions,
            deadline: alerts.deadline,
            requirements: alerts.requirements,
            status: alerts.status,
            eventType: alerts.eventType,
            sourceUrl: alerts.sourceUrl,
            trustScore: alerts.trustScore,
            aiClassification: alerts.aiClassification,
            aiConfidence: alerts.aiConfidence,
            aiRedFlags: alerts.aiRedFlags,
            createdAt: alerts.createdAt,
            locationState: alerts.locationState,
            location: alerts.location,
            description: alerts.description,
            closingDate: alerts.closingDate,
            isVerified: alerts.isVerified,
            verifiedAt: alerts.verifiedAt,
            updatedAt: alerts.updatedAt,
            agencyName: agencies.name,
            agencyAcronym: agencies.acronym,
            agencySlug: agencies.slug,
            agencyCategory: agencies.category,
            agencyOfficialDomains: agencies.officialDomains,
            agencyLogoUrl: agencies.logoUrl,
            agencyLogoNeedsDarkChip: agencies.logoNeedsDarkChip,
            agencyLogoIsWide: agencies.logoIsWide,
            coverImageUrl: alerts.coverImageUrl,
            applyUrl: alerts.applyUrl,
            originalPublishedDate: alerts.originalPublishedDate,
            lastCheckedAt: alerts.lastCheckedAt,
            positionsSummary: alerts.positionsSummary,
            seoTitle: alerts.seoTitle,
            seoDescription: alerts.seoDescription,
            applicationTracksJson: alerts.applicationTracksJson,
            intro: alerts.intro,
            portalUrl: portals.url,
            portalStatus: portals.status,
            portalLastChecked: portals.lastCheckedAt,
            portalUptime: portals.uptimePercentage,
            portalLocationState: portals.locationState,
          })
          .from(alerts)
          .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
          .leftJoin(portals, eq(alerts.portalId, portals.id))
          .where(eq(alerts.id, id))
          .limit(1);
        return found ?? null;
      };
      const row =
        !previewRequested && !previewTokenRaw
          ? await getCachedOrLoad(`jobs:row:${id}`, 300_000, queryJobRow, {
              shouldCache: (v) => v !== null && v.status === "APPROVED",
            })
          : await queryJobRow();

      // Pending/held/rejected/superseded listings are never public,
      // unless a valid staff preview (?preview=1) or signed preview token (?preview_token=...) is presented.
      let isDraftPreview = false;
      let previewMode: "staff_session" | "signed_token" | null = null;
      if (!row) {
        return jsonResponse(
          { detail: "Job not found" },
          404,
          previewRequested || previewTokenRaw ? previewHeaders : undefined,
        );
      }
      if (row.status !== "APPROVED") {
        if (previewTokenRaw) {
          const tokenCheck = await verifyPreviewToken(client, previewTokenRaw, "alert", id);
          if (!tokenCheck.valid) {
            return jsonResponse({ detail: "Job not found" }, 404, previewHeaders);
          }
          isDraftPreview = true;
          previewMode = "signed_token";
        } else if (previewRequested) {
          const staffAuth = await getAuthUser(request, "admin");
          if (!staffAuth || !staffAuth.isStaff) {
            return jsonResponse({ detail: "Job not found" }, 404, previewHeaders);
          }
          const role = await getEffectiveRoleForStaff(staffAuth.id, staffAuth.isSuperuser);
          if (!hasAdminPermission(role, "alerts:read")) {
            return jsonResponse({ detail: "Job not found" }, 404, previewHeaders);
          }
          isDraftPreview = true;
          previewMode = "staff_session";
        } else {
          return jsonResponse({ detail: "Job not found" }, 404);
        }
      } else if (previewTokenRaw || previewRequested) {
        // Explicit preview parameters on an already-published job still emit no-store/noindex.
        previewMode = previewTokenRaw ? "signed_token" : "staff_session";
      }

      if (isVerification) {
        // Evidence only: every field below is a real stored value; unknown
        // values are null and the client omits those rows.
        return jsonResponse({
          ref: formatRef(row.id),
          title: row.title,
          agency_name: row.agencyName || "Federal Agency",
          agency_acronym: row.agencyAcronym || "MDA",
          source_url: row.sourceUrl,
          is_verified: isPubliclyVerified(row),
          verification_status: publicJobStatus(row),
          deadline: row.deadline || null,
          closing_date: isoClosingDate(row.closingDate),
        closing_date_text: closingDateText(row.closingDate),
          verified_at: row.verifiedAt || null,
          published_at: row.createdAt || null,
          original_published_date: row.originalPublishedDate || null,
          last_checked_at: row.lastCheckedAt || null,
        }, 200, previewMode ? previewHeaders : undefined);
      }

      // Standard Job Detail
      const officialDomainsList = parseOfficialDomains(row.agencyOfficialDomains);
      const agencyOfficialUrl =
        (officialDomainsList[0]
          ? `https://${officialDomainsList[0].replace(/^https?:\/\//i, "").replace(/\/+$/, "")}`
          : null) ||
        (row.portalUrl && /^https?:\/\//i.test(row.portalUrl) ? row.portalUrl : null);

      return jsonResponse({
        ref: formatRef(row.id),
        title: row.title,
        agency_name: row.agencyName || "Federal Agency",
        agency_acronym: row.agencyAcronym || "MDA",
        agency_slug: row.agencySlug || "mda",
        agency_official_url: agencyOfficialUrl,
        agency_logo_url: publicAgencyLogoUrl(row.agencyLogoUrl),
        agency_logo_needs_dark_chip: Boolean(row.agencyLogoNeedsDarkChip),
        agency_logo_is_wide: Boolean(row.agencyLogoIsWide),
        deadline: row.deadline || null,
        status: publicJobStatus(row),
        is_verified: isPubliclyVerified(row),
        verified_at: row.verifiedAt || null,
        updated_at: row.updatedAt || null,
        positions: row.positions || null,
        published_at: row.createdAt || new Date().toISOString(),
        category: row.agencyCategory || "General",
        location_state: row.locationState || row.portalLocationState || "Federal",
        location: row.location || null,
        closing_date: isoClosingDate(row.closingDate),
        closing_date_text: closingDateText(row.closingDate),
        description: row.description || "",
        intro: row.intro || null,
        cover_image: row.coverImageUrl || null,
        apply_url: row.applyUrl || null,
        original_published_date: row.originalPublishedDate || null,
        last_checked_at: row.lastCheckedAt || null,
        positions_summary: row.positionsSummary || null,
        seo_title: row.seoTitle || null,
        seo_description: row.seoDescription || null,
        application_tracks: parseApplicationTracks(row.applicationTracksJson),
        registration_paused: isRegistrationPaused(row.description),
        official_url: row.sourceUrl,
        requirements: row.requirements ? row.requirements.split("\n").map((s) => s.trim()).filter(Boolean) : [],
        ...(previewMode ? { _draft_preview: isDraftPreview, _preview_mode: previewMode } : {}),
      }, 200, previewMode ? previewHeaders : undefined);
    } catch (err: any) {
      return serverError(err);
    }
  }

  
  // ─── 4b. Admin content audit: published-listing quality issues ──────
  if (pathname === "/api/v1/admin/content-audit" && method === "GET") {
    const staffAuth = await requireStaffAuth(request);
    if (staffAuth instanceof Response) return staffAuth;
    try {
      return jsonResponse(await loadAdminContentAudit());
    } catch (err: any) { return serverError(err); }
  }

  // ─── 6. Blog Posts ─────────────────────────────────────────────────────────
  if (pathname === "/api/v1/blog" && method === "GET") {
    try {
      const payload = await getCachedOrLoad("blog:public-list", 900_000, async () => {
        const rows = await db
          .select({
            id: blogPosts.id,
            title: blogPosts.title,
            slug: blogPosts.slug,
            excerpt: blogPosts.excerpt,
            category: blogPosts.category,
            author: blogPosts.author,
            readTime: blogPosts.readTime,
            isPublished: blogPosts.isPublished,
            createdAt: blogPosts.createdAt,
            updatedAt: blogPosts.updatedAt,
            metaDescription: blogPosts.metaDescription,
            publishedDate: blogPosts.publishedDate,
            readingTime: blogPosts.readingTime,
            coverImageUrl: blogPosts.coverImageUrl,
            workflowStatus: blogPosts.workflowStatus,
            bodyLength: sql<number>`LENGTH(COALESCE(${blogPosts.content}, ${blogPosts.body}, ''))`,
          })
          .from(blogPosts)
          .where(eq(blogPosts.isPublished, true))
          .orderBy(desc(blogPosts.createdAt));

        const results = rows.map(({ bodyLength, ...post }) => {
          const estMinutes = Math.max(1, Math.round((Number(bodyLength || 0) || 4000) / 1100));
          const readTime = post.readTime || (post.readingTime ? `${post.readingTime} min read` : `${estMinutes} min read`);
          return {
            ...post,
            readTime,
            readingTime: post.readingTime ?? estMinutes,
          };
        });
        return { results, count: results.length };
      });
      return jsonResponse(payload);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.startsWith("/api/v1/blog/") && method === "GET") {
    const slug = pathname.replace("/api/v1/blog/", "").split("/")[0];
    const previewRequested = url.searchParams.get("preview") === "1";
    const previewTokenRaw = String(url.searchParams.get("preview_token") || "").trim();
    const previewHeaders = {
      "Cache-Control": "no-store, private",
      "X-Robots-Tag": "noindex, nofollow",
      Vary: "Cookie",
    };
    try {
      if (previewTokenRaw) {
        const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1);
        if (!post) return jsonResponse({ detail: "Blog post not found" }, 404, previewHeaders);
        const tokenCheck = await verifyPreviewToken(client, previewTokenRaw, "blog_post", post.id);
        if (!tokenCheck.valid) {
          return jsonResponse({ detail: "Blog post not found" }, 404, previewHeaders);
        }
        return jsonResponse(
          { ...post, _draft_preview: !post.isPublished, _preview_mode: "signed_token" },
          200,
          previewHeaders,
        );
      }
      if (previewRequested) {
        const staffAuth = await getAuthUser(request, "admin");
        if (!staffAuth || !staffAuth.isStaff) {
          return jsonResponse({ detail: "Blog post not found" }, 404, previewHeaders);
        }
        const role = await getEffectiveRoleForStaff(staffAuth.id, staffAuth.isSuperuser);
        if (!hasAdminPermission(role, "blog:read")) {
          return jsonResponse({ detail: "Blog post not found" }, 404, previewHeaders);
        }
        const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug)).limit(1);
        if (!post) return jsonResponse({ detail: "Blog post not found" }, 404, previewHeaders);
        return jsonResponse({ ...post, _draft_preview: !post.isPublished, _preview_mode: "staff_session" }, 200, previewHeaders);
      }
      const post = await getCachedOrLoad(
        `blog:post:${slug}`,
        900_000,
        async () => {
          const [found] = await db
            .select()
            .from(blogPosts)
            .where(and(eq(blogPosts.slug, slug), eq(blogPosts.isPublished, true)))
            .limit(1);
          return found ?? null;
        },
        { shouldCache: Boolean },
      );
      if (!post) return jsonResponse({ detail: "Blog post not found" }, 404);
      return jsonResponse(post);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── Admin Blog Posts Management ──────────────────────────────────────────
  if (pathname === "/api/v1/admin/blog" && method === "GET") {
    try {
      const [posts, dupReport] = await Promise.all([
        db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt)),
        inspectBlogDuplicates(client),
      ]);
      const formatted = posts.map((p) => ({
        id: p.id,
        title: p.title,
        slug: p.slug,
        excerpt: p.excerpt || "",
        meta_description: p.metaDescription || "",
        content: p.content || p.body || "",
        category: p.category || "Scam Prevention",
        author: p.author || "Shamsuddeen Yusuf",
        read_time: p.readTime || "5 min read",
        published_date: p.publishedDate || p.createdAt || new Date().toISOString(),
        cover_image: p.coverImageUrl || null,
        is_published: p.isPublished ?? true,
        workflow_status: p.workflowStatus || (p.isPublished ? "published" : "draft"),
        scheduled_publish_at: p.scheduledPublishAt || null,
        created_by: p.createdBy || null,
        reviewed_by: p.reviewedBy || null,
        reviewed_at: p.reviewedAt || null,
        created_at: p.createdAt || new Date().toISOString(),
        updated_at: p.updatedAt || p.createdAt || new Date().toISOString(),
      }));
      return jsonResponse({
        results: formatted,
        count: formatted.length,
        canonical_count: dupReport.canonicalCount,
        duplicate_count: dupReport.duplicateCount,
        duplicate_ids: dupReport.duplicateIds,
        duplicates: dupReport.duplicates,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/blog/duplicates" && method === "GET") {
    try {
      const report = await inspectBlogDuplicates(client);
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/blog/dedupe" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const dryRun = body.dry_run !== false;
      if (!dryRun && (!currentStaffAuth || !hasAdminPermission(currentStaffAuth.role, "redirects:write"))) {
        return jsonResponse(
          { error: "Applying blog deduplication with 301 URL preservation requires redirects:write permission." },
          403,
        );
      }
      const actor = currentStaffAuth?.username || "admin";
      const result = await dedupeBlogPosts({
        dryRun,
        actor,
        dbClient: client,
        redirectManager,
      });
      if (!dryRun && result.removedIds.length > 0) {
        await recordAdminAudit(
          "BLOG_DUPLICATES_DEDUPED",
          `removed_ids:${result.removedIds.join(",")} redirects:${result.ensuredRedirects.join(";")}`,
          actor,
          clientIp(request),
        );
      }
      return jsonResponse(result);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/blog" && method === "POST") {
    try {
      const body = await request.json();
      const title = String(body.title || "").trim();
      const slug = slugifyClean(String(body.slug || title).trim());
      if (!title) return jsonResponse({ error: "Blog title is required." }, 400);
      if (!slug || !VALID_SLUG_RE.test(slug)) return jsonResponse({ error: "Blog slug must use letters, numbers, and hyphens only." }, 400);
      const dupSlugRes = await client.execute({
        sql: "SELECT id FROM blog_posts WHERE slug = ? LIMIT 1",
        args: [slug],
      });
      if (dupSlugRes.rows.length > 0) {
        return jsonResponse({ error: `Another article already uses the slug "${slug}".` }, 409);
      }
      const excerpt = String(body.excerpt || "").trim() || title;
      const metaDescription = body.meta_description !== undefined
        ? String(body.meta_description || "").trim() || excerpt
        : excerpt;
      const content = String(body.content || "").trim();
      if (!content) return jsonResponse({ error: "Blog content is required." }, 400);
      const category = String(body.category || "Scam Prevention").trim();
      const author = String(body.author || "Shamsuddeen Yusuf").trim();
      const readTime = String(body.read_time || "5 min read").trim();
      const isPublished = body.is_published ?? true;

      const now = new Date().toISOString();
      const rawPub = String(body.published_date || "").trim();
      const publishedDate = rawPub && !Number.isNaN(Date.parse(rawPub)) ? rawPub : now;
      // Cover upload & manual/embedded media reference validation BEFORE DB write.
      let coverImageUrl: string | null = String(body.cover_image || "").trim() || null;
      if (coverImageUrl && !isSafeImageRef(coverImageUrl)) {
        return jsonResponse({ error: "Invalid cover_image URL." }, 400);
      }
      if (coverImageUrl && !body.cover_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(coverImageUrl, "blog-cover");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      const embeddedCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([content]);
      if (!embeddedCheck.ok) return jsonResponse({ error: embeddedCheck.error }, embeddedCheck.status);

      let parsedCover: ValidatedImageUpload | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "blog-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        parsedCover = parsed;
      }
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      const rawWorkflowStatus = String(body.workflow_status || "").trim();
      const publishingBlogOnCreate =
        Boolean(isPublished) || rawWorkflowStatus === "published" || rawWorkflowStatus === "approved";
      const workflowStatus: WorkflowStatus = publishingBlogOnCreate
        ? "published"
        : rawWorkflowStatus === "in_review"
          ? "in_review"
          : "draft";
      const [requireCoverBlog, requireIndependentBlog] = await Promise.all([
        isCoverRequiredForPublish(),
        getRequireIndependentReviewer(),
      ]);
      const blogCoverExceptionReq = body.cover_exception === true;
      const blogExceptionReason = String(body.exception_reason || "").trim();
      if (blogCoverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (blogCoverExceptionReq && blogExceptionReason.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      if (publishingBlogOnCreate) {
        if (currentStaffAuth?.role === "content_manager") {
          await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/blog publish_blocked role:content_manager`, actor, ip);
          return jsonResponse(
            {
              error: "Content Managers can save blog drafts and submit for review, but cannot publish blog posts directly.",
              code: "ROLE_PUBLISH_FORBIDDEN",
            },
            403,
          );
        }
        if (currentStaffAuth) {
          const reviewerGate = checkIndependentReviewerGate({
            entityType: "blog_post",
            createdById: actorId,
            actingUserId: actorId,
            actingRole: currentStaffAuth.role,
            requireIndependentReviewer: requireIndependentBlog,
          });
          if (!reviewerGate.allowed) {
            await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/blog self_publish_blocked role:${currentStaffAuth.role}`, actor, ip);
            return jsonResponse({ error: reviewerGate.reason, code: reviewerGate.code }, 403);
          }
        }
        const blogChecklist = evaluateBlogPublishChecklist({
          title,
          excerpt,
          metaDescription,
          content,
          category,
          coverImageUrl: parsedCover ? "pending-upload" : coverImageUrl,
          requireCoverForPublish: requireCoverBlog,
          actorRole: currentStaffAuth?.role,
          coverExceptionRequested: blogCoverExceptionReq,
          exceptionReason: blogExceptionReason,
        });
        if (!blogChecklist.canPublish) {
          return jsonResponse(
            { error: blogChecklist.blockers[0] || "Cannot publish blog post: editorial gates failed.", checklist: blogChecklist },
            400,
          );
        }
      }
      let uploadedCoverKey: string | null = null;
      if (parsedCover) {
        uploadedCoverKey = await mediaStorage.allocateUniqueOwnerKey("blog-cover", slug, parsedCover.sha256);
        coverImageUrl = await storeMedia("blog-cover", uploadedCoverKey, parsedCover.mimeType, parsedCover.dataBase64, {
          uploadedBy: actor,
        });
      }
      await mediaStorage.ensureSchema();
      let created: any = {};
      const tx = await client.transaction("write");
      try {
        const insertRes = await tx.execute({
          sql: `INSERT INTO blog_posts (
            title, slug, excerpt, category, author, read_time, is_published,
            created_at, updated_at, body, meta_description, published_date,
            reading_time, content, cover_image_url,
            workflow_status, created_by_id, created_by, reviewed_by_id, reviewed_by, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
          args: [
            title,
            slug,
            excerpt,
            category,
            author,
            readTime,
            isPublished ? 1 : 0,
            now,
            now,
            content,
            metaDescription,
            publishedDate,
            4,
            content,
            coverImageUrl,
            workflowStatus,
            actorId,
            actor,
            isPublished ? actorId : null,
            isPublished ? actor : null,
            isPublished ? now : null,
          ],
        });
        created = (insertRes.rows[0] as any) || {};
        if (created.id) {
          const usageStmts = buildEntityUsageSyncStatements({
            entityType: "blog_post",
            entityId: Number(created.id),
            dedicatedRole: "blog_cover",
            dedicatedUrl: coverImageUrl,
            contentRole: "blog_content",
            contentTexts: [content],
            now,
          });
          for (const stmt of usageStmts) {
            await tx.execute(stmt);
          }
        }
        await tx.commit();
      } catch (insertErr) {
        await tx.rollback().catch(() => {});
        if (uploadedCoverKey) {
          await mediaStorage.quarantineByExactKey("blog-cover", uploadedCoverKey, actor, "Rollback: blog create failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(insertErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        const msg = String((insertErr as { message?: string })?.message || "");
        if (/UNIQUE constraint failed/i.test(msg)) {
          return jsonResponse({ error: `A blog post with slug '${slug}' already exists.` }, 409);
        }
        throw insertErr;
      }

      if (uploadedCoverKey) {
        await recordAdminAudit("MEDIA_UPLOADED", `kind:blog-cover key:${uploadedCoverKey} entity:blog:${created.id}`, actor, ip);
      }
      if (publishingBlogOnCreate && blogCoverExceptionReq && created.id) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `blog:${created.id} reason:${blogExceptionReason}`, actor, ip);
      }
      if (created.id) {
        const createdSnap = snapshotBlogRecord(created);
        await recordContentVersion(client, {
          entityType: "blog_post",
          entityId: Number(created.id),
          action: "CREATED",
          actor,
          afterSnapshot: createdSnap,
        }).catch(() => {});
        await recordAdminAudit("BLOG_CREATED", `blog:${created.id} slug:${slug}`, actor, ip, {
          entityType: "blog_post",
          entityId: created.id,
          before: null,
          after: createdSnap,
        });
      } else {
        await recordAdminAudit("BLOG_CREATED", `blog:${created.id} slug:${slug}`, actor, ip);
      }

      if (created.isPublished) {
        await dispatchOutboundWebhookEvent(client, {
          eventType: "blog.published",
          idempotencyKey: `blog.published:${created.id}:${created.updatedAt || created.createdAt || "1"}`,
          payload: {
            id: created.id,
            title: created.title,
            slug,
            url: `${SITE_ORIGIN}/blog/${slug}`,
          },
          encryptionSecret: getMfaEncryptionKey(),
        }).catch(() => {});
      }

      return jsonResponse({
        id: created.id,
        title: created.title || title,
        slug: created.slug || slug,
        excerpt: created.excerpt || excerpt,
        meta_description: created.meta_description ?? metaDescription,
        content: created.content || content,
        category: created.category || category,
        author: created.author || author,
        read_time: created.read_time || readTime,
        published_date: created.published_date || publishedDate,
        cover_image: created.cover_image_url || coverImageUrl,
        is_published: Boolean(created.is_published),
        workflow_status: created.workflow_status || workflowStatus,
        scheduled_publish_at: created.scheduled_publish_at || null,
        created_by: created.created_by || actor,
        reviewed_by: created.reviewed_by || null,
        reviewed_at: created.reviewed_at || null,
        created_at: created.created_at || now,
        updated_at: created.updated_at || now,
      }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)$/) && (method === "PUT" || method === "PATCH")) {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)$/)![1], 10);
    try {
      const [existingPost] = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
      if (!existingPost) return jsonResponse({ error: "Post not found" }, 404);
      const body = await request.json().catch(() => ({}));
      const updateData: any = {};
      if (body.title !== undefined) {
        const cleanedTitle = String(body.title).trim();
        if (!cleanedTitle) return jsonResponse({ error: "Post title cannot be empty." }, 400);
        updateData.title = cleanedTitle;
      }
      if (body.slug !== undefined) {
        const cleaned = slugifyClean(String(body.slug).trim());
        if (!cleaned || !VALID_SLUG_RE.test(cleaned)) return jsonResponse({ error: "Blog slug must use letters, numbers, and hyphens only." }, 400);
        updateData.slug = cleaned;
      }
      if (body.excerpt !== undefined) updateData.excerpt = String(body.excerpt);
      if (body.meta_description !== undefined) updateData.metaDescription = String(body.meta_description || "").trim();
      if (body.content !== undefined) {
        updateData.content = String(body.content);
        updateData.body = String(body.content);
      }
      if (body.category !== undefined) updateData.category = String(body.category);
      if (body.author !== undefined) updateData.author = String(body.author);
      if (body.read_time !== undefined) updateData.readTime = String(body.read_time);
      if (body.published_date !== undefined) updateData.publishedDate = String(body.published_date);
      if (body.is_published !== undefined && body.is_published !== null) {
        updateData.isPublished = Boolean(body.is_published);
      }
      if (body.workflow_status !== undefined) {
        const ws = String(body.workflow_status || "").trim();
        if (["draft", "in_review", "approved", "scheduled", "published", "archived"].includes(ws)) {
          updateData.workflowStatus = ws;
        }
      }
      if (body.cover_image !== undefined) {
        const img = String(body.cover_image || "").trim() || null;
        if (img && !isSafeImageRef(img)) return jsonResponse({ error: "Invalid cover_image URL." }, 400);
        updateData.coverImageUrl = img;
      }
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      const publishingBlogNow =
        (updateData.isPublished === true && !existingPost.isPublished) ||
        (updateData.workflowStatus === "published" && existingPost.workflowStatus !== "published") ||
        (updateData.workflowStatus === "approved" && existingPost.workflowStatus !== "approved");
      const nextIsPublishedBlog =
        updateData.isPublished !== undefined
          ? Boolean(updateData.isPublished)
          : updateData.workflowStatus === "published" || updateData.workflowStatus === "approved"
            ? true
            : Boolean(existingPost.isPublished);
      const [requireCoverBlog, requireIndependentBlog] = await Promise.all([
        isCoverRequiredForPublish(),
        getRequireIndependentReviewer(),
      ]);
      const blogCoverExceptionReq = body.cover_exception === true;
      const blogExceptionReason = String(body.exception_reason || "").trim();
      if (blogCoverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (blogCoverExceptionReq && blogExceptionReason.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }

      if (currentStaffAuth?.role === "content_manager") {
        if (publishingBlogNow) {
          await recordAdminAudit(
            "ADMIN_ACCESS_DENIED",
            `PATCH /api/v1/admin/blog/${id} publish_blocked role:content_manager`,
            actor,
            ip,
          );
          return jsonResponse(
            {
              error: "Content Managers can edit unpublished drafts, but cannot publish blog posts.",
              code: "ROLE_PUBLISH_FORBIDDEN",
            },
            403,
          );
        }
        if (existingPost.isPublished) {
          await recordAdminAudit(
            "ADMIN_ACCESS_DENIED",
            `PATCH /api/v1/admin/blog/${id} live_post_edit_blocked role:content_manager`,
            actor,
            ip,
          );
          return jsonResponse(
            {
              error: "Content Managers cannot modify or unpublish live published blog posts directly.",
              code: "LIVE_POST_EDIT_FORBIDDEN",
            },
            403,
          );
        }
      }

      if (publishingBlogNow && currentStaffAuth) {
        const effectiveCreatedById = existingPost.createdById ?? (currentStaffAuth.role === "editor" || currentStaffAuth.role === "content_manager" ? actorId : null);
        const blogGate = checkIndependentReviewerGate({
          entityType: "blog_post",
          createdById: effectiveCreatedById,
          actingUserId: actorId,
          actingRole: currentStaffAuth.role,
          requireIndependentReviewer: requireIndependentBlog || existingPost.workflowStatus === "in_review",
        });
        if (!blogGate.allowed) {
          await recordAdminAudit(
            "ADMIN_ACCESS_DENIED",
            `PATCH /api/v1/admin/blog/${id} self_approve_blocked role:${currentStaffAuth.role}`,
            actor,
            ip,
          );
          return jsonResponse({ error: blogGate.reason, code: blogGate.code }, 403);
        }
        updateData.reviewedById = actorId;
        updateData.reviewedBy = actor;
        updateData.reviewedAt = new Date().toISOString();
        if (updateData.isPublished === undefined && updateData.workflowStatus === "published") {
          updateData.isPublished = true;
        }
        if (updateData.workflowStatus === undefined && updateData.isPublished === true) {
          updateData.workflowStatus = "published";
        }
      } else if (updateData.isPublished === false && updateData.workflowStatus === undefined) {
        updateData.workflowStatus = "draft";
      }

      if (nextIsPublishedBlog) {
        const nextBlogCover = body.cover_data_url
          ? "pending-upload"
          : updateData.coverImageUrl !== undefined
            ? updateData.coverImageUrl
            : existingPost.coverImageUrl;
        const blogChecklist = evaluateBlogPublishChecklist({
          title: updateData.title !== undefined ? updateData.title : existingPost.title,
          excerpt: updateData.excerpt !== undefined ? updateData.excerpt : existingPost.excerpt,
          metaDescription: updateData.metaDescription !== undefined ? updateData.metaDescription : existingPost.metaDescription,
          content: updateData.content !== undefined ? updateData.content : (existingPost.content || existingPost.body),
          category: updateData.category !== undefined ? updateData.category : existingPost.category,
          coverImageUrl: nextBlogCover,
          requireCoverForPublish: requireCoverBlog,
          actorRole: currentStaffAuth?.role,
          coverExceptionRequested: blogCoverExceptionReq,
          exceptionReason: blogExceptionReason,
        });
        if (!blogChecklist.canPublish) {
          return jsonResponse(
            { error: blogChecklist.blockers[0] || "Cannot publish blog post: editorial gates failed.", checklist: blogChecklist },
            400,
          );
        }
      }
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldCoverRef = parseMediaUrl(existingPost.coverImageUrl);
      const nextContent = updateData.content !== undefined ? String(updateData.content) : String(existingPost.content || existingPost.body || "");

      if (updateData.coverImageUrl !== undefined && !body.cover_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(updateData.coverImageUrl, "blog-cover");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      if (updateData.content !== undefined) {
        const embCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([nextContent]);
        if (!embCheck.ok) return jsonResponse({ error: embCheck.error }, embCheck.status);
      }

      const isSlugChanged = Boolean(updateData.slug && updateData.slug !== existingPost.slug);
      if (isSlugChanged) {
        const dupSlugRes = await client.execute({
          sql: "SELECT id FROM blog_posts WHERE slug = ? AND id != ? LIMIT 1",
          args: [updateData.slug, id],
        });
        if (dupSlugRes.rows.length > 0) {
          return jsonResponse({ error: `Another article already uses the slug "${updateData.slug}".` }, 409);
        }
      }

      const shouldCreateRedirect =
        isSlugChanged &&
        body.create_redirect !== false &&
        (Boolean(existingPost.isPublished) || body.create_redirect === true);
      if (shouldCreateRedirect && (!currentStaffAuth || !hasAdminPermission(currentStaffAuth.role, "redirects:write"))) {
        return jsonResponse(
          { error: "Renaming a published article slug with a 301 redirect requires redirects:write permission." },
          403,
        );
      }

      let createdRedirect: { id: number; sourcePath: string; targetPath: string; statusCode: number } | null = null;
      if (shouldCreateRedirect) {
        try {
          const r = await redirectManager.createRedirect({
            sourcePath: `/blog/${existingPost.slug}`,
            targetPath: `/blog/${updateData.slug}`,
            statusCode: 301,
            redirectType: "blog_slug",
            isActive: true,
            notes: `Auto-created when renaming blog post #${id}`,
            actor,
          });
          createdRedirect = {
            id: r.id,
            sourcePath: r.sourcePath,
            targetPath: r.targetPath,
            statusCode: r.statusCode,
          };
        } catch (redirErr) {
          if (redirErr instanceof RedirectValidationError) {
            return jsonResponse({ error: redirErr.message, code: redirErr.code }, redirErr.status);
          }
          if (redirErr instanceof RedirectConflictError) {
            return jsonResponse({ error: redirErr.message, code: redirErr.code }, redirErr.status);
          }
          throw redirErr;
        }
      }

      let uploadedCoverKey: string | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "blog-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        const slugForCover = String(updateData.slug || existingPost.slug || id);
        uploadedCoverKey = await mediaStorage.allocateUniqueOwnerKey("blog-cover", slugForCover, parsed.sha256);
        updateData.coverImageUrl = await storeMedia("blog-cover", uploadedCoverKey, parsed.mimeType, parsed.dataBase64, {
          uploadedBy: actor,
        });
      }
      const nowIsoStr = new Date().toISOString();
      updateData.updatedAt = nowIsoStr;

      const nextCoverUrl = updateData.coverImageUrl !== undefined ? updateData.coverImageUrl : existingPost.coverImageUrl;
      await mediaStorage.ensureSchema();
      const tx = await client.transaction("write");
      try {
        const blogColMap: Record<string, string> = {
          title: "title",
          slug: "slug",
          excerpt: "excerpt",
          metaDescription: "meta_description",
          content: "content",
          body: "body",
          category: "category",
          author: "author",
          readTime: "read_time",
          publishedDate: "published_date",
          isPublished: "is_published",
          coverImageUrl: "cover_image_url",
          workflowStatus: "workflow_status",
          reviewedById: "reviewed_by_id",
          reviewedBy: "reviewed_by",
          reviewedAt: "reviewed_at",
          updatedAt: "updated_at",
        };
        const setParts: string[] = [];
        const setArgs: any[] = [];
        for (const [prop, col] of Object.entries(blogColMap)) {
          if (updateData[prop] !== undefined) {
            setParts.push(`${col} = ?`);
            setArgs.push(prop === "isPublished" ? (updateData[prop] ? 1 : 0) : updateData[prop]);
          }
        }
        setArgs.push(id);
        await tx.execute({ sql: `UPDATE blog_posts SET ${setParts.join(", ")} WHERE id = ?`, args: setArgs });

        const usageStmts = buildEntityUsageSyncStatements({
          entityType: "blog_post",
          entityId: id,
          dedicatedRole: "blog_cover",
          dedicatedUrl: nextCoverUrl,
          contentRole: "blog_content",
          contentTexts: [nextContent],
          now: nowIsoStr,
        });
        for (const stmt of usageStmts) {
          await tx.execute(stmt);
        }
        await tx.commit();
      } catch (updateErr) {
        await tx.rollback().catch(() => {});
        if (createdRedirect) {
          await client.execute({ sql: "DELETE FROM redirects WHERE id = ?", args: [createdRedirect.id] }).catch(() => {});
          redirectManager.invalidateCache();
        }
        if (uploadedCoverKey) {
          await mediaStorage.quarantineByExactKey("blog-cover", uploadedCoverKey, actor, "Rollback: blog update failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(updateErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw updateErr;
      }

      if (createdRedirect) {
        await recordAdminAudit(
          "REDIRECT_CREATED",
          `redirect:${createdRedirect.id} ${createdRedirect.sourcePath} -> ${createdRedirect.targetPath} reason:blog_${id}_slug_rename`,
          actor,
          ip,
        );
      }
      if (nextIsPublishedBlog && blogCoverExceptionReq) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `blog:${id} reason:${blogExceptionReason}`, actor, ip);
      }

      if (updateData.coverImageUrl !== undefined) {
        const newCoverRef = parseMediaUrl(updateData.coverImageUrl);
        if (uploadedCoverKey) {
          await recordAdminAudit(
            oldCoverRef ? "MEDIA_REPLACED" : "MEDIA_UPLOADED",
            `kind:blog-cover key:${uploadedCoverKey} prev:${oldCoverRef?.ownerKey || "none"} entity:blog:${id}`,
            actor,
            ip,
          );
        }
        if (
          canDeleteMedia &&
          oldCoverRef &&
          (!newCoverRef || newCoverRef.kind !== oldCoverRef.kind || newCoverRef.ownerKey !== oldCoverRef.ownerKey)
        ) {
          const qRes = await mediaStorage.quarantineByExactKey(
            oldCoverRef.kind,
            oldCoverRef.ownerKey,
            actor,
            `Replaced on blog:${id}`,
          );
          if (qRes.ok) {
            await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldCoverRef.kind} key:${oldCoverRef.ownerKey} reason:replaced_on_blog_${id}`, actor, ip);
          }
        }
      }
      const [updated] = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
      if (!updated) return jsonResponse({ error: "Post not found" }, 404);
      const beforeBlogSnap = snapshotBlogRecord(existingPost as unknown as Record<string, unknown>);
      const afterBlogSnap = snapshotBlogRecord(updated as unknown as Record<string, unknown>);
      await recordContentVersion(client, {
        entityType: "blog_post",
        entityId: id,
        action: "UPDATED",
        actor,
        beforeSnapshot: beforeBlogSnap,
        afterSnapshot: afterBlogSnap,
      }).catch(() => {});
      await recordAdminAudit("BLOG_UPDATED", `blog:${id} fields:${Object.keys(updateData).join(",")}`, actor, ip, {
        entityType: "blog_post",
        entityId: id,
        before: beforeBlogSnap,
        after: afterBlogSnap,
      });
      if (updated.isPublished && !existingPost.isPublished) {
        await dispatchOutboundWebhookEvent(client, {
          eventType: "blog.published",
          idempotencyKey: `blog.published:${updated.id}:${updated.updatedAt || Date.now()}`,
          payload: {
            id: updated.id,
            title: updated.title,
            slug: updated.slug,
            url: `${SITE_ORIGIN}/blog/${updated.slug}`,
          },
          encryptionSecret: getMfaEncryptionKey(),
        }).catch(() => {});
      }
      return jsonResponse({
        id: updated.id,
        title: updated.title,
        slug: updated.slug,
        excerpt: updated.excerpt || "",
        meta_description: updated.metaDescription || "",
        content: updated.content || updated.body || "",
        category: updated.category || "Scam Prevention",
        author: updated.author || "Shamsuddeen Yusuf",
        read_time: updated.readTime || "5 min read",
        published_date: updated.publishedDate || updated.createdAt || new Date().toISOString(),
        cover_image: updated.coverImageUrl || null,
        is_published: Boolean(updated.isPublished),
        workflow_status: updated.workflowStatus || (updated.isPublished ? "published" : "draft"),
        scheduled_publish_at: updated.scheduledPublishAt || null,
        created_by: updated.createdBy || null,
        reviewed_by: updated.reviewedBy || null,
        reviewed_at: updated.reviewedAt || null,
        created_at: updated.createdAt || new Date().toISOString(),
        updated_at: updated.updatedAt || updated.createdAt || new Date().toISOString(),
        redirect_created: createdRedirect,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)\/schedule$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)\/schedule$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existingPost] = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
      if (!existingPost) return jsonResponse({ error: "Post not found" }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      if (currentStaffAuth?.role === "content_manager") {
        await recordAdminAudit(
          "ADMIN_ACCESS_DENIED",
          `POST /api/v1/admin/blog/${id}/schedule schedule_blocked role:content_manager`,
          actor,
          ip,
        );
        return jsonResponse(
          {
            error: "Content Managers cannot schedule or cancel scheduled blog publications.",
            code: "ROLE_PUBLISH_FORBIDDEN",
          },
          403,
        );
      }
      const nowIso = new Date().toISOString();

      if (body.cancel === true) {
        await client.execute({
          sql: `UPDATE blog_posts
                SET workflow_status = CASE WHEN is_published = 1 THEN 'published' ELSE 'draft' END,
                    scheduled_publish_at = NULL,
                    updated_at = ?
                WHERE id = ?`,
          args: [nowIso, id],
        });
        await recordAdminAudit("BLOG_SCHEDULE_CANCELLED", `blog:${id}`, actor, ip);
        return jsonResponse({
          detail: "Blog schedule cancelled.",
          workflow_status: existingPost.isPublished ? "published" : "draft",
          scheduled_publish_at: null,
        });
      }

      const rawSched = String(body.scheduled_publish_at || "").trim();
      const parsedSched = rawSched ? new Date(rawSched) : null;
      if (!parsedSched || Number.isNaN(parsedSched.getTime()) || parsedSched.getTime() <= Date.now()) {
        return jsonResponse(
          { error: "scheduled_publish_at must be a valid future ISO date/time." },
          400,
        );
      }

      const requireIndependentBlog = await getRequireIndependentReviewer();
      const effectiveCreatedById =
        existingPost.createdById ??
        (currentStaffAuth?.role === "editor" ? actorId : null);
      if (currentStaffAuth) {
        const blogGate = checkIndependentReviewerGate({
          entityType: "blog_post",
          createdById: effectiveCreatedById,
          actingUserId: actorId,
          actingRole: currentStaffAuth.role,
          requireIndependentReviewer: requireIndependentBlog,
        });
        if (!blogGate.allowed) {
          await recordAdminAudit(
            "ADMIN_ACCESS_DENIED",
            `POST /api/v1/admin/blog/${id}/schedule self_schedule_blocked role:${currentStaffAuth.role}`,
            actor,
            ip,
          );
          return jsonResponse({ error: blogGate.reason, code: blogGate.code }, 403);
        }
      }

      const requireCoverBlog = await isCoverRequiredForPublish();
      const coverExceptionReq = body.cover_exception === true;
      const exceptionReason = String(body.exception_reason || "").trim();
      if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (coverExceptionReq && exceptionReason.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      const checklist = evaluateBlogPublishChecklist({
        title: existingPost.title,
        excerpt: existingPost.excerpt,
        metaDescription: existingPost.metaDescription,
        content: existingPost.content || existingPost.body,
        category: existingPost.category,
        coverImageUrl: existingPost.coverImageUrl,
        requireCoverForPublish: requireCoverBlog,
        actorRole: currentStaffAuth?.role,
        coverExceptionRequested: coverExceptionReq,
        exceptionReason,
      });
      if (!checklist.canPublish) {
        return jsonResponse(
          { error: checklist.blockers[0] || "Cannot schedule blog post: editorial gates failed.", checklist },
          400,
        );
      }

      const scheduledIso = parsedSched.toISOString();
      await client.execute({
        sql: `UPDATE blog_posts
              SET workflow_status = 'scheduled',
                  scheduled_publish_at = ?,
                  reviewed_by_id = ?,
                  reviewed_by = ?,
                  reviewed_at = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [scheduledIso, actorId, actor, nowIso, nowIso, id],
      });
      await recordAdminAudit(
        "BLOG_SCHEDULED",
        `blog:${id} publish_at:${scheduledIso}`,
        actor,
        ip,
      );
      return jsonResponse({
        detail: `Blog post scheduled for ${scheduledIso}.`,
        workflow_status: "scheduled",
        scheduled_publish_at: scheduledIso,
        reviewed_by: actor,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)\/submit-review$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)\/submit-review$/)![1], 10);
    try {
      const [existingPost] = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
      if (!existingPost) return jsonResponse({ error: "Post not found" }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const nowStamp = new Date().toISOString();
      await client.execute({
        sql: `UPDATE blog_posts
              SET workflow_status = 'in_review',
                  created_by_id = COALESCE(created_by_id, ?),
                  created_by = COALESCE(created_by, ?),
                  updated_at = ?
              WHERE id = ?`,
        args: [actorId, actor, nowStamp, id],
      });
      await recordAdminAudit("BLOG_SUBMITTED_FOR_REVIEW", `blog:${id}`, actor, clientIp(request));
      return jsonResponse({ detail: "Blog post submitted for editorial review.", workflow_status: "in_review" });
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/blog\/(\d+)$/)![1], 10);
    try {
      const [existing] = await db
        .select({ id: blogPosts.id, slug: blogPosts.slug, coverImageUrl: blogPosts.coverImageUrl })
        .from(blogPosts)
        .where(eq(blogPosts.id, id))
        .limit(1);
      if (!existing) return jsonResponse({ detail: "Blog post not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldCoverRef = parseMediaUrl(existing.coverImageUrl);
      await mediaStorage.ensureSchema();
      await client.batch([
        { sql: "DELETE FROM media_usages WHERE entity_type = 'blog_post' AND entity_id = ?", args: [id] },
        { sql: "DELETE FROM blog_posts WHERE id = ?", args: [id] },
      ], "write");
      if (canDeleteMedia && oldCoverRef) {
        const qRes = await mediaStorage.quarantineByExactKey(
          oldCoverRef.kind,
          oldCoverRef.ownerKey,
          actor,
          `Blog post ${id} deleted`,
        );
        if (qRes.ok) {
          await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldCoverRef.kind} key:${oldCoverRef.ownerKey} reason:blog_${id}_deleted`, actor, ip);
        }
      }
      await recordAdminAudit("BLOG_DELETED", `blog:${id}`, actor, ip);
      return jsonResponse({ detail: "Blog post deleted.", id, slug: existing.slug });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 6b. Admin Media Library & Integrity Endpoints (Gate 2) ────────────────
  if (pathname === "/api/v1/admin/media" && method === "GET") {
    try {
      const kindParam = (url.searchParams.get("kind") || "all").trim();
      const statusParam = (url.searchParams.get("status") || "active").trim();
      const searchParam = (url.searchParams.get("search") || "").trim();
      const limit = Math.max(1, Math.min(200, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
      const offset = Math.max(0, parseInt(url.searchParams.get("offset") || "0", 10) || 0);
      if (kindParam !== "all" && !isMediaKind(kindParam)) {
        return jsonResponse({ error: `Invalid media kind: ${kindParam}` }, 400);
      }
      if (!["active", "quarantined", "orphans", "unreconciled", "all"].includes(statusParam)) {
        return jsonResponse({ error: `Invalid media status filter: ${statusParam}` }, 400);
      }
      const list = await mediaStorage.list({
        kind: kindParam as MediaKind | "all",
        status: statusParam as "active" | "quarantined" | "orphans" | "unreconciled" | "all",
        search: searchParam || undefined,
        limit,
        offset,
      });
      return jsonResponse(list);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/)![1], 10);
    try {
      const asset = await mediaStorage.getById(id, { includeQuarantined: true });
      if (!asset) return jsonResponse({ error: "Media asset not found." }, 404);
      const usageCount = await mediaStorage.countExactLiveUsages(asset.kind, asset.ownerKey);
      const usagesRes = await client
        .execute({
          sql: `SELECT entity_type, entity_id, usage_role, created_at
                FROM media_usages
                WHERE media_kind = ? AND media_key = ?
                ORDER BY id ASC
                LIMIT 100`,
          args: [asset.kind, asset.ownerKey],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      const { dataBase64: _omit, ...summary } = asset;
      void _omit;
      return jsonResponse({
        ...summary,
        usageCount,
        usages: (usagesRes.rows as Array<Record<string, unknown>>).map((u) => ({
          entityType: String(u.entity_type || ""),
          entityId: Number(u.entity_id || 0),
          usageRole: String(u.usage_role || ""),
          createdAt: String(u.created_at || ""),
        })),
        isQuarantined: Boolean(asset.deletedAt),
        isReconciled: Boolean(asset.reconciledAt) && isMediaKind(asset.kind),
        isOrphan: !asset.deletedAt && Boolean(asset.reconciledAt) && usageCount === 0,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/media/reconcile" && method === "POST") {
    try {
      const actor = currentStaffAuth?.username || "admin";
      const report = await mediaStorage.reconcileUsages();
      await recordAdminAudit(
        "MEDIA_USAGES_RECONCILED",
        `scanned:${report.scannedEntities} usages:${report.recordedUsages} orphans:${report.orphanAssets} broken:${report.brokenReferences}`,
        actor,
        clientIp(request),
      );
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/media/duplicates" && method === "GET") {
    try {
      const report = await inspectMediaDuplicates({ mediaStorage, dbClient: client });
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/media/dedupe" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const dryRun = body.dry_run !== false;
      const includeOrphans = Boolean(body.include_orphans);
      const actor = currentStaffAuth?.username || "admin";
      const result = await quarantineDuplicateMedia({
        dryRun,
        includeOrphans,
        actor,
        mediaStorage,
        dbClient: client,
      });
      if (!dryRun && result.quarantinedIds.length > 0) {
        await recordAdminAudit(
          "MEDIA_DUPLICATES_QUARANTINED",
          `quarantined_ids:${result.quarantinedIds.join(",")} skipped:${result.skippedIds.join(",")}`,
          actor,
          clientIp(request),
        );
      }
      return jsonResponse(result);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // R2 backfill: dry-run by default. Apply uploads/verifies objects using
  // server env credentials and records metadata; Turso bytes are retained
  // and delivery mode is never changed here.
  if (pathname === "/api/v1/admin/media/r2-backfill" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const dryRun = body.dry_run !== false;
      const limit = Math.max(1, Math.min(25, parseInt(String(body.limit || 5), 10) || 5));
      const kindParam = body.kind ? String(body.kind).trim() : null;
      if (kindParam && !isMediaKind(kindParam)) {
        return jsonResponse({ error: `Invalid media kind: ${kindParam}` }, 400);
      }
      const explicitKeys = Array.isArray(body.keys)
        ? body.keys.slice(0, 25).map((entry: any) => ({
            kind: String(entry?.kind || "").trim(),
            ownerKey: String(entry?.owner_key || entry?.ownerKey || "").trim(),
          })).filter((entry: any) => isMediaKind(entry.kind) && entry.ownerKey)
        : [];
      await mediaStorage.ensureSchema();
      let rows: Array<Record<string, unknown>>;
      if (explicitKeys.length > 0) {
        rows = [];
        for (const entry of explicitKeys) {
          const res = await client.execute({
            sql: `SELECT id, kind, owner_key, mime_type, byte_size, sha256, storage_provider,
                         object_key, public_url, migration_verified_at
                  FROM media_assets
                  WHERE kind = ? AND owner_key = ? AND deleted_at IS NULL LIMIT 1`,
            args: [entry.kind, entry.ownerKey],
          });
          if (res.rows[0]) rows.push(res.rows[0] as Record<string, unknown>);
        }
      } else {
        const clauses = ["deleted_at IS NULL", "(migration_verified_at IS NULL OR public_url IS NULL)"];
        const args: Array<string | number> = [];
        if (kindParam) {
          clauses.push("kind = ?");
          args.push(kindParam);
        }
        const res = await client.execute({
          sql: `SELECT id, kind, owner_key, mime_type, byte_size, sha256, storage_provider,
                       object_key, public_url, migration_verified_at
                FROM media_assets
                WHERE ${clauses.join(" AND ")}
                ORDER BY kind, owner_key LIMIT ?`,
          args: [...args, limit],
        });
        rows = res.rows as Array<Record<string, unknown>>;
      }
      const items = rows.map((row) => ({
        id: Number(row.id),
        kind: String(row.kind),
        ownerKey: String(row.owner_key),
        mimeType: String(row.mime_type),
        byteSize: Number(row.byte_size || 0),
        sha256: row.sha256 ? String(row.sha256) : null,
        storageProvider: String(row.storage_provider || "turso"),
        objectKey: row.object_key ? String(row.object_key) : null,
        publicUrl: row.public_url ? String(row.public_url) : null,
        migrationVerifiedAt: row.migration_verified_at ? String(row.migration_verified_at) : null,
      }));
      const totalsRes = await client.execute(
        `SELECT COUNT(*) AS total,
                SUM(CASE WHEN migration_verified_at IS NOT NULL AND public_url IS NOT NULL THEN 1 ELSE 0 END) AS verified,
                COALESCE(SUM(byte_size), 0) AS total_bytes
         FROM media_assets WHERE deleted_at IS NULL`,
      );
      const totals = totalsRes.rows[0] as Record<string, unknown> | undefined;
      const summary = {
        totalAssets: Number(totals?.total || 0),
        verifiedAssets: Number(totals?.verified || 0),
        pendingAssets: Number(totals?.total || 0) - Number(totals?.verified || 0),
        totalBytes: Number(totals?.total_bytes || 0),
        storageMode: mediaStorageMode(),
        deliveryMode: mediaDeliveryMode(),
        r2Configured: Boolean(r2ClientFromEnv()),
      };
      if (dryRun) {
        return jsonResponse({ dryRun: true, ...summary, selected: items.length, items });
      }
      if (mediaStorageMode() === "turso") {
        return jsonResponse({ error: "Refusing apply: MEDIA_STORAGE_MODE is turso. Set dual first." }, 409);
      }
      if (!r2ClientFromEnv()) {
        return jsonResponse({ error: "Refusing apply: R2 credentials are not configured in server env." }, 409);
      }
      const actor = currentStaffAuth?.username || "admin";
      const migrated: Array<{ kind: string; ownerKey: string; publicUrl: string | null }> = [];
      const skipped: Array<{ kind: string; ownerKey: string }> = [];
      const failures: Array<{ kind: string; ownerKey: string; error: string }> = [];
      for (const item of items) {
        if (item.migrationVerifiedAt && item.publicUrl) {
          skipped.push({ kind: item.kind, ownerKey: item.ownerKey });
          continue;
        }
        try {
          const asset = await mediaStorage.migrateExistingToR2(item.kind, item.ownerKey);
          migrated.push({ kind: item.kind, ownerKey: item.ownerKey, publicUrl: asset.publicUrl });
        } catch (err: any) {
          failures.push({
            kind: item.kind,
            ownerKey: item.ownerKey,
            error: err instanceof Error ? err.message : "unknown error",
          });
        }
      }
      await recordAdminAudit(
        "MEDIA_R2_BACKFILL",
        `migrated:${migrated.length} skipped:${skipped.length} failures:${failures.length} keys:${migrated.map((m) => `${m.kind}/${m.ownerKey}`).join(",")}`,
        actor,
        clientIp(request),
      );
      return jsonResponse(
        { dryRun: false, ...summary, selected: items.length, migrated, skipped, failures },
        failures.length > 0 ? 207 : 200,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/media" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const kindRaw = String(body.kind || "job-cover").trim();
      if (!isMediaKind(kindRaw)) {
        return jsonResponse({ error: `Invalid media kind: ${kindRaw}` }, 400);
      }
      const validated = parseUploadedImage(body.data_url, kindRaw);
      if (!validated.ok) return jsonResponse({ error: validated.error }, 400);
      if (body.verification_status !== undefined && String(body.verification_status).trim() !== "unverified") {
        return jsonResponse(
          { detail: "Forbidden: uploaded media always starts as 'unverified' and requires independent verification." },
          403,
        );
      }
      const baseKeyRaw = String(body.owner_key || "").trim().toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
      const stem = baseKeyRaw ? baseKeyRaw.slice(0, 120) : kindRaw;
      const ownerKey = await mediaStorage.allocateUniqueOwnerKey(kindRaw, stem, validated.sha256);
      if (!isValidMediaOwnerKey(ownerKey)) {
        return jsonResponse({ error: "Invalid owner_key." }, 400);
      }
      const sourceUrl = body.source_url ? String(body.source_url).trim() : null;
      if (sourceUrl && !isSafeExternalHttpUrl(sourceUrl)) {
        return jsonResponse({ error: "source_url must be a valid http(s) URL." }, 400);
      }
      const actor = currentStaffAuth?.username || "admin";
      const stored = await mediaStorage.put({
        kind: kindRaw,
        ownerKey,
        mimeType: validated.mimeType,
        dataBase64: validated.dataBase64,
        altText: body.alt_text ? String(body.alt_text).trim().slice(0, 300) : null,
        sourceUrl,
        verificationStatus: "unverified",
        uploadedBy: actor,
      });
      await recordAdminAudit(
        "MEDIA_UPLOADED",
        `id:${stored.id} kind:${stored.kind} key:${stored.ownerKey} sha256:${stored.sha256 || ""}`,
        actor,
        clientIp(request),
      );
      const { dataBase64: _omit, ...summary } = stored;
      void _omit;
      return jsonResponse({ asset: summary }, 201);
    } catch (err: any) {
      if (err instanceof MediaKeyConflictError) return jsonResponse({ error: err.message, code: err.code }, 409);
      if (err instanceof MediaValidationError) return jsonResponse({ error: err.message, code: err.code }, 400);
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/)![1], 10);
    try {
      const existing = await mediaStorage.getById(id, { includeQuarantined: true });
      if (!existing) return jsonResponse({ error: "Media asset not found." }, 404);
      const body = await request.json().catch(() => ({}));
      const patch: { altText?: string | null; sourceUrl?: string | null; verificationStatus?: MediaVerificationStatus } = {};
      if (body.alt_text !== undefined) {
        patch.altText = body.alt_text === null ? null : String(body.alt_text).trim().slice(0, 300);
      }
      if (body.source_url !== undefined) {
        const su = body.source_url === null ? "" : String(body.source_url).trim();
        if (su && !isSafeExternalHttpUrl(su)) {
          return jsonResponse({ error: "source_url must be a valid http(s) URL." }, 400);
        }
        patch.sourceUrl = su || null;
      }
      if (body.verification_status !== undefined) {
        const vs = String(body.verification_status).trim();
        if (!["unverified", "verified", "rejected"].includes(vs)) {
          return jsonResponse({ error: `Invalid verification_status: ${vs}` }, 400);
        }
        if (vs !== "unverified") {
          if (!currentStaffAuth || !hasAdminPermission(currentStaffAuth.role, "domains:approve")) {
            return jsonResponse(
              { detail: "Forbidden: verifying or rejecting media requires independent reviewer permission (domains:approve)." },
              403,
            );
          }
          if (
            existing.uploadedBy &&
            existing.uploadedBy.toLowerCase() === (currentStaffAuth.username || "").toLowerCase()
          ) {
            return jsonResponse(
              { detail: "Forbidden: uploader cannot self-verify or self-reject their own media asset." },
              403,
            );
          }
        }
        patch.verificationStatus = vs as MediaVerificationStatus;
      }
      const updated = await mediaStorage.updateMetadata(id, patch);
      if (!updated) return jsonResponse({ error: "Media asset not found." }, 404);
      await recordAdminAudit(
        "MEDIA_UPDATED",
        `id:${id} fields:${Object.keys(patch).join(",")}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ asset: updated });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/media\/(\d+)\/replace$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/media\/(\d+)\/replace$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const sourceUrl = body.source_url !== undefined ? String(body.source_url || "").trim() || null : undefined;
      if (sourceUrl && !isSafeExternalHttpUrl(sourceUrl)) {
        return jsonResponse({ error: "source_url must be a valid http(s) URL." }, 400);
      }
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      if (body.quarantine_old === true && !canDeleteMedia) {
        return jsonResponse(
          { detail: "Forbidden: quarantining the replaced asset requires media:delete permission." },
          403,
        );
      }
      const quarantineOld = body.quarantine_old === false ? false : canDeleteMedia;
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const res = await mediaStorage.replaceAssetById(id, body.data_url, actor, {
        altText: body.alt_text !== undefined ? String(body.alt_text || "").trim().slice(0, 300) || null : undefined,
        sourceUrl,
        reason: body.reason ? String(body.reason).trim().slice(0, 300) : undefined,
        quarantineOld,
      });
      if (!res.ok) return jsonResponse({ error: res.error }, res.status);
      await recordAdminAudit(
        "MEDIA_REPLACED",
        `old_id:${res.oldAsset.id} old_key:${res.oldAsset.ownerKey} new_id:${res.newAsset.id} new_key:${res.newAsset.ownerKey} updated_refs:${res.updatedReferences} old_quarantined:${res.oldQuarantined}`,
        actor,
        ip,
      );
      if (res.oldQuarantined) {
        await recordAdminAudit(
          "MEDIA_QUARANTINED",
          `id:${res.oldAsset.id} kind:${res.oldAsset.kind} key:${res.oldAsset.ownerKey} reason:replaced_by_${res.newAsset.ownerKey}`,
          actor,
          ip,
        );
      }
      return jsonResponse({
        ok: true,
        oldAsset: res.oldAsset,
        newAsset: res.newAsset,
        updatedReferences: res.updatedReferences,
        oldQuarantined: res.oldQuarantined,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/media\/(\d+)$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const reason = String(body.reason || url.searchParams.get("reason") || "Quarantined via admin media API").trim().slice(0, 300);
      const actor = currentStaffAuth?.username || "admin";
      const res = await mediaStorage.quarantineById(id, actor, reason);
      if (!res.ok) {
        return jsonResponse({ error: res.error, code: res.code, usage_count: res.usageCount }, res.status);
      }
      await recordAdminAudit(
        "MEDIA_QUARANTINED",
        `id:${res.asset.id} kind:${res.asset.kind} key:${res.asset.ownerKey} reason:${reason}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({ detail: "Media asset quarantined (soft-deleted).", asset: res.asset });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/media\/(\d+)\/restore$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/media\/(\d+)\/restore$/)![1], 10);
    try {
      const actor = currentStaffAuth?.username || "admin";
      const res = await mediaStorage.restoreById(id, actor);
      if (!res.ok) {
        return jsonResponse({ error: res.error, code: res.code }, res.status);
      }
      await recordAdminAudit(
        "MEDIA_RESTORED",
        `id:${res.asset.id} kind:${res.asset.kind} key:${res.asset.ownerKey}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({ detail: "Media asset restored.", asset: res.asset });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 7. Keyword Subscriptions & One-Click Unsubscribe ─────────────────────
  if (pathname === "/api/v1/keyword-subscriptions/unsubscribe" && (method === "GET" || method === "POST")) {
    try {
      const bodyPayload =
        method === "POST" && (request.headers.get("content-type") || "").includes("application/json")
          ? await request.json().catch(() => ({}))
          : {};
      const email = String(url.searchParams.get("email") || (bodyPayload as Record<string, unknown>)?.email || "").trim().toLowerCase();
      const token = String(url.searchParams.get("token") || (bodyPayload as Record<string, unknown>)?.token || "").trim();
      if (!isValidEmail(email) || !token) {
        return jsonResponse({ detail: "Invalid unsubscribe link." }, 400);
      }
      if (!verifyUnsubscribeToken(email, token)) {
        return jsonResponse({ detail: "Invalid or expired unsubscribe link." }, 403);
      }
      if (method === "GET") {
        return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe | RecruitmentAlert</title></head><body style="font-family:system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 20px;color:#111;line-height:1.6"><h1>Unsubscribe?</h1><p>Turn off keyword alert emails for <strong>${escapeHtml(email)}</strong>?</p><form method="post"><button type="submit" style="background:#0a5c38;color:#fff;border:0;padding:12px 20px;border-radius:999px">Unsubscribe</button></form></body></html>`, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
      }
      await client.execute({
        sql: "UPDATE keyword_subscriptions SET is_active = 0 WHERE LOWER(email) = ?",
        args: [email],
      });
      await client
        .execute({
          sql: `UPDATE notification_deliveries
                SET status = 'skipped_opt_out',
                    detail = 'Keyword subscription unsubscribed via one-click link.',
                    updated_at = ?
                WHERE LOWER(email) = ?
                  AND channel = 'email'
                  AND status IN ('queued', 'paused', 'failed')`,
          args: [new Date().toISOString(), email],
        })
        .catch(() => {});
      if (method === "POST") {
        return jsonResponse({ detail: "Unsubscribed from RecruitmentAlert keyword alerts." });
      }
      return new Response(
        `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribed | RecruitmentAlert</title></head><body style="font-family:system-ui,sans-serif;max-width:520px;margin:48px auto;padding:0 20px;color:#111;line-height:1.6"><h1 style="color:#0a5c38">You have been unsubscribed</h1><p>Email alerts for <strong>${escapeHtml(email)}</strong> have been turned off. You will no longer receive keyword alert emails from RecruitmentAlert.</p><p><a href="${SITE_ORIGIN}" style="color:#0a5c38">Return to RecruitmentAlert</a></p></body></html>`,
        { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/keyword-subscriptions" && method === "POST") {
    try {
      if (rateLimited(`kwsub|${clientIp(request)}`, 10, 60 * 60 * 1000)) return jsonResponse({ detail: "Too many requests. Please try again later." }, 429);
      const authUser = await getAuthUser(request);
      if (!authUser) return jsonResponse({ detail: "Create a free account or sign in to save keyword alerts." }, 401);
      const body = await request.json().catch(() => ({}));
      const email = String(authUser.email || "").trim().toLowerCase();
      const queryText = String(body.query_text || "").trim().replace(/\s+/g, " ");
      if (!isValidEmail(email)) return jsonResponse({ detail: "Please enter a valid email address." }, 400);
      if (!queryText || queryText.length > 100) return jsonResponse({ detail: "Search keyword is required (max 100 characters)." }, 400);
      const quota = await client.execute({ sql: "SELECT COUNT(*) AS c FROM keyword_subscriptions WHERE LOWER(email) = ? AND is_active = 1", args: [email] });
      if (Number((quota.rows[0] as any)?.c || 0) >= 20) return jsonResponse({ detail: "Keyword alert limit reached (20)." }, 400);
      const existing = await client.execute({
        sql: "SELECT id, is_active FROM keyword_subscriptions WHERE LOWER(email) = ? AND query_text = ? LIMIT 1",
        args: [email, queryText],
      });
      if (existing.rows.length > 0) {
        if (!existing.rows[0].is_active) {
          await client.execute({ sql: "UPDATE keyword_subscriptions SET is_active = 1 WHERE id = ?", args: [existing.rows[0].id] });
        }
      } else {
        await db.insert(keywordSubscriptions).values({ email, queryText, isActive: true });
      }
      // Uniform status & message prevents unauthenticated subscription enumeration.
      return jsonResponse({ detail: "Keyword alert saved to your account. Email sending has not started yet; dashboard and Telegram alerts continue.", email, query_text: queryText }, 200);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 8. User & Admin Authentication and Dashboard Operations ────────────

  // 8.1 Login / Token Endpoint
  if (
    (pathname === "/api/auth/token" ||
      pathname === "/api/v1/auth/token" ||
      pathname === "/api/auth/login" ||
      pathname === "/api/v1/admin/auth/login") &&
    method === "POST"
  ) {
    try {
      const body = await request.json().catch(() => ({}));
      const rawUser = String(body.email || body.username || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (!rawUser || !password) {
        return jsonResponse({ detail: "Please provide both email/username and password." }, 400);
      }
      if (password.length > 128) {
        return jsonResponse({ detail: "No active account found with the given credentials" }, 401);
      }

      const throttleKey = loginThrottleKey(request, rawUser);
      const acctThrottleKey = `acct_login|${rawUser}`;
      if (
        isLoginThrottled(throttleKey) ||
        isLoginThrottled(acctThrottleKey) ||
        (await checkPersistentRateLimit(`login_ip|${clientIp(request)}`, 40, 15 * 60 * 1000))
      ) {
        return jsonResponse({ detail: "Too many failed login attempts. Please try again later." }, 429);
      }

      await ensureAuthTokenVersionColumn();
      // Query auth_user by email or username
      const userRes = await client.execute({
        sql: "SELECT * FROM auth_user WHERE LOWER(email) = ? OR LOWER(username) = ? LIMIT 1",
        args: [rawUser, rawUser],
      });

      const user: any = userRes.rows[0];
      let authenticated = false;

      if (user) {
        const storedPass = String(user.password || "");
        if (await verifyPassword(password, storedPass)) {
          authenticated = true;
        }
      } else {
        // Equalize timing so attackers cannot enumerate registered emails/usernames.
        await verifyPassword(password, DUMMY_PBKDF2_HASH);
      }

      if (!authenticated || !user) {
        recordLoginFailure(throttleKey);
        recordLoginFailure(acctThrottleKey);
        if (pathname === "/api/v1/admin/auth/login") {
          await recordAdminAudit("ADMIN_LOGIN_FAILED", `user:${rawUser}`, rawUser, clientIp(request));
        }
        return jsonResponse({ detail: "No active account found with the given credentials" }, 401);
      }

      if (user.is_active === 0) {
        return jsonResponse({ detail: "This account has been deactivated." }, 403);
      }
      if (pathname !== "/api/v1/admin/auth/login" && (user.is_staff || user.is_superuser)) {
        return jsonResponse({ detail: "Staff accounts must use the admin sign-in." }, 403);
      }
      if (pathname === "/api/v1/admin/auth/login" && !user.is_staff) {
        await recordAdminAudit("ADMIN_LOGIN_FORBIDDEN", `non-staff:${user.id}`, String(user.username || rawUser), clientIp(request));
        return jsonResponse({ detail: "Staff access required." }, 403);
      }

      const isAdminLogin = pathname === "/api/v1/admin/auth/login";
      if (isAdminLogin) {
        await ensureAdminSecurityTables();
        const mfaRes = await client.execute({
          sql: "SELECT secret_encrypted, is_enabled, recovery_codes_json, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1",
          args: [user.id],
        }); // fail closed if MFA state cannot be read
        const mfaRow: any = mfaRes.rows[0];
        if (mfaRow && Number(mfaRow.is_enabled) === 1) {
          const inlineCode = String(body.totp_code || body.recovery_code || body.mfa_code || "").trim();
          if (!inlineCode) {
            const challenge = createMfaChallengeToken(Number(user.id), Number(user.token_version || 0), requireJwtSecret());
            await recordAdminAudit("ADMIN_MFA_CHALLENGE", `user:${user.id}`, String(user.username || user.email), clientIp(request));
            return jsonResponse({
              mfa_required: true,
              mfa_challenge: challenge,
              detail: "Enter the 6-digit code from your authenticator app or a recovery code.",
            });
          }
          const secretPlain = decryptSecret(String(mfaRow.secret_encrypted || ""), getMfaEncryptionKey());
          let mfaOk = false;
          if (secretPlain) {
            const totpCheck = verifyTotpCode(secretPlain, inlineCode, {
              lastUsedStep: mfaRow.last_used_step === null || mfaRow.last_used_step === undefined ? null : Number(mfaRow.last_used_step),
            });
            if (totpCheck.valid && typeof totpCheck.matchedStep === "number") {
              mfaOk = true;
              await client.execute({
                sql: "UPDATE staff_mfa SET last_used_step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
                args: [totpCheck.matchedStep, user.id],
              });
            }
          }
          if (!mfaOk) {
            let entries: RecoveryCodeEntry[] = [];
            try { entries = JSON.parse(String(mfaRow.recovery_codes_json || "[]")); } catch { entries = []; }
            const recCheck = consumeRecoveryCode(entries, inlineCode);
            if (recCheck.valid) {
              mfaOk = true;
              await client.execute({
                sql: "UPDATE staff_mfa SET recovery_codes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
                args: [JSON.stringify(recCheck.updated), user.id],
              });
            }
          }
          if (!mfaOk) {
            recordLoginFailure(throttleKey);
            recordLoginFailure(acctThrottleKey);
            await recordAdminAudit("ADMIN_MFA_FAILED", `user:${user.id}`, String(user.username || user.email), clientIp(request));
            return jsonResponse({ detail: "Invalid authenticator or recovery code." }, 401);
          }
        }
      }

      if (user.id) {
        try {
          await client.execute({
            sql: "UPDATE auth_user SET last_login = CURRENT_TIMESTAMP WHERE id = ?",
            args: [user.id],
          });
        } catch {
          // ignore
        }
      }

      const webUser: any = await getOrCreateWebUser(Number(user.id), String(user.email));
      let categories: string[] = [];
      try {
        if (webUser?.categories_of_interest) {
          categories = JSON.parse(String(webUser.categories_of_interest));
        }
      } catch {
        categories = [];
      }

      loginFailures.delete(throttleKey);
      loginFailures.delete(acctThrottleKey);

      const userPayload = {
        id: Number(user.id),
        username: String(user.username),
        email: String(user.email),
        first_name: String(user.first_name || ""),
        last_name: String(user.last_name || ""),
        phone: String(webUser?.phone || ""),
        categories_of_interest: categories,
        is_staff: Boolean(user.is_staff),
        is_superuser: Boolean(user.is_superuser),
      };

      if (isAdminLogin) {
        const staffRole = await getEffectiveRoleForStaff(Number(user.id), Boolean(user.is_superuser));
        const session = await createTrackedAdminSession(user, request);
        await recordAdminAudit("ADMIN_LOGIN_SUCCESS", `user:${user.id} role:${staffRole}`, String(user.username || user.email), clientIp(request));
        return jsonResponseWithCookies(
          {
            access: session.access,
            user: {
              ...userPayload,
              role: staffRole,
              role_label: ADMIN_ROLE_LABELS[staffRole],
              permissions: getPermissionsForRole(staffRole),
            },
          },
          200,
          session.cookies,
        );
      }

      const session = await createTrackedSession(user, request, "public");
      return jsonResponseWithCookies({ access: session.access, user: userPayload }, 200, session.cookies);
    } catch (err: any) {
      console.error("Error in POST /api/auth/token:", err);
      return serverError(err);
    }
  }

  // 8.2 User Registration
  if (
    (pathname === "/api/auth/register" || pathname === "/api/v1/auth/register") &&
    method === "POST"
  ) {
    try {
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      const email = String(body.email || "").toLowerCase().trim();
      const password = String(body.password || "");

      if (await checkPersistentRateLimit(`register|${clientIp(request)}`, 10, 60 * 60 * 1000)) return jsonResponse({ detail: "Too many registration attempts. Please try again later." }, 429);
      if (!isValidEmail(email) || name.length > 100) {
        return jsonResponse({ email: ["Please enter a valid email address."] }, 400);
      }
      if (!password || password.length < 8 || password.length > 128) {
        return jsonResponse({ password: ["Password must be at least 8 characters long."] }, 400);
      }

      const existing = await client.execute({
        sql: "SELECT id FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
        args: [email],
      });
      if (existing.rows.length > 0) {
        // Generic: never confirm whether an email is registered.
        return jsonResponse({ detail: "Unable to register with these details. If you already have an account, please sign in." }, 400);
      }

      const nameParts = name.split(" ").filter(Boolean);
      const firstName = nameParts[0] || email.split("@")[0];
      const lastName = nameParts.slice(1).join(" ") || "";
      const baseUsername = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 30);
      const username = `${baseUsername}_${crypto.randomBytes(3).toString("hex")}`;
      const passHash = await hashPassword(password);
      await ensureAuthTokenVersionColumn();

      const insertRes = await client.execute({
        sql: `INSERT INTO auth_user (password, last_login, is_superuser, username, last_name, email, is_staff, is_active, date_joined, first_name)
              VALUES (?, CURRENT_TIMESTAMP, 0, ?, ?, ?, 0, 1, CURRENT_TIMESTAMP, ?)`,
        args: [passHash, username, lastName, email, firstName],
      });

      const newUserId = Number(insertRes.lastInsertRowid);
      await getOrCreateWebUser(newUserId, email);

      const newUser = {
        id: newUserId,
        username,
        email,
        first_name: firstName,
        last_name: lastName,
        is_staff: 0,
        is_superuser: 0,
      };

      const session = await createTrackedSession(newUser as any, request, "public");
      return jsonResponseWithCookies(
        {
          access: session.access,
          user: {
            id: newUserId,
            username,
            email,
            first_name: firstName,
            last_name: lastName,
            phone: "",
            categories_of_interest: [],
            is_staff: false,
            is_superuser: false,
          },
        },
        201,
        session.cookies,
      );
    } catch (err: any) {
      console.error("Error in POST /api/auth/register:", err);
      return serverError(err);
    }
  }

  // 8.2b Admin MFA Challenge Completion (step 2 of MFA login)
  if (pathname === "/api/v1/admin/auth/mfa/verify" && method === "POST") {
    try {
      const ip = clientIp(request);
      if (await checkPersistentRateLimit(`admin_mfa_verify|${ip}`, 15, 15 * 60 * 1000)) {
        return jsonResponse({ detail: "Too many verification attempts. Please wait 15 minutes." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const challenge = String(body.mfa_challenge || "").trim();
      const code = String(body.code || body.totp_code || body.recovery_code || "").trim();
      if (!challenge || !code) {
        return jsonResponse({ detail: "MFA challenge token and verification code are required." }, 400);
      }
      const payload = verifyMfaChallengeToken(challenge, requireJwtSecret());
      if (!payload) {
        return jsonResponse({ detail: "MFA challenge expired or invalid. Please sign in again." }, 401);
      }
      await ensureAuthTokenVersionColumn();
      await ensureAdminSecurityTables();
      const userRes = await client.execute({
        sql: "SELECT * FROM auth_user WHERE id = ? LIMIT 1",
        args: [payload.uid],
      });
      const user: any = userRes.rows[0];
      if (!user || user.is_active === 0 || !user.is_staff || Number(user.token_version || 0) !== payload.ver) {
        return jsonResponse({ detail: "MFA challenge expired or invalid. Please sign in again." }, 401);
      }
      const mfaRes = await client.execute({
        sql: "SELECT secret_encrypted, is_enabled, recovery_codes_json, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [user.id],
      });
      const mfaRow: any = mfaRes.rows[0];
      if (!mfaRow || Number(mfaRow.is_enabled) !== 1) {
        return jsonResponse({ detail: "MFA is not enabled on this account." }, 400);
      }
      const secretPlain = decryptSecret(String(mfaRow.secret_encrypted || ""), getMfaEncryptionKey());
      let verifiedBy: "totp" | "recovery" | null = null;
      if (secretPlain) {
        const totp = verifyTotpCode(secretPlain, code, {
          lastUsedStep: mfaRow.last_used_step === null || mfaRow.last_used_step === undefined ? null : Number(mfaRow.last_used_step),
        });
        if (totp.valid && typeof totp.matchedStep === "number") {
          verifiedBy = "totp";
          await client.execute({
            sql: "UPDATE staff_mfa SET last_used_step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
            args: [totp.matchedStep, user.id],
          });
        }
      }
      if (!verifiedBy) {
        let entries: RecoveryCodeEntry[] = [];
        try { entries = JSON.parse(String(mfaRow.recovery_codes_json || "[]")); } catch { entries = []; }
        const rec = consumeRecoveryCode(entries, code);
        if (rec.valid) {
          verifiedBy = "recovery";
          await client.execute({
            sql: "UPDATE staff_mfa SET recovery_codes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
            args: [JSON.stringify(rec.updated), user.id],
          });
        }
      }
      if (!verifiedBy) {
        await recordAdminAudit("ADMIN_MFA_FAILED", `user:${user.id}`, String(user.username || user.email), ip);
        return jsonResponse({ detail: "Invalid authenticator or recovery code." }, 401);
      }
      await client.execute({
        sql: "UPDATE auth_user SET last_login = CURRENT_TIMESTAMP WHERE id = ?",
        args: [user.id],
      }).catch(() => {});
      const staffRole = await getEffectiveRoleForStaff(Number(user.id), Boolean(user.is_superuser));
      const session = await createTrackedAdminSession(user, request);
      await recordAdminAudit("ADMIN_LOGIN_MFA_SUCCESS", `user:${user.id} via:${verifiedBy} role:${staffRole}`, String(user.username || user.email), ip);
      return jsonResponseWithCookies(
        {
          access: session.access,
          verified_by: verifiedBy,
          user: {
            id: Number(user.id),
            username: String(user.username),
            email: String(user.email),
            first_name: String(user.first_name || ""),
            last_name: String(user.last_name || ""),
            is_staff: Boolean(user.is_staff),
            is_superuser: Boolean(user.is_superuser),
            role: staffRole,
            role_label: ADMIN_ROLE_LABELS[staffRole],
            permissions: getPermissionsForRole(staffRole),
          },
        },
        200,
        session.cookies,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  // 8.2c Admin MFA Setup, Enable, Disable, Status & Recovery Codes (staff-authenticated)
  if (pathname === "/api/v1/admin/auth/mfa/status" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const res = await client.execute({
        sql: "SELECT is_enabled, enabled_at, recovery_codes_json FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const row: any = res.rows[0];
      let remaining = 0;
      if (row) {
        try {
          const parsed = JSON.parse(String(row.recovery_codes_json || "[]")) as RecoveryCodeEntry[];
          remaining = parsed.filter((c) => !c.usedAt).length;
        } catch { remaining = 0; }
      }
      return jsonResponse({
        enabled: Boolean(row && Number(row.is_enabled) === 1),
        enabled_at: row?.enabled_at || null,
        recovery_codes_remaining: remaining,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/auth/mfa/setup" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const password = String(body.password || "");
      const currentCode = String(body.current_code || body.code || "").trim();
      if (!password) return jsonResponse({ detail: "Current password is required to set up or replace MFA." }, 400);
      const uRes = await client.execute({ sql: "SELECT password FROM auth_user WHERE id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      if (!(await verifyPassword(password, String((uRes.rows[0] as any)?.password || "")))) return jsonResponse({ detail: "Current password is incorrect." }, 400);
      const existingRes = await client.execute({ sql: "SELECT secret_encrypted, is_enabled, recovery_codes_json, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      const existing: any = existingRes.rows[0];
      if (existing && Number(existing.is_enabled) === 1) {
        if (!currentCode) return jsonResponse({ detail: "Current authenticator or recovery code is required to replace MFA." }, 400);
        const oldSecret = decryptSecret(String(existing.secret_encrypted || ""), getMfaEncryptionKey());
        let ok = oldSecret ? verifyTotpCode(oldSecret, currentCode, { lastUsedStep: existing.last_used_step == null ? null : Number(existing.last_used_step) }).valid : false;
        if (!ok) { let entries: RecoveryCodeEntry[] = []; try { entries = JSON.parse(String(existing.recovery_codes_json || "[]")); } catch {} ok = consumeRecoveryCode(entries, currentCode).valid; }
        if (!ok) return jsonResponse({ detail: "Invalid current authenticator or recovery code." }, 400);
      }
      const secret = generateTotpSecret();
      const encrypted = encryptSecret(secret, getMfaEncryptionKey());
      if (existing) await client.execute({ sql: "UPDATE staff_mfa SET pending_secret_encrypted = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", args: [encrypted, currentStaffAuth!.id] });
      else await client.execute({ sql: "INSERT INTO staff_mfa (user_id, secret_encrypted, pending_secret_encrypted, is_enabled, recovery_codes_json, updated_at) VALUES (?, ?, ?, 0, '[]', CURRENT_TIMESTAMP)", args: [currentStaffAuth!.id, encrypted, encrypted] });
      const label = currentStaffAuth!.email || currentStaffAuth!.username;
      await recordAdminAudit("ADMIN_MFA_SETUP_STARTED", `user:${currentStaffAuth!.id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponse({ secret, otpauth_uri: buildOtpAuthUri(label, secret), issuer: "RecruitmentAlert Admin", account: label, detail: "Scan or enter the secret key, then verify. Existing MFA remains active until verification succeeds." });
    } catch (err: any) { return serverError(err); }
  }
  if (pathname === "/api/v1/admin/auth/mfa/enable" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const code = String(body.code || "").trim();
      const password = String(body.password || "");
      if (!code || !password) return jsonResponse({ detail: "Current password and a 6-digit authenticator code are required." }, 400);
      const uRes = await client.execute({ sql: "SELECT password FROM auth_user WHERE id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      if (!(await verifyPassword(password, String((uRes.rows[0] as any)?.password || "")))) return jsonResponse({ detail: "Current password is incorrect." }, 400);
      const res = await client.execute({ sql: "SELECT secret_encrypted, pending_secret_encrypted, is_enabled FROM staff_mfa WHERE user_id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      const row: any = res.rows[0];
      if (!row?.pending_secret_encrypted) return jsonResponse({ detail: "Run MFA setup first." }, 400);
      const secret = decryptSecret(String(row.pending_secret_encrypted), getMfaEncryptionKey());
      if (!secret) return jsonResponse({ detail: "Stored MFA setup could not be read. Please restart setup." }, 400);
      const check = verifyTotpCode(secret, code);
      if (!check.valid || typeof check.matchedStep !== "number") return jsonResponse({ detail: "Invalid 6-digit code. Existing MFA remains unchanged." }, 400);
      const nowIso = new Date().toISOString();
      const { plain: recoveryPlain, hashed: recoveryHashed } = generateRecoveryCodes(10);
      await client.execute({ sql: "UPDATE staff_mfa SET secret_encrypted = pending_secret_encrypted, pending_secret_encrypted = NULL, is_enabled = 1, enabled_at = ?, last_used_step = ?, recovery_codes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?", args: [nowIso, check.matchedStep, JSON.stringify(recoveryHashed), currentStaffAuth!.id] });
      await recordAdminAudit("ADMIN_MFA_ENABLED", `user:${currentStaffAuth!.id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponseWithCookies(
        { enabled: true, enabled_at: nowIso, recovery_codes: recoveryPlain, detail: "MFA enabled. Save your recovery codes offline." },
        200,
        [buildClearAdminStepUpCookie(isSecureRequest(request))],
      );
    } catch (err: any) { return serverError(err); }
  }
  if (pathname === "/api/v1/admin/auth/mfa/disable" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const password = String(body.password || "");
      const code = String(body.code || "").trim();
      if (!password || !code) {
        return jsonResponse({ detail: "Current password and authenticator/recovery code are required to disable MFA." }, 400);
      }
      const uRes = await client.execute({ sql: "SELECT password FROM auth_user WHERE id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      const uRow: any = uRes.rows[0];
      if (!uRow || !(await verifyPassword(password, String(uRow.password || "")))) {
        return jsonResponse({ detail: "Current password is incorrect." }, 400);
      }
      const mRes = await client.execute({
        sql: "SELECT secret_encrypted, is_enabled, recovery_codes_json, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const mRow: any = mRes.rows[0];
      if (!mRow || Number(mRow.is_enabled) !== 1) {
        return jsonResponse({ detail: "MFA is already disabled." }, 200);
      }
      const secret = decryptSecret(String(mRow.secret_encrypted || ""), getMfaEncryptionKey());
      let ok = false;
      if (secret) {
        ok = verifyTotpCode(secret, code, {
          lastUsedStep: mRow.last_used_step === null || mRow.last_used_step === undefined ? null : Number(mRow.last_used_step),
        }).valid;
      }
      if (!ok) {
        let entries: RecoveryCodeEntry[] = [];
        try { entries = JSON.parse(String(mRow.recovery_codes_json || "[]")); } catch { entries = []; }
        ok = consumeRecoveryCode(entries, code).valid;
      }
      if (!ok) return jsonResponse({ detail: "Invalid authenticator or recovery code." }, 400);
      await client.execute({ sql: "DELETE FROM staff_mfa WHERE user_id = ?", args: [currentStaffAuth!.id] });
      await recordAdminAudit("ADMIN_MFA_DISABLED", `user:${currentStaffAuth!.id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponseWithCookies(
        { enabled: false, detail: "MFA has been disabled on your account." },
        200,
        [buildClearAdminStepUpCookie(isSecureRequest(request))],
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/auth/mfa/recovery-codes" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const password = String(body.password || "");
      const code = String(body.code || "").trim();
      if (!password || !code) return jsonResponse({ detail: "Current password and authenticator code are required." }, 400);
      const uRes = await client.execute({ sql: "SELECT password FROM auth_user WHERE id = ? LIMIT 1", args: [currentStaffAuth!.id] });
      const uRow: any = uRes.rows[0];
      if (!uRow || !(await verifyPassword(password, String(uRow.password || "")))) {
        return jsonResponse({ detail: "Current password is incorrect." }, 400);
      }
      const mRes = await client.execute({
        sql: "SELECT secret_encrypted, is_enabled, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const mRow: any = mRes.rows[0];
      if (!mRow || Number(mRow.is_enabled) !== 1) return jsonResponse({ detail: "Enable MFA first." }, 400);
      const secret = decryptSecret(String(mRow.secret_encrypted || ""), getMfaEncryptionKey());
      const check = secret
        ? verifyTotpCode(secret, code, {
            lastUsedStep: mRow.last_used_step === null || mRow.last_used_step === undefined ? null : Number(mRow.last_used_step),
          })
        : { valid: false };
      if (!check.valid || typeof check.matchedStep !== "number") {
        return jsonResponse({ detail: "Invalid 6-digit authenticator code." }, 400);
      }
      const { plain, hashed } = generateRecoveryCodes(10);
      await client.execute({
        sql: "UPDATE staff_mfa SET recovery_codes_json = ?, last_used_step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
        args: [JSON.stringify(hashed), check.matchedStep, currentStaffAuth!.id],
      });
      await recordAdminAudit("ADMIN_MFA_RECOVERY_ROTATED", `user:${currentStaffAuth!.id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponse({ recovery_codes: plain, detail: "New recovery codes generated. Save them offline." });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // 8.2c2 Admin Step-Up Re-Authentication & Status (Gate 5)
  if (pathname === "/api/v1/admin/auth/step-up-status" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const cookies = parseCookies(request.headers.get("cookie"));
      const headerToken = String(request.headers.get("x-admin-step-up") || "").trim();
      const cookieToken = String(cookies[ADMIN_STEP_UP_COOKIE] || "").trim();
      const token = headerToken || cookieToken;
      const mfaRes = await client.execute({
        sql: "SELECT is_enabled, enabled_at FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const mfaRow: any = mfaRes.rows[0];
      const mfaEnabled = Boolean(mfaRow && Number(mfaRow.is_enabled) === 1);
      const payload = token ? verifyStepUpToken(token, requireJwtSecret()) : null;
      let active = Boolean(
        payload &&
        payload.uid === currentStaffAuth!.id &&
        payload.ver === currentStaffAuth!.tokenVersion &&
        payload.fam === currentStaffAuth!.fam,
      );
      if (active && mfaEnabled && payload) {
        if (!payload.mfaAtIssue || payload.method === "password") active = false;
        if (mfaRow?.enabled_at) {
          const enabledEpoch = Math.floor(Date.parse(String(mfaRow.enabled_at)) / 1000);
          if (Number.isFinite(enabledEpoch) && payload.iat < enabledEpoch) active = false;
        }
      }
      return jsonResponse({
        active,
        mfa_enabled: mfaEnabled,
        method: active && payload ? payload.method : null,
        expires_at: active && payload ? new Date(payload.exp * 1000).toISOString() : null,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/auth/reauth" && method === "POST") {
    const ip = clientIp(request);
    try {
      if (await checkPersistentRateLimit(`admin_reauth|${ip}|${currentStaffAuth!.id}`, 15, 15 * 60 * 1000)) {
        return jsonResponse({ error: "Too many re-authentication attempts. Please wait 15 minutes." }, 429);
      }
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const password = String(body.password || "");
      const code = String(body.code || body.totp_code || body.recovery_code || "").trim();

      const uRes = await client.execute({
        sql: "SELECT id, password, token_version FROM auth_user WHERE id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const uRow: any = uRes.rows[0];
      if (!uRow) return jsonResponse({ error: "Account not found." }, 404);

      if (password && !(await verifyPassword(password, String(uRow.password || "")))) {
        await recordAdminAudit("ADMIN_STEP_UP_FAILED", `user:${currentStaffAuth!.id} reason:bad_password`, currentStaffAuth!.username, ip);
        return jsonResponse({ error: "Current password is incorrect.", code: "INVALID_CREDENTIALS" }, 401);
      }

      const mRes = await client.execute({
        sql: "SELECT secret_encrypted, is_enabled, recovery_codes_json, last_used_step FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [currentStaffAuth!.id],
      });
      const mRow: any = mRes.rows[0];
      const mfaEnabled = Boolean(mRow && Number(mRow.is_enabled) === 1);

      let verifiedMethod: StepUpMethod | null = null;
      if (mfaEnabled) {
        if (!code) {
          return jsonResponse(
            {
              error: "Enter your 6-digit authenticator code or a single-use recovery code to complete step-up verification.",
              code: "MFA_CODE_REQUIRED",
              mfa_enabled: true,
            },
            400,
          );
        }
        const secretPlain = decryptSecret(String(mRow.secret_encrypted || ""), getMfaEncryptionKey());
        if (secretPlain) {
          const totpCheck = verifyTotpCode(secretPlain, code, {
            lastUsedStep: mRow.last_used_step === null || mRow.last_used_step === undefined ? null : Number(mRow.last_used_step),
          });
          if (totpCheck.valid && typeof totpCheck.matchedStep === "number") {
            verifiedMethod = "mfa_totp";
            await client.execute({
              sql: "UPDATE staff_mfa SET last_used_step = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
              args: [totpCheck.matchedStep, currentStaffAuth!.id],
            });
          }
        }
        if (!verifiedMethod) {
          let entries: RecoveryCodeEntry[] = [];
          try { entries = JSON.parse(String(mRow.recovery_codes_json || "[]")); } catch { entries = []; }
          const recCheck = consumeRecoveryCode(entries, code);
          if (recCheck.valid) {
            verifiedMethod = "mfa_recovery";
            await client.execute({
              sql: "UPDATE staff_mfa SET recovery_codes_json = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
              args: [JSON.stringify(recCheck.updated), currentStaffAuth!.id],
            });
          }
        }
        if (!verifiedMethod) {
          await recordAdminAudit("ADMIN_STEP_UP_FAILED", `user:${currentStaffAuth!.id} reason:bad_mfa`, currentStaffAuth!.username, ip);
          return jsonResponse({ error: "Invalid authenticator or recovery code.", code: "INVALID_MFA_CODE", mfa_enabled: true }, 401);
        }
      } else {
        if (!password) {
          return jsonResponse(
            {
              error: "Enter your current password to confirm your identity.",
              code: "PASSWORD_REQUIRED",
              mfa_enabled: false,
            },
            400,
          );
        }
        if (!(await verifyPassword(password, String(uRow.password || "")))) {
          await recordAdminAudit("ADMIN_STEP_UP_FAILED", `user:${currentStaffAuth!.id} reason:bad_password`, currentStaffAuth!.username, ip);
          return jsonResponse({ error: "Current password is incorrect.", code: "INVALID_CREDENTIALS", mfa_enabled: false }, 401);
        }
        verifiedMethod = "password";
      }

      const stepUpToken = createStepUpToken(
        {
          userId: currentStaffAuth!.id,
          tokenVersion: Number(uRow.token_version || 0),
          familyId: currentStaffAuth!.fam,
          method: verifiedMethod,
          mfaEnabledAtIssue: mfaEnabled,
        },
        requireJwtSecret(),
      );
      const expiresAt = new Date(Date.now() + ADMIN_STEP_UP_TTL_SECONDS * 1000).toISOString();
      await recordAdminAudit(
        "ADMIN_STEP_UP_VERIFIED",
        `user:${currentStaffAuth!.id} method:${verifiedMethod}`,
        currentStaffAuth!.username,
        ip,
      );
      return jsonResponseWithCookies(
        {
          ok: true,
          method: verifiedMethod,
          mfa_enabled: mfaEnabled,
          expires_in_seconds: ADMIN_STEP_UP_TTL_SECONDS,
          expires_at: expiresAt,
          step_up_token: stepUpToken,
        },
        200,
        [buildAdminStepUpCookie(stepUpToken, isSecureRequest(request))],
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  // 8.2c3 Public Staff Invitation Preview & Acceptance (Pre-auth, token-verified)
  if (pathname === "/api/v1/admin/auth/invite-preview" && method === "GET") {
    try {
      const ip = clientIp(request);
      if (await checkPersistentRateLimit(`invite_preview|${ip}`, 30, 15 * 60 * 1000)) {
        return jsonResponse({ error: "Too many invitation lookups. Please wait and try again." }, 429);
      }
      const token = String(url.searchParams.get("token") || "").trim();
      const preview = await previewStaffInvitationByToken(client, token);
      return jsonResponse(preview);
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/auth/invite-accept" && method === "POST") {
    const ip = clientIp(request);
    try {
      if (await checkPersistentRateLimit(`invite_accept|${ip}`, 10, 15 * 60 * 1000)) {
        return jsonResponse({ error: "Too many acceptance attempts. Please try again later." }, 429);
      }
      await ensureAuthTokenVersionColumn();
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const accepted = await acceptStaffInvitation(client, {
        rawToken: String(body.token || ""),
        password: String(body.password || ""),
        currentPassword: body.current_password !== undefined ? String(body.current_password) : undefined,
        firstName: body.first_name !== undefined ? String(body.first_name) : undefined,
        lastName: body.last_name !== undefined ? String(body.last_name) : undefined,
        username: body.username !== undefined ? String(body.username) : undefined,
      });
      await recordAdminAudit(
        "STAFF_INVITE_ACCEPTED",
        `user:${accepted.userId} email:${accepted.email} role:${accepted.role} existed:${accepted.existedPreviously}`,
        accepted.username,
        ip,
      );
      return jsonResponse(
        {
          ok: true,
          detail: `Staff account activated with ${accepted.roleLabel} access. Sign in at /admin/login and configure MFA immediately.`,
          user: {
            id: accepted.userId,
            username: accepted.username,
            email: accepted.email,
            role: accepted.role,
            role_label: accepted.roleLabel,
          },
        },
        200,
      );
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  // 8.2d Admin Session Management
  if (pathname === "/api/v1/admin/auth/sessions" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const cookies = parseCookies(request.headers.get("cookie"));
      const currentRefreshHash = cookies[ADMIN_REFRESH_COOKIE] ? hashToken(cookies[ADMIN_REFRESH_COOKIE]) : "";
      const res = await client.execute({
        sql: `SELECT id, family_id, token_hash, user_agent, ip_address, expires_at, revoked_at, created_at, last_used_at
              FROM auth_sessions
              WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
              ORDER BY last_used_at DESC LIMIT 30`,
        args: [currentStaffAuth!.id, new Date().toISOString()],
      });
      const mapped = (res.rows as any[]).map((r) => ({
        id: String(r.id),
        family_id: String(r.family_id || ""),
        user_agent: String(r.user_agent || ""),
        ip_address: String(r.ip_address || ""),
        created_at: r.created_at,
        last_used_at: r.last_used_at,
        expires_at: r.expires_at,
        is_current: Boolean(currentRefreshHash && r.token_hash === currentRefreshHash),
      }));
      return jsonResponse({
        results: mapped,
        count: mapped.length,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/auth\/sessions\/(\d+)\/revoke$/) && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const sessionId = parseInt(pathname.match(/^\/api\/v1\/admin\/auth\/sessions\/(\d+)\/revoke$/)![1], 10);
      const found = await client.execute({
        sql: "SELECT id, user_id, family_id FROM auth_sessions WHERE id = ? LIMIT 1",
        args: [sessionId],
      });
      const row: any = found.rows[0];
      if (!row || (Number(row.user_id) !== currentStaffAuth!.id && !currentStaffAuth!.isSuperuser)) {
        return jsonResponse({ detail: "Session not found." }, 404);
      }
      await client.execute({
        sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE family_id = ? AND revoked_at IS NULL",
        args: [row.family_id],
      });
      await recordAdminAudit("ADMIN_SESSION_REVOKED", `session:${sessionId} target_user:${row.user_id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponse({ ok: true, detail: "Session revoked." });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/auth/sessions/revoke-all" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const hasVer = await ensureAuthTokenVersionColumn();
      await client.execute({
        sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
        args: [currentStaffAuth!.id],
      });
      if (hasVer) {
        await client.execute({
          sql: "UPDATE auth_user SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?",
          args: [currentStaffAuth!.id],
        });
      }
      await recordAdminAudit("ADMIN_SESSIONS_REVOKED_ALL", `user:${currentStaffAuth!.id}`, currentStaffAuth!.username, clientIp(request));
      return jsonResponseWithCookies(
        { ok: true, detail: "All sessions revoked. Please sign in again." },
        200,
        buildClearAdminSessionCookies(isSecureRequest(request)),
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  // 8.3 Refresh Token: cookie-only, audience-bound, tracked, single-use rotation.
  if ((pathname === "/api/auth/token/refresh" || pathname === "/api/auth/refresh" || pathname === "/api/v1/auth/token/refresh" || pathname === "/api/v1/admin/auth/refresh") && method === "POST") {
    const audience = pathname === "/api/v1/admin/auth/refresh" ? "admin" : "public";
    const clearCookies = audience === "admin" ? buildClearAdminSessionCookies(isSecureRequest(request)) : buildClearPublicSessionCookies(isSecureRequest(request));
    try {
      if (await checkPersistentRateLimit(`refresh|${clientIp(request)}`, 60, 15 * 60 * 1000)) return jsonResponse({ detail: "Too many refresh requests. Please try again later." }, 429);
      const cookies = parseCookies(request.headers.get("cookie"));
      const refreshToken = String(cookies[audience === "admin" ? ADMIN_REFRESH_COOKIE : PUBLIC_REFRESH_COOKIE] || "").trim();
      if (!refreshToken) return jsonResponseWithCookies({ detail: "Refresh session is required." }, 401, clearCookies);
      const payload = verifyToken(refreshToken, "refresh", audience);
      if (!payload) return jsonResponseWithCookies({ detail: "Token is invalid or expired." }, 401, clearCookies);
      if (!(await ensureAuthTokenVersionColumn())) return jsonResponseWithCookies({ detail: "Token has been revoked. Please sign in again." }, 401, clearCookies);
      const userRes = await client.execute({ sql: "SELECT * FROM auth_user WHERE id = ? LIMIT 1", args: [payload.userId] });
      const user = userRes.rows[0] as any;
      if (!user || user.is_active === 0) return jsonResponseWithCookies({ detail: "Token has been revoked. Please sign in again." }, 401, clearCookies);
      if (Number(user.token_version || 0) !== Number(payload.ver || 0)) return jsonResponseWithCookies({ detail: "Token has been revoked. Please sign in again." }, 401, clearCookies);
      if (audience === "admin" && !user.is_staff) return jsonResponseWithCookies({ detail: "Staff access required." }, 403, clearCookies);
      if (audience === "public" && (user.is_staff || user.is_superuser)) return jsonResponseWithCookies({ detail: "Staff accounts must use the admin sign-in." }, 403, clearCookies);
      await ensureAdminSecurityTables();
      const oldHash = hashToken(refreshToken);
      const sessRes = await client.execute({ sql: "SELECT id, user_id, family_id, revoked_at, replaced_by_hash, expires_at FROM auth_sessions WHERE token_hash = ? LIMIT 1", args: [oldHash] });
      const existingSess: any = sessRes.rows[0];
      if (!existingSess || Number(existingSess.user_id) !== Number(user.id) || String(existingSess.family_id) !== String(payload.fam)) return jsonResponseWithCookies({ detail: "Token has been revoked. Please sign in again." }, 401, clearCookies);
      if (existingSess.revoked_at || existingSess.replaced_by_hash) {
        await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE family_id = ? AND revoked_at IS NULL", args: [existingSess.family_id] });
        await client.execute({ sql: "UPDATE auth_user SET token_version = COALESCE(token_version,0)+1 WHERE id = ?", args: [user.id] });
        await recordAdminAudit("AUTH_REFRESH_REUSE_DETECTED", `user:${user.id} family:${existingSess.family_id} audience:${audience}`, String(user.username || user.email), clientIp(request));
        return jsonResponseWithCookies({ detail: "Refresh token reuse detected. Session revoked. Please sign in again." }, 401, clearCookies);
      }
      if (String(existingSess.expires_at) <= new Date().toISOString()) return jsonResponseWithCookies({ detail: "Session expired. Please sign in again." }, 401, clearCookies);
      const rotated = await createTrackedSession(user, request, audience, String(existingSess.family_id));
      const updateRes = await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP, replaced_by_hash = ?, last_used_at = CURRENT_TIMESTAMP WHERE id = ? AND revoked_at IS NULL AND replaced_by_hash IS NULL", args: [rotated.tokenHash, existingSess.id] });
      if ((updateRes.rowsAffected ?? 0) === 0) {
        await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE family_id = ? AND revoked_at IS NULL", args: [existingSess.family_id] });
        await client.execute({ sql: "UPDATE auth_user SET token_version = COALESCE(token_version,0)+1 WHERE id = ?", args: [user.id] });
        return jsonResponseWithCookies({ detail: "Refresh token reuse detected. Session revoked. Please sign in again." }, 401, clearCookies);
      }
      return jsonResponseWithCookies({ access: rotated.access }, 200, rotated.cookies);
    } catch (err: any) { return serverError(err); }
  }
  // 8.4 Google Authentication
  if (
    (pathname === "/api/auth/google" ||
      pathname === "/api/v1/auth/google") &&
    method === "POST"
  ) {
    try {
      if (rateLimited(`google_auth|${clientIp(request)}`, 20, 15 * 60 * 1000)) {
        return jsonResponse({ detail: "Too many sign-in attempts. Please try again later." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const idToken = String(body.id_token || body.credential || body.token || "").trim();
      if (!idToken) {
        return jsonResponse({ detail: "Missing Google ID token." }, 400);
      }

      const googleRes = await fetch("https://oauth2.googleapis.com/tokeninfo", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ id_token: idToken }), signal: AbortSignal.timeout(5000) });
      if (!googleRes.ok) {
        return jsonResponse({ detail: "Invalid or expired Google token." }, 401);
      }

      const googleData = (await googleRes.json()) as any;
      const email = String(googleData.email || "").toLowerCase().trim();
      const googleSub = String(googleData.sub || "");

      // tokeninfo only proves Google issued the token to SOME client.
      // Require: issued for our client (aud), Google issuer, unexpired,
      // verified email, and a subject id — otherwise a token minted
      // for any other app (or an unverified-email account) could sign
      // in as / take over a local account with the same email.
      const emailVerified = googleData.email_verified === true || googleData.email_verified === "true";
      const issuerOk = ["accounts.google.com", "https://accounts.google.com"].includes(String(googleData.iss || ""));
      const expOk = Number(googleData.exp || 0) * 1000 > Date.now();
      if (String(googleData.aud || "") !== GOOGLE_CLIENT_ID || !issuerOk || !expOk || !emailVerified || !googleSub) {
        return jsonResponse({ detail: "Invalid or expired Google token." }, 401);
      }

      if (!email) {
        return jsonResponse({ detail: "Google account does not provide a valid email." }, 400);
      }

      const hasVer = await ensureAuthTokenVersionColumn();
      let userRes = await client.execute({
        sql: "SELECT * FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
        args: [email],
      });

      let user: any = userRes.rows[0];
      if (user && (user.is_active === 0 || user.is_active === false)) {
        return jsonResponse({ detail: "This account has been deactivated." }, 403);
      }
      let isNewAccount = false;
      if (!user) {
        isNewAccount = true;
        const firstName = String(googleData.given_name || (googleData.name || "").split(" ")[0] || "User");
        const lastName = String(googleData.family_name || (googleData.name || "").split(" ").slice(1).join(" ") || "");
        const baseUsername = email.split("@")[0].replace(/[^a-zA-Z0-9_]/g, "_").slice(0, 30);
        const username = `${baseUsername}_${crypto.randomBytes(3).toString("hex")}`;
        const dummyPass = await hashPassword(crypto.randomBytes(32).toString("hex"));

        const insertRes = await client.execute({
          sql: `INSERT INTO auth_user (password, last_login, is_superuser, username, last_name, email, is_staff, is_active, date_joined, first_name)
                VALUES (?, CURRENT_TIMESTAMP, 0, ?, ?, ?, 0, 1, CURRENT_TIMESTAMP, ?)`,
          args: [dummyPass, username, lastName, email, firstName],
        });
        const newUserId = Number(insertRes.lastInsertRowid);
        userRes = await client.execute({
          sql: "SELECT * FROM auth_user WHERE id = ? LIMIT 1",
          args: [newUserId],
        });
        user = userRes.rows[0];
      }

      if (user.is_staff || user.is_superuser) return jsonResponse({ detail: "Staff accounts must use the admin sign-in." }, 403);
      const webUserRes = await client.execute({
        sql: "SELECT * FROM web_users WHERE user_id = ? LIMIT 1",
        args: [user.id],
      });
      const existingSub = String(webUserRes.rows[0]?.google_sub || "");

      // Prevent silent OAuth linking of staff accounts or pre-account takeover:
      // 1) Staff/superuser accounts created with password cannot be auto-linked via Google.
      // 2) For an existing non-staff password account not yet linked to Google,
      //    invalidate its unverified local password and bump token_version when
      //    Google verifies email ownership so a pre-registering attacker loses access.
      if (!isNewAccount && !existingSub) {
        if (user.is_staff || user.is_superuser) {
          return jsonResponse({ detail: "Staff accounts must sign in with email and password." }, 403);
        }
        const replacementHash = await hashPassword(crypto.randomBytes(32).toString("hex"));
        if (hasVer) {
          await client.execute({
            sql: "UPDATE auth_user SET password = ?, token_version = COALESCE(token_version, 0) + 1, last_login = CURRENT_TIMESTAMP WHERE id = ?",
            args: [replacementHash, user.id],
          });
          user = { ...user, token_version: Number(user.token_version || 0) + 1 };
        } else {
          await client.execute({
            sql: "UPDATE auth_user SET password = ?, last_login = CURRENT_TIMESTAMP WHERE id = ?",
            args: [replacementHash, user.id],
          });
        }
      } else if (!isNewAccount) {
        if (existingSub !== googleSub) {
          return jsonResponse({ detail: "This account is linked to a different Google account." }, 403);
        }
        await client.execute({
          sql: "UPDATE auth_user SET last_login = CURRENT_TIMESTAMP WHERE id = ?",
          args: [user.id],
        });
      }

      if (webUserRes.rows.length === 0) {
        await client.execute({
          sql: `INSERT OR IGNORE INTO web_users (phone, categories_of_interest, created_at, updated_at, user_id, auth_provider, google_sub)
                VALUES ('', '[]', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?, 'google', ?)`,
          args: [user.id, googleSub],
        });
      } else {
        await client.execute({
          sql: "UPDATE web_users SET google_sub = ?, auth_provider = 'google', updated_at = CURRENT_TIMESTAMP WHERE user_id = ?",
          args: [googleSub, user.id],
        });
      }

      const session = await createTrackedSession(user, request, "public");
      return jsonResponseWithCookies({
        access: session.access,
        user: {
          id: Number(user.id),
          username: String(user.username),
          email: String(user.email),
          first_name: String(user.first_name || ""),
          last_name: String(user.last_name || ""),
          is_staff: Boolean(user.is_staff),
          is_superuser: false,
        },
      }, 200, session.cookies);
    } catch (err: any) {
      console.error("Error in POST /api/auth/google:", err);
      return serverError(err);
    }
  }

  // 8.5 Logout: revoke tracked session(s), including presented refresh even if access expired.
  if ((pathname === "/api/auth/logout" || pathname === "/api/v1/auth/logout" || pathname === "/api/v1/admin/auth/logout") && method === "POST") {
    try {
      const audience = pathname === "/api/v1/admin/auth/logout" ? "admin" : "public";
      const authUser = await getAuthUser(request, audience);
      const cookies = parseCookies(request.headers.get("cookie"));
      const body = await request.clone().json().catch(() => ({}));
      const presentedRefresh = String(body.refresh || cookies[audience === "admin" ? ADMIN_REFRESH_COOKIE : PUBLIC_REFRESH_COOKIE] || "").trim();
      await ensureAdminSecurityTables();
      if (presentedRefresh) {
        const payload = verifyToken(presentedRefresh, "refresh", audience);
        if (payload) await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE family_id = ? AND user_id = ? AND revoked_at IS NULL", args: [payload.fam!, payload.userId] });
        await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE token_hash = ? AND revoked_at IS NULL", args: [hashToken(presentedRefresh)] });
      }
      if (authUser) {
        if (await ensureAuthTokenVersionColumn()) await client.execute({ sql: "UPDATE auth_user SET token_version = COALESCE(token_version,0)+1 WHERE id = ?", args: [authUser.id] });
        await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL", args: [authUser.id] });
        if (authUser.isStaff) await recordAdminAudit("ADMIN_LOGOUT", `user:${authUser.id}`, authUser.username, clientIp(request));
      }
    } catch { /* clean logout response */ }
    return jsonResponseWithCookies({ detail: "Successfully logged out." }, 200, [...buildClearAdminSessionCookies(isSecureRequest(request)), ...buildClearPublicSessionCookies(isSecureRequest(request))]);
  }
  // 8.6 User Profile Endpoint (GET & PATCH)
  if (
    pathname === "/api/auth/me" ||
    pathname === "/api/v1/auth/me" ||
    pathname === "/api/v1/admin/auth/me"
  ) {
    if (method === "GET") {
      try {
        const authUser = await getAuthUser(request);
        if (!authUser) {
          return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
        }

        const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
        const safeParseArr = (raw: unknown): string[] => {
          try {
            const p = raw ? JSON.parse(String(raw)) : [];
            return Array.isArray(p) ? p.map((x) => String(x || "").trim()).filter(Boolean) : [];
          } catch {
            return [];
          }
        };
        const categories = safeParseArr(webUser?.categories_of_interest);
        const preferredAgencies = safeParseArr(webUser?.preferred_agencies_json);
        const preferredStates = safeParseArr(webUser?.preferred_states_json);

        return jsonResponse({
          id: authUser.id,
          username: authUser.username,
          email: authUser.email,
          first_name: authUser.firstName,
          last_name: authUser.lastName,
          phone: String(webUser?.phone || ""),
          categories_of_interest: categories,
          email_alerts_enabled: webUser?.email_alerts_enabled === undefined ? true : Boolean(Number(webUser.email_alerts_enabled)),
          in_app_alerts_enabled: webUser?.in_app_alerts_enabled === undefined ? true : Boolean(Number(webUser.in_app_alerts_enabled)),
          preferred_agencies: preferredAgencies,
          preferred_states: preferredStates,
          auth_provider: String(webUser?.auth_provider || "email"),
          is_staff: Boolean(authUser.isStaff),
          is_superuser: Boolean(authUser.isSuperuser),
          ...(authUser.staffRole
            ? {
                role: authUser.staffRole,
                role_label: ADMIN_ROLE_LABELS[authUser.staffRole],
                permissions: getPermissionsForRole(authUser.staffRole),
              }
            : {}),
        });
      } catch (err: any) {
        console.error("Error in GET /api/auth/me:", err);
        return serverError(err);
      }
    }

    if (method === "PATCH") {
      try {
        const authUser = await getAuthUser(request);
        if (!authUser) {
          return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
        }
        const body = await request.json().catch(() => ({}));

        if (body.first_name !== undefined || body.last_name !== undefined) {
          const fn = body.first_name !== undefined ? String(body.first_name).trim().slice(0, 80) : null;
          const ln = body.last_name !== undefined ? String(body.last_name).trim().slice(0, 80) : null;
          await client.execute({
            sql: `UPDATE auth_user 
                  SET first_name = COALESCE(?, first_name),
                      last_name = COALESCE(?, last_name)
                  WHERE id = ?`,
            args: [fn, ln, authUser.id],
          });
        }

        const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
        const newPhone = body.phone !== undefined ? String(body.phone).trim().slice(0, 30) : String(webUser?.phone || "");
        let newCategoriesStr = String(webUser?.categories_of_interest || "[]");
        if (body.categories_of_interest !== undefined) {
          const catArr = Array.isArray(body.categories_of_interest)
            ? body.categories_of_interest
                .map((c: unknown) => String(c || "").trim().slice(0, 64))
                .filter(Boolean)
                .slice(0, 30)
            : [];
          newCategoriesStr = JSON.stringify(catArr);
        }
        const nextEmailEnabled =
          body.email_alerts_enabled !== undefined
            ? Boolean(body.email_alerts_enabled)
            : webUser?.email_alerts_enabled === undefined
              ? true
              : Boolean(Number(webUser.email_alerts_enabled));
        const nextInAppEnabled =
          body.in_app_alerts_enabled !== undefined
            ? Boolean(body.in_app_alerts_enabled)
            : webUser?.in_app_alerts_enabled === undefined
              ? true
              : Boolean(Number(webUser.in_app_alerts_enabled));
        let newPrefAgenciesStr = String(webUser?.preferred_agencies_json || "[]");
        if (body.preferred_agencies !== undefined) {
          const arr = Array.isArray(body.preferred_agencies)
            ? body.preferred_agencies.map((a: unknown) => String(a || "").trim().slice(0, 64)).filter(Boolean).slice(0, 30)
            : [];
          newPrefAgenciesStr = JSON.stringify(arr);
        }
        let newPrefStatesStr = String(webUser?.preferred_states_json || "[]");
        if (body.preferred_states !== undefined) {
          const arr = Array.isArray(body.preferred_states)
            ? body.preferred_states.map((s: unknown) => String(s || "").trim().slice(0, 64)).filter(Boolean).slice(0, 37)
            : [];
          newPrefStatesStr = JSON.stringify(arr);
        }

        await client.execute({
          sql: `UPDATE web_users 
                SET phone = ?,
                    categories_of_interest = ?,
                    email_alerts_enabled = ?,
                    in_app_alerts_enabled = ?,
                    preferred_agencies_json = ?,
                    preferred_states_json = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?`,
          args: [
            newPhone,
            newCategoriesStr,
            nextEmailEnabled ? 1 : 0,
            nextInAppEnabled ? 1 : 0,
            newPrefAgenciesStr,
            newPrefStatesStr,
            webUser.id,
          ],
        });

        const userRes = await client.execute({
          sql: "SELECT * FROM auth_user WHERE id = ? LIMIT 1",
          args: [authUser.id],
        });
        const user: any = userRes.rows[0];

        const parseJsonList = (val: string) => {
          try {
            const p = JSON.parse(val);
            return Array.isArray(p) ? p : [];
          } catch {
            return [];
          }
        };

        return jsonResponse({
          id: Number(user.id),
          username: String(user.username),
          email: String(user.email),
          first_name: String(user.first_name || ""),
          last_name: String(user.last_name || ""),
          phone: newPhone,
          categories_of_interest: parseJsonList(newCategoriesStr),
          email_alerts_enabled: nextEmailEnabled,
          in_app_alerts_enabled: nextInAppEnabled,
          preferred_agencies: parseJsonList(newPrefAgenciesStr),
          preferred_states: parseJsonList(newPrefStatesStr),
          auth_provider: String(webUser?.auth_provider || "email"),
          is_staff: Boolean(user.is_staff),
          is_superuser: Boolean(user.is_superuser),
        });
      } catch (err: any) {
        console.error("Error in PATCH /api/auth/me:", err);
        return serverError(err);
      }
    }

    // NDPA 2023 s.25 self-service account deletion (non-staff accounts only).
    if (method === "DELETE" && pathname !== "/api/v1/admin/auth/me") {
      try {
        const authUser = await getAuthUser(request);
        if (!authUser) {
          return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
        }
        const userRes = await client.execute({
          sql: "SELECT id, email, is_staff, is_superuser FROM auth_user WHERE id = ? LIMIT 1",
          args: [authUser.id],
        });
        const target = userRes.rows[0] as any;
        if (!target) {
          return jsonResponse({ detail: "User not found." }, 404);
        }
        if (target.is_staff === 1 || target.is_staff === true || target.is_superuser === 1 || target.is_superuser === true) {
          return jsonResponse({ detail: "Staff and administrator accounts cannot be self-deleted from the applicant dashboard." }, 403);
        }
        const existingTables = new Set(
          ((await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'").catch(() => ({ rows: [] }))).rows as any[]).map((r) => String(r.name)),
        );
        const deletes: { sql: string; args: any[] }[] = [
          { sql: "DELETE FROM keyword_subscriptions WHERE LOWER(email) = LOWER(?)", args: [target.email] },
        ];
        if (existingTables.has("email_deliveries")) {
          deletes.push({ sql: "DELETE FROM email_deliveries WHERE LOWER(email) = LOWER(?)", args: [target.email] });
        }
        if (existingTables.has("web_users_saved_jobs")) {
          deletes.push({ sql: "DELETE FROM web_users_saved_jobs WHERE webuser_id IN (SELECT id FROM web_users WHERE user_id = ?)", args: [authUser.id] });
        }
        if (existingTables.has("web_notifications")) {
          deletes.push({ sql: "DELETE FROM web_notifications WHERE user_id = ?", args: [authUser.id] });
        }
        if (existingTables.has("push_subscriptions")) {
          deletes.push({ sql: "DELETE FROM push_subscriptions WHERE user_id IN (SELECT id FROM web_users WHERE user_id = ?)", args: [authUser.id] });
        }
        if (existingTables.has("web_users")) {
          deletes.push({ sql: "DELETE FROM web_users WHERE user_id = ?", args: [authUser.id] });
        }
        if (existingTables.has("auth_sessions")) {
          deletes.push({ sql: "DELETE FROM auth_sessions WHERE user_id = ?", args: [authUser.id] });
        }
        deletes.push({ sql: "DELETE FROM auth_user WHERE id = ?", args: [authUser.id] });
        await client.batch(deletes);
        await recordAdminAudit("USER_SELF_DELETED", `web_user:${authUser.id}`, authUser.username, clientIp(request));
        return jsonResponseWithCookies(
          { ok: true, detail: "Your account and associated data have been permanently deleted." },
          200,
          buildClearPublicSessionCookies(isSecureRequest(request)),
        );
      } catch (err: any) {
        console.error("Error in DELETE /api/auth/me:", err);
        return serverError(err);
      }
    }
  }

  // 8.6b NDPA 2023 s.25 Data Portability Export (GET /api/auth/me/export)
  if (
    (pathname === "/api/auth/me/export" || pathname === "/api/v1/auth/me/export") &&
    method === "GET"
  ) {
    try {
      const authUser = await getAuthUser(request);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }
      const userRes = await client.execute({
        sql: "SELECT id, username, email, first_name, last_name, date_joined, last_login FROM auth_user WHERE id = ? LIMIT 1",
        args: [authUser.id],
      });
      const user: any = userRes.rows[0];
      if (!user) return jsonResponse({ detail: "User not found." }, 404);
      const webUser: any = await getOrCreateWebUser(Number(user.id), String(user.email));

      const [savedRes, watchersRes, notifRes] = await Promise.all([
        client.execute({
          sql: `SELECT a.id, a.title, a.deadline, a.closing_date, a.source_url, ag.name as agency_name, ag.acronym as agency_acronym
                FROM web_users_saved_jobs s
                JOIN alerts a ON s.alert_id = a.id
                LEFT JOIN agencies ag ON a.agency_id = ag.id
                WHERE s.webuser_id = ?
                ORDER BY s.id DESC`,
          args: [webUser.id],
        }).catch(() => ({ rows: [] as any[] })),
        client.execute({
          sql: "SELECT id, query_text as keyword, is_active, created_at FROM keyword_subscriptions WHERE LOWER(email) = LOWER(?) ORDER BY id DESC",
          args: [user.email],
        }).catch(() => ({ rows: [] as any[] })),
        client.execute({
          sql: "SELECT id, title, body, notification_type, target_url, is_read, created_at FROM web_notifications WHERE user_id = ? ORDER BY id DESC LIMIT 200",
          args: [authUser.id],
        }).catch(() => ({ rows: [] as any[] })),
      ]);

      return jsonResponse({
        exported_at: new Date().toISOString(),
        service: "RecruitmentAlert (https://www.recruitmentalert.com.ng)",
        profile: {
          email: String(user.email),
          first_name: String(user.first_name || ""),
          last_name: String(user.last_name || ""),
          phone: String(webUser?.phone || ""),
          auth_provider: String(webUser?.auth_provider || "email"),
          date_joined: user.date_joined || null,
          last_login: user.last_login || null,
        },
        saved_jobs: (savedRes.rows as any[]).map((r) => ({
          ref: formatRef(Number(r.id)),
          title: String(r.title || ""),
          agency: String(r.agency_name || ""),
          acronym: String(r.agency_acronym || ""),
          deadline: r.deadline || r.closing_date || null,
          source_url: r.source_url || null,
        })),
        keyword_alerts: (watchersRes.rows as any[]).map((r) => ({
          keyword: String(r.keyword || ""),
          is_active: Boolean(r.is_active),
          created_at: r.created_at || null,
        })),
        notifications: (notifRes.rows as any[]).map((r) => ({
          title: String(r.title || ""),
          body: String(r.body || ""),
          type: String(r.notification_type || ""),
          target_url: r.target_url || null,
          is_read: Boolean(r.is_read),
          created_at: r.created_at || null,
        })),
      });
    } catch (err: any) {
      console.error("Error in GET /api/auth/me/export:", err);
      return serverError(err);
    }
  }

  // 8.6c Password Reset Request & Confirm (stateless 30-min HMAC tokens bound to token_version)
  if (
    (pathname === "/api/auth/password-reset/request" || pathname === "/api/v1/auth/password-reset/request") &&
    method === "POST"
  ) {
    try {
      const ip = clientIp(request);
      if (await checkPersistentRateLimit(`pwreset_ip|${ip}`, 5, 15 * 60 * 1000)) {
        return jsonResponse({ ok: false, detail: "Too many password reset requests. Please try again in 15 minutes." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      if (!isValidEmail(email)) {
        return jsonResponse({ ok: false, detail: "Please enter a valid email address." }, 400);
      }
      if (!String(process.env.RESEND_API_KEY || "").trim()) {
        return jsonResponse(
          {
            ok: false,
            detail: "Automated password reset email is temporarily unavailable. Contact contact@recruitmentalert.com.ng and we will help recover your account.",
          },
          503,
        );
      }
      const genericOk = {
        ok: true,
        detail: "If an account matches that email, a password reset link has been sent. Check your inbox and spam folder (valid for 30 minutes).",
      };
      if (rateLimited(`pwreset_email|${email}`, 3, 15 * 60 * 1000)) {
        return jsonResponse(genericOk);
      }

      const hasVer = await ensureAuthTokenVersionColumn();
      const userRes = await client.execute({
        sql: "SELECT id, email, is_active, is_staff, is_superuser, token_version FROM auth_user WHERE LOWER(email) = ? LIMIT 1",
        args: [email],
      });
      const user = userRes.rows[0] as any;
      if (user && user.is_active !== 0 && !user.is_staff && !user.is_superuser) {
        const ver = hasVer ? Number(user.token_version || 0) : 0;
        const resetToken = createPasswordResetToken(Number(user.id), ver);
        const resetUrl = `${SITE_ORIGIN}/forgot-password?token=${encodeURIComponent(resetToken)}`;
        await sendPasswordResetEmail(String(user.email), resetUrl).catch((err) => {
          console.warn("Password reset email failed:", err);
        });
      }
      return jsonResponse(genericOk);
    } catch (err: any) {
      console.error("Error in POST /api/auth/password-reset/request:", err);
      return serverError(err);
    }
  }

  if (
    (pathname === "/api/auth/password-reset/confirm" || pathname === "/api/v1/auth/password-reset/confirm") &&
    method === "POST"
  ) {
    try {
      const ip = clientIp(request);
      if (rateLimited(`pwreset_confirm|${ip}`, 10, 15 * 60 * 1000)) {
        return jsonResponse({ ok: false, detail: "Too many reset attempts. Please wait a few minutes." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const token = String(body.token || "").trim();
      const newPassword = String(body.new_password || "");
      if (!token) {
        return jsonResponse({ ok: false, detail: "Missing reset token. Please request a new reset link." }, 400);
      }
      if (newPassword.length < 8 || !/\d/.test(newPassword)) {
        return jsonResponse({ ok: false, detail: "New password must be at least 8 characters and include at least 1 number." }, 400);
      }
      if (newPassword.length > 128) {
        return jsonResponse({ ok: false, detail: "Password must be at most 128 characters long." }, 400);
      }
      const payload = verifyPasswordResetToken(token);
      if (!payload) {
        return jsonResponse({ ok: false, detail: "This reset link is invalid or has expired. Please request a new link." }, 400);
      }
      const hasVer = await ensureAuthTokenVersionColumn();
      const userRes = await client.execute({
        sql: "SELECT id, username, is_active, is_staff, is_superuser, token_version FROM auth_user WHERE id = ? LIMIT 1",
        args: [payload.uid],
      });
      const user = userRes.rows[0] as any;
      if (!user || user.is_active === 0 || user.is_staff || user.is_superuser) {
        return jsonResponse({ ok: false, detail: "This reset link is invalid or has expired." }, 400);
      }
      if (hasVer && Number(user.token_version || 0) !== payload.ver) {
        return jsonResponse({ ok: false, detail: "This reset link has already been used or superseded. Please request a new link." }, 400);
      }
      const newHash = await hashPassword(newPassword);
      const nextVersion = Number(user.token_version || 0) + 1;
      if (hasVer) {
        await client.execute({
          sql: "UPDATE auth_user SET password = ?, token_version = ? WHERE id = ?",
          args: [newHash, nextVersion, user.id],
        });
      } else {
        await client.execute({
          sql: "UPDATE auth_user SET password = ? WHERE id = ?",
          args: [newHash, user.id],
        });
      }
      await recordAdminAudit("PASSWORD_RESET", `user:${user.id}`, String(user.username || user.id), ip);
      return jsonResponse({ ok: true, detail: "Your password has been updated. You can now sign in." });
    } catch (err: any) {
      console.error("Error in POST /api/auth/password-reset/confirm:", err);
      return serverError(err);
    }
  }

  // 8.6d Public Contact & Scam Report Form Submission
  if (pathname === "/api/v1/contact" && method === "POST") {
    try {
      const ip = clientIp(request);
      if (await checkPersistentRateLimit(`contact|${ip}`, 5, 15 * 60 * 1000)) {
        return jsonResponse({ ok: false, detail: "Too many messages submitted recently. Please wait 15 minutes or email contact@recruitmentalert.com.ng directly." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim().slice(0, 120);
      const email = String(body.email || "").trim().toLowerCase().slice(0, 160);
      const department = String(body.department || "Enquiry").trim().slice(0, 80);
      const subject = String(body.subject || "").trim().slice(0, 180);
      const message = String(body.message || "").trim().slice(0, 4000);

      if (!name || !subject || !message) {
        return jsonResponse({ ok: false, detail: "Name, subject, and message are required." }, 400);
      }
      if (!isValidEmail(email)) {
        return jsonResponse({ ok: false, detail: "Please enter a valid reply email address." }, 400);
      }

      const emailRes = await sendContactEmail({ name, email, department, subject, message });
      await recordAdminAudit(
        "CONTACT_SUBMITTED",
        `[${department}] ${subject} (from ${email})`.slice(0, 240),
        name.slice(0, 60),
        ip,
      );
      return jsonResponse({
        ok: true,
        emailed: emailRes.sent,
        detail: emailRes.sent
          ? "Message delivered to the RecruitmentAlert review desk."
          : "Message logged by RecruitmentAlert.",
      });
    } catch (err: any) {
      console.error("Error in POST /api/v1/contact:", err);
      return serverError(err);
    }
  }

  // 8.7 Change Password
  if (
    (pathname === "/api/auth/password/change" || pathname === "/api/v1/auth/password/change" || pathname === "/api/v1/auth/change-password") &&
    method === "POST"
  ) {
    try {
      const authUser = (await getAuthUser(request, "admin")) || (await getAuthUser(request, "public"));
      if (!authUser) return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      if (rateLimited(`pwchange|${authUser.id}`, 10, 15 * 60 * 1000)) {
        return jsonResponse({ detail: "Too many password change attempts. Please try again later." }, 429);
      }
      const body = await request.json().catch(() => ({}));
      const oldPassword = String(body.old_password || "");
      const newPassword = String(body.new_password || "");

      if (!oldPassword || !newPassword) {
        return jsonResponse({ detail: "Both old and new passwords are required." }, 400);
      }
      if (oldPassword.length > 128 || newPassword.length > 128) {
        return jsonResponse({ detail: "Password must be at most 128 characters long." }, 400);
      }
      if (authUser.isStaff) {
        const staffPwCheck = validateStaffPassword(newPassword);
        if (!staffPwCheck.ok) {
          return jsonResponse({ detail: staffPwCheck.error }, 400);
        }
      } else if (newPassword.length < 8 || !/\d/.test(newPassword)) {
        return jsonResponse({ detail: "New password must be at least 8 characters and include at least 1 number." }, 400);
      }

      const hasVer = await ensureAuthTokenVersionColumn();
      const userRes = await client.execute({
        sql: "SELECT * FROM auth_user WHERE id = ? LIMIT 1",
        args: [authUser.id],
      });
      const user: any = userRes.rows[0];
      if (!user) {
        return jsonResponse({ detail: "User not found." }, 404);
      }

      const isOldValid = await verifyPassword(oldPassword, String(user.password || ""));
      if (!isOldValid) {
        return jsonResponse({ detail: "Current password is incorrect." }, 400);
      }

      const newHash = await hashPassword(newPassword);
      const nextVersion = Number(user.token_version || 0) + 1;
      if (hasVer) {
        await client.execute({
          sql: "UPDATE auth_user SET password = ?, token_version = ? WHERE id = ?",
          args: [newHash, nextVersion, user.id],
        });
      } else {
        await client.execute({
          sql: "UPDATE auth_user SET password = ? WHERE id = ?",
          args: [newHash, user.id],
        });
      }
      await recordAdminAudit("PASSWORD_CHANGED", `user:${user.id}`, authUser.username, clientIp(request));

      if (authUser.isStaff) {
        await ensureAdminSecurityTables();
        await client.execute({
          sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
          args: [user.id],
        }).catch(() => {});
        const session = await createTrackedAdminSession({ ...user, token_version: hasVer ? nextVersion : 0 }, request);
        return jsonResponseWithCookies(
          {
            detail: "Password changed successfully. Previous sessions have been invalidated.",
            access: session.access,
          },
          200,
          [...session.cookies, buildClearAdminStepUpCookie(isSecureRequest(request))],
        );
      }

      await ensureAdminSecurityTables();
      await client.execute({ sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL", args: [user.id] });
      const session = await createTrackedSession({ ...user, token_version: nextVersion }, request, "public");
      return jsonResponseWithCookies({ detail: "Password changed successfully. Previous sessions have been invalidated.", access: session.access }, 200, session.cookies);
    } catch (err: any) {
      console.error("Error in /api/auth/password/change:", err);
      return serverError(err);
    }
  }

  // 8.7a My Keyword Watchers
// List the signed-in user's own keyword subscriptions, and remove one.
if (
  (pathname === "/api/v1/me/keyword-watchers" ||
    pathname === "/api/me/keyword-watchers") &&
  method === "GET"
) {
  try {
    const authUser = await getAuthUser(request);
    if (!authUser) {
      return jsonResponse(
        { detail: "Authentication credentials were not provided." },
        401,
      );
    }
    const email = String(authUser.email || "").toLowerCase();
    const rowsRes = await client.execute({
      sql: "SELECT id, email, query_text, is_active, created_at FROM keyword_subscriptions WHERE LOWER(email) = ? ORDER BY id DESC",
      args: [email],
    });
    const watchers = rowsRes.rows.map((row: any) => ({
      id: Number(row.id),
      keyword: String(row.query_text || ""),
      is_active: Number(row.is_active) === 1,
      created_at: row.created_at || null,
    }));
    return jsonResponse(watchers);
  } catch (err: any) {
    console.error("Error in GET /api/v1/me/keyword-watchers:", err);
    return serverError(err);
  }
}
if (
  (pathname.startsWith("/api/v1/me/keyword-watchers/") ||
    pathname.startsWith("/api/me/keyword-watchers/")) &&
  method === "DELETE"
) {
  try {
    const authUser = await getAuthUser(request);
    if (!authUser) {
      return jsonResponse(
        { detail: "Authentication credentials were not provided." },
        401,
      );
    }
    const email = String(authUser.email || "").toLowerCase();
    const idRaw = pathname.split("/").filter(Boolean).pop() || "";
    if (!/^[1-9]\d*$/.test(idRaw)) {
      return jsonResponse({ detail: "Invalid keyword watcher." }, 400);
    }
    const id = parseInt(idRaw, 10);
    const found = await client.execute({
      sql: "SELECT id FROM keyword_subscriptions WHERE id = ? AND LOWER(email) = ? LIMIT 1",
      args: [id, email],
    });
    if (found.rows.length === 0) {
      return jsonResponse({ detail: "Keyword watcher not found." }, 404);
    }
    await client.execute({
      sql: "DELETE FROM keyword_subscriptions WHERE id = ? AND LOWER(email) = ?",
      args: [id, email],
    });
    return jsonResponse({ detail: "Keyword alert removed." });
  } catch (err: any) {
    console.error("Error in DELETE /api/v1/me/keyword-watchers:", err);
    return serverError(err);
  }
}
// 8.8 Saved Jobs
  if ((pathname === "/api/v1/me/saved-jobs" || pathname === "/api/me/saved-jobs") && method === "GET") {
    try {
      const authUser = await getAuthUser(request);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }
      const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
      const savedRes = await client.execute({
        sql: `SELECT s.id as saved_id, a.*, ag.name as agency_name, ag.acronym as agency_acronym, ag.slug as agency_slug, ag.category as agency_category, p.status as portal_status, p.last_checked_at as portal_last_checked, p.uptime_percentage as portal_uptime
              FROM web_users_saved_jobs s
              JOIN alerts a ON s.alert_id = a.id
              LEFT JOIN agencies ag ON a.agency_id = ag.id
              LEFT JOIN portals p ON a.portal_id = p.id
              WHERE s.webuser_id = ? AND a.status = 'APPROVED'
              ORDER BY s.id DESC`,
        args: [webUser.id],
      });
      const results = savedRes.rows.map((row: any) => ({
        ref: formatRef(Number(row.id)),
        title: String(row.title || "Job Alert"),
        agency_name: String(row.agency_name || "Federal Agency"),
        agency_acronym: String(row.agency_acronym || "MDA"),
        agency_slug: String(row.agency_slug || "mda"),
        deadline: String(row.deadline || "Open until filled"),
        status: publicJobStatus({ eventType: row.event_type, closingDate: row.closing_date, trustScore: Number(row.trust_score || 0), status: row.status, isVerified: row.is_verified, verifiedAt: row.verified_at, sourceUrl: row.source_url }) as any,
        positions: String(row.positions || "Positions Available"),
        published_at: String(row.created_at || new Date().toISOString()),
        category: String(row.agency_category || "General"),
        location_state: String(row.location_state || "Federal"),
        location: row.location ? String(row.location) : null,
        closing_date: isoClosingDate(row.closing_date),
        closing_date_text: closingDateText(row.closing_date),
        official_url: String(row.source_url || ""),
        portal_status: normalizePortalStatus({ status: row.portal_status, lastCheckedAt: row.portal_last_checked || null }),
        portal_last_checked: row.portal_last_checked || null,
        portal_uptime_percent: row.portal_last_checked ? (row.portal_uptime ?? null) : null,
        confidence_score: row.trust_score ?? null,
      }));
      return jsonResponse(results);
    } catch (err: any) {
      console.error("Error in GET /api/v1/me/saved-jobs:", err);
      return serverError(err);
    }
  }

  if ((pathname === "/api/v1/me/saved-jobs" || pathname === "/api/me/saved-jobs") && method === "POST") {
    try {
      const authUser = await getAuthUser(request);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }
      const body = await request.json().catch(() => ({}));
      const ref = String(body.ref || "");
      const alertId = parseRef(ref);
      if (!alertId) {
        return jsonResponse({ detail: "Invalid job reference." }, 400);
      }
      const alertCheck = await client.execute({
        sql: "SELECT id FROM alerts WHERE id = ? AND status = 'APPROVED' LIMIT 1",
        args: [alertId],
      });
      if (alertCheck.rows.length === 0) {
        return jsonResponse({ detail: "Job alert not found." }, 404);
      }
      const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
      const existing = await client.execute({
        sql: "SELECT id FROM web_users_saved_jobs WHERE webuser_id = ? AND alert_id = ? LIMIT 1",
        args: [webUser.id, alertId],
      });
      if (existing.rows.length === 0) {
        await client.execute({
          sql: "INSERT INTO web_users_saved_jobs (webuser_id, alert_id) VALUES (?, ?)",
          args: [webUser.id, alertId],
        });
      }
      return jsonResponse({ detail: "Job saved successfully.", ref }, 201);
    } catch (err: any) {
      console.error("Error in POST /api/v1/me/saved-jobs:", err);
      return serverError(err);
    }
  }

  if (
    (pathname.startsWith("/api/v1/me/saved-jobs/") || pathname.startsWith("/api/me/saved-jobs/")) &&
    method === "DELETE"
  ) {
    try {
      const authUser = await getAuthUser(request);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }
      const refPart = pathname.replace(/^\/api\/(v1\/)?me\/saved-jobs\//, "").split("/")[0].trim();
      const alertId = parseRef(refPart);
      if (!alertId) {
        return jsonResponse({ detail: "Invalid job reference." }, 400);
      }
      const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
      await client.execute({
        sql: "DELETE FROM web_users_saved_jobs WHERE webuser_id = ? AND alert_id = ?",
        args: [webUser.id, alertId],
      });
      return jsonResponse({ detail: "Job removed from saved list.", ref: refPart });
    } catch (err: any) {
      console.error("Error in DELETE /api/v1/me/saved-jobs:", err);
      return serverError(err);
    }
  }

  // 8.9 Dashboard Notifications
  if (
    (pathname === "/api/v1/notifications" || pathname === "/api/notifications") &&
    method === "GET"
  ) {
    try {
      const [, authUser] = await Promise.all([ensureWebTables(), getAuthUser(request)]);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }

      const unreadOnly = url.searchParams.get("unread") === "true";
      const pageParsed = parseInt(url.searchParams.get("page") || "1", 10);
      const sizeParsed = parseInt(url.searchParams.get("page_size") || "50", 10);
      const page = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1;
      const pageSize = Number.isFinite(sizeParsed) && sizeParsed > 0 ? Math.min(100, sizeParsed) : 50;
      const offset = (page - 1) * pageSize;

      const countSql = unreadOnly
        ? "SELECT count(*) as total, count(case when is_read = 0 then 1 end) as unread FROM web_notifications WHERE user_id = ? AND is_read = 0"
        : "SELECT count(*) as total, count(case when is_read = 0 then 1 end) as unread FROM web_notifications WHERE user_id = ?";

      const itemsSql = unreadOnly
        ? `SELECT * FROM web_notifications WHERE user_id = ? AND is_read = 0 ORDER BY id DESC LIMIT ? OFFSET ?`
        : `SELECT * FROM web_notifications WHERE user_id = ? ORDER BY id DESC LIMIT ? OFFSET ?`;

      const [countsRes, itemsRes] = await Promise.all([
        client.execute({
          sql: countSql,
          args: [authUser.id],
        }),
        client.execute({
          sql: itemsSql,
          args: [authUser.id, pageSize, offset],
        }),
      ]);
      const total = Number(countsRes.rows[0]?.total || 0);
      const unread = Number(countsRes.rows[0]?.unread || 0);

      const results = itemsRes.rows.map((r: any) => ({
        id: Number(r.id),
        title: String(r.title || ""),
        body: String(r.body || ""),
        notification_type: String(r.notification_type || "NEW_JOB"),
        target_url: String(r.target_url || ""),
        is_read: Boolean(r.is_read),
        created_at: String(r.created_at || new Date().toISOString()),
      }));

      return jsonResponse({
        count: total,
        unread_count: unread,
        page,
        page_size: pageSize,
        results,
      });
    } catch (err: any) {
      console.error("Error in GET /api/v1/notifications:", err);
      return jsonResponse({ error: "Failed to fetch notifications" }, 500);
    }
  }

  if (
    (pathname === "/api/v1/notifications/read-all" || pathname === "/api/notifications/read-all") &&
    method === "POST"
  ) {
    try {
      await ensureWebTables();
      const authUser = await getAuthUser(request);
      if (!authUser) {
        return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
      }
      const updateRes = await client.execute({
        sql: "UPDATE web_notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0",
        args: [authUser.id],
      });
      return jsonResponse({ detail: "All notifications marked as read.", updated_count: Number(updateRes.rowsAffected || 0) });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (
    (pathname.startsWith("/api/v1/notifications/") || pathname.startsWith("/api/notifications/"))
  ) {
    const rawPath = pathname.replace(/^\/api\/(v1\/)?notifications\//, "");
    const parts = rawPath.split("/").filter(Boolean);
    const id = parseInt(parts[0], 10);

    if (!isNaN(id)) {
      if (parts[1] === "read" && method === "POST") {
        try {
          await ensureWebTables();
          const authUser = await getAuthUser(request);
          if (!authUser) {
            return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
          }
          await client.execute({
            sql: "UPDATE web_notifications SET is_read = 1 WHERE id = ? AND user_id = ?",
            args: [id, authUser.id],
          });
          return jsonResponse({ detail: "Notification marked as read.", id });
        } catch (err: any) {
          return serverError(err);
        }
      }

      if (method === "DELETE") {
        try {
          await ensureWebTables();
          const authUser = await getAuthUser(request);
          if (!authUser) {
            return jsonResponse({ detail: "Authentication credentials were not provided." }, 401);
          }
          await client.execute({
            sql: "DELETE FROM web_notifications WHERE id = ? AND user_id = ?",
            args: [id, authUser.id],
          });
          return jsonResponse({ detail: "Notification deleted.", id });
        } catch (err: any) {
          return serverError(err);
        }
      }
    }
  }

  // 8.10 Web Push Subscriptions
  if (
    (pathname === "/api/v1/push/vapid-key" || pathname === "/api/push/vapid-key") &&
    method === "GET"
  ) {
    if (!process.env.VAPID_PUBLIC_KEY) {
      return jsonResponse({ error: "Push notifications are not configured" }, 503);
    }
    return jsonResponse({ public_key: process.env.VAPID_PUBLIC_KEY });
  }

  if (
    (pathname === "/api/v1/push/subscribe" || pathname === "/api/push/subscribe") &&
    method === "POST"
  ) {
    try {
      if (rateLimited(`pushsub|${clientIp(request)}`, 20, 60 * 60 * 1000)) {
        return jsonResponse({ detail: "Too many requests. Please try again later." }, 429);
      }
      const authUser = await getAuthUser(request);
      if (!authUser) return jsonResponse({ detail: "Authentication required." }, 401);
      const body = await request.json().catch(() => ({}));
      const endpoint = String(body.endpoint || "").trim();
      const p256dh = String(body.keys?.p256dh || "").trim();
      const auth = String(body.keys?.auth || "").trim();
      const userAgent = (request.headers.get("user-agent") || "Browser").slice(0, 300);

      if (!isSafePushEndpoint(endpoint) || !p256dh || p256dh.length > 256 || !auth || auth.length > 128) {
        return jsonResponse({ detail: "Invalid push subscription payload." }, 400);
      }

      await ensureWebTables();
      let webUserId: number | null = null;
      if (authUser) {
        const webUser: any = await getOrCreateWebUser(authUser.id, authUser.email);
        webUserId = webUser?.id ? Number(webUser.id) : null;
      }

      const existing = await client.execute({
        sql: "SELECT user_id FROM push_subscriptions WHERE endpoint = ? LIMIT 1",
        args: [endpoint],
      });
      if (existing.rows.length > 0 && existing.rows[0].user_id != null && Number(existing.rows[0].user_id) !== webUserId) {
        return jsonResponse({ detail: "Subscription already linked to another account." }, 403);
      }

      const subCount = await client.execute({ sql: "SELECT COUNT(*) AS c FROM push_subscriptions WHERE user_id = ? AND is_active = 1", args: [webUserId] });
      if (Number((subCount.rows[0] as any)?.c || 0) >= 10 && existing.rows.length === 0) return jsonResponse({ detail: "Push subscription limit reached." }, 400);
      if (Math.random() < 0.01) await client.execute("DELETE FROM push_subscriptions WHERE is_active = 0 AND updated_at < datetime('now','-180 days')").catch(() => {});
      await client.execute({
        sql: `INSERT INTO push_subscriptions (endpoint, p256dh, auth, is_active, user_agent, created_at, updated_at, user_id)
              VALUES (?, ?, ?, 1, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ?)
              ON CONFLICT(endpoint) DO UPDATE SET 
                p256dh = excluded.p256dh,
                auth = excluded.auth,
                is_active = 1,
                updated_at = CURRENT_TIMESTAMP,
                user_id = COALESCE(excluded.user_id, push_subscriptions.user_id)`,
        args: [endpoint, p256dh, auth, userAgent, webUserId],
      });
      return jsonResponse({ detail: "Subscribed to push notifications." });
    } catch (err: any) {
      console.error("Error in /push/subscribe:", err);
      return serverError(err);
    }
  }


  // Notification proof counts: web_notifications rows per alert plus the
  // active-user total they should reach after dispatch. Admin UI shows no
  // count, so this is how a dispatch is verified after Edit Save/publish.
  if (pathname === "/api/v1/admin/notifications/counts" && method === "GET") {
    try {
      await ensureNotificationTables();
      const ids = String(url.searchParams.get("alert_ids") || "")
        .split(",")
        .map((v) => parseInt(v.trim(), 10))
        .filter((v) => Number.isFinite(v) && v > 0)
        .slice(0, 100);
      const active = await client.execute("SELECT count(*) AS c FROM auth_user WHERE is_active = 1");
      const counts: Record<string, number> = {};
      for (const id of ids) counts[String(id)] = 0;
      if (ids.length > 0) {
        const placeholders = ids.map(() => "?").join(",");
        const rows = await client.execute({
          sql: `SELECT alert_id, count(*) AS c, count(DISTINCT user_id) AS users FROM web_notifications WHERE alert_id IN (${placeholders}) GROUP BY alert_id`,
          args: ids,
        });
        for (const row of rows.rows as any[]) counts[String(row.alert_id)] = Number(row.c || 0);
      }
      return jsonResponse({ active_users: Number((active.rows[0] as any)?.c || 0), counts });
    } catch (err: any) { return serverError(err); }
  }

  // Retry queued/failed job-alert emails (e.g. after RESEND_API_KEY is set).
  if (pathname === "/api/v1/admin/notifications/retry-email" && method === "POST") {
    try {
      await ensureNotificationTables();
      const emailDigestSetting = await settingsFlagsStore
        .getSetting("notifications.email_digest_enabled")
        .catch(() => null);
      const drain = await drainNotificationQueue(client, {
        limit: 100,
        emailDigestEnabled: emailDigestSetting?.value !== false,
        unsubscribeUrlBuilder: buildUnsubscribeUrl,
        actor: currentStaffAuth?.username || "admin",
        ipAddress: clientIp(request),
      });
      return jsonResponse({
        detail: drain.emailConfigured
          ? "Email retry complete."
          : "RESEND_API_KEY not configured; deliveries remain paused.",
        attempted: drain.attempted,
        sent: drain.sent,
        failed: drain.failed,
        dead_lettered: drain.deadLettered,
        paused: drain.paused,
        email_configured: drain.emailConfigured,
      });
    } catch (err: any) { return serverError(err); }
  }

  // ─── 8d. Admin Notification Queue, Telegram Queue & Social Drafts (Phase 3 Gate 3) ───
  if (pathname === "/api/v1/admin/notifications/queue" && method === "GET") {
    try {
      await ensureNotificationTables();
      const statusParam = String(url.searchParams.get("status") || "all");
      const channelParam = String(url.searchParams.get("channel") || "all");
      const limitParam = Number(url.searchParams.get("limit") || "50");
      const data = await listNotificationQueueAndStats(client, {
        status: statusParam,
        channel: channelParam,
        limit: limitParam,
        offset: Number(url.searchParams.get("offset") || "0"),
      });
      const emailDigestSetting = await settingsFlagsStore
        .getSetting("notifications.email_digest_enabled")
        .catch(() => null);
      return jsonResponse({
        ...data,
        posture: {
          resend_configured: Boolean(String(process.env.RESEND_API_KEY || "").trim()),
          email_digest_enabled: emailDigestSetting?.value !== false,
          telegram_configured: Boolean(bot && process.env.TELEGRAM_CHANNEL_ID),
        },
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/notifications/queue/drain" && method === "POST") {
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const emailDigestSetting = await settingsFlagsStore
        .getSetting("notifications.email_digest_enabled")
        .catch(() => null);
      const drain = await drainNotificationQueue(client, {
        limit: Number(body.limit ?? 50),
        alertId: body.alert_id ? Number(body.alert_id) : undefined,
        emailDigestEnabled: emailDigestSetting?.value !== false,
        unsubscribeUrlBuilder: buildUnsubscribeUrl,
        actor: currentStaffAuth?.username || "admin",
        ipAddress: clientIp(request),
      });
      return jsonResponse({
        detail: drain.emailConfigured
          ? "Notification queue drain completed."
          : "RESEND_API_KEY not configured; email deliveries paused cleanly.",
        ...drain,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/notifications\/queue\/(\d+)\/retry$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/notifications\/queue\/(\d+)\/retry$/)![1], 10);
    try {
      await ensureNotificationTables();
      const updated = await retryNotificationDelivery(
        client,
        id,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ detail: "Delivery re-queued for retry.", delivery: updated });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Notification Templates, Preview & Controlled Test-Send (Phase 4 Gate 3)
  if (pathname === "/api/v1/admin/notifications/templates" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const templates = await listNotificationTemplates(client);
      return jsonResponse({
        templates,
        channels: TEMPLATE_CHANNELS,
        resend_configured: Boolean(String(process.env.RESEND_API_KEY || "").trim()),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/notifications/templates/preview" && method === "POST") {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const channelRaw = String(body.channel || "in_app").trim();
      if (!(TEMPLATE_CHANNELS as readonly string[]).includes(channelRaw)) {
        return jsonResponse({ error: "Invalid template channel." }, 400);
      }
      const rendered = renderNotificationTemplate(
        {
          channel: channelRaw as (typeof TEMPLATE_CHANNELS)[number],
          subject_template: String(body.subject_template || ""),
          body_template: String(body.body_template || ""),
        },
        (body.vars as Record<string, string>) || {},
      );
      return jsonResponse({ ok: true, rendered });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/notifications/templates/test-send" && method === "POST") {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const actor = currentStaffAuth?.username || "admin";
    try {
      await ensurePhase4Schema();
      const dryRun = body.dry_run !== false;
      const resendReady = Boolean(String(process.env.RESEND_API_KEY || "").trim());
      const res = await testSendNotificationTemplate(client, {
        templateKey: String(body.template_key || "").trim(),
        recipientEmail: body.recipient_email ? String(body.recipient_email) : undefined,
        overrideSubjectTemplate:
          dryRun && body.subject_template !== undefined ? String(body.subject_template) : undefined,
        overrideBodyTemplate:
          dryRun && body.body_template !== undefined ? String(body.body_template) : undefined,
        sampleVars: (body.vars as Record<string, string>) || {},
        dryRun,
        sendEmailImpl: resendReady ? sendPlainTestEmail : undefined,
      });
      await recordAdminAudit(
        "NOTIFICATION_TEMPLATE_TEST_SEND",
        `key=${body.template_key} mode=${res.mode}`,
        actor,
        clientIp(request),
        { entityType: "notification_template", entityId: String(body.template_key || "") },
      );
      return jsonResponse(res);
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/notifications\/templates\/[^/]+$/.test(pathname) && method === "PATCH") {
    const tplKey = decodeURIComponent(pathname.split("/").pop() || "");
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const actor = currentStaffAuth?.username || "admin";
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateNotificationTemplate(client, tplKey, body, actor);
      await recordAdminAudit(
        "NOTIFICATION_TEMPLATE_UPDATED",
        `key=${tplKey}`,
        actor,
        clientIp(request),
        {
          entityType: "notification_template",
          entityId: tplKey,
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, template: after });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/telegram-queue" && method === "GET") {
    try {
      await ensureNotificationTables();
      const statusParam = String(url.searchParams.get("status") || "all");
      const limitParam = Number(url.searchParams.get("limit") || "50");
      const data = await listTelegramQueue(client, {
        status: statusParam,
        limit: limitParam,
        offset: Number(url.searchParams.get("offset") || "0"),
      });
      return jsonResponse({
        ...data,
        telegram_configured: Boolean(bot && process.env.TELEGRAM_CHANNEL_ID),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/telegram-queue" && method === "POST") {
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const alertId = Number(body.alert_id || 0);
      if (!Number.isInteger(alertId) || alertId <= 0) {
        return jsonResponse({ error: "Valid alert_id is required." }, 400);
      }
      const res = await createTelegramQueueDraft(client, {
        alertId,
        messageText: body.message_text !== undefined ? String(body.message_text) : undefined,
        channelHandle: body.channel_handle !== undefined ? String(body.channel_handle) : undefined,
        actor: currentStaffAuth?.username || "admin",
        actorId: currentStaffAuth?.id ?? null,
        ipAddress: clientIp(request),
      });
      return jsonResponse(
        {
          detail: res.created
            ? "Telegram draft created (pending administrator approval)."
            : "Existing Telegram queue item returned for this alert.",
          created: res.created,
          item: res.item,
        },
        res.created ? 201 : 200,
      );
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)$/)![1], 10);
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const updated = await updateTelegramQueueDraft(
        client,
        id,
        String(body.message_text || ""),
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ detail: "Telegram draft updated.", item: updated });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/approve$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/approve$/)![1], 10);
    try {
      await ensureNotificationTables();
      const updated = await approveTelegramQueueItem(
        client,
        id,
        currentStaffAuth?.username || "admin",
        currentStaffAuth?.id ?? null,
        clientIp(request),
      );
      return jsonResponse({ detail: "Telegram draft approved. Ready for explicit send.", item: updated });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/(send|retry)$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/(send|retry)$/)![1], 10);
    try {
      await ensureNotificationTables();
      const res = await sendTelegramQueueItem(client, id, currentStaffAuth?.username || "admin", {
        ipAddress: clientIp(request),
      });
      return jsonResponse(
        { detail: res.detail, sent: res.sent, already_sent: Boolean(res.alreadySent), item: res.item },
        res.sent ? 200 : 502,
      );
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/cancel$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/telegram-queue\/(\d+)\/cancel$/)![1], 10);
    try {
      await ensureNotificationTables();
      const updated = await cancelTelegramQueueItem(
        client,
        id,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ detail: "Telegram queue item cancelled.", item: updated });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/social-drafts" && method === "GET") {
    try {
      await ensureNotificationTables();
      const platformParam = String(url.searchParams.get("platform") || "all");
      const statusParam = String(url.searchParams.get("status") || "all");
      const limitParam = Number(url.searchParams.get("limit") || "50");
      const data = await listSocialDrafts(client, {
        platform: platformParam,
        status: statusParam,
        limit: limitParam,
        offset: Number(url.searchParams.get("offset") || "0"),
      });
      return jsonResponse(data);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/social-drafts/generate" && method === "POST") {
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const alertId = Number(body.alert_id || 0);
      if (!Number.isInteger(alertId) || alertId <= 0) {
        return jsonResponse({ error: "Valid alert_id is required." }, 400);
      }
      const platforms = Array.isArray(body.platforms)
        ? body.platforms.filter((p: unknown): p is SocialPlatform => p === "facebook" || p === "linkedin" || p === "x")
        : undefined;
      const verifiedThreshold = await getVerifiedTrustThreshold();
      const res = await generateSocialDrafts(client, {
        alertId,
        platforms,
        verifiedThreshold,
        actor: currentStaffAuth?.username || "admin",
        actorId: currentStaffAuth?.id ?? null,
        ipAddress: clientIp(request),
      });
      return jsonResponse(
        { detail: "Social drafts generated from verified alert fields (never auto-posted).", drafts: res.drafts },
        201,
      );
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/social-drafts" && method === "POST") {
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const alertId = Number(body.alert_id || 0);
      const platform = String(body.platform || "") as SocialPlatform;
      if (!Number.isInteger(alertId) || alertId <= 0) {
        return jsonResponse({ error: "Valid alert_id is required." }, 400);
      }
      if (platform !== "facebook" && platform !== "linkedin" && platform !== "x") {
        return jsonResponse({ error: "platform must be facebook, linkedin, or x." }, 400);
      }
      const draft = await createOrUpdateSocialDraft(client, {
        alertId,
        platform,
        copyText: String(body.copy_text || ""),
        verifiedThreshold: await getVerifiedTrustThreshold(),
        actor: currentStaffAuth?.username || "admin",
        actorId: currentStaffAuth?.id ?? null,
        ipAddress: clientIp(request),
      });
      return jsonResponse({ detail: "Social draft created.", draft }, 201);
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)$/)![1], 10);
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const existingRes = await client.execute({
        sql: "SELECT alert_id, platform FROM social_drafts WHERE id = ? LIMIT 1",
        args: [id],
      });
      const row = existingRes.rows[0] as Record<string, unknown> | undefined;
      if (!row) return jsonResponse({ error: "Social draft not found." }, 404);
      const draft = await createOrUpdateSocialDraft(client, {
        draftId: id,
        alertId: Number(row.alert_id),
        platform: String(row.platform) as SocialPlatform,
        copyText: String(body.copy_text || ""),
        verifiedThreshold: await getVerifiedTrustThreshold(),
        actor: currentStaffAuth?.username || "admin",
        actorId: currentStaffAuth?.id ?? null,
        ipAddress: clientIp(request),
      });
      return jsonResponse({ detail: "Social draft updated.", draft });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/approve$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/approve$/)![1], 10);
    try {
      await ensureNotificationTables();
      const draft = await approveSocialDraft(client, id, {
        verifiedThreshold: await getVerifiedTrustThreshold(),
        actor: currentStaffAuth?.username || "admin",
        actorId: currentStaffAuth?.id ?? null,
        ipAddress: clientIp(request),
      });
      return jsonResponse({ detail: "Social draft approved for manual posting.", draft });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/reject$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/reject$/)![1], 10);
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const draft = await rejectSocialDraft(
        client,
        id,
        String(body.reason || ""),
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ detail: "Social draft rejected.", draft });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/mark-posted$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/social-drafts\/(\d+)\/mark-posted$/)![1], 10);
    try {
      await ensureNotificationTables();
      const body = await request.json().catch(() => ({}));
      const draft = await markSocialDraftPosted(
        client,
        id,
        String(body.posted_url || ""),
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({ detail: "Posted social URL recorded.", draft });
    } catch (err: any) {
      if (err instanceof NotificationSocialError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // ─── 9. Admin Alerts Review Queue & Stats ──────────────────────────────────
  if (pathname === "/api/v1/admin/alerts/stats" && method === "GET") {
    try {
      return jsonResponse(await loadAdminAlertStats());
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/alerts" && method === "GET") {
    try {
      // Honour ?status= — the admin tabs each ask for one status and
      // must never receive every alert (bug seen 2026-12-12: all five
      // tabs listed the same 7 approved jobs).
      const statusFilter = (url.searchParams.get("status") || "").toUpperCase().trim();
      const validStatuses = ["PENDING", "APPROVED", "REJECTED", "HELD", "SUPERSEDED"];
      if (statusFilter && statusFilter !== "ALL" && !validStatuses.includes(statusFilter)) {
        return jsonResponse({ error: `Unknown alert status: ${statusFilter}` }, 400);
      }
      const agencyFilter = (url.searchParams.get("agency") || "").trim();
      const aiFilter = (url.searchParams.get("ai_classification") || "").toUpperCase().trim();
      const rows = await db
        .select({
          id: alerts.id,
          title: alerts.title,
          status: alerts.status,
          eventType: alerts.eventType,
          trustScore: alerts.trustScore,
          sourceUrl: alerts.sourceUrl,
          deadline: alerts.deadline,
          locationState: alerts.locationState,
          location: alerts.location,
          description: alerts.description,
          closingDate: alerts.closingDate,
          positions: alerts.positions,
          requirements: alerts.requirements,
          contentExcerpt: alerts.contentExcerpt,
          aiClassification: alerts.aiClassification,
          aiConfidence: alerts.aiConfidence,
          aiRedFlags: alerts.aiRedFlags,
          isVerified: alerts.isVerified,
          verifiedAt: alerts.verifiedAt,
          verifiedById: alerts.verifiedById,
          workflowStatus: alerts.workflowStatus,
          createdById: alerts.createdById,
          createdBy: alerts.createdBy,
          reviewedById: alerts.reviewedById,
          reviewedBy: alerts.reviewedBy,
          reviewedAt: alerts.reviewedAt,
          publishedById: alerts.publishedById,
          publishedBy: alerts.publishedBy,
          evidenceNotes: alerts.evidenceNotes,
          evidenceSnapshot: alerts.evidenceSnapshot,
          exceptionReason: alerts.exceptionReason,
          adminNotes: alerts.adminNotes,
          coverImageUrl: alerts.coverImageUrl,
          applyUrl: alerts.applyUrl,
          originalPublishedDate: alerts.originalPublishedDate,
          lastCheckedAt: alerts.lastCheckedAt,
          positionsSummary: alerts.positionsSummary,
          intro: alerts.intro,
          scheduledPublishAt: alerts.scheduledPublishAt,
          applicationTracksJson: alerts.applicationTracksJson,
          clonedFromAlertId: alerts.clonedFromAlertId,
          seoTitle: alerts.seoTitle,
          seoDescription: alerts.seoDescription,
          agencyId: alerts.agencyId,
          createdAt: alerts.createdAt,
          agencyName: agencies.name,
          agencyAcronym: agencies.acronym,
          portalName: portals.name,
          portalUrl: portals.url,
        })
        .from(alerts)
        .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
        .leftJoin(portals, eq(alerts.portalId, portals.id))
        .orderBy(desc(alerts.createdAt));

      const allAlerts = rows.filter(
        (a) =>
          (!statusFilter || statusFilter === "ALL" || a.status === statusFilter) &&
          (!agencyFilter || a.agencyAcronym === agencyFilter || a.agencyName === agencyFilter) &&
          (!aiFilter || (a.aiClassification || "").toUpperCase() === aiFilter),
      );
      const formatted = allAlerts.map((a) => ({
        id: a.id,
        title: a.title,
        agency: { name: a.agencyName || "Federal Agency", acronym: a.agencyAcronym || "MDA" },
        portal: { name: a.portalName || "Official Portal", url: a.portalUrl || a.sourceUrl },
        agency_name: a.agencyName || "Federal Agency",
        agency_acronym: a.agencyAcronym || "MDA",
        portal_name: a.portalName || "Official Portal",
        portal_url: a.portalUrl || a.sourceUrl,
        deadline: a.deadline || "TBA",
        location_state: a.locationState || "",
        location: a.location || "",
        description: a.description || "",
        closing_date: isoClosingDate(a.closingDate),
          closing_date_text: closingDateText(a.closingDate),
        positions: a.positions || "Cadre Openings",
        requirements: a.requirements || "Standard Requirements",
        source_url: a.sourceUrl,
        content_excerpt: a.contentExcerpt || "",
        trust_score: a.trustScore,
        trust_score_overridden_by: null,
        trust_score_overridden_at: null,
        ai_classification: a.aiClassification || "UNCERTAIN",
        ai_confidence: a.aiConfidence ?? null,
        ai_red_flags: parseJsonStringArray(a.aiRedFlags),
        status: a.status,
        workflow_status: a.workflowStatus || (a.status === "APPROVED" ? "published" : a.status === "REJECTED" ? "archived" : a.status === "HELD" ? "in_review" : "draft"),
        scheduled_publish_at: a.scheduledPublishAt || null,
        cloned_from_alert_id: a.clonedFromAlertId ?? null,
        application_tracks: parseApplicationTracks(a.applicationTracksJson),
        event_type: a.eventType,
        is_verified: a.isVerified,
        verified_by: a.verifiedById ? (a.publishedBy || a.reviewedBy || null) : null,
        verified_by_id: a.verifiedById || null,
        verified_at: a.verifiedAt || null,
        created_by: a.createdBy || null,
        reviewed_by: a.reviewedBy || null,
        reviewed_at: a.reviewedAt || null,
        published_by: a.publishedBy || null,
        evidence_notes: a.evidenceNotes || "",
        evidence_snapshot: a.evidenceSnapshot || "",
        exception_reason: a.exceptionReason || "",
        admin_notes: a.adminNotes || "",
        cover_image: a.coverImageUrl || null,
        apply_url: a.applyUrl || null,
        original_published_date: a.originalPublishedDate || null,
        last_checked_at: a.lastCheckedAt || null,
        positions_summary: a.positionsSummary || null,
        seo_title: a.seoTitle || null,
        seo_description: a.seoDescription || null,
        intro: a.intro || null,
        agency_id: a.agencyId || null,
        report_count: 0,
        created_at: a.createdAt,
        recruitment_event: null,
      }));

      // Optional pagination: dashboard/notifications ask page_size=5 and
      // must not download every alert with full description/evidence.
      // Callers without page_size keep the full list (alert queue tabs).
      const pageSizeRaw = parseInt(url.searchParams.get("page_size") || "", 10);
      if (Number.isFinite(pageSizeRaw) && pageSizeRaw > 0) {
        const pageSize = Math.min(100, pageSizeRaw);
        const pageRaw = parseInt(url.searchParams.get("page") || "1", 10);
        const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
        const start = (page - 1) * pageSize;
        return jsonResponse({
          results: formatted.slice(start, start + pageSize),
          count: formatted.length,
          page,
          page_size: pageSize,
          total_pages: Math.max(1, Math.ceil(formatted.length / pageSize)),
        });
      }
      return jsonResponse({ results: formatted, count: formatted.length });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/checklist$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/checklist$/)![1], 10);
    try {
      const [row] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!row) return jsonResponse({ detail: "Alert not found." }, 404);
      let domains: string[] = [];
      if (row.agencyId) {
        const [ag] = await db.select().from(agencies).where(eq(agencies.id, row.agencyId)).limit(1);
        if (ag) domains = parseOfficialDomains(ag.officialDomains);
      }
      const srcCheck = validateOfficialSourceUrl(row.sourceUrl, domains);
      const [requireCover, verifiedThreshold, requireIndependentReviewer] = await Promise.all([
        isCoverRequiredForPublish(),
        getVerifiedTrustThreshold(),
        getRequireIndependentReviewer(),
      ]);
      const checklist = await evaluateAlertPublishChecklist(client, {
        alert: {
          id: row.id,
          agencyId: row.agencyId,
          title: row.title,
          positions: row.positions,
          positionsSummary: row.positionsSummary,
          requirements: row.requirements,
          intro: row.intro,
          description: row.description,
          deadline: row.deadline,
          closingDate: row.closingDate,
          originalPublishedDate: row.originalPublishedDate,
          sourceUrl: row.sourceUrl,
          applyUrl: row.applyUrl,
          coverImageUrl: row.coverImageUrl,
          eventType: row.eventType,
          trustScore: row.trustScore ?? 0,
          exceptionReason: row.exceptionReason,
        },
        domainMatched: srcCheck.ok && srcCheck.domainMatched,
        domainError: srcCheck.ok ? undefined : srcCheck.error,
        requireCoverForPublish: requireCover,
        verifiedThreshold,
        actorRole: currentStaffAuth?.role,
      });
      const reviewerGate = currentStaffAuth
        ? checkIndependentReviewerGate({
            entityType: "alert",
            createdById: row.createdById ?? null,
            actingUserId: currentStaffAuth.id,
            actingRole: currentStaffAuth.role,
            requireIndependentReviewer,
          })
        : { allowed: true, soloOwnerPublish: false };
      return jsonResponse({ checklist, reviewer_gate: reviewerGate });
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/submit-review$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/submit-review$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const nowStamp = new Date().toISOString();
      const evNotes = body.evidence_notes !== undefined ? String(body.evidence_notes || "").trim() : existing.evidenceNotes;
      const evSnap = body.evidence_snapshot !== undefined ? String(body.evidence_snapshot || "").trim() : existing.evidenceSnapshot;
      await client.execute({
        sql: `UPDATE alerts
              SET workflow_status = 'in_review',
                  created_by_id = COALESCE(created_by_id, ?),
                  created_by = COALESCE(created_by, ?),
                  evidence_notes = ?,
                  evidence_snapshot = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [actorId, actor, evNotes ?? null, evSnap ?? null, nowStamp, id],
      });
      await recordAdminAudit("ALERT_SUBMITTED_FOR_REVIEW", `alert:${id}`, actor, clientIp(request));
      return jsonResponse({ detail: "Job notice submitted for independent review.", workflow_status: "in_review" });
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/approve$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/approve$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [toApprove] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!toApprove) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);

      const requireIndependentReviewer = await getRequireIndependentReviewer();
      if (currentStaffAuth) {
        const reviewerGate = checkIndependentReviewerGate({
          entityType: "alert",
          createdById: toApprove.createdById ?? null,
          actingUserId: actorId,
          actingRole: currentStaffAuth.role,
          requireIndependentReviewer,
        });
        if (!reviewerGate.allowed) {
          await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/alerts/${id}/approve self_approve_blocked`, actor, ip);
          return jsonResponse({ error: reviewerGate.reason, code: reviewerGate.code }, 403);
        }
      }

      let approveDomains: string[] = [];
      let agencyName = "Federal Agency";
      if (toApprove.agencyId) {
        const [ag] = await db.select().from(agencies).where(eq(agencies.id, toApprove.agencyId)).limit(1);
        if (ag) {
          approveDomains = parseOfficialDomains(ag.officialDomains);
          agencyName = ag.name;
        }
      }
      const approveCheck = validateOfficialSourceUrl(toApprove.sourceUrl, approveDomains);
      if (!approveCheck.ok) return jsonResponse({ error: approveCheck.error }, 400);
      const coverExceptionReq = body.cover_exception === true;
      const exceptionReasonStr = String(body.exception_reason || toApprove.exceptionReason || "").trim();
      if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (coverExceptionReq && exceptionReasonStr.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      const [requireCover, trustThreshold] = await Promise.all([
        isCoverRequiredForPublish(),
        getVerifiedTrustThreshold(),
      ]);
      const checklist = await evaluateAlertPublishChecklist(client, {
        alert: {
          id: toApprove.id,
          agencyId: toApprove.agencyId,
          title: toApprove.title,
          positions: toApprove.positions,
          positionsSummary: toApprove.positionsSummary,
          requirements: toApprove.requirements,
          intro: toApprove.intro,
          description: toApprove.description,
          deadline: toApprove.deadline,
          closingDate: toApprove.closingDate,
          originalPublishedDate: toApprove.originalPublishedDate,
          sourceUrl: toApprove.sourceUrl,
          applyUrl: toApprove.applyUrl,
          coverImageUrl: toApprove.coverImageUrl,
          eventType: toApprove.eventType,
          trustScore: toApprove.trustScore ?? 0,
          exceptionReason: exceptionReasonStr || null,
        },
        domainMatched: approveCheck.domainMatched,
        requireCoverForPublish: requireCover,
        verifiedThreshold: trustThreshold,
        actorRole: currentStaffAuth?.role,
        coverExceptionRequested: coverExceptionReq,
        exceptionReason: exceptionReasonStr,
      });
      if (!checklist.canPublish) {
        return jsonResponse({ error: checklist.blockers[0] || "Cannot publish: checklist failed.", checklist }, 400);
      }

      const trustOk = (toApprove?.trustScore ?? 0) >= trustThreshold;
      const now = new Date().toISOString();
      const approvePatch: Record<string, any> = {
        status: "APPROVED",
        workflowStatus: "published",
        isVerified: trustOk,
        verifiedAt: trustOk ? (toApprove.verifiedAt || now) : null,
        verifiedById: trustOk ? actorId : null,
        reviewedById: actorId,
        reviewedBy: actor,
        reviewedAt: now,
        publishedById: actorId,
        publishedBy: actor,
        verificationChecklistJson: JSON.stringify(checklist),
        updatedAt: now,
      };
      if (coverExceptionReq && exceptionReasonStr) {
        approvePatch.exceptionReason = exceptionReasonStr;
      }
      if (body.admin_notes !== undefined && String(body.admin_notes).trim() !== "") {
        approvePatch.adminNotes = String(body.admin_notes).trim();
      }
      await db.update(alerts).set(approvePatch).where(eq(alerts.id, id));
      if (coverExceptionReq) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `alert:${id} reason:${exceptionReasonStr}`, actor, ip);
      }

      const [alertRow] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      let telegram: Awaited<ReturnType<typeof broadcastAlert>> | null = null;
      let notifications: NotificationDispatchResult | null = null;
      if (alertRow) {
        telegram = await broadcastOnce(alertRow.id, alertRow.title, agencyName, jobPageUrl(alertRow.id, alertRow.title), alertRow.trustScore, alertRow.deadline, false, actor, ip);
        // Deduped by (user_id, alert_id): re-approving an already-approved
        // alert backfills notifications for users who never got one.
        if (body.notify_subscribers !== false) notifications = await dispatchJobNotifications(alertRow, agencyName, actor, ip);
      }
      if (alertRow) {
        const beforeSnap = snapshotAlertRecord(toApprove as unknown as Record<string, unknown>);
        const afterSnap = snapshotAlertRecord(alertRow as unknown as Record<string, unknown>);
        await recordContentVersion(client, {
          entityType: "alert",
          entityId: id,
          action: "APPROVED",
          actor,
          beforeSnapshot: beforeSnap,
          afterSnapshot: afterSnap,
        }).catch(() => {});
        await recordAdminAudit("ALERT_APPROVED", `alert:${id}`, actor, ip, {
          entityType: "alert",
          entityId: id,
          before: beforeSnap,
          after: afterSnap,
        });
      } else {
        await recordAdminAudit("ALERT_APPROVED", `alert:${id}`, actor, ip);
      }

      return jsonResponse({ detail: "Alert approved and published.", telegram, notifications, checklist });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // One publish button: approve + Telegram broadcast to our page.
  // Body may carry { dry_run: true } to build the message without
  // sending (local tests), or { broadcast: false } to publish quietly.
  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/publish$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/publish$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);

      let domains: string[] = [];
      let agencyName = "Federal Agency";
      if (existing.agencyId) {
        const [agencyRow] = await db.select().from(agencies).where(eq(agencies.id, existing.agencyId)).limit(1);
        if (agencyRow) {
          domains = parseOfficialDomains(agencyRow.officialDomains);
          agencyName = agencyRow.name;
        }
      }
      const check = validateOfficialSourceUrl(existing.sourceUrl, domains);
      if (!check.ok) return jsonResponse({ error: check.error }, 400);
      const [requireCover, trustThreshold, requireIndependentReviewer] = await Promise.all([
        isCoverRequiredForPublish(),
        getVerifiedTrustThreshold(),
        getRequireIndependentReviewer(),
      ]);
      const coverExceptionReq = body.cover_exception === true;
      const exceptionReasonStr = String(body.exception_reason || existing.exceptionReason || "").trim();
      if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (coverExceptionReq && exceptionReasonStr.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      const checklist = await evaluateAlertPublishChecklist(client, {
        alert: {
          id: existing.id,
          agencyId: existing.agencyId,
          title: existing.title,
          positions: existing.positions,
          positionsSummary: existing.positionsSummary,
          requirements: existing.requirements,
          intro: existing.intro,
          description: existing.description,
          deadline: existing.deadline,
          closingDate: existing.closingDate,
          originalPublishedDate: existing.originalPublishedDate,
          sourceUrl: existing.sourceUrl,
          applyUrl: existing.applyUrl,
          coverImageUrl: existing.coverImageUrl,
          eventType: existing.eventType,
          trustScore: existing.trustScore ?? 0,
          exceptionReason: exceptionReasonStr || null,
        },
        domainMatched: check.domainMatched,
        requireCoverForPublish: requireCover,
        verifiedThreshold: trustThreshold,
        actorRole: currentStaffAuth?.role,
        coverExceptionRequested: coverExceptionReq,
        exceptionReason: exceptionReasonStr,
      });

      const reviewerGate = currentStaffAuth
        ? checkIndependentReviewerGate({
            entityType: "alert",
            createdById: existing.createdById ?? null,
            actingUserId: actorId,
            actingRole: currentStaffAuth.role,
            requireIndependentReviewer,
          })
        : { allowed: true, soloOwnerPublish: false };

      // Dry-run guarantee: NEVER modify database status, NEVER broadcast, NEVER notify subscribers.
      if (Boolean(body.dry_run)) {
        const previewTelegram = body.broadcast === false
          ? { sent: false, dryRun: true, messageId: null, detail: "Broadcast skipped by request (dry run)." }
          : await broadcastAlert(existing.title, agencyName, jobPageUrl(id, existing.title), existing.trustScore, { dryRun: true, deadline: existing.deadline });
        await recordAdminAudit("ALERT_PUBLISH_DRY_RUN", `alert:${id}`, actor, ip);
        return jsonResponse({
          detail: "Dry run completed. No database changes or broadcasts were made.",
          dry_run: true,
          would_publish: checklist.canPublish && reviewerGate.allowed,
          ref: formatRef(id),
          url: jobPageUrl(id, existing.title),
          domain_review_needed: !check.domainMatched,
          checklist,
          reviewer_gate: reviewerGate,
          telegram: previewTelegram,
          notifications: null,
        });
      }

      if (!reviewerGate.allowed) {
        await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/alerts/${id}/publish self_approve_blocked`, actor, ip);
        return jsonResponse({ error: reviewerGate.reason, code: reviewerGate.code }, 403);
      }
      if (!checklist.canPublish) {
        return jsonResponse({ error: checklist.blockers[0] || "Cannot publish: checklist validation failed.", checklist }, 400);
      }

      const trustOk = (existing.trustScore ?? 0) >= trustThreshold;
      const now = new Date().toISOString();
      await db.update(alerts).set({
        status: "APPROVED",
        workflowStatus: "published",
        isVerified: trustOk,
        verifiedAt: trustOk ? (existing.verifiedAt || now) : null,
        verifiedById: trustOk ? actorId : null,
        reviewedById: actorId,
        reviewedBy: actor,
        reviewedAt: now,
        publishedById: actorId,
        publishedBy: actor,
        verificationChecklistJson: JSON.stringify(checklist),
        ...(coverExceptionReq && exceptionReasonStr ? { exceptionReason: exceptionReasonStr } : {}),
        lastCheckedAt: now,
        updatedAt: now,
      }).where(eq(alerts.id, id));
      if (coverExceptionReq) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `alert:${id} reason:${exceptionReasonStr}`, actor, ip);
      }
      const telegram = body.broadcast === false
        ? { sent: false, dryRun: false, messageId: null, detail: "Broadcast skipped by request." }
        : await broadcastOnce(id, existing.title, agencyName, jobPageUrl(id, existing.title), existing.trustScore, existing.deadline, Boolean(body.force_broadcast), actor, ip);
      // Quietly publishing (broadcast: false) skips Telegram channel spam
      // while still notifying registered dashboard/email subscribers unless
      // notify_subscribers: false is explicitly requested.
      const notifications = body.notify_subscribers !== false
        ? await dispatchJobNotifications(existing, agencyName, actor, ip)
        : null;
      const [publishedRow] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      const beforePubSnap = snapshotAlertRecord(existing as unknown as Record<string, unknown>);
      const afterPubSnap = publishedRow
        ? snapshotAlertRecord(publishedRow as unknown as Record<string, unknown>)
        : { ...beforePubSnap, status: "APPROVED", is_verified: trustOk };
      await recordContentVersion(client, {
        entityType: "alert",
        entityId: id,
        action: "PUBLISHED",
        actor,
        beforeSnapshot: beforePubSnap,
        afterSnapshot: afterPubSnap,
      }).catch(() => {});
      await recordAdminAudit("ALERT_PUBLISHED", `alert:${id} broadcast:${body.broadcast !== false}`, actor, ip, {
        entityType: "alert",
        entityId: id,
        before: beforePubSnap,
        after: afterPubSnap,
      });
      await dispatchOutboundWebhookEvent(client, {
        eventType: "job.published",
        idempotencyKey: `job.published:${id}:${String(publishedRow?.updatedAt || Date.now())}`,
        payload: {
          id,
          ref: formatRef(id),
          title: existing.title,
          url: jobPageUrl(id, existing.title),
        },
        encryptionSecret: getMfaEncryptionKey(),
      }).catch(() => {});
      return jsonResponse({
        detail: "Alert published.",
        dry_run: false,
        ref: formatRef(id),
        url: jobPageUrl(id, existing.title),
        domain_review_needed: !check.domainMatched,
        checklist,
        reviewer_gate: reviewerGate,
        telegram,
        notifications,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/reject$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/reject$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const patch: Record<string, any> = {
        status: "REJECTED",
        isVerified: false,
        verifiedAt: null,
        workflowStatus: "archived",
        scheduledPublishAt: null,
        updatedAt: new Date().toISOString(),
      };
      if (body.admin_notes !== undefined) patch.adminNotes = String(body.admin_notes || "").trim();
      await db.update(alerts).set(patch).where(eq(alerts.id, id));
      const [rejectedRow] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      const beforeRej = snapshotAlertRecord(existing as unknown as Record<string, unknown>);
      const afterRej = rejectedRow ? snapshotAlertRecord(rejectedRow as unknown as Record<string, unknown>) : { ...beforeRej, status: "REJECTED", is_verified: false };
      const rejActor = currentStaffAuth?.username || "admin";
      await recordContentVersion(client, {
        entityType: "alert",
        entityId: id,
        action: "REJECTED",
        actor: rejActor,
        beforeSnapshot: beforeRej,
        afterSnapshot: afterRej,
      }).catch(() => {});
      await recordAdminAudit("ALERT_REJECTED", `alert:${id}`, rejActor, clientIp(request), {
        entityType: "alert",
        entityId: id,
        before: beforeRej,
        after: afterRej,
      });
      return jsonResponse({ detail: "Alert marked as rejected/fake." });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/hold$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/hold$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const patch: Record<string, any> = {
        status: "HELD",
        isVerified: false,
        verifiedAt: null,
        workflowStatus: "in_review",
        scheduledPublishAt: null,
        updatedAt: new Date().toISOString(),
      };
      if (body.admin_notes !== undefined) patch.adminNotes = String(body.admin_notes || "").trim();
      await db.update(alerts).set(patch).where(eq(alerts.id, id));
      const [heldRow] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      const beforeHold = snapshotAlertRecord(existing as unknown as Record<string, unknown>);
      const afterHold = heldRow ? snapshotAlertRecord(heldRow as unknown as Record<string, unknown>) : { ...beforeHold, status: "HELD", is_verified: false };
      const holdActor = currentStaffAuth?.username || "admin";
      await recordContentVersion(client, {
        entityType: "alert",
        entityId: id,
        action: "HELD",
        actor: holdActor,
        beforeSnapshot: beforeHold,
        afterSnapshot: afterHold,
      }).catch(() => {});
      await recordAdminAudit("ALERT_HELD", `alert:${id}`, holdActor, clientIp(request), {
        entityType: "alert",
        entityId: id,
        before: beforeHold,
        after: afterHold,
      });
      return jsonResponse({ detail: "Alert held for supervisor review." });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/alerts/export" && method === "GET") {
    try {
      const format = String(url.searchParams.get("format") || "csv").toLowerCase();
      const statusFilter = String(url.searchParams.get("status") || "").toUpperCase().trim();
      const sqlRows = await client.execute({
        sql: `SELECT a.*, ag.name AS agency_name
              FROM alerts a
              LEFT JOIN agencies ag ON ag.id = a.agency_id
              ${statusFilter && statusFilter !== "ALL" ? "WHERE a.status = ?" : ""}
              ORDER BY a.id DESC
              LIMIT 500`,
        args: statusFilter && statusFilter !== "ALL" ? [statusFilter] : [],
      });
      const rows = sqlRows.rows as Array<Record<string, unknown>>;
      const actor = currentStaffAuth?.username || "admin";
      await recordAdminAudit(
        "ALERTS_EXPORTED",
        `format:${format} status:${statusFilter || "ALL"} count:${rows.length}`,
        actor,
        clientIp(request),
      );
      if (format === "json") {
        return jsonResponse({
          count: rows.length,
          exported_at: new Date().toISOString(),
          results: rows.map((r) => ({
            id: Number(r.id),
            ref: formatRef(Number(r.id)),
            title: String(r.title || ""),
            agency_id: r.agency_id != null ? Number(r.agency_id) : null,
            agency_name: String(r.agency_name || ""),
            status: String(r.status || "PENDING"),
            workflow_status: String(r.workflow_status || "draft"),
            closing_date: r.closing_date ?? null,
            deadline: r.deadline ?? null,
            original_published_date: r.original_published_date ?? null,
            source_url: String(r.source_url || ""),
            apply_url: r.apply_url ?? null,
            location_state: r.location_state ?? null,
            location: r.location ?? null,
            trust_score: Number(r.trust_score ?? 0),
            application_tracks: parseApplicationTracks(r.application_tracks_json),
          })),
        });
      }
      const csv = buildAlertsExportCsv(rows);
      return new Response(csv, {
        status: 200,
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="recruitmentalert-jobs-${lagosToday()}.csv"`,
          "cache-control": "no-store",
        },
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/alerts/import" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const dryRun = body.dry_run !== false;
      const format = String(body.format || (typeof body.csv === "string" ? "csv" : "json")).toLowerCase();
      const rawItems: Array<Record<string, unknown>> =
        format === "csv"
          ? parseCsvRecords(String(body.csv || ""))
          : Array.isArray(body.items)
            ? (body.items as Array<Record<string, unknown>>)
            : [];
      if (rawItems.length === 0) {
        return jsonResponse({ error: "Provide at least one job draft row (items array or non-empty csv)." }, 400);
      }
      if (rawItems.length > 50) {
        return jsonResponse({ error: "Maximum 50 alerts per bulk import batch." }, 400);
      }
      const agencyRows = await db.select().from(agencies);
      const agencyDomainsMap = new Map<number, string[]>(
        agencyRows.map((a) => [a.id, parseOfficialDomains(a.officialDomains)]),
      );
      const normImportUrl = (rawUrl: string) => rawUrl.trim().toLowerCase().replace(/\/+$/, "");
      const makeTitleDupKey = (
        agencyIdVal: number | null,
        titleVal: string,
        closingDateVal: string | null,
        deadlineVal: string,
      ) => {
        if (!agencyIdVal) return null;
        const normTitle = normalizeDuplicateTitleKey(titleVal);
        if (!normTitle) return null;
        const closePart = String(closingDateVal || "").trim() || String(deadlineVal || "").trim().toLowerCase();
        return `${agencyIdVal}|${normTitle}|${closePart}`;
      };
      const existingAlertRows = (
        await client.execute(
          "SELECT id, agency_id, title, status, closing_date, deadline, TRIM(source_url) AS s FROM alerts",
        )
      ).rows as Array<Record<string, unknown>>;
      const existingUrls = new Set(
        existingAlertRows
          .map((r) => normImportUrl(String(r.s || "")))
          .filter(Boolean),
      );
      const existingTitleKeys = new Set(
        existingAlertRows
          .filter((r) => String(r.status || "").toUpperCase() !== "REJECTED")
          .map((r) =>
            makeTitleDupKey(
              r.agency_id != null ? Number(r.agency_id) : null,
              String(r.title || ""),
              r.closing_date ? String(r.closing_date) : null,
              String(r.deadline || ""),
            ),
          )
          .filter((k): k is string => Boolean(k)),
      );
      const seenBatchUrls = new Set<string>();
      const seenBatchTitleKeys = new Set<string>();
      const validated = rawItems.map((raw, idx) => {
        const agencyIdNum = raw.agency_id ? Number(raw.agency_id) : null;
        const domains = agencyIdNum ? agencyDomainsMap.get(agencyIdNum) ?? [] : [];
        const res = validateBulkJobDraftRow(raw, idx, domains);
        if (res.normalized.agency_id && !agencyDomainsMap.has(res.normalized.agency_id)) {
          res.errors.push(`agency_id ${res.normalized.agency_id} does not exist.`);
          res.valid = false;
        }
        if (res.normalized.source_url) {
          const normUrl = normImportUrl(res.normalized.source_url);
          if (existingUrls.has(normUrl)) {
            res.errors.push("Duplicate source_url already exists in alerts table.");
            res.valid = false;
          } else if (seenBatchUrls.has(normUrl)) {
            res.errors.push("Duplicate source_url repeated within this import batch.");
            res.valid = false;
          } else {
            seenBatchUrls.add(normUrl);
          }
        }
        const titleDupKey = makeTitleDupKey(
          res.normalized.agency_id,
          res.normalized.title,
          res.normalized.closing_date,
          res.normalized.deadline,
        );
        if (titleDupKey) {
          if (existingTitleKeys.has(titleDupKey)) {
            res.errors.push("Duplicate job notice for this agency, title, and deadline already exists.");
            res.valid = false;
          } else if (seenBatchTitleKeys.has(titleDupKey)) {
            res.errors.push("Duplicate job notice for this agency, title, and deadline repeated in this batch.");
            res.valid = false;
          } else {
            seenBatchTitleKeys.add(titleDupKey);
          }
        }
        return res;
      });
      const invalidCount = validated.filter((v) => !v.valid).length;
      const validRows = validated.filter((v) => v.valid);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);

      if (dryRun) {
        return jsonResponse({
          dry_run: true,
          total: validated.length,
          valid_count: validRows.length,
          invalid_count: invalidCount,
          rows: validated,
        });
      }
      if (invalidCount > 0) {
        return jsonResponse(
          {
            error: `Cannot import: ${invalidCount} row(s) failed validation. Run dry_run or fix errors first.`,
            dry_run: false,
            total: validated.length,
            valid_count: validRows.length,
            invalid_count: invalidCount,
            rows: validated,
          },
          400,
        );
      }

      const now = new Date().toISOString();
      const createdIds: number[] = [];
      const txImp = await client.transaction("write");
      try {
        for (const item of validRows) {
          const n = item.normalized;
          const ins = await txImp.execute({
            sql: `INSERT INTO alerts (
              event_type, title, positions, deadline, location_state, location,
              description, closing_date, requirements, source_url,
              content_excerpt, trust_score, ai_classification, ai_confidence,
              ai_red_flags, status, is_verified, recipients_count, report_count,
              created_at, updated_at, agency_id, decision_source, admin_notes,
              apply_url, original_published_date, last_checked_at,
              workflow_status, created_by_id, created_by
            ) VALUES ('RECRUITMENT_OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', 0, '[]', 'PENDING', 0, 0, 0, ?, ?, ?, 'BULK_IMPORT', 'Imported as PENDING draft', ?, ?, ?, 'draft', ?, ?)
            RETURNING id`,
            args: [
              n.title,
              n.positions || null,
              n.deadline || null,
              n.location_state,
              n.location,
              n.description || null,
              n.closing_date,
              n.requirements || null,
              n.source_url,
              n.title,
              n.trust_score,
              now,
              now,
              n.agency_id,
              n.apply_url,
              n.original_published_date,
              now,
              actorId,
              actor,
            ],
          });
          const insertedId = Number((ins.rows[0] as Record<string, unknown> | undefined)?.id || 0);
          if (insertedId > 0) createdIds.push(insertedId);
        }
        await txImp.commit();
      } catch (impErr) {
        await txImp.rollback().catch(() => {});
        throw impErr;
      }
      await recordAdminAudit(
        "ALERTS_BULK_IMPORTED",
        `imported:${createdIds.length} ids:${createdIds.join(",")}`,
        actor,
        ip,
      );
      return jsonResponse(
        {
          dry_run: false,
          imported_count: createdIds.length,
          created_ids: createdIds,
          created_refs: createdIds.map(formatRef),
        },
        201,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/clone$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/clone$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [sourceRow] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!sourceRow) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      const now = new Date().toISOString();
      const customTitle = String(body.title || "").trim();
      const cloneTitle = customTitle || `${sourceRow.title} (Copy)`;
      if (cloneTitle.includes("\u2014")) {
        return jsonResponse({ error: "Cloned title must not contain em dashes (\u2014)." }, 400);
      }

      // Preserve active cover if unquarantined; omit cleanly if quarantined/missing.
      let cloneCoverUrl: string | null = sourceRow.coverImageUrl || null;
      if (cloneCoverUrl) {
        const refCheck = await mediaStorage.assertActiveMediaReference(cloneCoverUrl, "job-cover");
        if (!refCheck.ok) cloneCoverUrl = null;
      }

      const txClone = await client.transaction("write");
      let cloned: any = {};
      try {
        const ins = await txClone.execute({
          sql: `INSERT INTO alerts (
            event_type, title, positions, deadline, location_state, location,
            description, closing_date, requirements, source_url,
            content_excerpt, trust_score, ai_classification, ai_confidence,
            ai_red_flags, status, is_verified, recipients_count, report_count,
            created_at, updated_at, agency_id, portal_id, decision_source, admin_notes,
            intro, apply_url, original_published_date, last_checked_at,
            positions_summary, cover_image_url, workflow_status, created_by_id, created_by,
            application_tracks_json, cloned_from_alert_id
          ) VALUES ('RECRUITMENT_OPEN', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'MANUAL', 0, '[]', 'PENDING', 0, 0, 0, ?, ?, ?, ?, 'CLONED_DRAFT', ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
          RETURNING *`,
          args: [
            cloneTitle,
            sourceRow.positions ?? null,
            sourceRow.deadline ?? null,
            sourceRow.locationState ?? null,
            sourceRow.location ?? null,
            sourceRow.description ?? null,
            sourceRow.closingDate ?? null,
            sourceRow.requirements ?? null,
            sourceRow.sourceUrl,
            sourceRow.contentExcerpt ?? cloneTitle,
            Number(sourceRow.trustScore ?? 50),
            now,
            now,
            sourceRow.agencyId ?? null,
            sourceRow.portalId ?? null,
            `Cloned from ${formatRef(id)} for review.`,
            sourceRow.intro ?? null,
            sourceRow.applyUrl ?? null,
            sourceRow.originalPublishedDate ?? null,
            now,
            sourceRow.positionsSummary ?? null,
            cloneCoverUrl,
            actorId,
            actor,
            sourceRow.applicationTracksJson ?? null,
            id,
          ],
        });
        cloned = (ins.rows[0] as any) || {};
        if (cloned.id) {
          const usageStmts = buildEntityUsageSyncStatements({
            entityType: "alert",
            entityId: Number(cloned.id),
            dedicatedRole: "job_cover",
            dedicatedUrl: cloneCoverUrl,
            contentRole: "alert_content",
            contentTexts: [sourceRow.description, sourceRow.intro],
            now,
          });
          for (const stmt of usageStmts) {
            await txClone.execute(stmt);
          }
        }
        await txClone.commit();
      } catch (cloneErr) {
        await txClone.rollback().catch(() => {});
        throw cloneErr;
      }

      if (cloned.id) {
        const afterSnap = snapshotAlertRecord(cloned);
        await recordContentVersion(client, {
          entityType: "alert",
          entityId: Number(cloned.id),
          action: "CLONED",
          actor,
          reason: `Cloned from ${formatRef(id)}`,
          afterSnapshot: afterSnap,
        }).catch(() => {});
      }
      await recordAdminAudit("ALERT_CLONED", `source:${id} clone:${cloned.id}`, actor, ip);
      return jsonResponse({
        detail: `Cloned ${formatRef(id)} to draft ${formatRef(Number(cloned.id))}.`,
        alert: {
          id: cloned.id,
          ref: formatRef(Number(cloned.id)),
          title: cloned.title,
          status: "PENDING",
          workflow_status: "draft",
          cloned_from_alert_id: id,
          cover_image: cloneCoverUrl,
          application_tracks: parseApplicationTracks(cloned.application_tracks_json),
        },
      }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/schedule$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/schedule$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      const nowIso = new Date().toISOString();

      if (body.cancel === true) {
        await client.execute({
          sql: `UPDATE alerts
                SET workflow_status = CASE WHEN status = 'APPROVED' THEN 'published' ELSE 'draft' END,
                    scheduled_publish_at = NULL,
                    updated_at = ?
                WHERE id = ?`,
          args: [nowIso, id],
        });
        await recordAdminAudit("ALERT_SCHEDULE_CANCELLED", `alert:${id}`, actor, ip);
        return jsonResponse({
          detail: "Alert schedule cancelled.",
          workflow_status: existing.status === "APPROVED" ? "published" : "draft",
          scheduled_publish_at: null,
        });
      }

      if (existing.status === "APPROVED") {
        return jsonResponse({ error: "Already published alerts do not need scheduling." }, 400);
      }
      const rawSched = String(body.scheduled_publish_at || "").trim();
      const parsedSched = rawSched ? new Date(rawSched) : null;
      if (!parsedSched || Number.isNaN(parsedSched.getTime()) || parsedSched.getTime() <= Date.now()) {
        return jsonResponse(
          { error: "scheduled_publish_at must be a valid future ISO date/time." },
          400,
        );
      }

      const requireIndependentReviewer = await getRequireIndependentReviewer();
      if (currentStaffAuth) {
        const reviewerGate = checkIndependentReviewerGate({
          entityType: "alert",
          createdById: existing.createdById ?? null,
          actingUserId: actorId,
          actingRole: currentStaffAuth.role,
          requireIndependentReviewer,
        });
        if (!reviewerGate.allowed) {
          await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/alerts/${id}/schedule self_schedule_blocked`, actor, ip);
          return jsonResponse({ error: reviewerGate.reason, code: reviewerGate.code }, 403);
        }
      }

      let domains: string[] = [];
      if (existing.agencyId) {
        const [ag] = await db.select().from(agencies).where(eq(agencies.id, existing.agencyId)).limit(1);
        if (ag) domains = parseOfficialDomains(ag.officialDomains);
      }
      const srcCheck = validateOfficialSourceUrl(existing.sourceUrl, domains);
      const coverExceptionReq = body.cover_exception === true;
      const exceptionReasonStr = String(body.exception_reason || existing.exceptionReason || "").trim();
      if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (coverExceptionReq && exceptionReasonStr.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      const [requireCover, verifiedThreshold] = await Promise.all([
        isCoverRequiredForPublish(),
        getVerifiedTrustThreshold(),
      ]);
      const checklist = await evaluateAlertPublishChecklist(client, {
        alert: {
          id: existing.id,
          agencyId: existing.agencyId,
          title: existing.title,
          positions: existing.positions,
          positionsSummary: existing.positionsSummary,
          requirements: existing.requirements,
          intro: existing.intro,
          description: existing.description,
          deadline: existing.deadline,
          closingDate: existing.closingDate,
          originalPublishedDate: existing.originalPublishedDate,
          sourceUrl: existing.sourceUrl,
          applyUrl: existing.applyUrl,
          coverImageUrl: existing.coverImageUrl,
          eventType: existing.eventType,
          trustScore: existing.trustScore ?? 0,
          exceptionReason: exceptionReasonStr || null,
        },
        domainMatched: srcCheck.ok && srcCheck.domainMatched,
        domainError: srcCheck.ok ? undefined : srcCheck.error,
        requireCoverForPublish: requireCover,
        verifiedThreshold,
        actorRole: currentStaffAuth?.role,
        coverExceptionRequested: coverExceptionReq,
        exceptionReason: exceptionReasonStr,
      });
      if (!checklist.canPublish) {
        return jsonResponse(
          { error: checklist.blockers[0] || "Cannot schedule alert: verification checklist failed.", checklist },
          400,
        );
      }

      const scheduledIso = parsedSched.toISOString();
      await client.execute({
        sql: `UPDATE alerts
              SET workflow_status = 'scheduled',
                  scheduled_publish_at = ?,
                  reviewed_by_id = ?,
                  reviewed_by = ?,
                  reviewed_at = ?,
                  exception_reason = ?,
                  verification_checklist_json = ?,
                  updated_at = ?
              WHERE id = ?`,
        args: [
          scheduledIso,
          actorId,
          actor,
          nowIso,
          coverExceptionReq ? exceptionReasonStr : existing.exceptionReason ?? null,
          JSON.stringify(checklist),
          nowIso,
          id,
        ],
      });
      await recordAdminAudit("ALERT_SCHEDULED", `alert:${id} publish_at:${scheduledIso}`, actor, ip);
      return jsonResponse({
        detail: `Alert scheduled for publication at ${scheduledIso}.`,
        workflow_status: "scheduled",
        scheduled_publish_at: scheduledIso,
        reviewed_by: actor,
        checklist,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

   if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/)![1], 10);
    try {
      const [a] = await db
        .select({
          id: alerts.id,
          title: alerts.title,
          status: alerts.status,
          eventType: alerts.eventType,
          trustScore: alerts.trustScore,
          sourceUrl: alerts.sourceUrl,
          deadline: alerts.deadline,
          locationState: alerts.locationState,
          location: alerts.location,
          description: alerts.description,
          closingDate: alerts.closingDate,
          positions: alerts.positions,
          requirements: alerts.requirements,
          contentExcerpt: alerts.contentExcerpt,
          aiClassification: alerts.aiClassification,
          aiConfidence: alerts.aiConfidence,
          aiRedFlags: alerts.aiRedFlags,
          isVerified: alerts.isVerified,
          verifiedAt: alerts.verifiedAt,
          verifiedById: alerts.verifiedById,
          workflowStatus: alerts.workflowStatus,
          createdById: alerts.createdById,
          createdBy: alerts.createdBy,
          reviewedById: alerts.reviewedById,
          reviewedBy: alerts.reviewedBy,
          reviewedAt: alerts.reviewedAt,
          publishedById: alerts.publishedById,
          publishedBy: alerts.publishedBy,
          evidenceNotes: alerts.evidenceNotes,
          evidenceSnapshot: alerts.evidenceSnapshot,
          exceptionReason: alerts.exceptionReason,
          adminNotes: alerts.adminNotes,
          coverImageUrl: alerts.coverImageUrl,
          applyUrl: alerts.applyUrl,
          originalPublishedDate: alerts.originalPublishedDate,
          lastCheckedAt: alerts.lastCheckedAt,
          positionsSummary: alerts.positionsSummary,
          intro: alerts.intro,
          scheduledPublishAt: alerts.scheduledPublishAt,
          applicationTracksJson: alerts.applicationTracksJson,
          clonedFromAlertId: alerts.clonedFromAlertId,
          seoTitle: alerts.seoTitle,
          seoDescription: alerts.seoDescription,
          agencyId: alerts.agencyId,
          createdAt: alerts.createdAt,
          agencyName: agencies.name,
          agencyAcronym: agencies.acronym,
          agencyOfficialDomains: agencies.officialDomains,
          portalName: portals.name,
          portalUrl: portals.url,
        })
        .from(alerts)
        .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
        .leftJoin(portals, eq(alerts.portalId, portals.id))
        .where(eq(alerts.id, id))
        .limit(1);
      if (!a) return jsonResponse({ detail: "Alert not found." }, 404);
      const srcMatched = validateOfficialSourceUrl(a.sourceUrl, parseOfficialDomains(a.agencyOfficialDomains));
      const trustBreakdown = computeTrustScoreBreakdown({
        sourceUrl: a.sourceUrl,
        domainMatched: srcMatched.ok && srcMatched.domainMatched,
        originalPublishedDate: a.originalPublishedDate,
        closingDate: a.closingDate,
        coverImageUrl: a.coverImageUrl,
        description: a.description,
        storedTrustScore: a.trustScore ?? 0,
        verifiedThreshold: await getVerifiedTrustThreshold(),
      });
      return jsonResponse({
        id: a.id,
        title: a.title,
        agency: { name: a.agencyName || "Federal Agency", acronym: a.agencyAcronym || "MDA" },
        portal: { name: a.portalName || "Official Portal", url: a.portalUrl || a.sourceUrl },
        agency_name: a.agencyName || "Federal Agency",
        agency_acronym: a.agencyAcronym || "MDA",
        portal_name: a.portalName || "Official Portal",
        portal_url: a.portalUrl || a.sourceUrl,
        deadline: a.deadline || "TBA",
        location_state: a.locationState || "",
        location: a.location || "",
        description: a.description || "",
        closing_date: isoClosingDate(a.closingDate),
          closing_date_text: closingDateText(a.closingDate),
        positions: a.positions || "Cadre Openings",
        requirements: a.requirements || "Standard Requirements",
        source_url: a.sourceUrl,
        content_excerpt: a.contentExcerpt || "",
        trust_score: a.trustScore,
        trust_score_overridden_by: null,
        trust_score_overridden_at: null,
        ai_classification: a.aiClassification || "UNCERTAIN",
        ai_confidence: a.aiConfidence ?? null,
        ai_red_flags: parseJsonStringArray(a.aiRedFlags),
        status: a.status,
        workflow_status: a.workflowStatus || (a.status === "APPROVED" ? "published" : a.status === "REJECTED" ? "archived" : a.status === "HELD" ? "in_review" : "draft"),
        scheduled_publish_at: a.scheduledPublishAt || null,
        cloned_from_alert_id: a.clonedFromAlertId ?? null,
        application_tracks: parseApplicationTracks(a.applicationTracksJson),
        event_type: a.eventType,
        is_verified: a.isVerified,
        verified_by: a.verifiedById ? (a.publishedBy || a.reviewedBy || null) : null,
        verified_by_id: a.verifiedById || null,
        verified_at: a.verifiedAt || null,
        created_by: a.createdBy || null,
        reviewed_by: a.reviewedBy || null,
        reviewed_at: a.reviewedAt || null,
        published_by: a.publishedBy || null,
        evidence_notes: a.evidenceNotes || "",
        evidence_snapshot: a.evidenceSnapshot || "",
        exception_reason: a.exceptionReason || "",
        trust_breakdown: trustBreakdown,
        admin_notes: a.adminNotes || "",
        cover_image: a.coverImageUrl || null,
        apply_url: a.applyUrl || null,
        original_published_date: a.originalPublishedDate || null,
        last_checked_at: a.lastCheckedAt || null,
        positions_summary: a.positionsSummary || null,
        seo_title: a.seoTitle || null,
        seo_description: a.seoDescription || null,
        intro: a.intro || null,
        agency_id: a.agencyId || null,
        report_count: 0,
        created_at: a.createdAt,
        recruitment_event: null,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/)![1], 10);
    try {
      const [existing] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const body = await request.json();
      const materialFields = ["title","positions","deadline","location_state","location","description","closing_date","requirements","source_url","status","event_type","trust_score","intro","apply_url","positions_summary","seo_title","seo_description","original_published_date","cover_image","cover_data_url","agency_id"];
      const touchesMaterial = materialFields.some((f) => body[f] !== undefined);
      if (currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, "alerts:publish") && ((existing.status === "APPROVED" && touchesMaterial) || body.status !== undefined || body.trust_score !== undefined || body.source_url !== undefined || body.apply_url !== undefined || body.notify_subscribers === true)) {
        await recordAdminAudit("ADMIN_ACCESS_DENIED", `PATCH /api/v1/admin/alerts/${id} approved/material role:${currentStaffAuth.role}`, currentStaffAuth.username, clientIp(request));
        return jsonResponse({ detail: "Forbidden: editing a live approved alert or its trust/source/apply/status requires alerts:publish." }, 403);
      }
      const updateData: Record<string, any> = {};
      if (body.title !== undefined) updateData.title = body.title;
      if (body.positions !== undefined) updateData.positions = body.positions;
      if (body.deadline !== undefined) updateData.deadline = body.deadline;
      if (body.location_state !== undefined) updateData.locationState = String(body.location_state || "").trim() || null;
      if (body.location !== undefined) updateData.location = String(body.location || "").trim() || null;
      if (body.description !== undefined) updateData.description = String(body.description || "").trim() || null;
      if (body.closing_date !== undefined) {
        // ISO date only (YYYY-MM-DD), or empty to clear it. The closing
        // date is a hand-entered fact — never auto-derived from the
        // free-text deadline, and never parsed out of it.
        const raw = String(body.closing_date || "").trim();
        if (raw !== "" && !isValidCalendarIsoDate(raw)) {
          return jsonResponse({ error: "closing_date must be a valid ISO date (YYYY-MM-DD) or empty." }, 400);
        }
        updateData.closingDate = raw || null;
      }
      if (body.requirements !== undefined) updateData.requirements = body.requirements;
      if (body.source_url !== undefined) {
        const src = String(body.source_url || "").trim();
        if (src && !isSafeExternalHttpUrl(src)) {
          return jsonResponse({ error: "source_url must be a valid http(s) URL." }, 400);
        }
        updateData.sourceUrl = src;
      }
      if (body.status !== undefined) updateData.status = body.status;
      if (body.event_type !== undefined) updateData.eventType = body.event_type;
      if (body.trust_score !== undefined) updateData.trustScore = body.trust_score;
      if (body.admin_notes !== undefined) updateData.adminNotes = body.admin_notes;
      if (body.evidence_notes !== undefined) updateData.evidenceNotes = String(body.evidence_notes || "").trim() || null;
      if (body.evidence_snapshot !== undefined) updateData.evidenceSnapshot = String(body.evidence_snapshot || "").trim() || null;
      if (body.workflow_status !== undefined) {
        const ws = String(body.workflow_status || "").trim();
        if (["draft", "in_review", "approved", "scheduled", "published", "archived", "expired"].includes(ws)) {
          updateData.workflowStatus = ws;
        }
      }
      if (body.intro !== undefined) updateData.intro = String(body.intro || "").trim() || null;
      if (body.apply_url !== undefined) {
        const apply = String(body.apply_url || "").trim() || null;
        if (apply && !isSafeExternalHttpUrl(apply)) {
          return jsonResponse({ error: "apply_url must be a valid http(s) URL." }, 400);
        }
        updateData.applyUrl = apply;
      }
      if (body.positions_summary !== undefined) updateData.positionsSummary = String(body.positions_summary || "").trim() || null;
      if (body.seo_title !== undefined) {
        const cleanSeoTitle = String(body.seo_title || "").trim();
        if (cleanSeoTitle.includes("\u2014")) {
          return jsonResponse({ error: "seo_title cannot contain an em dash (\u2014)." }, 400);
        }
        if (cleanSeoTitle.length > 180) {
          return jsonResponse({ error: "seo_title must be 180 characters or fewer." }, 400);
        }
        updateData.seoTitle = cleanSeoTitle || null;
      }
      if (body.seo_description !== undefined) {
        const cleanSeoDesc = String(body.seo_description || "").trim();
        if (cleanSeoDesc.includes("\u2014")) {
          return jsonResponse({ error: "seo_description cannot contain an em dash (\u2014)." }, 400);
        }
        if (cleanSeoDesc.length > 320) {
          return jsonResponse({ error: "seo_description must be 320 characters or fewer." }, 400);
        }
        updateData.seoDescription = cleanSeoDesc || null;
      }
      if (body.application_tracks !== undefined) {
        const tracksRes = normalizeApplicationTracks(body.application_tracks);
        if (!tracksRes.ok) return jsonResponse({ error: tracksRes.error }, 400);
        updateData.applicationTracksJson = tracksRes.tracks.length > 0 ? JSON.stringify(tracksRes.tracks) : null;
      }
      if (body.original_published_date !== undefined) {
        const raw = String(body.original_published_date || "").trim();
        if (raw !== "" && !isValidCalendarIsoDate(raw)) {
          return jsonResponse({ error: "original_published_date must be a valid ISO date (YYYY-MM-DD) or empty." }, 400);
        }
        updateData.originalPublishedDate = raw || null;
      }
      if (body.last_checked_at !== undefined) updateData.lastCheckedAt = String(body.last_checked_at || "").trim() || null;
      if (body.cover_image !== undefined) {
        const img = String(body.cover_image || "").trim() || null;
        if (img && !isSafeImageRef(img)) return jsonResponse({ error: "Invalid cover_image URL." }, 400);
        updateData.coverImageUrl = img;
      }
      let parsedPatchCover: ValidatedImageUpload | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "job-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        parsedPatchCover = parsed;
      }
      if (body.agency_id !== undefined) updateData.agencyId = body.agency_id ? Number(body.agency_id) : null;
      if (updateData.status !== undefined && !(VALID_ALERT_STATUSES as readonly string[]).includes(String(updateData.status))) {
        return jsonResponse({ error: `Unknown alert status: ${updateData.status}` }, 400);
      }
      if (updateData.trustScore !== undefined && (!Number.isFinite(Number(updateData.trustScore)) || Number(updateData.trustScore) < 0 || Number(updateData.trustScore) > 100)) {
        return jsonResponse({ error: "trust_score must be between 0 and 100." }, 400);
      }
      // Approving through PATCH requires alerts:publish permission AND must pass the
      // same essential-fields gate as the approve/publish endpoints — no back door.
      if (updateData.status === "APPROVED" && existing.status !== "APPROVED" && currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, "alerts:publish")) {
        await recordAdminAudit("ADMIN_ACCESS_DENIED", `PATCH /api/v1/admin/alerts/${id} status:APPROVED role:${currentStaffAuth.role}`, currentStaffAuth.username, clientIp(request));
        return jsonResponse({ detail: `Forbidden: role "${ADMIN_ROLE_LABELS[currentStaffAuth.role]}" cannot publish alerts (requires alerts:publish).` }, 403);
      }
      if ((updateData.status ?? existing.status) === "APPROVED") {
        const merged = { ...existing, ...updateData };
        const missingPatch = missingEssentials(merged);
        if (missingPatch.length) {
          return jsonResponse({ error: `Cannot publish: missing essential information: ${missingPatch.join(", ")}.` }, 400);
        }
      }
      // Source URL / verification integrity on edit: an APPROVED alert must
      // keep an exact official source URL matching the agency's registered
      // domains. Drafts (PENDING/HELD/REJECTED) may be edited even before a
      // final official source URL is confirmed, as long as no dangerous URL
      // protocol is supplied.
      const nextStatus = updateData.status ?? existing.status;
      const nextTrust = Number(updateData.trustScore ?? existing.trustScore ?? 0);
      const nextSource = updateData.sourceUrl ?? existing.sourceUrl;
      let patchCoverExceptionAudit: string | null = null;
      if (nextStatus === "APPROVED") {
        if (currentStaffAuth) {
          const patchGate = checkIndependentReviewerGate({
            entityType: "alert",
            createdById: existing.createdById ?? null,
            actingUserId: currentStaffAuth.id,
            actingRole: currentStaffAuth.role,
            requireIndependentReviewer: await getRequireIndependentReviewer(),
          });
          if (!patchGate.allowed) {
            await recordAdminAudit("ADMIN_ACCESS_DENIED", `PATCH /api/v1/admin/alerts/${id} self_approve_blocked`, currentStaffAuth.username, clientIp(request));
            return jsonResponse({ error: patchGate.reason, code: patchGate.code }, 403);
          }
        }
        let domains: string[] = [];
        const domainAgencyId = updateData.agencyId ?? existing.agencyId;
        if (domainAgencyId) {
          const [agencyRow] = await db.select().from(agencies).where(eq(agencies.id, domainAgencyId)).limit(1);
          if (agencyRow) domains = parseOfficialDomains(agencyRow.officialDomains);
        }
        const check = validateOfficialSourceUrl(nextSource, domains);
        if (!check.ok) return jsonResponse({ error: check.error }, 400);
        updateData.sourceUrl = check.url;
        const nextCover = updateData.coverImageUrl !== undefined ? updateData.coverImageUrl : existing.coverImageUrl;
        const requireCover = await isCoverRequiredForPublish();
        const coverExceptionReq = body.cover_exception === true;
        const exceptionReasonStr = String(body.exception_reason || existing.exceptionReason || "").trim();
        if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
          return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
        }
        if (coverExceptionReq && exceptionReasonStr.length < 10) {
          return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
        }
        const patchChecklist = await evaluateAlertPublishChecklist(client, {
          alert: {
            id,
            agencyId: domainAgencyId,
            title: updateData.title ?? existing.title,
            positions: updateData.positions ?? existing.positions,
            positionsSummary: updateData.positionsSummary !== undefined ? updateData.positionsSummary : existing.positionsSummary,
            requirements: updateData.requirements !== undefined ? updateData.requirements : existing.requirements,
            intro: updateData.intro !== undefined ? updateData.intro : existing.intro,
            description: updateData.description !== undefined ? updateData.description : existing.description,
            deadline: updateData.deadline !== undefined ? updateData.deadline : existing.deadline,
            closingDate: updateData.closingDate !== undefined ? updateData.closingDate : existing.closingDate,
            originalPublishedDate: updateData.originalPublishedDate !== undefined ? updateData.originalPublishedDate : existing.originalPublishedDate,
            sourceUrl: check.url,
            applyUrl: updateData.applyUrl !== undefined ? updateData.applyUrl : existing.applyUrl,
            coverImageUrl: parsedPatchCover ? "pending-upload" : nextCover,
            eventType: updateData.eventType ?? existing.eventType,
            trustScore: nextTrust,
            exceptionReason: exceptionReasonStr || null,
          },
          domainMatched: check.domainMatched,
          requireCoverForPublish: requireCover,
          verifiedThreshold: await getVerifiedTrustThreshold(),
          actorRole: currentStaffAuth?.role,
          coverExceptionRequested: coverExceptionReq,
          exceptionReason: exceptionReasonStr,
        });
        if (!patchChecklist.canPublish) {
          return jsonResponse({ error: patchChecklist.blockers[0] || "Cannot publish: checklist validation failed.", checklist: patchChecklist }, 400);
        }
        if (coverExceptionReq) {
          updateData.exceptionReason = exceptionReasonStr;
          patchCoverExceptionAudit = exceptionReasonStr;
        }
        updateData.verificationChecklistJson = JSON.stringify(patchChecklist);
        if (existing.status !== "APPROVED") {
          updateData.workflowStatus = "published";
          updateData.reviewedById = currentStaffAuth?.id ?? null;
          updateData.reviewedBy = currentStaffAuth?.username || "admin";
          updateData.reviewedAt = new Date().toISOString();
          updateData.publishedById = currentStaffAuth?.id ?? null;
          updateData.publishedBy = currentStaffAuth?.username || "admin";
        }
      } else if (nextStatus === "REJECTED" && updateData.workflowStatus === undefined) {
        updateData.workflowStatus = "archived";
      } else if (nextStatus === "HELD" && updateData.workflowStatus === undefined) {
        updateData.workflowStatus = "in_review";
      }
      const trustThreshold = await getVerifiedTrustThreshold();
      updateData.isVerified = nextStatus === "APPROVED" && nextTrust >= trustThreshold;
      if (updateData.isVerified && !existing.verifiedAt) updateData.verifiedAt = new Date().toISOString();
      if (updateData.isVerified) {
        updateData.verifiedById = existing.verifiedById ?? (currentStaffAuth?.id ?? null);
      } else {
        updateData.verifiedAt = null;
        updateData.verifiedById = null;
      }
      updateData.updatedAt = new Date().toISOString();
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldCoverRef = parseMediaUrl(existing.coverImageUrl);
      const nextDesc = updateData.description !== undefined ? updateData.description : existing.description;
      const nextIntro = updateData.intro !== undefined ? updateData.intro : existing.intro;

      if (updateData.coverImageUrl !== undefined && !parsedPatchCover) {
        const refCheck = await mediaStorage.assertActiveMediaReference(updateData.coverImageUrl, "job-cover");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      if (updateData.description !== undefined || updateData.intro !== undefined) {
        const embCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([nextDesc, nextIntro]);
        if (!embCheck.ok) return jsonResponse({ error: embCheck.error }, embCheck.status);
      }

      let uploadedCoverKey: string | null = null;
      if (parsedPatchCover) {
        uploadedCoverKey = await mediaStorage.allocateUniqueOwnerKey("job-cover", formatRef(id), parsedPatchCover.sha256);
        updateData.coverImageUrl = await storeMedia(
          "job-cover",
          uploadedCoverKey,
          parsedPatchCover.mimeType,
          parsedPatchCover.dataBase64,
          { uploadedBy: actor },
        );
      }
      const nextCoverUrl = updateData.coverImageUrl !== undefined ? updateData.coverImageUrl : existing.coverImageUrl;
      await mediaStorage.ensureSchema();
      const tx = await client.transaction("write");
      try {
        const alertColMap: Record<string, string> = {
          title: "title",
          positions: "positions",
          deadline: "deadline",
          locationState: "location_state",
          location: "location",
          description: "description",
          closingDate: "closing_date",
          requirements: "requirements",
          sourceUrl: "source_url",
          status: "status",
          eventType: "event_type",
          trustScore: "trust_score",
          adminNotes: "admin_notes",
          intro: "intro",
          applyUrl: "apply_url",
          positionsSummary: "positions_summary",
          seoTitle: "seo_title",
          seoDescription: "seo_description",
          originalPublishedDate: "original_published_date",
          lastCheckedAt: "last_checked_at",
          coverImageUrl: "cover_image_url",
          agencyId: "agency_id",
          isVerified: "is_verified",
          verifiedAt: "verified_at",
          verifiedById: "verified_by_id",
          workflowStatus: "workflow_status",
          reviewedById: "reviewed_by_id",
          reviewedBy: "reviewed_by",
          reviewedAt: "reviewed_at",
          publishedById: "published_by_id",
          publishedBy: "published_by",
          evidenceNotes: "evidence_notes",
          evidenceSnapshot: "evidence_snapshot",
          verificationChecklistJson: "verification_checklist_json",
          exceptionReason: "exception_reason",
          applicationTracksJson: "application_tracks_json",
          updatedAt: "updated_at",
        };
        const setParts: string[] = [];
        const setArgs: any[] = [];
        for (const [prop, col] of Object.entries(alertColMap)) {
          if (updateData[prop] !== undefined) {
            setParts.push(`${col} = ?`);
            setArgs.push(prop === "isVerified" ? (updateData[prop] ? 1 : 0) : updateData[prop]);
          }
        }
        setArgs.push(id);
        await tx.execute({ sql: `UPDATE alerts SET ${setParts.join(", ")} WHERE id = ?`, args: setArgs });

        const usageStmts = buildEntityUsageSyncStatements({
          entityType: "alert",
          entityId: id,
          dedicatedRole: "job_cover",
          dedicatedUrl: nextCoverUrl,
          contentRole: "alert_content",
          contentTexts: [nextDesc, nextIntro],
          now: updateData.updatedAt,
        });
        for (const stmt of usageStmts) {
          await tx.execute(stmt);
        }
        await tx.commit();
      } catch (updateErr) {
        await tx.rollback().catch(() => {});
        if (uploadedCoverKey) {
          await mediaStorage.quarantineByExactKey("job-cover", uploadedCoverKey, actor, "Rollback: alert update failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(updateErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw updateErr;
      }

      if (updateData.coverImageUrl !== undefined) {
        const newCoverRef = parseMediaUrl(updateData.coverImageUrl);
        if (uploadedCoverKey) {
          await recordAdminAudit(
            oldCoverRef ? "MEDIA_REPLACED" : "MEDIA_UPLOADED",
            `kind:job-cover key:${uploadedCoverKey} prev:${oldCoverRef?.ownerKey || "none"} entity:alert:${id}`,
            actor,
            ip,
          );
        }
        if (
          canDeleteMedia &&
          oldCoverRef &&
          (!newCoverRef || newCoverRef.kind !== oldCoverRef.kind || newCoverRef.ownerKey !== oldCoverRef.ownerKey)
        ) {
          const qRes = await mediaStorage.quarantineByExactKey(
            oldCoverRef.kind,
            oldCoverRef.ownerKey,
            actor,
            `Replaced on alert:${id}`,
          );
          if (qRes.ok) {
            await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldCoverRef.kind} key:${oldCoverRef.ownerKey} reason:replaced_on_alert_${id}`, actor, ip);
          }
        }
      }
      const [updatedAlertFull] = await db.select().from(alerts).where(eq(alerts.id, id)).limit(1);
      if (patchCoverExceptionAudit) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `alert:${id} reason:${patchCoverExceptionAudit}`, actor, ip);
      }
      const beforeAlertSnap = snapshotAlertRecord(existing as unknown as Record<string, unknown>);
      const afterAlertSnap = updatedAlertFull
        ? snapshotAlertRecord(updatedAlertFull as unknown as Record<string, unknown>)
        : beforeAlertSnap;
      await recordContentVersion(client, {
        entityType: "alert",
        entityId: id,
        action: nextStatus === "APPROVED" && existing.status !== "APPROVED" ? "APPROVED" : "UPDATED",
        actor,
        beforeSnapshot: beforeAlertSnap,
        afterSnapshot: afterAlertSnap,
      }).catch(() => {});
      await recordAdminAudit("ALERT_UPDATED", `alert:${id} status:${nextStatus}`, actor, ip, {
        entityType: "alert",
        entityId: id,
        before: beforeAlertSnap,
        after: afterAlertSnap,
      });
      // Edit Save on an APPROVED alert must also dispatch: jobs first
      // created without notify would otherwise never reach dashboards.
      // dispatchJobNotifications is deduped by (user_id, alert_id) and
      // UNIQUE(alert_id, email), so re-saving never double-notifies;
      // it only backfills users/subscribers who have no record yet.
      let notifications: NotificationDispatchResult | null = null;
      if (nextStatus === "APPROVED" && body.notify_subscribers !== false) {
        const mergedAlert: any = { ...existing, ...updateData, id };
        let patchAgencyName = "Federal Agency";
        if (mergedAlert.agencyId) {
          const [agencyRow] = await db.select().from(agencies).where(eq(agencies.id, mergedAlert.agencyId)).limit(1);
          if (agencyRow) patchAgencyName = agencyRow.name;
        }
        notifications = await dispatchJobNotifications(
          mergedAlert,
          patchAgencyName,
          currentStaffAuth?.username || "admin",
          clientIp(request),
        );
      }
      const [a] = await db
        .select({
          id: alerts.id,
          title: alerts.title,
          status: alerts.status,
          eventType: alerts.eventType,
          trustScore: alerts.trustScore,
          sourceUrl: alerts.sourceUrl,
          deadline: alerts.deadline,
          locationState: alerts.locationState,
          location: alerts.location,
          description: alerts.description,
          closingDate: alerts.closingDate,
          positions: alerts.positions,
          requirements: alerts.requirements,
          contentExcerpt: alerts.contentExcerpt,
          aiClassification: alerts.aiClassification,
          aiConfidence: alerts.aiConfidence,
          aiRedFlags: alerts.aiRedFlags,
          isVerified: alerts.isVerified,
          verifiedAt: alerts.verifiedAt,
          verifiedById: alerts.verifiedById,
          workflowStatus: alerts.workflowStatus,
          createdById: alerts.createdById,
          createdBy: alerts.createdBy,
          reviewedById: alerts.reviewedById,
          reviewedBy: alerts.reviewedBy,
          reviewedAt: alerts.reviewedAt,
          publishedById: alerts.publishedById,
          publishedBy: alerts.publishedBy,
          evidenceNotes: alerts.evidenceNotes,
          evidenceSnapshot: alerts.evidenceSnapshot,
          exceptionReason: alerts.exceptionReason,
          adminNotes: alerts.adminNotes,
          coverImageUrl: alerts.coverImageUrl,
          applyUrl: alerts.applyUrl,
          originalPublishedDate: alerts.originalPublishedDate,
          lastCheckedAt: alerts.lastCheckedAt,
          positionsSummary: alerts.positionsSummary,
          intro: alerts.intro,
          scheduledPublishAt: alerts.scheduledPublishAt,
          applicationTracksJson: alerts.applicationTracksJson,
          clonedFromAlertId: alerts.clonedFromAlertId,
          seoTitle: alerts.seoTitle,
          seoDescription: alerts.seoDescription,
          agencyId: alerts.agencyId,
          createdAt: alerts.createdAt,
          agencyName: agencies.name,
          agencyAcronym: agencies.acronym,
          agencyOfficialDomains: agencies.officialDomains,
          portalName: portals.name,
          portalUrl: portals.url,
        })
        .from(alerts)
        .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
        .leftJoin(portals, eq(alerts.portalId, portals.id))
        .where(eq(alerts.id, id))
        .limit(1);
      if (!a) return jsonResponse({ detail: "Alert not found." }, 404);
      const srcMatched = validateOfficialSourceUrl(a.sourceUrl, parseOfficialDomains(a.agencyOfficialDomains));
      const trustBreakdown = computeTrustScoreBreakdown({
        sourceUrl: a.sourceUrl,
        domainMatched: srcMatched.ok && srcMatched.domainMatched,
        originalPublishedDate: a.originalPublishedDate,
        closingDate: a.closingDate,
        coverImageUrl: a.coverImageUrl,
        description: a.description,
        storedTrustScore: a.trustScore ?? 0,
        verifiedThreshold: await getVerifiedTrustThreshold(),
      });
      return jsonResponse({
        id: a.id,
        title: a.title,
        agency: { name: a.agencyName || "Federal Agency", acronym: a.agencyAcronym || "MDA" },
        portal: { name: a.portalName || "Official Portal", url: a.portalUrl || a.sourceUrl },
        agency_name: a.agencyName || "Federal Agency",
        agency_acronym: a.agencyAcronym || "MDA",
        portal_name: a.portalName || "Official Portal",
        portal_url: a.portalUrl || a.sourceUrl,
        deadline: a.deadline || "TBA",
        location_state: a.locationState || "",
        location: a.location || "",
        description: a.description || "",
        closing_date: isoClosingDate(a.closingDate),
          closing_date_text: closingDateText(a.closingDate),
        positions: a.positions || "Cadre Openings",
        requirements: a.requirements || "Standard Requirements",
        source_url: a.sourceUrl,
        content_excerpt: a.contentExcerpt || "",
        trust_score: a.trustScore,
        trust_score_overridden_by: null,
        trust_score_overridden_at: null,
        ai_classification: a.aiClassification || "UNCERTAIN",
        ai_confidence: a.aiConfidence ?? null,
        ai_red_flags: parseJsonStringArray(a.aiRedFlags),
        status: a.status,
        workflow_status: a.workflowStatus || (a.status === "APPROVED" ? "published" : a.status === "REJECTED" ? "archived" : a.status === "HELD" ? "in_review" : "draft"),
        scheduled_publish_at: a.scheduledPublishAt || null,
        cloned_from_alert_id: a.clonedFromAlertId ?? null,
        application_tracks: parseApplicationTracks(a.applicationTracksJson),
        event_type: a.eventType,
        is_verified: a.isVerified,
        verified_by: a.verifiedById ? (a.publishedBy || a.reviewedBy || null) : null,
        verified_by_id: a.verifiedById || null,
        verified_at: a.verifiedAt || null,
        created_by: a.createdBy || null,
        reviewed_by: a.reviewedBy || null,
        reviewed_at: a.reviewedAt || null,
        published_by: a.publishedBy || null,
        evidence_notes: a.evidenceNotes || "",
        evidence_snapshot: a.evidenceSnapshot || "",
        exception_reason: a.exceptionReason || "",
        trust_breakdown: trustBreakdown,
        admin_notes: a.adminNotes || "",
        cover_image: a.coverImageUrl || null,
        apply_url: a.applyUrl || null,
        original_published_date: a.originalPublishedDate || null,
        last_checked_at: a.lastCheckedAt || null,
        positions_summary: a.positionsSummary || null,
        seo_title: a.seoTitle || null,
        seo_description: a.seoDescription || null,
        intro: a.intro || null,
        agency_id: a.agencyId || null,
        report_count: 0,
        created_at: a.createdAt,
        notifications,
        recruitment_event: null,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)$/)![1], 10);
    try {
      const [existing] = await db
        .select({ id: alerts.id, coverImageUrl: alerts.coverImageUrl })
        .from(alerts)
        .where(eq(alerts.id, id))
        .limit(1);
      if (!existing) return jsonResponse({ detail: "Alert not found." }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldCoverRef = parseMediaUrl(existing.coverImageUrl);
      await mediaStorage.ensureSchema();
      const existingTables = new Set(
        ((await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'").catch(() => ({ rows: [] }))).rows as any[]).map((r) => String(r.name)),
      );
      const deletes: { sql: string; args: any[] }[] = [];
      for (const table of ["alert_actions", "alert_reports", "notifications", "web_users_saved_jobs", "telegram_job_watches", "web_notifications", "email_deliveries"]) {
        if (existingTables.has(table)) {
          deletes.push({ sql: `DELETE FROM "${table}" WHERE alert_id = ?`, args: [id] });
        }
      }
      if (existingTables.has("media_usages")) {
        deletes.push({ sql: "DELETE FROM media_usages WHERE entity_type = 'alert' AND entity_id = ?", args: [id] });
      }
      deletes.push({ sql: "DELETE FROM alerts WHERE id = ?", args: [id] });
      await client.batch(deletes, "write");
      if (canDeleteMedia && oldCoverRef) {
        const qRes = await mediaStorage.quarantineByExactKey(
          oldCoverRef.kind,
          oldCoverRef.ownerKey,
          actor,
          `Alert ${id} deleted`,
        );
        if (qRes.ok) {
          await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldCoverRef.kind} key:${oldCoverRef.ownerKey} reason:alert_${id}_deleted`, actor, ip);
        }
      }
      await recordAdminAudit("ALERT_DELETED", `alert:${id}`, actor, ip);
      return jsonResponse({ detail: "Alert deleted permanently.", id });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/alerts" && method === "POST") {
    try {
      const body = await request.json();
      const title = String(body.title || "").trim();
      if (!title) return jsonResponse({ error: "Alert title is required." }, 400);
      const status = String(body.status || "PENDING").trim();
      if (!(VALID_ALERT_STATUSES as readonly string[]).includes(status)) {
        return jsonResponse({ error: `Unknown alert status: ${status}` }, 400);
      }
      if (status === "APPROVED" && currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, "alerts:publish")) {
        await recordAdminAudit("ADMIN_ACCESS_DENIED", `POST /api/v1/admin/alerts status:APPROVED role:${currentStaffAuth.role}`, currentStaffAuth.username, clientIp(request));
        return jsonResponse({ detail: `Forbidden: role "${ADMIN_ROLE_LABELS[currentStaffAuth.role]}" can create PENDING/HELD drafts but requires alerts:publish to publish.` }, 403);
      }
      const trustScore = Number(body.trust_score ?? 0);
      if (!Number.isFinite(trustScore) || trustScore < 0 || trustScore > 100) {
        return jsonResponse({ error: "trust_score must be between 0 and 100." }, 400);
      }
      const closingDateRaw = String(body.closing_date || "").trim();
      if (closingDateRaw && !isValidCalendarIsoDate(closingDateRaw)) {
        return jsonResponse({ error: "closing_date must be a valid ISO date (YYYY-MM-DD) or empty." }, 400);
      }
      const origPubRaw = String(body.original_published_date || "").trim();
      if (origPubRaw && !isValidCalendarIsoDate(origPubRaw)) {
        return jsonResponse({ error: "original_published_date must be a valid ISO date (YYYY-MM-DD) or empty." }, 400);
      }
      const applyUrlRaw = String(body.apply_url || "").trim() || null;
      if (applyUrlRaw && !isSafeExternalHttpUrl(applyUrlRaw)) {
        return jsonResponse({ error: "apply_url must be a valid http(s) URL." }, 400);
      }
      const coverImageRaw = String(body.cover_image || "").trim() || null;
      if (coverImageRaw && !isSafeImageRef(coverImageRaw)) {
        return jsonResponse({ error: "Invalid cover_image URL." }, 400);
      }
      if (coverImageRaw && !body.cover_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(coverImageRaw, "job-cover");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      const alertDescRaw = String(body.description || "").trim() || null;
      const alertIntroRaw = String(body.intro || "").trim() || null;
      const embAlertCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([alertDescRaw, alertIntroRaw]);
      if (!embAlertCheck.ok) return jsonResponse({ error: embAlertCheck.error }, embAlertCheck.status);
      // Validate uploaded cover BEFORE creating any DB rows so failed
      // image uploads never leave orphan alerts behind.
      let parsedCover: ValidatedImageUpload | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "job-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        parsedCover = parsed;
      }

      let agencyId = body.agency_id ? Number(body.agency_id) : null;
      let agencyName = String(body.custom_agency_name || "").trim() || "Federal Agency";
      let agencyAcronym = String(body.custom_agency_acronym || "").trim() || "MDA";
      let officialDomains: string[] = [];
      let pendingDomainSubmitted: string | null = null;

      if (agencyId) {
        const [agencyRow] = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
        if (agencyRow) {
          agencyName = agencyRow.name;
          agencyAcronym = agencyRow.acronym;
          officialDomains = parseOfficialDomains(agencyRow.officialDomains);
        }
      } else if (String(body.custom_agency_name || "").trim()) {
        // Persist custom/external agency so the alert doesn't lose its agency on reload.
        // Security rule: custom agencies NEVER self-certify official domains from source_url.
        // Any candidate hostname is queued as 'pending' for independent admin verification.
        const customName = String(body.custom_agency_name).trim();
        const customAcronym = String(body.custom_agency_acronym || customName.slice(0, 12)).trim();
        const customSlug = slugifyClean(customAcronym || customName) || `agency-${Date.now()}`;
        const existingCustom = await db
          .select()
          .from(agencies)
          .where(or(sql`LOWER(${agencies.slug}) = ${customSlug}`, sql`LOWER(${agencies.acronym}) = ${customAcronym.toLowerCase()}`))
          .limit(1);
        if (existingCustom.length > 0) {
          agencyId = existingCustom[0].id;
          agencyName = existingCustom[0].name;
          agencyAcronym = existingCustom[0].acronym;
          officialDomains = parseOfficialDomains(existingCustom[0].officialDomains);
        } else {
          const [createdAg] = await db
            .insert(agencies)
            .values({
              name: customName,
              acronym: customAcronym,
              slug: customSlug,
              category: String(body.custom_category || "OTHER").trim(),
              description: "",
              officialDomains: "[]",
              isActive: true,
              logoUrl: "",
              subscriberCount: 0,
              totalAlertsSent: 0,
              avgConfidenceScore: 0,
              falsePositives: 0,
              scamDomainsBlocked: 0,
              vettedScore: 0,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            })
            .returning();
          if (createdAg) {
            agencyId = createdAg.id;
            agencyName = createdAg.name;
            agencyAcronym = createdAg.acronym;
            officialDomains = [];
            const candidate = extractCandidateDomainFromSourceUrl(body.source_url);
            if (candidate) {
              const submitted = await submitPendingDomainVerification({
                agencyId: createdAg.id,
                rawDomain: candidate,
                submittedBy: currentStaffAuth?.username || "admin",
                evidenceUrl: String(body.source_url || "").trim(),
                evidenceNotes: "Auto-queued from custom agency alert submission; requires independent verification before publishing.",
              });
              if (submitted.ok) {
                pendingDomainSubmitted = submitted.domain;
                await recordAdminAudit("AGENCY_DOMAIN_SUBMITTED", `agency:${createdAg.id} domain:${submitted.domain} source:custom_alert`, currentStaffAuth?.username || "admin", clientIp(request));
              }
            }
          }
        }
      }

      const now = new Date().toISOString();
      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ip = clientIp(request);
      // Editorial approval is not verification: is_verified requires
      // APPROVED status AND trust >= configured threshold (default 90).
      const [trustThreshold, requireCover, requireIndependentReviewer] = await Promise.all([
        getVerifiedTrustThreshold(),
        isCoverRequiredForPublish(),
        getRequireIndependentReviewer(),
      ]);
      const isVerified = status === "APPROVED" && trustScore >= trustThreshold;

      // Published (APPROVED) alerts must carry their exact official source
      // URL, validated against the agency's registered domains. Drafts may
      // be saved without one, but never with a dangerous URI scheme.
      const rawSource = String(body.source_url || "").trim();
      if (rawSource && !isSafeExternalHttpUrl(rawSource)) {
        return jsonResponse({ error: "source_url must be a valid http(s) URL." }, 400);
      }
      const sourceCheck = validateOfficialSourceUrl(rawSource, officialDomains);
      if (status === "APPROVED" && !sourceCheck.ok) {
        return jsonResponse({ error: sourceCheck.error }, 400);
      }
      const sourceUrl = sourceCheck.ok ? sourceCheck.url : rawSource;
      const coverExceptionReq = body.cover_exception === true;
      const exceptionReasonStr = String(body.exception_reason || "").trim();
      if (coverExceptionReq && currentStaffAuth?.role !== "super_admin") {
        return jsonResponse({ error: "Only Super Admin can log a cover-image exception.", code: "SUPER_ADMIN_REQUIRED" }, 403);
      }
      if (coverExceptionReq && exceptionReasonStr.length < 10) {
        return jsonResponse({ error: "Cover exception requires a documented reason (at least 10 characters)." }, 400);
      }
      let createChecklistJson: string | null = null;
      if (status === "APPROVED") {
        if (currentStaffAuth) {
          const createGate = checkIndependentReviewerGate({
            entityType: "alert",
            createdById: actorId,
            actingUserId: actorId,
            actingRole: currentStaffAuth.role,
            requireIndependentReviewer,
          });
          if (!createGate.allowed) {
            return jsonResponse({ error: createGate.reason, code: createGate.code }, 403);
          }
        }
        const createChecklist = await evaluateAlertPublishChecklist(client, {
          alert: {
            agencyId,
            title,
            positions: body.positions,
            positionsSummary: body.positions_summary,
            requirements: body.requirements,
            intro: body.intro,
            description: body.description,
            deadline: body.deadline,
            closingDate: closingDateRaw,
            originalPublishedDate: origPubRaw,
            sourceUrl,
            applyUrl: applyUrlRaw,
            coverImageUrl: parsedCover ? "pending-upload" : coverImageRaw,
            eventType: body.event_type || "RECRUITMENT_OPEN",
            trustScore,
            exceptionReason: exceptionReasonStr || null,
          },
          domainMatched: sourceCheck.ok && sourceCheck.domainMatched,
          requireCoverForPublish: requireCover,
          verifiedThreshold: trustThreshold,
          actorRole: currentStaffAuth?.role,
          coverExceptionRequested: coverExceptionReq,
          exceptionReason: exceptionReasonStr,
        });
        if (!createChecklist.canPublish) {
          return jsonResponse(
            {
              error: `${createChecklist.blockers[0] || "Cannot publish: checklist failed."} Save as PENDING/HELD draft instead.`,
              checklist: createChecklist,
            },
            400,
          );
        }
        createChecklistJson = JSON.stringify(createChecklist);
      }
      // Duplicate prevention: same official source, or same agency +
      // same normalised title, already in the system.
      if (!body.allow_duplicate && sourceUrl) {
        const existingAlerts = await db
          .select({ id: alerts.id, status: alerts.status, sourceUrl: alerts.sourceUrl, agencyId: alerts.agencyId, title: alerts.title })
          .from(alerts)
          .catch(() => []);
        const norm = (t: unknown) => String(t || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const dup = existingAlerts.find((a: any) => ["APPROVED", "PENDING", "HELD"].includes(a.status) && (String(a.sourceUrl || "").trim() === sourceUrl || (agencyId && a.agencyId === agencyId && norm(a.title) === norm(title))));
        if (dup) return jsonResponse({ error: `Possible duplicate of existing alert ${formatRef(dup.id)} (${dup.status}): ${dup.title}. Edit that listing, or pass allow_duplicate if this is genuinely a separate announcement.` }, 409);
      }
      // Verify portal_id actually belongs to the chosen agency before linking.
      let portalId: number | null = body.portal_id ? Number(body.portal_id) : null;
      if (portalId && agencyId) {
        const [portalRow] = await db.select({ id: portals.id, agencyId: portals.agencyId }).from(portals).where(eq(portals.id, portalId)).limit(1);
        if (!portalRow || portalRow.agencyId !== agencyId) portalId = null;
      }
      const domainReviewNeeded = status === "APPROVED" && sourceCheck.ok && !sourceCheck.domainMatched;
      const adminNotesValue = String(body.admin_notes || "").trim();
      const evidenceNotesValue = String(body.evidence_notes || "").trim() || null;
      const evidenceSnapshotValue = String(body.evidence_snapshot || "").trim() || null;
      const createSeoTitle = String(body.seo_title || "").trim() || null;
      const createSeoDesc = String(body.seo_description || "").trim() || null;
      if ((createSeoTitle && createSeoTitle.includes("\u2014")) || (createSeoDesc && createSeoDesc.includes("\u2014"))) {
        return jsonResponse({ error: "SEO title and description cannot contain em dashes (\u2014)." }, 400);
      }
      if (createSeoTitle && createSeoTitle.length > 180) {
        return jsonResponse({ error: "seo_title must be 180 characters or fewer." }, 400);
      }
      if (createSeoDesc && createSeoDesc.length > 320) {
        return jsonResponse({ error: "seo_description must be 320 characters or fewer." }, 400);
      }
      const tracksCreateRes = normalizeApplicationTracks(body.application_tracks);
      if (!tracksCreateRes.ok) {
        return jsonResponse({ error: tracksCreateRes.error }, 400);
      }
      const applicationTracksJson =
        tracksCreateRes.tracks.length > 0 ? JSON.stringify(tracksCreateRes.tracks) : null;
      const requestedWorkflowStatus = String(body.workflow_status || "").trim();
      const createWorkflowStatus: WorkflowStatus =
        status === "APPROVED"
          ? "published"
          : status === "REJECTED"
            ? "archived"
            : status === "HELD" || requestedWorkflowStatus === "in_review"
              ? "in_review"
              : "draft";

      await mediaStorage.ensureSchema();

      let created: any = {};
      let coverImageUrl: string | null = null;
      let coverOwnerKey: string | null = null;
      const txCreate = await client.transaction("write");
      try {
        const insertRes = await txCreate.execute({
          sql: `INSERT INTO alerts (
            event_type, title, positions, deadline, location_state, location,
            description, closing_date, requirements, source_url,
            content_excerpt, trust_score, ai_classification, ai_confidence,
            ai_red_flags, status, is_verified, verified_at, verified_by_id,
            recipients_count, sent_at, report_count, created_at, updated_at,
            agency_id, portal_id, decision_source, admin_notes, intro, apply_url,
            original_published_date, last_checked_at, positions_summary, cover_image_url,
            workflow_status, created_by_id, created_by, reviewed_by_id, reviewed_by, reviewed_at,
            published_by_id, published_by, evidence_notes, evidence_snapshot,
            verification_checklist_json, exception_reason, application_tracks_json, seo_title, seo_description
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
          args: [
            body.event_type || "RECRUITMENT_OPEN",
            title,
            String(body.positions || "").trim() || null,
            String(body.deadline || "").trim() || null,
            String(body.location_state || "").trim() || null,
            String(body.location || "").trim() || null,
            alertDescRaw,
            closingDateRaw || null,
            String(body.requirements || "").trim() || null,
            sourceUrl,
            String(body.content_excerpt || "").trim() || title,
            trustScore,
            "MANUAL",
            0,
            "[]",
            status,
            isVerified ? 1 : 0,
            isVerified ? now : null,
            isVerified ? actorId : null,
            0,
            isVerified ? now : null,
            0,
            now,
            now,
            agencyId,
            portalId,
            "MANUAL_ADMIN",
            adminNotesValue,
            alertIntroRaw,
            applyUrlRaw,
            origPubRaw || null,
            String(body.last_checked_at || "").trim() || now,
            String(body.positions_summary || "").trim() || null,
            parsedCover ? null : coverImageRaw,
            createWorkflowStatus,
            actorId,
            actor,
            status === "APPROVED" ? actorId : null,
            status === "APPROVED" ? actor : null,
            status === "APPROVED" ? now : null,
            status === "APPROVED" ? actorId : null,
            status === "APPROVED" ? actor : null,
            evidenceNotesValue,
            evidenceSnapshotValue,
            createChecklistJson,
            status === "APPROVED" && coverExceptionReq ? exceptionReasonStr : null,
            applicationTracksJson,
            createSeoTitle,
            createSeoDesc,
          ],
        });
        created = (insertRes.rows[0] as any) || {};
        coverImageUrl = created.cover_image_url || null;

        // Upload & attach cover inside the SAME atomic write transaction so any
        // cover storage or attachment failure rolls back the alert, asset, and usages together.
        if (created.id && parsedCover) {
          coverOwnerKey = await mediaStorage.allocateUniqueOwnerKey(
            "job-cover",
            formatRef(Number(created.id)),
            parsedCover.sha256,
            txCreate,
          );
          const storedCover = await mediaStorage.put(
            {
              kind: "job-cover",
              ownerKey: coverOwnerKey,
              mimeType: parsedCover.mimeType,
              dataBase64: parsedCover.dataBase64,
              uploadedBy: actor,
            },
            txCreate,
          );
          coverImageUrl = storedCover.url;
          await txCreate.execute({
            sql: "UPDATE alerts SET cover_image_url = ? WHERE id = ?",
            args: [coverImageUrl, created.id],
          });
          created.cover_image_url = coverImageUrl;
        }

        if (created.id) {
          const usageStmts = buildEntityUsageSyncStatements({
            entityType: "alert",
            entityId: Number(created.id),
            dedicatedRole: "job_cover",
            dedicatedUrl: coverImageUrl,
            contentRole: "alert_content",
            contentTexts: [alertDescRaw, alertIntroRaw],
            now,
          });
          for (const stmt of usageStmts) {
            await txCreate.execute(stmt);
          }
        }
        await txCreate.commit();
      } catch (createErr) {
        await txCreate.rollback().catch(() => {});
        if (isMediaInactiveTriggerError(createErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw createErr;
      }

      if (created.id && coverOwnerKey) {
        await recordAdminAudit("MEDIA_UPLOADED", `kind:job-cover key:${coverOwnerKey} entity:alert:${created.id}`, actor, ip);
      }
      let telegram: Awaited<ReturnType<typeof broadcastAlert>> | null = null;
      let notifications: NotificationDispatchResult | null = null;
      if (body.notify_subscribers && status === "APPROVED" && created.id) {
        telegram = body.dry_run
          ? await broadcastAlert(title, agencyName, jobPageUrl(Number(created.id), title), trustScore, { dryRun: true, deadline: body.deadline || null })
          : await broadcastOnce(Number(created.id), title, agencyName, jobPageUrl(Number(created.id), title), trustScore, body.deadline || null, false, actor, ip);
        if (!body.dry_run) {
          notifications = await dispatchJobNotifications(
            {
              id: Number(created.id),
              title,
              deadline: body.deadline || null,
              closingDate: created.closing_date ?? (closingDateRaw || null),
              positions: body.positions,
              location: body.location,
              locationState: body.location_state,
              description: body.description,
              agencyId: created.agency_id != null ? Number(created.agency_id) : agencyId,
            },
            agencyName,
            actor,
            ip,
          );
        }
      }
      if (created.id) {
        const createdAlertSnap = snapshotAlertRecord(created);
        await recordContentVersion(client, {
          entityType: "alert",
          entityId: Number(created.id),
          action: "CREATED",
          actor,
          afterSnapshot: createdAlertSnap,
        }).catch(() => {});
        await recordAdminAudit("ALERT_CREATED", `alert:${created.id} status:${status}`, actor, ip, {
          entityType: "alert",
          entityId: created.id,
          before: null,
          after: createdAlertSnap,
        });
      } else {
        await recordAdminAudit("ALERT_CREATED", `alert:${created.id} status:${status}`, actor, ip);
      }
      if (status === "APPROVED" && coverExceptionReq && created.id) {
        await recordAdminAudit("SUPER_ADMIN_COVER_EXCEPTION", `alert:${created.id} reason:${exceptionReasonStr}`, actor, ip);
      }

      return jsonResponse({
        detail: isVerified ? "Job post created and verified." : "Job post created. It is not labelled verified until approved with a trust score of 90 or more.",
        domain_review_needed: domainReviewNeeded,
        pending_domain_verification: pendingDomainSubmitted,
        telegram,
        notifications,
        alert: {
          id: created.id,
          title: created.title,
          agency: { name: agencyName, acronym: agencyAcronym },
          portal: null,
          agency_name: agencyName,
          agency_acronym: agencyAcronym,
          portal_name: "Official Portal",
          portal_url: created.source_url,
          deadline: created.deadline,
          location_state: created.location_state || "",
          location: created.location || "",
          description: created.description || "",
          closing_date: created.closing_date || null,
          positions: created.positions,
          requirements: created.requirements,
          source_url: created.source_url,
          content_excerpt: created.content_excerpt,
          trust_score: created.trust_score,
          ai_classification: created.ai_classification,
          ai_confidence: created.ai_confidence,
          ai_red_flags: [],
          status: created.status,
          workflow_status: created.workflow_status || createWorkflowStatus,
          event_type: created.event_type,
          is_verified: Boolean(created.is_verified),
          verified_by: created.verified_by_id ? (created.published_by || created.reviewed_by || actor) : null,
          verified_by_id: created.verified_by_id || null,
          verified_at: created.verified_at,
          created_by: created.created_by || actor,
          evidence_notes: created.evidence_notes || "",
          evidence_snapshot: created.evidence_snapshot || "",
          exception_reason: created.exception_reason || "",
          admin_notes: created.admin_notes || "",
          cover_image: coverImageUrl,
          apply_url: created.apply_url || null,
          original_published_date: created.original_published_date || null,
          last_checked_at: created.last_checked_at || null,
          positions_summary: created.positions_summary || null,
          seo_title: created.seo_title || null,
          seo_description: created.seo_description || null,
          intro: created.intro || null,
          agency_id: created.agency_id || null,
          report_count: 0,
          created_at: created.created_at,
          recruitment_event: null,
        },
      }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 10. Admin Agencies Management ─────────────────────────────────────────
  if (pathname === "/api/v1/admin/agencies" && method === "GET") {
    try {
      const search = (url.searchParams.get("search") || "").toLowerCase().trim();
      const category = (url.searchParams.get("category") || "").toLowerCase().trim();

      const [allAgencies, allPortals, allAlerts] = await Promise.all([
        db.select().from(agencies),
        db.select({
          id: portals.id,
          agencyId: portals.agencyId,
          url: portals.url,
          isActive: portals.isActive,
          status: portals.status,
          healthStatus: portals.healthStatus,
        }).from(portals),
        db.select({ agencyId: alerts.agencyId }).from(alerts),
      ]);
      const subCounts = new Map<number, number>();

      let filtered = allAgencies;
      if (category) {
        filtered = filtered.filter(
          (a) =>
            a.category?.toLowerCase().includes(category) ||
            category.includes(a.category?.toLowerCase() || "")
        );
      }
      if (search) {
        filtered = filtered.filter(
          (a) =>
            a.name.toLowerCase().includes(search) ||
            a.acronym.toLowerCase().includes(search) ||
            a.slug.toLowerCase().includes(search)
        );
      }

      const results = filtered.map((agency) => {
        const agencyPortals = allPortals.filter((p) => p.agencyId === agency.id);
        const agencyAlerts = allAlerts.filter((a) => a.agencyId === agency.id);

    // The agency's main portal, selected the same way as the public
    // agencies endpoint so the admin UI shows the same portal URL.
    const mainPortal =
      agencyPortals.find((p) => p.isActive && (p.status?.toLowerCase() === "online" || p.healthStatus?.toLowerCase() === "online"))
      || agencyPortals.find((p) => p.isActive)
      || agencyPortals[0];

        const officialDomains = parseOfficialDomains(agency.officialDomains);

        return {
          id: agency.id,
          name: agency.name,
          acronym: agency.acronym,
          slug: agency.slug,
          official_domains: officialDomains,
          logo_url: agency.logoUrl || "",
          logo_needs_dark_chip: Boolean(agency.logoNeedsDarkChip),
          logo_is_wide: Boolean(agency.logoIsWide),
          category: agency.category,
          is_active: agency.isActive ?? true,
          description: agency.description || "",
          vetted_score: agency.vettedScore ?? null,
          avg_confidence_score: agency.avgConfidenceScore ?? null,
          false_positives: agency.falsePositives || 0,
          scam_domains_blocked: agency.scamDomainsBlocked || 0,
          subscriber_count: subCounts.get(agency.id) ?? agency.subscriberCount ?? 0,
          total_alerts_sent: agency.totalAlertsSent || 0,
          portal_count: agencyPortals.length,
          portal_id: mainPortal ? mainPortal.id : null,
          portal_url: mainPortal ? mainPortal.url : "",
          alert_count: agencyAlerts.length,
          created_at: agency.createdAt || new Date().toISOString(),
          updated_at: agency.updatedAt || new Date().toISOString(),
        };
      });

      return jsonResponse(results);
    } catch (err: any) {
      console.error("Error in /api/v1/admin/agencies:", err);
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/agencies" && method === "POST") {
    try {
      const body = await request.json();
      const name = String(body.name || "").trim();
      const acronym = String(body.acronym || "").trim();
      const slug = slugifyClean(String(body.slug || acronym || name).trim());
      if (!name || !acronym) return jsonResponse({ error: "Agency name and acronym are required." }, 400);
      if (!slug || !VALID_SLUG_RE.test(slug)) return jsonResponse({ error: "Agency slug must use letters, numbers, and hyphens only." }, 400);
      const existingAgencySlug = await client.execute({
        sql: "SELECT id FROM agencies WHERE LOWER(slug) = LOWER(?) LIMIT 1",
        args: [slug],
      });
      if (existingAgencySlug.rows.length > 0) {
        return jsonResponse({ error: `An agency with slug '${slug}' already exists.` }, 409);
      }
      const category = String(body.category || "OTHER").trim();
      const description = String(body.description || "").trim();
      const createPortalUrl = String(body.portal_url || "").trim();
      if (createPortalUrl && !isSafeExternalHttpUrl(createPortalUrl)) {
        return jsonResponse({ error: "portal_url must be a valid http(s) URL." }, 400);
      }
      const rawLogoUrl = String(body.logo_url || "").trim();
      if (rawLogoUrl && !isSafeImageRef(rawLogoUrl)) {
        return jsonResponse({ error: "Invalid logo_url." }, 400);
      }
      if (rawLogoUrl && !body.logo_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(rawLogoUrl, "logo");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      const embAgencyCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([description]);
      if (!embAgencyCheck.ok) return jsonResponse({ error: embAgencyCheck.error }, embAgencyCheck.status);
      // Validate uploaded logo BEFORE inserting the agency row.
      let parsedLogo: ValidatedImageUpload | null = null;
      if (body.logo_data_url) {
        const parsed = parseUploadedImage(body.logo_data_url, "logo");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        parsedLogo = parsed;
      }
      // Submitted domains are NEVER self-approved on agency creation.
      // They are recorded as 'pending' in agency_domain_verifications for independent review.
      const submittedDomainInputs = Array.isArray(body.official_domains)
        ? body.official_domains.map((d: unknown) => String(d).trim()).filter(Boolean)
        : parseOfficialDomains(String(body.official_domains || ""));
      for (const candidate of submittedDomainInputs) {
        const check = normalizeOfficialDomainCandidate(candidate);
        if (!check.ok) return jsonResponse({ error: check.error }, 400);
      }

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      let logoUrl = rawLogoUrl;
      let uploadedLogoKey: string | null = null;
      if (parsedLogo) {
        uploadedLogoKey = await mediaStorage.allocateUniqueOwnerKey("logo", slug, parsedLogo.sha256);
        logoUrl = await storeMedia("logo", uploadedLogoKey, parsedLogo.mimeType, parsedLogo.dataBase64, {
          uploadedBy: actor,
        });
      }
      const vettedScoreVal = Number.isFinite(Number(body.vetted_score)) ? Math.max(0, Math.min(100, Number(body.vetted_score))) : 0;
      // Cutover stage 3: flags are admin-set DB values only; no
      // registry guess for a new agency.
      const logoNeedsDarkChipVal = Boolean(body.logo_needs_dark_chip);
      const logoIsWideVal = Boolean(body.logo_is_wide);
      const nowIsoAgency = new Date().toISOString();
      await mediaStorage.ensureSchema();
      let created: any;
      const txAgency = await client.transaction("write");
      try {
        const isActiveVal = body.is_active === false || Number(body.is_active) === 0 ? 0 : 1;
        const ins = await txAgency.execute({
          sql: `INSERT INTO agencies (
                  name, acronym, slug, category, description, official_domains, is_active,
                  logo_url, logo_needs_dark_chip, logo_is_wide,
                  subscriber_count, total_alerts_sent, avg_confidence_score,
                  false_positives, scam_domains_blocked, vetted_score, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, '[]', ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?, ?) RETURNING *`,
          args: [
            name,
            acronym,
            slug,
            category,
            description,
            isActiveVal,
            logoUrl,
            logoNeedsDarkChipVal ? 1 : 0,
            logoIsWideVal ? 1 : 0,
            vettedScoreVal,
            nowIsoAgency,
            nowIsoAgency,
          ],
        });
        const row = (ins.rows[0] as any) || null;
        if (row) {
          created = {
            id: Number(row.id),
            name: String(row.name),
            acronym: String(row.acronym),
            slug: String(row.slug),
            category: String(row.category),
            description: String(row.description || ""),
            officialDomains: String(row.official_domains || "[]"),
            isActive: Boolean(row.is_active),
            logoUrl: String(row.logo_url || ""),
            logoNeedsDarkChip: Boolean(row.logo_needs_dark_chip),
            logoIsWide: Boolean(row.logo_is_wide),
            logo_needs_dark_chip: Boolean(row.logo_needs_dark_chip),
            logo_is_wide: Boolean(row.logo_is_wide),
            subscriberCount: Number(row.subscriber_count || 0),
            totalAlertsSent: Number(row.total_alerts_sent || 0),
            avgConfidenceScore: Number(row.avg_confidence_score || 0),
            falsePositives: Number(row.false_positives || 0),
            scamDomainsBlocked: Number(row.scam_domains_blocked || 0),
            vettedScore: Number(row.vetted_score || 0),
            createdAt: String(row.created_at || nowIsoAgency),
            updatedAt: String(row.updated_at || nowIsoAgency),
          };
          const usageStmts = buildEntityUsageSyncStatements({
            entityType: "agency",
            entityId: created.id,
            dedicatedRole: "agency_logo",
            dedicatedUrl: logoUrl,
            contentRole: "agency_content",
            contentTexts: [description],
            now: nowIsoAgency,
          });
          for (const stmt of usageStmts) {
            await txAgency.execute(stmt);
          }
        }
        await txAgency.commit();
      } catch (insertErr) {
        await txAgency.rollback().catch(() => {});
        if (uploadedLogoKey) {
          await mediaStorage.quarantineByExactKey("logo", uploadedLogoKey, actor, "Rollback: agency create failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(insertErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        const msg = String((insertErr as { message?: string })?.message || "");
        if (/UNIQUE constraint failed/i.test(msg)) {
          return jsonResponse({ error: `An agency with slug '${slug}' already exists.` }, 409);
        }
        throw insertErr;
      }

      if (uploadedLogoKey) {
        await recordAdminAudit("MEDIA_UPLOADED", `kind:logo key:${uploadedLogoKey} entity:agency:${created?.id}`, actor, ip);
      }

      const pendingDomains: string[] = [];
      if (created && submittedDomainInputs.length > 0) {
        for (const candidate of submittedDomainInputs) {
          const res = await submitPendingDomainVerification({
            agencyId: created.id,
            rawDomain: candidate,
            submittedBy: actor,
            evidenceUrl: createPortalUrl || null,
            evidenceNotes: String(body.domain_evidence_notes || "Submitted during agency creation; awaiting independent verification.").trim(),
          });
          if (res.ok) pendingDomains.push(res.domain);
        }
      }

      // A Portal URL on create lands in the portals table, the same place
      // the public agency endpoints read it from.
      if (created && createPortalUrl) {
        await db.insert(portals).values(newPortalValues(name, createPortalUrl, created.id));
      }
      if (created) {
        const createdAgencySnap = snapshotAgencyRecord(created);
        await recordContentVersion(client, {
          entityType: "agency",
          entityId: Number(created.id),
          action: "CREATED",
          actor,
          afterSnapshot: createdAgencySnap,
        }).catch(() => {});
        await recordAdminAudit("AGENCY_CREATED", `agency:${created.id} slug:${slug} pending_domains:${pendingDomains.join(",")}`, actor, ip, {
          entityType: "agency",
          entityId: created.id,
          before: null,
          after: createdAgencySnap,
        });
      } else {
        await recordAdminAudit("AGENCY_CREATED", `agency:${created?.id} slug:${slug} pending_domains:${pendingDomains.join(",")}`, currentStaffAuth?.username || "admin", clientIp(request));
      }

      return jsonResponse({ ...created, pending_domains: pendingDomains }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)$/)![1], 10);
    try {
      const body = await request.json();
      const updateData: any = {};
      if (body.name !== undefined) updateData.name = String(body.name).trim();
      if (body.acronym !== undefined) updateData.acronym = String(body.acronym).trim();
      if (body.slug !== undefined) {
        const cleaned = slugifyClean(String(body.slug).trim());
        if (!cleaned || !VALID_SLUG_RE.test(cleaned)) return jsonResponse({ error: "Agency slug must use letters, numbers, and hyphens only." }, 400);
        updateData.slug = cleaned;
      }
      if (body.category !== undefined) updateData.category = body.category;
      if (body.description !== undefined) updateData.description = body.description;
      const queuedPendingDomains: string[] = [];
      if (body.official_domains !== undefined) {
        // Security rule: PATCH /admin/agencies/:id never directly writes unverified
        // official_domains. Any new domain not already approved is queued as 'pending'
        // in agency_domain_verifications for independent review.
        const [existingAgencyForDomains] = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
        const alreadyApproved = new Set(
          parseOfficialDomains(existingAgencyForDomains?.officialDomains || "[]").map((d) => d.toLowerCase()),
        );
        const incoming = Array.isArray(body.official_domains)
          ? body.official_domains.map((d: unknown) => String(d).trim()).filter(Boolean)
          : parseOfficialDomains(String(body.official_domains));
        for (const candidate of incoming) {
          const check = normalizeOfficialDomainCandidate(candidate);
          if (!check.ok) return jsonResponse({ error: check.error }, 400);
          if (!alreadyApproved.has(check.domain)) {
            const sub = await submitPendingDomainVerification({
              agencyId: id,
              rawDomain: check.domain,
              submittedBy: currentStaffAuth?.username || "admin",
              evidenceUrl: body.domain_evidence_url ? String(body.domain_evidence_url).trim() : null,
              evidenceNotes: body.domain_evidence_notes ? String(body.domain_evidence_notes).trim() : "Submitted via agency edit form; awaiting independent approval.",
            });
            if (sub.ok && sub.status === "pending") {
              queuedPendingDomains.push(sub.domain);
            }
          }
        }
      }
      if (body.is_active !== undefined) updateData.isActive = Boolean(body.is_active);
      if (body.vetted_score !== undefined) updateData.vettedScore = body.vetted_score;
      if (body.logo_needs_dark_chip !== undefined) updateData.logoNeedsDarkChip = Boolean(body.logo_needs_dark_chip);
      if (body.logo_is_wide !== undefined) updateData.logoIsWide = Boolean(body.logo_is_wide);
      if (body.logo_url !== undefined) {
        const lu = String(body.logo_url || "").trim();
        if (lu && !isSafeImageRef(lu)) return jsonResponse({ error: "Invalid logo_url." }, 400);
        updateData.logoUrl = lu;
      }
      if (body.portal_url !== undefined) {
        const pu = String(body.portal_url || "").trim();
        if (pu && !isSafeExternalHttpUrl(pu)) return jsonResponse({ error: "portal_url must be a valid http(s) URL." }, 400);
      }
      const [existingAgency] = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
      if (!existingAgency) return jsonResponse({ error: "Agency not found" }, 404);
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldLogoRef = parseMediaUrl(existingAgency.logoUrl);
      const nextDescription = updateData.description !== undefined ? String(updateData.description) : String(existingAgency.description || "");

      if (updateData.logoUrl !== undefined && !body.logo_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(updateData.logoUrl, "logo");
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      if (updateData.description !== undefined) {
        const embCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([nextDescription]);
        if (!embCheck.ok) return jsonResponse({ error: embCheck.error }, embCheck.status);
      }

      let uploadedLogoKey: string | null = null;
      if (body.logo_data_url) {
        const parsed = parseUploadedImage(body.logo_data_url, "logo");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        const key = String(updateData.slug || existingAgency.slug || existingAgency.acronym || id).toLowerCase();
        uploadedLogoKey = await mediaStorage.allocateUniqueOwnerKey("logo", key, parsed.sha256);
        updateData.logoUrl = await storeMedia("logo", uploadedLogoKey, parsed.mimeType, parsed.dataBase64, {
          uploadedBy: actor,
        });
      }
      const nowIsoAgencyPatch = new Date().toISOString();
      updateData.updatedAt = nowIsoAgencyPatch;
      const nextLogoUrl = updateData.logoUrl !== undefined ? updateData.logoUrl : existingAgency.logoUrl;

      await mediaStorage.ensureSchema();
      const txPatch = await client.transaction("write");
      try {
        const agencyColMap: Record<string, string> = {
          name: "name",
          acronym: "acronym",
          slug: "slug",
          category: "category",
          description: "description",
          isActive: "is_active",
          vettedScore: "vetted_score",
          logoUrl: "logo_url",
          logoNeedsDarkChip: "logo_needs_dark_chip",
          logoIsWide: "logo_is_wide",
          updatedAt: "updated_at",
        };
        const setParts: string[] = [];
        const setArgs: any[] = [];
        for (const [prop, col] of Object.entries(agencyColMap)) {
          if (updateData[prop] !== undefined) {
            setParts.push(`${col} = ?`);
            setArgs.push(
              prop === "isActive" || prop === "logoNeedsDarkChip" || prop === "logoIsWide"
                ? (updateData[prop] ? 1 : 0)
                : updateData[prop],
            );
          }
        }
        setArgs.push(id);
        await txPatch.execute({ sql: `UPDATE agencies SET ${setParts.join(", ")} WHERE id = ?`, args: setArgs });

        const usageStmts = buildEntityUsageSyncStatements({
          entityType: "agency",
          entityId: id,
          dedicatedRole: "agency_logo",
          dedicatedUrl: nextLogoUrl,
          contentRole: "agency_content",
          contentTexts: [nextDescription],
          now: nowIsoAgencyPatch,
        });
        for (const stmt of usageStmts) {
          await txPatch.execute(stmt);
        }
        await txPatch.commit();
      } catch (updateErr) {
        await txPatch.rollback().catch(() => {});
        if (uploadedLogoKey) {
          await mediaStorage.quarantineByExactKey("logo", uploadedLogoKey, actor, "Rollback: agency update failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(updateErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw updateErr;
      }

      if (updateData.logoUrl !== undefined) {
        const newLogoRef = parseMediaUrl(updateData.logoUrl);
        if (uploadedLogoKey) {
          await recordAdminAudit(
            oldLogoRef ? "MEDIA_REPLACED" : "MEDIA_UPLOADED",
            `kind:logo key:${uploadedLogoKey} prev:${oldLogoRef?.ownerKey || "none"} entity:agency:${id}`,
            actor,
            ip,
          );
        }
        if (
          canDeleteMedia &&
          oldLogoRef &&
          (!newLogoRef || newLogoRef.kind !== oldLogoRef.kind || newLogoRef.ownerKey !== oldLogoRef.ownerKey)
        ) {
          const qRes = await mediaStorage.quarantineByExactKey(
            oldLogoRef.kind,
            oldLogoRef.ownerKey,
            actor,
            `Replaced on agency:${id}`,
          );
          if (qRes.ok) {
            await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldLogoRef.kind} key:${oldLogoRef.ownerKey} reason:replaced_on_agency_${id}`, actor, ip);
          }
        }
      }

      // The agency's public portal_url lives in the portals table, not on
      // the agencies row, so a Portal URL edit lands there: update the
      // agency's main portal, or create one when it has none yet. An empty
      // value clears nothing — it simply leaves the portal untouched.
      if (body.portal_url !== undefined) {
        const portalUrl = String(body.portal_url || "").trim();
        if (portalUrl) {
          const agencyPortals = await db.select().from(portals).where(eq(portals.agencyId, id));
          const mainPortal =
            agencyPortals.find((p) => p.isActive && (p.status?.toLowerCase() === "online" || p.healthStatus?.toLowerCase() === "online"))
            || agencyPortals.find((p) => p.isActive)
            || agencyPortals[0];
          if (mainPortal) {
            await db.update(portals).set({ url: portalUrl, updatedAt: new Date().toISOString() }).where(eq(portals.id, mainPortal.id));
          } else {
            const [agencyRow] = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
            await db.insert(portals).values(newPortalValues(agencyRow ? agencyRow.name : "Official", portalUrl, id));
          }
        }
      }

      const [updated] = await db.select().from(agencies).where(eq(agencies.id, id)).limit(1);
      if (!updated) return jsonResponse({ error: "Agency not found" }, 404);
      const beforeAgencySnap = snapshotAgencyRecord(existingAgency as unknown as Record<string, unknown>);
      const afterAgencySnap = snapshotAgencyRecord(updated as unknown as Record<string, unknown>);
      await recordContentVersion(client, {
        entityType: "agency",
        entityId: id,
        action: "UPDATED",
        actor,
        beforeSnapshot: beforeAgencySnap,
        afterSnapshot: afterAgencySnap,
      }).catch(() => {});
      await recordAdminAudit("AGENCY_UPDATED", `agency:${id} queued_domains:${queuedPendingDomains.join(",")}`, actor, ip, {
        entityType: "agency",
        entityId: id,
        before: beforeAgencySnap,
        after: afterAgencySnap,
      });
      return jsonResponse({
        ...updated,
        logo_needs_dark_chip: Boolean(updated.logoNeedsDarkChip),
        logo_is_wide: Boolean(updated.logoIsWide),
        pending_domains_submitted: queuedPendingDomains,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 10a2. Admin Status Hubs (Agency & Candidate Hubs) ───────────────────────
  if (pathname === "/api/v1/admin/status-hubs" && method === "GET") {
    try {
      await ensureContentSchema();
      const search = (url.searchParams.get("search") || "").trim().toLowerCase();
      const statusFilter = (url.searchParams.get("status") || "all").trim().toLowerCase();
      const rowsRes = await client.execute(
        `SELECT h.*, a.name AS agency_name, a.acronym AS agency_acronym
         FROM agency_status_hubs h
         LEFT JOIN agencies a ON a.id = h.agency_id OR LOWER(a.slug) = LOWER(h.agency_slug)
         ORDER BY LOWER(h.agency_slug) ASC`,
      );
      let results = (rowsRes.rows as Array<Record<string, unknown>>).map(mapDbStatusHubRowToAdmin);
      if (statusFilter === "active") {
        results = results.filter((h) => h.is_active);
      } else if (statusFilter === "inactive") {
        results = results.filter((h) => !h.is_active);
      }
      if (search) {
        results = results.filter((h) =>
          [h.agency_slug, h.agency_name, h.agency_acronym, h.headline, h.seo_title]
            .some((v) => String(v || "").toLowerCase().includes(search)),
        );
      }
      return jsonResponse({ results, count: results.length });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/)![1], 10);
    try {
      await ensureContentSchema();
      const res = await client.execute({
        sql: `SELECT h.*, a.name AS agency_name, a.acronym AS agency_acronym
              FROM agency_status_hubs h
              LEFT JOIN agencies a ON a.id = h.agency_id OR LOWER(a.slug) = LOWER(h.agency_slug)
              WHERE h.id = ? LIMIT 1`,
        args: [id],
      });
      if (res.rows.length === 0) return jsonResponse({ error: "Status hub not found." }, 404);
      return jsonResponse(mapDbStatusHubRowToAdmin(res.rows[0] as Record<string, unknown>));
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/status-hubs" && method === "POST") {
    try {
      await ensureContentSchema();
      await mediaStorage.ensureSchema();
      await ensureAuditDiffSchema();
      const body = (await request.json()) as Record<string, unknown>;
      const val = normalizeAndValidateStatusHubInput(body, null);
      if (!val.ok) return jsonResponse({ error: val.error }, 400);
      const d = val.data;
      const slug = String(d.agency_slug);

      const dupRes = await client.execute({
        sql: "SELECT id FROM agency_status_hubs WHERE LOWER(agency_slug) = LOWER(?) LIMIT 1",
        args: [slug],
      });
      if (dupRes.rows.length > 0) {
        return jsonResponse({ error: `Status hub already exists for '${slug}'. Edit the existing record instead.` }, 409);
      }

      if (d.cover_image && !body.cover_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(String(d.cover_image));
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      const embCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([
        String(d.summary),
        String(d.how_to_check),
        String(d.warning),
        String(d.next_step),
      ]);
      if (!embCheck.ok) return jsonResponse({ error: embCheck.error }, embCheck.status);

      let parsedCover: ValidatedImageUpload | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "blog-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        parsedCover = parsed;
      }

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      let uploadedCoverKey: string | null = null;
      if (parsedCover) {
        uploadedCoverKey = await mediaStorage.allocateUniqueOwnerKey("blog-cover", `${slug}-hub`, parsedCover.sha256);
        d.cover_image = await storeMedia("blog-cover", uploadedCoverKey, parsedCover.mimeType, parsedCover.dataBase64, {
          uploadedBy: actor,
        });
      }

      const agencyMatchRes = await client.execute({
        sql: "SELECT id FROM agencies WHERE LOWER(slug) = LOWER(?) LIMIT 1",
        args: [slug],
      });
      const linkedAgencyId =
        body.agency_id != null
          ? Number(body.agency_id)
          : agencyMatchRes.rows[0]
            ? Number((agencyMatchRes.rows[0] as { id?: unknown }).id)
            : null;

      const nowHub = new Date().toISOString();
      let insertedRow: Record<string, unknown> | null = null;
      const tx = await client.transaction("write");
      try {
        const ins = await tx.execute({
          sql: `INSERT INTO agency_status_hubs (
                  agency_id, agency_slug, checked_date, checked_label, headline, summary,
                  last_exercise, official_portal_label, official_portal_url, how_to_check,
                  warning, next_step, applications_open, fee_answer, status_heading,
                  candidate_hub, candidate_alert_heading, candidate_alert_text,
                  portal_safety_text, closing_safety_text, seo_title, seo_description,
                  guide_links_json, key_dates_json, fees_json, official_links_json,
                  steps_json, cover_image, cover_alt, faqs_json, related_slugs_json,
                  is_active, updated_by, created_at, updated_at
                ) VALUES (
                  ?, ?, ?, ?, ?, ?,
                  ?, ?, ?, ?,
                  ?, ?, ?, ?, ?,
                  ?, ?, ?,
                  ?, ?, ?, ?,
                  ?, ?, ?, ?,
                  ?, ?, ?, ?, ?,
                  ?, ?, ?, ?
                ) RETURNING *`,
          args: [
            linkedAgencyId,
            slug,
            String(d.checked_date),
            String(d.checked_label),
            String(d.headline),
            String(d.summary),
            String(d.last_exercise),
            String(d.official_portal_label),
            String(d.official_portal_url),
            String(d.how_to_check),
            String(d.warning),
            String(d.next_step),
            d.applications_open ? 1 : 0,
            d.fee_answer ? String(d.fee_answer) : null,
            d.status_heading ? String(d.status_heading) : null,
            d.candidate_hub ? 1 : 0,
            d.candidate_alert_heading ? String(d.candidate_alert_heading) : null,
            d.candidate_alert_text ? String(d.candidate_alert_text) : null,
            d.portal_safety_text ? String(d.portal_safety_text) : null,
            d.closing_safety_text ? String(d.closing_safety_text) : null,
            d.seo_title ? String(d.seo_title) : null,
            d.seo_description ? String(d.seo_description) : null,
            String(d.guide_links_json),
            String(d.key_dates_json),
            String(d.fees_json),
            String(d.official_links_json),
            String(d.steps_json),
            d.cover_image ? String(d.cover_image) : null,
            d.cover_alt ? String(d.cover_alt) : null,
            String(d.faqs_json),
            String(d.related_slugs_json),
            d.is_active ? 1 : 0,
            actor,
            nowHub,
            nowHub,
          ],
        });
        insertedRow = (ins.rows[0] as Record<string, unknown>) || null;
        if (insertedRow) {
          const hubId = Number(insertedRow.id);
          const usageStmts = buildEntityUsageSyncStatements({
            entityType: "agency_status_hub",
            entityId: hubId,
            dedicatedRole: "status_hub_cover",
            dedicatedUrl: d.cover_image ? String(d.cover_image) : null,
            contentRole: "status_hub_content",
            contentTexts: [
              String(d.summary),
              String(d.how_to_check),
              String(d.warning),
              String(d.next_step),
            ],
            now: nowHub,
          });
          for (const stmt of usageStmts) {
            await tx.execute(stmt);
          }
        }
        await tx.commit();
      } catch (insErr) {
        await tx.rollback().catch(() => {});
        if (uploadedCoverKey) {
          await mediaStorage.quarantineByExactKey("blog-cover", uploadedCoverKey, actor, "Rollback: status hub create failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(insErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw insErr;
      }

      if (uploadedCoverKey && insertedRow) {
        await recordAdminAudit("MEDIA_UPLOADED", `kind:blog-cover key:${uploadedCoverKey} entity:agency_status_hub:${insertedRow.id}`, actor, ip);
      }
      if (insertedRow) {
        const snap = snapshotAgencyStatusHubRecord(insertedRow);
        await recordContentVersion(client, {
          entityType: "agency_status_hub",
          entityId: Number(insertedRow.id),
          action: "CREATED",
          actor,
          afterSnapshot: snap,
        }).catch(() => {});
        await recordAdminAudit("STATUS_HUB_CREATED", `status_hub:${insertedRow.id} slug:${slug}`, actor, ip, {
          entityType: "agency_status_hub",
          entityId: Number(insertedRow.id),
          before: null,
          after: snap,
        });
      }

      return jsonResponse(insertedRow ? mapDbStatusHubRowToAdmin(insertedRow) : null, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/)![1], 10);
    try {
      await ensureContentSchema();
      await mediaStorage.ensureSchema();
      await ensureAuditDiffSchema();
      const curRes = await client.execute({
        sql: "SELECT * FROM agency_status_hubs WHERE id = ? LIMIT 1",
        args: [id],
      });
      const existingRow = curRes.rows[0] as Record<string, unknown> | undefined;
      if (!existingRow) return jsonResponse({ error: "Status hub not found." }, 404);

      const body = (await request.json()) as Record<string, unknown>;
      const val = normalizeAndValidateStatusHubInput(body, existingRow);
      if (!val.ok) return jsonResponse({ error: val.error }, 400);
      const d = val.data;
      const nextSlug = String(d.agency_slug);
      if (nextSlug !== String(existingRow.agency_slug || "").toLowerCase()) {
        const dupRes = await client.execute({
          sql: "SELECT id FROM agency_status_hubs WHERE LOWER(agency_slug) = LOWER(?) AND id != ? LIMIT 1",
          args: [nextSlug, id],
        });
        if (dupRes.rows.length > 0) {
          return jsonResponse({ error: `Status hub already exists for '${nextSlug}'.` }, 409);
        }
      }

      if (body.cover_image !== undefined && d.cover_image && !body.cover_data_url) {
        const refCheck = await mediaStorage.assertActiveMediaReference(String(d.cover_image));
        if (!refCheck.ok) return jsonResponse({ error: refCheck.error }, refCheck.status);
      }
      const embCheck = await mediaStorage.assertActiveEmbeddedMediaRefs([
        String(d.summary),
        String(d.how_to_check),
        String(d.warning),
        String(d.next_step),
      ]);
      if (!embCheck.ok) return jsonResponse({ error: embCheck.error }, embCheck.status);

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const canDeleteMedia = Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, "media:delete"));
      const oldCoverRef = parseMediaUrl(existingRow.cover_image ? String(existingRow.cover_image) : null);

      let uploadedCoverKey: string | null = null;
      if (body.cover_data_url) {
        const parsed = parseUploadedImage(body.cover_data_url, "blog-cover");
        if (!parsed.ok) return jsonResponse({ error: parsed.error }, 400);
        uploadedCoverKey = await mediaStorage.allocateUniqueOwnerKey("blog-cover", `${nextSlug}-hub`, parsed.sha256);
        d.cover_image = await storeMedia("blog-cover", uploadedCoverKey, parsed.mimeType, parsed.dataBase64, {
          uploadedBy: actor,
        });
      }

      const nowHub = new Date().toISOString();
      const tx = await client.transaction("write");
      try {
        await tx.execute({
          sql: `UPDATE agency_status_hubs SET
                  agency_slug = ?,
                  checked_date = ?,
                  checked_label = ?,
                  headline = ?,
                  summary = ?,
                  last_exercise = ?,
                  official_portal_label = ?,
                  official_portal_url = ?,
                  how_to_check = ?,
                  warning = ?,
                  next_step = ?,
                  applications_open = ?,
                  fee_answer = ?,
                  status_heading = ?,
                  candidate_hub = ?,
                  candidate_alert_heading = ?,
                  candidate_alert_text = ?,
                  portal_safety_text = ?,
                  closing_safety_text = ?,
                  seo_title = ?,
                  seo_description = ?,
                  guide_links_json = ?,
                  key_dates_json = ?,
                  fees_json = ?,
                  official_links_json = ?,
                  steps_json = ?,
                  cover_image = ?,
                  cover_alt = ?,
                  faqs_json = ?,
                  related_slugs_json = ?,
                  is_active = ?,
                  updated_by = ?,
                  updated_at = ?
                WHERE id = ?`,
          args: [
            nextSlug,
            String(d.checked_date),
            String(d.checked_label),
            String(d.headline),
            String(d.summary),
            String(d.last_exercise),
            String(d.official_portal_label),
            String(d.official_portal_url),
            String(d.how_to_check),
            String(d.warning),
            String(d.next_step),
            d.applications_open ? 1 : 0,
            d.fee_answer ? String(d.fee_answer) : null,
            d.status_heading ? String(d.status_heading) : null,
            d.candidate_hub ? 1 : 0,
            d.candidate_alert_heading ? String(d.candidate_alert_heading) : null,
            d.candidate_alert_text ? String(d.candidate_alert_text) : null,
            d.portal_safety_text ? String(d.portal_safety_text) : null,
            d.closing_safety_text ? String(d.closing_safety_text) : null,
            d.seo_title ? String(d.seo_title) : null,
            d.seo_description ? String(d.seo_description) : null,
            String(d.guide_links_json),
            String(d.key_dates_json),
            String(d.fees_json),
            String(d.official_links_json),
            String(d.steps_json),
            d.cover_image ? String(d.cover_image) : null,
            d.cover_alt ? String(d.cover_alt) : null,
            String(d.faqs_json),
            String(d.related_slugs_json),
            d.is_active ? 1 : 0,
            actor,
            nowHub,
            id,
          ],
        });
        const usageStmts = buildEntityUsageSyncStatements({
          entityType: "agency_status_hub",
          entityId: id,
          dedicatedRole: "status_hub_cover",
          dedicatedUrl: d.cover_image ? String(d.cover_image) : null,
          contentRole: "status_hub_content",
          contentTexts: [
            String(d.summary),
            String(d.how_to_check),
            String(d.warning),
            String(d.next_step),
          ],
          now: nowHub,
        });
        for (const stmt of usageStmts) {
          await tx.execute(stmt);
        }
        await tx.commit();
      } catch (updErr) {
        await tx.rollback().catch(() => {});
        if (uploadedCoverKey) {
          await mediaStorage.quarantineByExactKey("blog-cover", uploadedCoverKey, actor, "Rollback: status hub update failed").catch(() => {});
        }
        if (isMediaInactiveTriggerError(updErr)) {
          return jsonResponse({ error: "Referenced media asset does not exist or is quarantined." }, 409);
        }
        throw updErr;
      }

      if (uploadedCoverKey) {
        await recordAdminAudit("MEDIA_UPLOADED", `kind:blog-cover key:${uploadedCoverKey} entity:agency_status_hub:${id}`, actor, ip);
      }
      if (canDeleteMedia && oldCoverRef && oldCoverRef.ownerKey !== uploadedCoverKey) {
        const nextCoverRef = parseMediaUrl(d.cover_image ? String(d.cover_image) : null);
        if (!nextCoverRef || nextCoverRef.kind !== oldCoverRef.kind || nextCoverRef.ownerKey !== oldCoverRef.ownerKey) {
          const qRes = await mediaStorage.quarantineByExactKey(oldCoverRef.kind, oldCoverRef.ownerKey, actor, `Replaced on status_hub:${id}`);
          if (qRes.ok) {
            await recordAdminAudit("MEDIA_QUARANTINED", `kind:${oldCoverRef.kind} key:${oldCoverRef.ownerKey} reason:replaced_on_status_hub_${id}`, actor, ip);
          }
        }
      }

      const afterRes = await client.execute({
        sql: `SELECT h.*, a.name AS agency_name, a.acronym AS agency_acronym
              FROM agency_status_hubs h
              LEFT JOIN agencies a ON a.id = h.agency_id OR LOWER(a.slug) = LOWER(h.agency_slug)
              WHERE h.id = ? LIMIT 1`,
        args: [id],
      });
      const afterRow = afterRes.rows[0] as Record<string, unknown>;
      const beforeSnap = snapshotAgencyStatusHubRecord(existingRow);
      const afterSnap = snapshotAgencyStatusHubRecord(afterRow);
      await recordContentVersion(client, {
        entityType: "agency_status_hub",
        entityId: id,
        action: "UPDATED",
        actor,
        beforeSnapshot: beforeSnap,
        afterSnapshot: afterSnap,
      }).catch(() => {});
      await recordAdminAudit("STATUS_HUB_UPDATED", `status_hub:${id} slug:${nextSlug}`, actor, ip, {
        entityType: "agency_status_hub",
        entityId: id,
        before: beforeSnap,
        after: afterSnap,
      });
      await dispatchOutboundWebhookEvent(client, {
        eventType: "agency.status_changed",
        idempotencyKey: `agency.status_changed:${id}:${String(afterRow?.updated_at || Date.now())}`,
        payload: {
          id,
          agency_slug: nextSlug,
          applications_open: Boolean(Number(afterRow?.applications_open ?? 0)),
          headline: String(afterRow?.headline || ""),
        },
        encryptionSecret: getMfaEncryptionKey(),
      }).catch(() => {});

      return jsonResponse(mapDbStatusHubRowToAdmin(afterRow));
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/status-hubs\/(\d+)$/)![1], 10);
    try {
      await ensureContentSchema();
      await ensureAuditDiffSchema();
      const curRes = await client.execute({
        sql: "SELECT * FROM agency_status_hubs WHERE id = ? LIMIT 1",
        args: [id],
      });
      const existingRow = curRes.rows[0] as Record<string, unknown> | undefined;
      if (!existingRow) return jsonResponse({ error: "Status hub not found." }, 404);

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const nowHub = new Date().toISOString();
      await client.execute({
        sql: "UPDATE agency_status_hubs SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ?",
        args: [actor, nowHub, id],
      });
      const afterRes = await client.execute({
        sql: "SELECT * FROM agency_status_hubs WHERE id = ? LIMIT 1",
        args: [id],
      });
      const beforeSnap = snapshotAgencyStatusHubRecord(existingRow);
      const afterSnap = snapshotAgencyStatusHubRecord(afterRes.rows[0] as Record<string, unknown>);
      await recordContentVersion(client, {
        entityType: "agency_status_hub",
        entityId: id,
        action: "DEACTIVATED",
        actor,
        beforeSnapshot: beforeSnap,
        afterSnapshot: afterSnap,
      }).catch(() => {});
      await recordAdminAudit("STATUS_HUB_DEACTIVATED", `status_hub:${id} slug:${existingRow.agency_slug}`, actor, ip, {
        entityType: "agency_status_hub",
        entityId: id,
        before: beforeSnap,
        after: afterSnap,
      });
      return jsonResponse({ detail: "Status hub deactivated.", id, is_active: false });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 10b. Independent Agency Domain Verification Workflow ───────────────────
  if (pathname === "/api/v1/admin/domain-verifications" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const statusFilter = (url.searchParams.get("status") || "").toLowerCase().trim();
      const agencyIdFilter = url.searchParams.get("agency_id") ? parseInt(url.searchParams.get("agency_id")!, 10) : null;
      if (statusFilter && statusFilter !== "all" && !(VALID_DOMAIN_STATUSES as readonly string[]).includes(statusFilter)) {
        return jsonResponse({ error: `Invalid domain verification status: ${statusFilter}` }, 400);
      }
      const rowsRes = await client.execute({
        sql: `SELECT v.*, a.name AS agency_name, a.acronym AS agency_acronym, a.slug AS agency_slug
              FROM agency_domain_verifications v
              LEFT JOIN agencies a ON a.id = v.agency_id
              ORDER BY CASE v.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'revoked' THEN 2 ELSE 3 END,
                       v.updated_at DESC`,
        args: [],
      });
      const allRows = (rowsRes.rows as any[]).map((r) => ({
        id: Number(r.id),
        agency_id: Number(r.agency_id),
        agency_name: String(r.agency_name || ""),
        agency_acronym: String(r.agency_acronym || ""),
        agency_slug: String(r.agency_slug || ""),
        domain: String(r.domain),
        status: String(r.status) as DomainVerificationStatus,
        submitted_by: String(r.submitted_by || ""),
        submitted_at: String(r.submitted_at || ""),
        reviewed_by: r.reviewed_by ? String(r.reviewed_by) : null,
        reviewed_at: r.reviewed_at ? String(r.reviewed_at) : null,
        evidence_url: r.evidence_url ? String(r.evidence_url) : null,
        evidence_notes: r.evidence_notes ? String(r.evidence_notes) : null,
        reason: r.reason ? String(r.reason) : null,
        updated_at: String(r.updated_at || ""),
      }));
      const counts = {
        pending: allRows.filter((r) => r.status === "pending").length,
        approved: allRows.filter((r) => r.status === "approved").length,
        rejected: allRows.filter((r) => r.status === "rejected").length,
        revoked: allRows.filter((r) => r.status === "revoked").length,
      };
      const filtered = allRows.filter(
        (r) =>
          (!statusFilter || statusFilter === "all" || r.status === statusFilter) &&
          (!agencyIdFilter || r.agency_id === agencyIdFilter),
      );
      return jsonResponse({ results: filtered, count: filtered.length, counts });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)\/domains$/) && method === "POST") {
    const agencyId = parseInt(pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)\/domains$/)![1], 10);
    try {
      const [ag] = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
      if (!ag) return jsonResponse({ error: "Agency not found." }, 404);
      const body = await request.json().catch(() => ({}));
      const evidenceUrl = String(body.evidence_url || "").trim() || null;
      if (evidenceUrl && !isSafeExternalHttpUrl(evidenceUrl)) {
        return jsonResponse({ error: "evidence_url must be a valid http(s) URL." }, 400);
      }
      const submitted = await submitPendingDomainVerification({
        agencyId,
        rawDomain: String(body.domain || ""),
        submittedBy: currentStaffAuth?.username || "admin",
        evidenceUrl,
        evidenceNotes: body.evidence_notes ? String(body.evidence_notes).trim() : null,
      });
      if (!submitted.ok) return jsonResponse({ error: submitted.error }, 400);
      await recordAdminAudit(
        "AGENCY_DOMAIN_SUBMITTED",
        `agency:${agencyId} domain:${submitted.domain} status:${submitted.status}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return jsonResponse({
        detail: submitted.status === "approved"
          ? `Domain ${submitted.domain} is already approved for ${ag.acronym}.`
          : `Domain ${submitted.domain} submitted for independent verification.`,
        verification: {
          id: submitted.id,
          agency_id: agencyId,
          domain: submitted.domain,
          status: submitted.status,
        },
      }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/domain-verifications\/(\d+)\/review$/) && method === "POST") {
    const verificationId = parseInt(pathname.match(/^\/api\/v1\/admin\/domain-verifications\/(\d+)\/review$/)![1], 10);
    try {
      // Independent verification gate: requires domains:approve (Super Admin or Administrator).
      if (!currentStaffAuth || !hasAdminPermission(currentStaffAuth.role, "domains:approve")) {
        await recordAdminAudit("AGENCY_DOMAIN_REVIEW_FORBIDDEN", `verification:${verificationId}`, currentStaffAuth?.username || "unknown", clientIp(request));
        return jsonResponse({ detail: "Only authorized administrators may approve, reject, or revoke official agency domains." }, 403);
      }
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `domain_verification_review:${verificationId}`);
      if (stepUpBlock) return stepUpBlock;
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const nextStatus = String(body.status || "").toLowerCase().trim() as DomainVerificationStatus;
      if (!(VALID_REVIEW_TRANSITIONS as readonly string[]).includes(nextStatus)) {
        return jsonResponse({ error: "status must be one of: approved, rejected, revoked." }, 400);
      }
      const evidenceUrl = body.evidence_url !== undefined ? (String(body.evidence_url || "").trim() || null) : undefined;
      if (evidenceUrl && !isSafeExternalHttpUrl(evidenceUrl)) {
        return jsonResponse({ error: "evidence_url must be a valid http(s) URL." }, 400);
      }
      const reason = String(body.reason || "").trim().slice(0, 500) || null;
      if ((nextStatus === "rejected" || nextStatus === "revoked") && !reason) {
        return jsonResponse({ error: `A reason is required when marking a domain as ${nextStatus}.` }, 400);
      }
      const evidenceNotes = body.evidence_notes !== undefined ? (String(body.evidence_notes || "").trim().slice(0, 1000) || null) : undefined;

      const foundRes = await client.execute({
        sql: "SELECT * FROM agency_domain_verifications WHERE id = ? LIMIT 1",
        args: [verificationId],
      });
      const row: any = foundRes.rows[0];
      if (!row) return jsonResponse({ error: "Domain verification record not found." }, 404);

      const agencyId = Number(row.agency_id);
      const domain = String(row.domain);
      const [ag] = await db.select().from(agencies).where(eq(agencies.id, agencyId)).limit(1);
      if (!ag) return jsonResponse({ error: "Associated agency not found." }, 404);

      const reviewer = currentStaffAuth.username;
      const allowedTransitions: Record<string, string[]> = { pending: ["approved", "rejected"], approved: ["revoked"], rejected: [], revoked: [] };
      if (!allowedTransitions[String(row.status)]?.includes(nextStatus)) return jsonResponse({ error: `Cannot move domain verification from ${row.status} to ${nextStatus}.` }, 409);
      if (String(row.submitted_by || "").toLowerCase() === reviewer.toLowerCase() || String(row.submitted_by || "").toLowerCase() === currentStaffAuth.email.toLowerCase()) {
        await recordAdminAudit("AGENCY_DOMAIN_SELF_REVIEW_BLOCKED", `verification:${verificationId} agency:${agencyId} domain:${domain}`, reviewer, clientIp(request));
        return jsonResponse({ detail: "Domain reviewer must be different from submitter." }, 403);
      }
      const nowIso = new Date().toISOString();
      const currentDomains = parseOfficialDomains(ag.officialDomains);
      const nextDomains = (nextStatus === "approved" ? addApprovedDomain(currentDomains, domain) : removeApprovedDomain(currentDomains, domain)).slice(0, 10);
      await client.batch([
        { sql: `UPDATE agency_domain_verifications SET status = ?, reviewed_by = ?, reviewed_at = ?, evidence_url = COALESCE(?, evidence_url), evidence_notes = COALESCE(?, evidence_notes), reason = ?, updated_at = ? WHERE id = ? AND status = ?`, args: [nextStatus, reviewer, nowIso, evidenceUrl === undefined ? null : evidenceUrl, evidenceNotes === undefined ? null : evidenceNotes, reason, nowIso, verificationId, row.status] },
        { sql: "UPDATE agencies SET official_domains = ?, updated_at = ? WHERE id = ?", args: [JSON.stringify(nextDomains), nowIso, agencyId] },
      ]);
      const selfReviewed = String(row.submitted_by || "").toLowerCase() === reviewer.toLowerCase();
      await recordAdminAudit(
        `AGENCY_DOMAIN_${nextStatus.toUpperCase()}`,
        `verification:${verificationId} agency:${agencyId} domain:${domain}${selfReviewed ? " self_reviewed:true" : ""}${reason ? ` reason:${reason}` : ""}`,
        reviewer,
        clientIp(request),
        {
          entityType: "agency_domain",
          entityId: verificationId,
          before: { status: String(row.status), official_domains: currentDomains },
          after: { status: nextStatus, official_domains: nextDomains, reason: reason || null },
        },
      );

      return jsonResponse({
        detail: `Domain ${domain} marked as ${nextStatus}.`,
        verification: {
          id: verificationId,
          agency_id: agencyId,
          agency_slug: ag.slug,
          domain,
          status: nextStatus,
          reviewed_by: reviewer,
          reviewed_at: nowIso,
          reason,
        },
        official_domains: nextDomains,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/agencies\/(\d+)$/)![1], 10);
    try {
      const [existingAgency] = await db
        .select({ slug: agencies.slug })
        .from(agencies)
        .where(eq(agencies.id, id))
        .limit(1);
      await db.update(agencies).set({ isActive: false, updatedAt: new Date().toISOString() }).where(eq(agencies.id, id));
      await recordAdminAudit("AGENCY_DEACTIVATED", `agency:${id}`, currentStaffAuth?.username || "admin", clientIp(request));
      return jsonResponse({
        detail: "Agency deactivated.",
        id,
        slug: existingAgency?.slug ?? null,
        is_active: false,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 11. Admin Portals ──────────────────────────────────────────
  if (pathname === "/api/v1/admin/portals" && method === "GET") {
    try {
      const agencyParam = (url.searchParams.get("agency") || "").trim();
      const allPortals = await db
        .select({
          id: portals.id,
          agencyId: portals.agencyId,
          name: portals.name,
          url: portals.url,
          status: portals.status,
          healthStatus: portals.healthStatus,
          consecutiveFailures: portals.consecutiveFailures,
          lastCheckedAt: portals.lastCheckedAt,
          lastSuccessfulCheckAt: portals.lastSuccessfulCheckAt,
          responseTimeMs: portals.responseTimeMs,
          agencyAcronym: agencies.acronym,
          agencyName: agencies.name,
          agencySlug: agencies.slug,
          scrapeMethod: portals.scrapeMethod,
          checkIntervalMinutes: portals.checkIntervalMinutes,
          priority: portals.priority,
          isActive: portals.isActive,
          locationState: portals.locationState,
          uptimePercentage: portals.uptimePercentage,
        })
        .from(portals)
        .leftJoin(agencies, eq(portals.agencyId, agencies.id));

      const filteredPortals = agencyParam
        ? allPortals.filter((p) => {
            if (/^\d+$/.test(agencyParam)) return p.agencyId === Number(agencyParam);
            const low = agencyParam.toLowerCase();
            return (
              p.agencyAcronym?.toLowerCase() === low ||
              p.agencySlug?.toLowerCase() === low ||
              p.agencyName?.toLowerCase() === low
            );
          })
        : allPortals;

      const mapped = filteredPortals.map((p) => ({
        id: p.id,
        agency: p.agencyId || 0,
        name: p.name,
        agency_acronym: p.agencyAcronym || "MDA",
        agency_name: p.agencyName || "Agency",
        url: p.url,
        scrape_method: p.scrapeMethod || "REQUESTS",
        check_interval_minutes: p.checkIntervalMinutes || 30,
        poll_interval: p.checkIntervalMinutes || 30,
        priority: p.priority || "MEDIUM",
        is_active: p.isActive ?? true,
        health_status: p.lastCheckedAt ? (p.healthStatus || "UNKNOWN") : "UNKNOWN",
        status: p.lastCheckedAt ? (p.status || "unknown") : "unknown",
        location_state: p.locationState || "Federal",
        consecutive_failures: p.consecutiveFailures || 0,
        last_checked_at: p.lastCheckedAt || null,
        last_successful_check_at: p.lastSuccessfulCheckAt || null,
        last_change_detected_at: null,
        uptime_percentage: p.lastCheckedAt && p.uptimePercentage != null ? `${p.uptimePercentage}%` : null,
        confidence: null,
        response_time_ms: p.lastCheckedAt ? (p.responseTimeMs ?? null) : null,
        tags: [],
        needs_attention: (p.consecutiveFailures || 0) > 2 || p.status === "offline",
      }));

      return jsonResponse(mapped);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // PATCH /api/v1/admin/portals/{id}
  if (pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)$/)![1], 10);
    try {
      const body = await request.json();
      const updateData: any = {};
      if (body.url !== undefined) {
        const u = String(body.url || "").trim();
        if (u && !isSafeExternalHttpUrl(u)) return jsonResponse({ error: "url must be a valid http(s) URL." }, 400);
        updateData.url = u;
      }
      if (body.name !== undefined) updateData.name = body.name;
      if (body.is_active !== undefined) updateData.isActive = body.is_active;
      if (body.status !== undefined) updateData.status = body.status;
      if (body.health_status !== undefined) updateData.healthStatus = body.health_status;
      if (body.check_interval_minutes !== undefined) updateData.checkIntervalMinutes = body.check_interval_minutes;
      if (body.priority !== undefined) updateData.priority = body.priority;
      if (Object.keys(updateData).length === 0) {
        return jsonResponse({ error: "No updatable fields provided" }, 400);
      }
      await db.update(portals).set(updateData).where(eq(portals.id, id));
      await recordAdminAudit("PORTAL_UPDATED", `portal:${id}`, currentStaffAuth?.username || "admin", clientIp(request));
      const [updated] = await db.select().from(portals).where(eq(portals.id, id)).limit(1);
      if (!updated) {
        return jsonResponse({ error: "Portal not found" }, 404);
      }
      return jsonResponse({
        id: updated.id,
        agency: updated.agencyId,
        url: updated.url,
        title: updated.name,
        is_active: updated.isActive,
        status: updated.status,
        health_status: updated.healthStatus,
        last_checked_at: updated.lastCheckedAt,
        created_at: updated.createdAt,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // GET /api/v1/admin/portals/:id
  if (pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)$/)![1], 10);
    try {
      const [p] = await db
        .select({
          id: portals.id,
          agencyId: portals.agencyId,
          name: portals.name,
          url: portals.url,
          status: portals.status,
          healthStatus: portals.healthStatus,
          consecutiveFailures: portals.consecutiveFailures,
          lastCheckedAt: portals.lastCheckedAt,
          lastSuccessfulCheckAt: portals.lastSuccessfulCheckAt,
          lastChangeDetectedAt: portals.lastChangeDetectedAt,
          responseTimeMs: portals.responseTimeMs,
          uptimePercentage: portals.uptimePercentage,
          scrapeMethod: portals.scrapeMethod,
          checkIntervalMinutes: portals.checkIntervalMinutes,
          priority: portals.priority,
          isActive: portals.isActive,
          locationState: portals.locationState,
          notes: portals.notes,
          createdAt: portals.createdAt,
          agencyAcronym: agencies.acronym,
          agencyName: agencies.name,
        })
        .from(portals)
        .leftJoin(agencies, eq(portals.agencyId, agencies.id))
        .where(eq(portals.id, id))
        .limit(1);
      if (!p) return jsonResponse({ error: "Portal not found" }, 404);
      return jsonResponse({
        id: p.id,
        agency: p.agencyId || 0,
        name: p.name,
        agency_acronym: p.agencyAcronym || "MDA",
        agency_name: p.agencyName || "Agency",
        url: p.url,
        scrape_method: p.scrapeMethod || "REQUESTS",
        check_interval_minutes: p.checkIntervalMinutes || 30,
        poll_interval: p.checkIntervalMinutes || 30,
        priority: p.priority || "MEDIUM",
        is_active: p.isActive ?? true,
        health_status: p.lastCheckedAt ? (p.healthStatus || "UNKNOWN") : "UNKNOWN",
        status: p.lastCheckedAt ? (p.status || "unknown") : "unknown",
        location_state: p.locationState || "Federal",
        consecutive_failures: p.consecutiveFailures || 0,
        last_checked_at: p.lastCheckedAt || null,
        last_successful_check_at: p.lastSuccessfulCheckAt || null,
        last_change_detected_at: p.lastChangeDetectedAt || null,
        uptime_percentage: p.lastCheckedAt && p.uptimePercentage != null ? `${p.uptimePercentage}%` : null,
        response_time_ms: p.lastCheckedAt ? (p.responseTimeMs ?? null) : null,
        notes: p.notes || "",
        created_at: p.createdAt || "",
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // GET /api/v1/admin/portals/:id/history
  if (pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/history$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/history$/)![1], 10);
    try {
      await ensureMonitoringTables(client);
      const histRes = await client.execute({
        sql: `SELECT id, portal_id, content_hash, status_code, response_time_ms,
                     scrape_method_used, has_change, triggered_alert, created_at
              FROM snapshots
              WHERE portal_id = ?
              ORDER BY created_at DESC, id DESC
              LIMIT 30`,
        args: [id],
      });
      return jsonResponse(
        histRes.rows.map((r) => ({
          id: Number(r.id),
          portal: Number(r.portal_id),
          content_hash: String(r.content_hash || ""),
          status_code: r.status_code == null ? null : Number(r.status_code),
          response_time_ms: r.response_time_ms == null ? null : Number(r.response_time_ms),
          scrape_method_used: String(r.scrape_method_used || "REQUESTS"),
          has_change: Number(r.has_change || 0) === 1,
          triggered_alert: Number(r.triggered_alert || 0) === 1,
          created_at: String(r.created_at || ""),
          timestamp: String(r.created_at || ""),
        })),
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  // POST /api/v1/admin/portals/:id/trigger-check (SSRF-safe portal reachability check)
  if (pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/trigger-check$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/trigger-check$/)![1], 10);
    try {
      const actor = currentStaffAuth?.username || "admin";
      const outcome = await checkPortalHealthById(client, id, { checkedBy: actor });
      if (!outcome) return jsonResponse({ error: "Portal not found" }, 404);
      await recordAdminAudit(
        "PORTAL_CHECK_TRIGGERED",
        `portal:${id} status=${outcome.portalStatus} http=${outcome.probe.httpStatus ?? "none"} ms=${outcome.probe.responseTimeMs}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({
        detail: `Portal checked: ${outcome.portalStatus} (${outcome.probe.httpStatus ?? outcome.probe.status}).`,
        has_change: outcome.hasChange,
        status: outcome.portalStatus,
        health_status: outcome.healthStatus,
        snapshot: outcome.snapshot,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // POST /api/v1/admin/portals/trigger-check-all (bounded active portal sweep)
  if (pathname === "/api/v1/admin/portals/trigger-check-all" && method === "POST") {
    try {
      const actor = currentStaffAuth?.username || "admin";
      const body = await request.json().catch(() => ({}));
      const limit = Number((body as Record<string, unknown>)?.limit || 15);
      const summary = await runPortalHealthBatch(client, { limit, checkedBy: actor });
      await recordAdminAudit(
        "PORTALS_BATCH_CHECK_TRIGGERED",
        `checked=${summary.checked} online=${summary.online} maintenance=${summary.maintenance} offline=${summary.offline} ssrf_blocked=${summary.blocked_ssrf}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({
        detail: `Checked ${summary.checked} active portal(s): ${summary.online} online, ${summary.maintenance} degraded, ${summary.offline} offline.`,
        total_active_portals: summary.checked,
        triggered_count: summary.checked,
        ...summary,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // GET /api/v1/admin/link-checks (report-only official/portal link checker log)
  if (pathname === "/api/v1/admin/link-checks" && method === "GET") {
    try {
      const statusFilter = url.searchParams.get("status") || "all";
      const entityTypeFilter = url.searchParams.get("entity_type") || "all";
      const limit = Number(url.searchParams.get("limit") || 50);
      const report = await listLinkCheckReport(client, {
        status: statusFilter,
        entityType: entityTypeFilter,
        limit,
      });
      return jsonResponse(report);
    } catch (err: any) {
      return serverError(err);
    }
  }

  // POST /api/v1/admin/link-checks/run (bounded report-only sweep of published official links)
  if (pathname === "/api/v1/admin/link-checks/run" && method === "POST") {
    try {
      const actor = currentStaffAuth?.username || "admin";
      const body = await request.json().catch(() => ({}));
      const limit = Number((body as Record<string, unknown>)?.limit || 20);
      const summary = await runAlertLinkCheckBatch(client, { limit, checkedBy: actor });
      await recordAdminAudit(
        "LINK_CHECKS_BATCH_RUN",
        `alerts=${summary.alerts_scanned} urls=${summary.urls_checked} ok=${summary.ok} broken=${summary.broken} ssrf_blocked=${summary.blocked_ssrf}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({
        detail: `Checked ${summary.urls_checked} URL(s) across ${summary.alerts_scanned} listing(s) (report-only): ${summary.ok} OK, ${summary.broken} issue(s), ${summary.blocked_ssrf} blocked.`,
        ...summary,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // POST /api/v1/admin/alerts/:id/check-links (single-alert report-only official link verify)
  if (pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/check-links$/) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/alerts\/(\d+)\/check-links$/)![1], 10);
    try {
      const actor = currentStaffAuth?.username || "admin";
      const out = await checkAlertOfficialLinksById(client, id, { checkedBy: actor });
      if (!out) return jsonResponse({ error: "Alert not found" }, 404);
      await recordAdminAudit(
        "ALERT_LINK_CHECK_RUN",
        `alert:${id} urls=${out.checked}`,
        actor,
        clientIp(request),
      );
      return jsonResponse(out);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/system-health" && method === "GET") {
    try {
      const today = lagosToday();
      const [allPortals, allAgencies, activeCampaignsRes, snapAggRes, failedSnapshotsRes, trendRes] = await Promise.all([
        db.select().from(portals),
        db.select({ id: agencies.id, acronym: agencies.acronym }).from(agencies),
        client.execute("SELECT COUNT(*) AS c FROM alerts WHERE status = 'APPROVED'").catch(() => ({ rows: [{ c: 0 }] })),
        // Aggregate snapshots in SQL without ever loading snapshots.raw_content HTML blobs into memory.
        client.execute({
          sql: `SELECT
                  COUNT(CASE WHEN substr(created_at, 1, 10) = ? THEN 1 END) AS total_today,
                  SUM(CASE WHEN substr(created_at, 1, 10) = ? AND status_code = 200 THEN 1 ELSE 0 END) AS ok_today,
                  SUM(CASE WHEN substr(created_at, 1, 10) = ? AND has_change = 1 THEN 1 ELSE 0 END) AS changes_today,
                  MAX(created_at) AS last_check_at
                FROM snapshots`,
          args: [today, today, today],
        }).catch(() => ({ rows: [{}] })),
        client.execute(`
          SELECT s.id, s.portal_id, s.status_code, s.response_time_ms, s.created_at, p.name as portal_name, a.acronym as agency_acronym
          FROM snapshots s
          LEFT JOIN portals p ON s.portal_id = p.id
          LEFT JOIN agencies a ON p.agency_id = a.id
          WHERE s.status_code != 200
          ORDER BY s.created_at DESC
          LIMIT 10
        `).catch(() => ({ rows: [] })),
        client.execute(`
          SELECT substr(created_at, 1, 10) as day, count(*) as total,
                 sum(case when status_code = 200 then 1 else 0 end) as success,
                 sum(case when status_code != 200 then 1 else 0 end) as failed
          FROM snapshots
          GROUP BY day
          ORDER BY day DESC
          LIMIT 7
        `).catch(() => ({ rows: [] })),
      ]);

      const agencyAcronymById = new Map<number, string>(allAgencies.map((a) => [a.id, a.acronym]));

      // Portal health counts only portals with a real recorded check.
      // There is no scheduled monitoring worker yet, so unchecked portals
      // are reported as unknown — never as online.
      const checked = allPortals.filter((p) => Boolean(p.lastCheckedAt));
      const online = checked.filter((p) => p.status?.toLowerCase() === "online").length;
      const offline = checked.filter((p) => p.status?.toLowerCase() === "offline").length;
      const maintenance = checked.filter((p) => p.status?.toLowerCase() === "maintenance").length;
      const unknown = allPortals.length - online - offline - maintenance;

      // Check statistics come only from real snapshot records. With no
      // snapshots they are zero/null — never invented.
      const agg = (snapAggRes.rows[0] as any) || {};
      const totalChecks = Number(agg.total_today || 0);
      const successfulChecks = Number(agg.ok_today || 0);
      const failedChecks = Math.max(0, totalChecks - successfulChecks);
      const successRate = totalChecks > 0 ? Number(((successfulChecks / totalChecks) * 100).toFixed(1)) : null;
      const changesDetected = Number(agg.changes_today || 0);
      const lastCheckAt = agg.last_check_at ? String(agg.last_check_at) : null;
      const activeCampaigns = Number((activeCampaignsRes.rows[0] as any)?.c || 0);

      // Real portals breakdown
      const portalsBreakdown = allPortals.map((p) => ({
        id: p.id,
        name: p.name,
        agency_acronym: (p.agencyId && agencyAcronymById.get(p.agencyId)) || "MDA",
        url: p.url,
        consecutive_failures: p.consecutiveFailures || 0,
        last_checked_at: p.lastCheckedAt,
        last_successful_check_at: p.lastSuccessfulCheckAt,
        health_status: p.lastCheckedAt ? (p.healthStatus || "UNKNOWN") : "UNKNOWN",
        status: p.lastCheckedAt ? (p.status || "unknown") : "unknown",
        needs_attention: (p.consecutiveFailures || 0) > 2 || p.status === "offline",
        down_duration_seconds: null, // downtime duration is not recorded
        failing_over_24h: (p.consecutiveFailures || 0) > 5,
      }));

      const recentFailedSnapshots = (failedSnapshotsRes.rows as any[]).map((r: any) => ({
        id: Number(r.id),
        portal_id: r.portal_id ? Number(r.portal_id) : null,
        portal_name: String(r.portal_name || "Official Portal"),
        agency_acronym: String(r.agency_acronym || "MDA"),
        status_code: r.status_code ? Number(r.status_code) : null,
        response_time_ms: r.response_time_ms ? Number(r.response_time_ms) : null,
        error_detail: r.status_code ? `HTTP ${r.status_code}` : "No status code recorded",
        timestamp: r.created_at ? String(r.created_at) : null,
      }));

      const dailyTrend = (trendRes.rows as any[]).map((r: any) => {
        const tot = Number(r.total || 0);
        const suc = Number(r.success || 0);
        return {
          date: String(r.day),
          total_checks: tot,
          successful_checks: suc,
          failed_checks: Number(r.failed || 0),
          success_rate: tot > 0 ? Number(((suc / tot) * 100).toFixed(1)) : null,
        };
      });

      return jsonResponse({
        system_status: {
          agencies_online: online,
          agencies_offline: offline,
          agencies_maintenance: maintenance,
          agencies_unknown: unknown,
          total_agencies: allAgencies.length,
          total_portals: allPortals.length,
          total_checks_today: totalChecks,
          successful_checks_today: successfulChecks,
          failed_checks_today: failedChecks,
          success_rate_today: successRate,
          changes_detected_today: changesDetected,
          active_campaigns: activeCampaigns,
          monitoring_interval_minutes: null, // no scheduled monitoring worker yet
          last_audit_at: lastCheckAt,
          system_operational: null, // unknown until real checks exist
        },
        portals_breakdown: portalsBreakdown,
        // No visitor analytics are collected; report that honestly.
        visitor_stats: {
          active_online_visitors: null,
          visitors_today: null,
          page_views_today: null,
          all_time_visitors: null,
          bot_hits_today: null,
          human_hits_today: null,
          has_data: false,
        },
        recent_failed_snapshots: recentFailedSnapshots,
        daily_trend_7_days: dailyTrend,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/users/stats" && method === "GET") {
    try {
      return jsonResponse(await loadAdminUserStats());
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/users" && method === "GET") {
    try {
      const searchQuery = (url.searchParams.get("search") || "").toLowerCase().trim();
      const rawTypeFilter = (url.searchParams.get("user_type") || "").toUpperCase().trim();
      const userTypeFilter = rawTypeFilter === "KEYWORD" ? "KEYWORD_SUBSCRIBER" : rawTypeFilter;
      const statusFilter = (url.searchParams.get("status") || "").toLowerCase().trim();
      const pageParsed = parseInt(url.searchParams.get("page") || "1", 10);
      const sizeParsed = parseInt(url.searchParams.get("page_size") || "20", 10);
      const page = Number.isFinite(pageParsed) && pageParsed > 0 ? pageParsed : 1;
      const pageSize = Number.isFinite(sizeParsed) && sizeParsed > 0 ? Math.min(100, sizeParsed) : 20;

      const [authUserRes, tgUserRes, kwSubRes] = await Promise.all([
        client
          .execute(
            `SELECT au.id, au.username, au.email, au.is_active, au.is_staff, au.is_superuser,
                    au.date_joined, au.last_login, wu.email_alerts_enabled, wu.auth_provider
             FROM auth_user au
             LEFT JOIN web_users wu ON wu.user_id = au.id`,
          )
          .catch(() =>
            client.execute(
              "SELECT id, username, email, is_active, is_staff, is_superuser, date_joined, last_login FROM auth_user",
            ),
          )
          .catch(() => ({ rows: [] })),
        client.execute("SELECT telegram_id, first_name, last_name, username, state, is_admin, receive_alerts, joined_at, last_active_at FROM users").catch(() => ({ rows: [] })),
        client.execute("SELECT id, email, query_text, is_active, created_at, last_matched_at FROM keyword_subscriptions").catch(() => ({ rows: [] })),
      ]);

      const records: any[] = [];

      // 1. Web users
      for (const u of authUserRes.rows as any[]) {
        const provider = String(u.auth_provider || "").toLowerCase();
        records.push({
          id: `web_${u.id}`,
          raw_id: Number(u.id),
          user_type: "WEB",
          auth_provider: provider === "google" ? "google" : "credentials",
          platform: provider === "google" ? "Google" : "web",
          email: u.email || null,
          display_name: u.username || u.email || "Web Administrator",
          username: u.username,
          is_staff: Boolean(u.is_staff),
          is_superuser: Boolean(u.is_superuser),
          is_active: Boolean(u.is_active),
          state: Boolean(u.is_active) ? "ACTIVE" : "INACTIVE",
          email_alerts_enabled:
            u.email_alerts_enabled == null ? true : Boolean(Number(u.email_alerts_enabled)),
          date_joined: u.date_joined,
          last_login: u.last_login,
        });
      }

      // 2. Telegram users
      for (const u of tgUserRes.rows as any[]) {
        const displayName = [u.first_name, u.last_name].filter(Boolean).join(" ") || u.username || `User #${u.telegram_id}`;
        records.push({
          id: `tg_${u.telegram_id}`,
          raw_id: Number(u.telegram_id),
          user_type: "TELEGRAM",
          auth_provider: "telegram",
          platform: "telegram",
          email: null,
          display_name: displayName,
          username: u.username || undefined,
          telegram_id: Number(u.telegram_id),
          is_active: u.state === "ACTIVE",
          state: u.state || "ACTIVE",
          email_alerts_enabled: false,
          date_joined: u.joined_at,
          last_login: u.last_active_at,
        });
      }

      // 3. Keyword subscribers
      for (const u of kwSubRes.rows as any[]) {
        records.push({
          id: `kw_${u.id}`,
          raw_id: Number(u.id),
          user_type: "KEYWORD_SUBSCRIBER",
          auth_provider: "email",
          platform: "email",
          email: u.email,
          display_name: `${u.email}`,
          query_text: u.query_text,
          is_active: Boolean(u.is_active),
          state: Boolean(u.is_active) ? "ACTIVE" : "INACTIVE",
          email_alerts_enabled: true,
          date_joined: u.created_at,
          last_login: u.last_matched_at,
        });
      }

      // Apply Filters
      let filtered = records;

      if (userTypeFilter && userTypeFilter !== "ALL") {
        filtered = filtered.filter((r) => r.user_type === userTypeFilter);
      }

      if (statusFilter && statusFilter !== "all") {
        if (statusFilter === "active") {
          filtered = filtered.filter((r) => r.is_active);
        } else if (statusFilter === "inactive" || statusFilter === "suspended") {
          filtered = filtered.filter((r) => !r.is_active);
        }
      }

      if (searchQuery) {
        filtered = filtered.filter((r) => {
          const matchEmail = (r.email || "").toLowerCase().includes(searchQuery);
          const matchName = (r.display_name || "").toLowerCase().includes(searchQuery);
          const matchUser = (r.username || "").toLowerCase().includes(searchQuery);
          const matchQuery = (r.query_text || "").toLowerCase().includes(searchQuery);
          const matchTgId = String(r.telegram_id || "").includes(searchQuery);
          return matchEmail || matchName || matchUser || matchQuery || matchTgId;
        });
      }

      const totalCount = filtered.length;
      const startIndex = (page - 1) * pageSize;
      const paged = filtered.slice(startIndex, startIndex + pageSize);

      return jsonResponse({
        results: paged,
        count: totalCount,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/users\/([a-zA-Z_]+)\/(\d+)\/toggle-active$/) && method === "PATCH") {
    const match = pathname.match(/^\/api\/v1\/admin\/users\/([a-zA-Z_]+)\/(\d+)\/toggle-active$/)!;
    const userType = match[1].toLowerCase();
    const rawId = parseInt(match[2], 10);
    try {
      let newActive = true;
      if (userType === "web") {
        if (currentStaffAuth && currentStaffAuth.id === rawId) {
          return jsonResponse({ error: "You cannot suspend your own account." }, 403);
        }
        const cur = await client.execute({ sql: "SELECT is_active, is_staff, is_superuser FROM auth_user WHERE id = ? LIMIT 1", args: [rawId] });
        if (cur.rows.length === 0) return jsonResponse({ error: "User not found." }, 404);
        const target: any = cur.rows[0];
        if (target.is_staff || target.is_superuser) {
          if (!currentStaffAuth?.isSuperuser) {
            return jsonResponse({ error: "Only superusers can suspend or reactivate staff accounts." }, 403);
          }
          const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `staff_toggle_active:${rawId}`);
          if (stepUpBlock) return stepUpBlock;
        }
        const currentActive = Boolean(target.is_active);
        newActive = !currentActive;
        if (!newActive && (target.is_staff || target.is_superuser)) {
          const targetRole = await getEffectiveRoleForStaff(rawId, Boolean(target.is_superuser));
          if (targetRole === "super_admin") {
            const allStaffRes = await client.execute(
              `SELECT u.id, u.is_superuser, r.role AS stored_role
               FROM auth_user u
               LEFT JOIN staff_roles r ON r.user_id = u.id
               WHERE (u.is_staff = 1 OR u.is_superuser = 1) AND u.is_active != 0`,
            );
            const superAdminCount = (allStaffRes.rows as any[]).filter(
              (row) =>
                resolveEffectiveAdminRole({
                  isSuperuser: Boolean(row.is_superuser),
                  storedRole: row.stored_role ? String(row.stored_role) : null,
                }) === "super_admin",
            ).length;
            if (superAdminCount <= 1) {
              return jsonResponse({ error: "Cannot suspend the last active Super Admin." }, 400);
            }
          }
        }
        await ensureAuthTokenVersionColumn();
        if (!newActive) {
          await ensureAdminSecurityTables();
          await client.batch([
            { sql: "UPDATE auth_user SET is_active = 0, token_version = COALESCE(token_version,0)+1 WHERE id = ?", args: [rawId] },
            { sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL", args: [rawId] },
          ]);
        } else {
          await client.execute({ sql: "UPDATE auth_user SET is_active = 1 WHERE id = ?", args: [rawId] });
        }
      } else if (userType === "telegram") {
        const cur = await client.execute({ sql: "SELECT state FROM users WHERE telegram_id = ? LIMIT 1", args: [rawId] });
        if (cur.rows.length === 0) return jsonResponse({ error: "Telegram user not found." }, 404);
        const currentState = String(cur.rows[0]?.state || "ACTIVE");
        newActive = currentState !== "ACTIVE";
        await client.execute({ sql: "UPDATE users SET state = ? WHERE telegram_id = ?", args: [newActive ? "ACTIVE" : "SUSPENDED", rawId] });
      } else if (userType === "keyword_subscriber") {
        const cur = await client.execute({ sql: "SELECT is_active FROM keyword_subscriptions WHERE id = ? LIMIT 1", args: [rawId] });
        if (cur.rows.length === 0) return jsonResponse({ error: "Keyword subscriber not found." }, 404);
        const currentActive = Boolean(cur.rows[0]?.is_active);
        newActive = !currentActive;
        await client.execute({ sql: "UPDATE keyword_subscriptions SET is_active = ? WHERE id = ?", args: [newActive ? 1 : 0, rawId] });
      } else {
        return jsonResponse({ error: `Unknown user_type: ${userType}` }, 400);
      }
      await recordAdminAudit("USER_TOGGLE_ACTIVE", `${userType}:${rawId} active:${newActive}`, currentStaffAuth?.username || "admin", clientIp(request));
      return jsonResponse({ status: "success", is_active: newActive });
    } catch (err: any) {
      return serverError(err);
    }
  }
  // Delete a registered user or subscriber (Super Admin only via users:delete)
  if (pathname.match(/^\/api\/v1\/admin\/users\/(\d+)$/) && method === "DELETE") {
    const userId = parseInt(pathname.match(/^\/api\/v1\/admin\/users\/(\d+)$/)![1], 10);
    const userType = (url.searchParams.get("user_type") || "WEB").toUpperCase().trim();
    try {
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `user_delete:${userType}:${userId}`);
      if (stepUpBlock) return stepUpBlock;
      if (userType === "TELEGRAM") {
        const res = await client.execute({ sql: "DELETE FROM users WHERE telegram_id = ? OR id = ?", args: [userId, userId] });
        if ((res.rowsAffected ?? 0) === 0) return jsonResponse({ error: "Telegram subscriber not found" }, 404);
        await recordAdminAudit("USER_DELETED", `telegram_user:${userId}`, currentStaffAuth?.username || "admin", clientIp(request));
        return jsonResponse({ ok: true, id: userId, user_type: "TELEGRAM" });
      }
      if (userType === "KEYWORD_SUBSCRIBER" || userType === "KEYWORD") {
        const res = await client.execute({ sql: "DELETE FROM keyword_subscriptions WHERE id = ?", args: [userId] });
        if ((res.rowsAffected ?? 0) === 0) return jsonResponse({ error: "Keyword subscription not found" }, 404);
        await recordAdminAudit("USER_DELETED", `keyword_subscription:${userId}`, currentStaffAuth?.username || "admin", clientIp(request));
        return jsonResponse({ ok: true, id: userId, user_type: "KEYWORD_SUBSCRIBER" });
      }
      const userRes = await client.execute({ sql: "SELECT id, email, is_staff, is_superuser FROM auth_user WHERE id = ?", args: [userId] });
      if (userRes.rows.length === 0) {
        return jsonResponse({ error: "User not found" }, 404);
      }
      const target = userRes.rows[0] as any;
      if (target.is_staff === 1 || target.is_staff === true || target.is_superuser === 1 || target.is_superuser === true) {
        return jsonResponse({ error: "Staff and superuser accounts cannot be deleted" }, 403);
      }
      const existingTables = new Set(
        ((await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'").catch(() => ({ rows: [] }))).rows as any[]).map((r) => String(r.name)),
      );
      const deletes: { sql: string; args: any[] }[] = [
        { sql: "DELETE FROM keyword_subscriptions WHERE LOWER(email) = LOWER(?)", args: [target.email] },
      ];
      if (existingTables.has("email_deliveries")) {
        deletes.push({ sql: "DELETE FROM email_deliveries WHERE LOWER(email) = LOWER(?)", args: [target.email] });
      }
      if (existingTables.has("web_users_saved_jobs")) {
        deletes.push({ sql: "DELETE FROM web_users_saved_jobs WHERE webuser_id IN (SELECT id FROM web_users WHERE user_id = ?)", args: [userId] });
      }
      if (existingTables.has("web_notifications")) {
        deletes.push({ sql: "DELETE FROM web_notifications WHERE user_id = ?", args: [userId] });
      }
      if (existingTables.has("push_subscriptions")) {
        deletes.push({ sql: "DELETE FROM push_subscriptions WHERE user_id IN (SELECT id FROM web_users WHERE user_id = ?)", args: [userId] });
      }
      if (existingTables.has("web_users")) {
        deletes.push({ sql: "DELETE FROM web_users WHERE user_id = ?", args: [userId] });
      }
      deletes.push({ sql: "DELETE FROM auth_user WHERE id = ?", args: [userId] });
      await client.batch(deletes);
      await recordAdminAudit("USER_DELETED", `web_user:${userId}`, currentStaffAuth?.username || "admin", clientIp(request));
      return jsonResponse({ ok: true, id: userId, user_type: "WEB" });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // Admin User Detail, NDPA Export & Keyword Watcher Controls (Phase 4 Gate 3)
  if (/^\/api\/v1\/admin\/users\/web\/(\d+)\/detail$/.test(pathname) && method === "GET") {
    const userId = parseInt(pathname.match(/^\/api\/v1\/admin\/users\/web\/(\d+)\/detail$/)![1], 10);
    try {
      const detail = await getAdminUserDetail(client, userId);
      await recordAdminAudit(
        "ADMIN_USER_DETAIL_VIEWED",
        `web_user:${userId}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
        { entityType: "auth_user", entityId: String(userId) },
      );
      return jsonResponse(detail);
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/users\/web\/(\d+)\/export$/.test(pathname) && method === "GET") {
    const userId = parseInt(pathname.match(/^\/api\/v1\/admin\/users\/web\/(\d+)\/export$/)![1], 10);
    try {
      const detail = await getAdminUserDetail(client, userId);
      await recordAdminAudit(
        "ADMIN_USER_NDPA_EXPORTED",
        `web_user:${userId}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
        { entityType: "auth_user", entityId: String(userId) },
      );
      const body = JSON.stringify({ exported_at: new Date().toISOString(), ndpa_article: "NDPA 2023 s.25", ...detail }, null, 2);
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="recruitmentalert-user-${userId}-ndpa-export.json"`,
          "Cache-Control": "private, no-store",
        },
      });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/users/keywords/export" && method === "GET") {
    try {
      const exp = await exportKeywordSubscriptionsCsv(client);
      await recordAdminAudit(
        "KEYWORD_WATCHERS_EXPORTED",
        `count=${exp.count}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
      );
      return new Response(exp.body, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${exp.filename}"`,
          "Cache-Control": "private, no-store",
          "X-Export-Count": String(exp.count),
        },
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/users\/keywords\/(\d+)\/toggle$/.test(pathname) && method === "PATCH") {
    const subId = parseInt(pathname.match(/^\/api\/v1\/admin\/users\/keywords\/(\d+)\/toggle$/)![1], 10);
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      const nextActive = body.is_active === true || Number(body.is_active) === 1;
      const updated = await toggleKeywordSubscriptionAdmin(client, subId, nextActive);
      await recordAdminAudit(
        "KEYWORD_SUBSCRIPTION_TOGGLED",
        `id=${subId} is_active=${updated.is_active}`,
        currentStaffAuth?.username || "admin",
        clientIp(request),
        { entityType: "keyword_subscription", entityId: String(subId), after: updated },
      );
      return jsonResponse({ ok: true, subscription: updated });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // Scoped Automation API Keys, Signed Outbound Webhooks & OpenAPI Docs (Admin-only)
  if (pathname === "/api/v1/admin/openapi.json" && method === "GET") {
    return jsonResponse(buildOpenApiSpecJson(), 200, { "Cache-Control": "private, no-store" });
  }

  if (pathname === "/api/v1/admin/api-keys" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const keys = await listAdminApiKeys(client);
      return jsonResponse({
        keys,
        allowed_scopes: ALLOWED_AUTOMATION_SCOPES,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/api-keys" && method === "POST") {
    const actor = currentStaffAuth?.username || "admin";
    const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, "api_key_create");
    if (stepUpBlock) return stepUpBlock;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { keyRecord, plaintextKey } = await createAdminApiKey(client, body, actor);
      await recordAdminAudit(
        "ADMIN_API_KEY_CREATED",
        `prefix=${keyRecord.key_prefix} scopes=${keyRecord.scopes.join(",")}`,
        actor,
        clientIp(request),
        { entityType: "admin_api_key", entityId: String(keyRecord.id), after: keyRecord as unknown as Record<string, unknown> },
      );
      return jsonResponse({ ok: true, key: keyRecord, plaintext_key: plaintextKey }, 201, {
        "Cache-Control": "private, no-store",
      });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/api-keys\/(\d+)\/revoke$/.test(pathname) && method === "POST") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/api-keys\/(\d+)\/revoke$/)![1], 10);
    const actor = currentStaffAuth?.username || "admin";
    const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `api_key_revoke:${id}`);
    if (stepUpBlock) return stepUpBlock;
    try {
      await ensurePhase4Schema();
      const revoked = await revokeAdminApiKey(client, id, actor);
      await recordAdminAudit(
        "ADMIN_API_KEY_REVOKED",
        `id=${id} prefix=${revoked.key_prefix}`,
        actor,
        clientIp(request),
        { entityType: "admin_api_key", entityId: String(id), after: revoked as unknown as Record<string, unknown> },
      );
      return jsonResponse({ ok: true, key: revoked });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/webhooks" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const [webhooks, deliveries] = await Promise.all([
        listOutboundWebhooks(client),
        listWebhookDeliveries(client, 50),
      ]);
      return jsonResponse({
        webhooks,
        deliveries,
        valid_events: VALID_WEBHOOK_EVENTS,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/webhooks" && method === "POST") {
    const actor = currentStaffAuth?.username || "admin";
    const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, "webhook_create");
    if (stepUpBlock) return stepUpBlock;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { webhook, plaintextSecret } = await createOutboundWebhook(
        client,
        body,
        actor,
        getMfaEncryptionKey(),
      );
      await recordAdminAudit(
        "OUTBOUND_WEBHOOK_CREATED",
        `id=${webhook.id} events=${webhook.events.join(",")}`,
        actor,
        clientIp(request),
        { entityType: "outbound_webhook", entityId: String(webhook.id), after: webhook as unknown as Record<string, unknown> },
      );
      return jsonResponse({ ok: true, webhook, signing_secret: plaintextSecret }, 201, {
        "Cache-Control": "private, no-store",
      });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/webhooks\/(\d+)$/.test(pathname) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/webhooks\/(\d+)$/)![1], 10);
    const actor = currentStaffAuth?.username || "admin";
    const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `webhook_update:${id}`);
    if (stepUpBlock) return stepUpBlock;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      await ensurePhase4Schema();
      const { before, after } = await updateOutboundWebhook(client, id, body, actor);
      await recordAdminAudit(
        "OUTBOUND_WEBHOOK_UPDATED",
        `id=${id}`,
        actor,
        clientIp(request),
        {
          entityType: "outbound_webhook",
          entityId: String(id),
          before: before as unknown as Record<string, unknown>,
          after: after as unknown as Record<string, unknown>,
        },
      );
      return jsonResponse({ ok: true, webhook: after });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/webhooks\/(\d+)$/.test(pathname) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/webhooks\/(\d+)$/)![1], 10);
    const actor = currentStaffAuth?.username || "admin";
    const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `webhook_delete:${id}`);
    if (stepUpBlock) return stepUpBlock;
    try {
      await ensurePhase4Schema();
      const removed = await deleteOutboundWebhook(client, id);
      await recordAdminAudit(
        "OUTBOUND_WEBHOOK_DELETED",
        `id=${id} name=${removed.name}`,
        actor,
        clientIp(request),
        { entityType: "outbound_webhook", entityId: String(id), before: removed as unknown as Record<string, unknown> },
      );
      return jsonResponse({ ok: true, deleted_id: id });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/webhooks/deliveries" && method === "GET") {
    try {
      await ensurePhase4Schema();
      const deliveries = await listWebhookDeliveries(client, 100);
      return jsonResponse({ deliveries });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/webhooks\/deliveries\/(\d+)\/retry$/.test(pathname) && method === "POST") {
    const deliveryId = parseInt(pathname.match(/^\/api\/v1\/admin\/webhooks\/deliveries\/(\d+)\/retry$/)![1], 10);
    const actor = currentStaffAuth?.username || "admin";
    try {
      await ensurePhase4Schema();
      const delivery = await retryWebhookDelivery(client, deliveryId, getMfaEncryptionKey());
      await recordAdminAudit(
        "WEBHOOK_DELIVERY_RETRIED",
        `delivery=${deliveryId} status=${delivery.status}`,
        actor,
        clientIp(request),
        { entityType: "webhook_delivery", entityId: String(deliveryId) },
      );
      return jsonResponse({ ok: true, delivery });
    } catch (err: any) {
      if (err instanceof AutomationCommsError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // ─── 12b. Staff Role Management, Invitations & Web-User Promotion (Super Admin only) ──
  if (pathname === "/api/v1/admin/staff" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const rowsRes = await client.execute({
        sql: `SELECT u.id, u.username, u.email, u.first_name, u.last_name, u.is_active, u.is_staff, u.is_superuser, u.last_login, u.date_joined,
                     r.role AS stored_role, r.updated_at AS role_updated_at,
                     COALESCE(m.is_enabled, 0) AS mfa_enabled
              FROM auth_user u
              LEFT JOIN staff_roles r ON r.user_id = u.id
              LEFT JOIN staff_mfa m ON m.user_id = u.id
              WHERE u.is_staff = 1 OR u.is_superuser = 1
              ORDER BY u.is_superuser DESC, u.id ASC`,
        args: [],
      });
      const results = (rowsRes.rows as any[]).map((u) => {
        const role = resolveEffectiveAdminRole({
          isSuperuser: Boolean(u.is_superuser),
          storedRole: u.stored_role ? String(u.stored_role) : null,
        });
        return {
          id: Number(u.id),
          username: String(u.username || ""),
          email: String(u.email || ""),
          first_name: String(u.first_name || ""),
          last_name: String(u.last_name || ""),
          is_active: u.is_active !== 0,
          is_superuser: Boolean(u.is_superuser),
          role,
          role_label: ADMIN_ROLE_LABELS[role],
          mfa_enabled: Number(u.mfa_enabled) === 1,
          last_login: u.last_login || null,
          date_joined: u.date_joined || null,
          role_updated_at: u.role_updated_at || null,
        };
      });
      return jsonResponse({
        results,
        count: results.length,
        available_roles: ADMIN_ROLES.map((r) => ({ key: r, label: ADMIN_ROLE_LABELS[r] })),
        invitable_roles: INVITABLE_STAFF_ROLES.map((r) => ({ key: r, label: ADMIN_ROLE_LABELS[r] })),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/staff/invitations" && method === "GET") {
    try {
      await ensureAdminSecurityTables();
      const status = String(url.searchParams.get("status") || "all").trim();
      const search = String(url.searchParams.get("search") || "").trim();
      const results = await listStaffInvitations(client, { status, search });
      return jsonResponse({
        results,
        count: results.length,
        invitable_roles: INVITABLE_STAFF_ROLES.map((r) => ({ key: r, label: ADMIN_ROLE_LABELS[r] })),
      });
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/staff/invitations" && method === "POST") {
    try {
      await ensureAdminSecurityTables();
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, "staff_invite_create");
      if (stepUpBlock) return stepUpBlock;
      const body = await request.json().catch(() => ({}));
      const created = await createStaffInvitation(client, {
        email: String(body.email || ""),
        role: body.role,
        actor: {
          id: currentStaffAuth!.id,
          username: currentStaffAuth!.username,
          email: currentStaffAuth!.email,
        },
        expiresInHours: body.expires_in_hours,
        note: body.note,
      });
      await recordAdminAudit(
        "STAFF_INVITED",
        `invite:${created.invitation.id} email:${created.invitation.email} role:${created.invitation.role} expires:${created.invitation.expiresAt}`,
        currentStaffAuth!.username,
        clientIp(request),
      );
      return jsonResponse(
        {
          invitation: created.invitation,
          // One-time invite secret returned only at creation; DB stores SHA-256 hash only.
          invite_token: created.rawToken,
          invite_path: `/admin/accept-invite?token=${encodeURIComponent(created.rawToken)}`,
          detail: `Invitation created for ${created.invitation.email} (${created.invitation.roleLabel}). Share this one-time link securely.`,
        },
        201,
      );
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/staff\/invitations\/(\d+)\/revoke$/) && method === "POST") {
    const invitationId = parseInt(pathname.match(/^\/api\/v1\/admin\/staff\/invitations\/(\d+)\/revoke$/)![1], 10);
    try {
      await ensureAdminSecurityTables();
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `staff_invite_revoke:${invitationId}`);
      if (stepUpBlock) return stepUpBlock;
      const revoked = await revokeStaffInvitation(client, {
        invitationId,
        actor: { id: currentStaffAuth!.id, username: currentStaffAuth!.username },
      });
      await recordAdminAudit(
        "STAFF_INVITE_REVOKED",
        `invite:${revoked.id} email:${revoked.email} role:${revoked.role}`,
        currentStaffAuth!.username,
        clientIp(request),
      );
      return jsonResponse({ invitation: revoked, detail: `Revoked invitation for ${revoked.email}.` });
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/promote$/) && method === "POST") {
    const targetUserId = parseInt(pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/promote$/)![1], 10);
    try {
      await ensureAuthTokenVersionColumn();
      await ensureAdminSecurityTables();
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `user_promote:${targetUserId}`);
      if (stepUpBlock) return stepUpBlock;
      const body = await request.json().catch(() => ({}));
      const promoted = await promoteWebUserToStaff(client, {
        targetUserId,
        role: body.role,
        actor: { id: currentStaffAuth!.id, username: currentStaffAuth!.username },
        reason: body.reason,
      });
      await recordAdminAudit(
        "USER_PROMOTED_TO_STAFF",
        `user:${promoted.userId} (${promoted.email}) role:${promoted.role}`,
        currentStaffAuth!.username,
        clientIp(request),
      );
      return jsonResponse({
        detail: `Promoted ${promoted.email} to ${promoted.roleLabel}. Previous public sessions were revoked; ask them to sign in via /admin/login and enable MFA.`,
        user: promoted,
      });
    } catch (err: any) {
      const mapped = handleStaffInviteError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (
    (pathname.match(/^\/api\/v1\/admin\/staff\/(\d+)\/role$/) ||
      pathname.match(/^\/api\/v1\/admin\/users\/(\d+)\/role$/)) &&
    method === "PATCH"
  ) {
    const match = pathname.match(/^\/api\/v1\/admin\/(?:staff|users)\/(\d+)\/role$/)!;
    const targetUserId = parseInt(match[1], 10);
    try {
      await ensureAdminSecurityTables();
      const body = await request.json().catch(() => ({}));
      const nextRole = String(body.role || "").trim();
      if (!isValidAdminRole(nextRole)) {
        return jsonResponse({ error: `Invalid role. Must be one of: ${ADMIN_ROLES.join(", ")}.` }, 400);
      }
      // Prevent self role changes (demotion OR self-escalation).
      if (targetUserId === currentStaffAuth?.id) {
        return jsonResponse({ error: "You cannot modify your own staff role.", code: "SELF_ACTION_FORBIDDEN" }, 400);
      }
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `staff_role_update:${targetUserId}`);
      if (stepUpBlock) return stepUpBlock;
      const targetRes = await client.execute({
        sql: "SELECT id, username, email, is_staff, is_superuser FROM auth_user WHERE id = ? LIMIT 1",
        args: [targetUserId],
      });
      const target: any = targetRes.rows[0];
      if (!target || (!target.is_staff && !target.is_superuser)) {
        return jsonResponse({ error: "Staff account not found." }, 404);
      }
      const currentTargetRole = await getEffectiveRoleForStaff(targetUserId, Boolean(target.is_superuser));

      // Preserve last active Super Admin protection
      if (currentTargetRole === "super_admin" && nextRole !== "super_admin") {
        const allStaffRes = await client.execute(
          `SELECT u.id, u.is_superuser, r.role AS stored_role
           FROM auth_user u
           LEFT JOIN staff_roles r ON r.user_id = u.id
           WHERE (u.is_staff = 1 OR u.is_superuser = 1) AND u.is_active != 0`,
        );
        const superAdminCount = (allStaffRes.rows as any[]).filter(
          (row) =>
            resolveEffectiveAdminRole({
              isSuperuser: Boolean(row.is_superuser),
              storedRole: row.stored_role ? String(row.stored_role) : null,
            }) === "super_admin",
        ).length;
        if (superAdminCount <= 1) {
          return jsonResponse({ error: "Cannot demote the last active Super Admin." }, 400);
        }
      }

      const nowIso = new Date().toISOString();
      await client.batch([{
        sql: `INSERT INTO staff_roles (user_id, role, assigned_by, updated_at)
              VALUES (?, ?, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                role = excluded.role,
                assigned_by = excluded.assigned_by,
                updated_at = excluded.updated_at`,
        args: [targetUserId, nextRole, currentStaffAuth!.id, nowIso],
      },
      { sql: "UPDATE auth_user SET is_superuser = ?, is_staff = 1, token_version = COALESCE(token_version,0)+1 WHERE id = ?", args: [nextRole === "super_admin" ? 1 : 0, targetUserId] },
      { sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL", args: [targetUserId] }]);
      await recordAdminAudit(
        "ADMIN_ROLE_UPDATED",
        `staff:${targetUserId} (${target.username}) ${currentTargetRole}->${nextRole}`,
        currentStaffAuth!.username,
        clientIp(request),
        {
          entityType: "staff_role",
          entityId: targetUserId,
          before: { username: String(target.username), role: currentTargetRole },
          after: { username: String(target.username), role: nextRole },
        },
      );
      return jsonResponse({
        detail: `Role for ${target.username} updated to ${ADMIN_ROLE_LABELS[nextRole]}.`,
        user_id: targetUserId,
        role: nextRole,
        role_label: ADMIN_ROLE_LABELS[nextRole],
        permissions: getPermissionsForRole(nextRole),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // Super-Admin MFA Reset for another staff account (requires roles:manage + step-up /reauth)
  if (pathname.match(/^\/api\/v1\/admin\/staff\/(\d+)\/mfa\/reset$/) && method === "POST") {
    const targetUserId = parseInt(pathname.match(/^\/api\/v1\/admin\/staff\/(\d+)\/mfa\/reset$/)![1], 10);
    try {
      await ensureAdminSecurityTables();
      if (targetUserId === currentStaffAuth?.id) {
        return jsonResponse(
          {
            error: "Use your self-service Security Settings to disable or manage your own MFA.",
            code: "SELF_ACTION_FORBIDDEN",
          },
          400,
        );
      }
      const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth!, `staff_mfa_reset:${targetUserId}`);
      if (stepUpBlock) return stepUpBlock;

      const targetRes = await client.execute({
        sql: "SELECT id, username, email, is_staff, is_superuser FROM auth_user WHERE id = ? LIMIT 1",
        args: [targetUserId],
      });
      const target = targetRes.rows[0] as Record<string, unknown> | undefined;
      if (!target || (!target.is_staff && !target.is_superuser)) {
        return jsonResponse({ error: "Staff account not found." }, 404);
      }
      const mfaRes = await client.execute({
        sql: "SELECT is_enabled FROM staff_mfa WHERE user_id = ? LIMIT 1",
        args: [targetUserId],
      });
      const mfaRow = mfaRes.rows[0] as Record<string, unknown> | undefined;
      if (!mfaRow || Number(mfaRow.is_enabled) !== 1) {
        return jsonResponse(
          { error: "Target staff account does not have MFA enabled.", code: "MFA_NOT_ENABLED" },
          400,
        );
      }

      await client.batch([
        { sql: "DELETE FROM staff_mfa WHERE user_id = ?", args: [targetUserId] },
        {
          sql: "UPDATE auth_user SET token_version = COALESCE(token_version, 0) + 1 WHERE id = ?",
          args: [targetUserId],
        },
        {
          sql: "UPDATE auth_sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL",
          args: [targetUserId],
        },
      ]);

      const targetUsername = String(target.username || "");
      await recordAdminAudit(
        "STAFF_MFA_RESET",
        `staff:${targetUserId} (${targetUsername}) mfa reset and sessions revoked`,
        currentStaffAuth!.username,
        clientIp(request),
        {
          entityType: "staff_mfa",
          entityId: targetUserId,
          before: { username: targetUsername, mfa_enabled: true },
          after: { username: targetUsername, mfa_enabled: false },
        },
      );

      return jsonResponse({
        detail: `MFA reset and active sessions revoked for ${targetUsername}.`,
        user_id: targetUserId,
        mfa_enabled: false,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 12c. Paginated Admin Audit Logs & Safe CSV Export (audit:read) ──────────
  if ((pathname === "/api/v1/admin/audit-logs" || pathname === "/api/v1/admin/audit-logs/export") && method === "GET") {
    try {
      await ensureAuditDiffSchema();
      const actionFilter = (url.searchParams.get("action") || "").trim();
      const actorFilter = (url.searchParams.get("actor") || "").trim();
      const entityTypeFilter = (url.searchParams.get("entity_type") || "").trim();
      const entityIdFilter = (url.searchParams.get("entity_id") || "").trim();
      const fromFilter = (url.searchParams.get("from") || "").trim();
      const toFilter = (url.searchParams.get("to") || "").trim();
      const searchFilter = (url.searchParams.get("search") || "").trim().toLowerCase().slice(0, 100);
      const hasDiffOnly = url.searchParams.get("has_diff") === "true";

      const clauses: string[] = [];
      const args: any[] = [];
      if (actionFilter) {
        clauses.push("action = ?");
        args.push(actionFilter);
      }
      if (actorFilter) {
        clauses.push("LOWER(COALESCE(actor, '')) = LOWER(?)");
        args.push(actorFilter);
      }
      if (entityTypeFilter) {
        clauses.push("LOWER(COALESCE(entity_type, '')) = LOWER(?)");
        args.push(entityTypeFilter);
      }
      if (entityIdFilter) {
        clauses.push("COALESCE(entity_id, '') = ?");
        args.push(entityIdFilter);
      }
      if (fromFilter) {
        clauses.push("created_at >= ?");
        args.push(fromFilter);
      }
      if (toFilter) {
        clauses.push("created_at <= ?");
        args.push(toFilter.length === 10 ? `${toFilter}T23:59:59.999Z` : toFilter);
      }
      if (hasDiffOnly) {
        clauses.push("diff_json IS NOT NULL AND diff_json != '{}'");
      }
      if (searchFilter) {
        const pat = `%${escapeLike(searchFilter)}%`;
        clauses.push(
          "(LOWER(action) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(details, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(actor, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(entity_type, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(diff_json, '')) LIKE ? ESCAPE '\\')",
        );
        args.push(pat, pat, pat, pat, pat);
      }
      const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

      if (pathname === "/api/v1/admin/audit-logs/export") {
        const maxRows = Math.min(2000, Math.max(1, parseInt(url.searchParams.get("limit") || "1000", 10) || 1000));
        const exportRes = await client.execute({
          sql: `SELECT id, action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, diff_json, created_at
                FROM audit_logs ${whereSql}
                ORDER BY id DESC LIMIT ?`,
          args: [...args, maxRows],
        });
        const exportRows = (exportRes.rows as any[]).map((r) => ({
          id: Number(r.id),
          created_at: r.created_at ? String(r.created_at) : null,
          action: String(r.action || ""),
          actor: String(r.actor || "System"),
          ip_address: r.ip_address ? String(r.ip_address) : null,
          entity_type: r.entity_type ? String(r.entity_type) : null,
          entity_id: r.entity_id ? String(r.entity_id) : null,
          details: String(r.details || ""),
          diff_json: r.diff_json ? String(r.diff_json) : null,
          before_json: r.before_json ? String(r.before_json) : null,
          after_json: r.after_json ? String(r.after_json) : null,
        }));
        const csvBody = buildAuditLogsCsv(exportRows);
        await recordAdminAudit(
          "AUDIT_LOGS_EXPORTED",
          `rows:${exportRows.length} action:${actionFilter || "all"} entity_type:${entityTypeFilter || "all"}`,
          currentStaffAuth?.username || "admin",
          clientIp(request),
        );
        return new Response(csvBody, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="recruitmentalert-audit-logs.csv"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }

      const page = Math.max(1, parseInt(url.searchParams.get("page") || "1", 10) || 1);
      const pageSize = Math.min(200, Math.max(1, parseInt(url.searchParams.get("page_size") || "50", 10) || 50));
      const offset = (page - 1) * pageSize;

      const parseJsonField = (raw: unknown) => {
        if (!raw) return null;
        try {
          return JSON.parse(String(raw));
        } catch {
          return null;
        }
      };

      const [countRes, rowsRes] = await Promise.all([
        client.execute({ sql: `SELECT COUNT(*) AS c FROM audit_logs ${whereSql}`, args }),
        client.execute({
          sql: `SELECT id, action, details, actor, ip_address, entity_type, entity_id, before_json, after_json, diff_json, created_at
                FROM audit_logs ${whereSql}
                ORDER BY id DESC LIMIT ? OFFSET ?`,
          args: [...args, pageSize, offset],
        }),
      ]);
      const total = Number((countRes.rows[0] as any)?.c || 0);
      return jsonResponse({
        results: (rowsRes.rows as any[]).map((r) => {
          const diffObj = parseJsonField(r.diff_json);
          return {
            id: Number(r.id),
            action: String(r.action || ""),
            details: String(r.details || ""),
            actor: String(r.actor || "System"),
            ip_address: r.ip_address ? String(r.ip_address) : null,
            entity_type: r.entity_type ? String(r.entity_type) : null,
            entity_id: r.entity_id ? String(r.entity_id) : null,
            before: parseJsonField(r.before_json),
            after: parseJsonField(r.after_json),
            diff: diffObj,
            has_diff: Boolean(diffObj && typeof diffObj === "object" && Object.keys(diffObj).length > 0),
            created_at: r.created_at || null,
          };
        }),
        count: total,
        page,
        page_size: pageSize,
        total_pages: Math.max(1, Math.ceil(total / pageSize)),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 12d. Content Version History & Trust-Gated Restore (Gate 6) ─────────────
  const contentEntityPermMap: Record<VersionedEntityType, { read: AdminPermission; write: AdminPermission }> = {
    alert: { read: "alerts:read", write: "alerts:edit" },
    blog_post: { read: "blog:read", write: "blog:write" },
    agency: { read: "agencies:read", write: "agencies:write" },
    agency_status_hub: { read: "agencies:read", write: "agencies:write" },
    cms_page: { read: "cms:read", write: "cms:write" },
  };

  if (pathname === "/api/v1/admin/content-versions" && method === "GET") {
    try {
      await ensureAuditDiffSchema();
      const rawType = String(url.searchParams.get("entity_type") || "").trim();
      const rawId = url.searchParams.get("entity_id") ? parseInt(url.searchParams.get("entity_id")!, 10) : null;
      const actorParam = String(url.searchParams.get("actor") || "").trim();
      const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));

      const allowedTypes = VALID_VERSIONED_ENTITIES.filter(
        (t) =>
          currentStaffAuth &&
          (hasAdminPermission(currentStaffAuth.role, "audit:read") ||
            hasAdminPermission(currentStaffAuth.role, contentEntityPermMap[t].read)),
      );
      if (rawType) {
        if (!(VALID_VERSIONED_ENTITIES as readonly string[]).includes(rawType)) {
          return jsonResponse({ error: `Invalid entity_type '${rawType}'.` }, 400);
        }
        if (!allowedTypes.includes(rawType as VersionedEntityType)) {
          return jsonResponse({ detail: `Forbidden: insufficient permissions to read ${rawType} versions.` }, 403);
        }
      }
      if (allowedTypes.length === 0) {
        return jsonResponse({ results: [], count: 0 });
      }
      const targetTypes = rawType ? [rawType] : allowedTypes;
      const clauses = [`entity_type IN (${targetTypes.map(() => "?").join(", ")})`];
      const args: any[] = [...targetTypes];
      if (rawId && Number.isFinite(rawId)) {
        clauses.push("entity_id = ?");
        args.push(rawId);
      }
      if (actorParam) {
        clauses.push("LOWER(actor) = LOWER(?)");
        args.push(actorParam);
      }
      const rowsRes = await client.execute({
        sql: `SELECT * FROM content_versions WHERE ${clauses.join(" AND ")} ORDER BY id DESC LIMIT ?`,
        args: [...args, limit],
      });
      const results = (rowsRes.rows as any[]).map((r) => ({
        id: Number(r.id),
        entityType: String(r.entity_type),
        entityId: Number(r.entity_id),
        version: Number(r.version),
        action: String(r.action),
        actor: String(r.actor),
        reason: String(r.reason || ""),
        changedFields: (() => { try { return JSON.parse(String(r.changed_fields_json || "[]")); } catch { return []; } })(),
        diff: (() => { try { return JSON.parse(String(r.diff_json || "{}")); } catch { return {}; } })(),
        createdAt: String(r.created_at || ""),
      }));
      return jsonResponse({ results, count: results.length });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/(\d+)$/) && method === "GET") {
    const m = pathname.match(/^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/(\d+)$/)!;
    const entityType = m[1] as VersionedEntityType;
    const entityId = parseInt(m[2], 10);
    try {
      const perms = contentEntityPermMap[entityType];
      if (
        !currentStaffAuth ||
        (!hasAdminPermission(currentStaffAuth.role, perms.read) &&
          !hasAdminPermission(currentStaffAuth.role, "audit:read"))
      ) {
        return jsonResponse({ detail: `Forbidden: cannot read ${entityType} version history.` }, 403);
      }
      const versions = await listContentVersions(client, entityType, entityId, 100);
      return jsonResponse({
        entity_type: entityType,
        entity_id: entityId,
        versions,
        count: versions.length,
        can_restore: Boolean(currentStaffAuth && hasAdminPermission(currentStaffAuth.role, perms.write)),
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/(\d+)\/restore$/) && method === "POST") {
    const m = pathname.match(/^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/(\d+)\/restore$/)!;
    const entityType = m[1] as VersionedEntityType;
    const entityId = parseInt(m[2], 10);
    try {
      await ensureAuditDiffSchema();
      await mediaStorage.ensureSchema();
      const body = await request.json().catch(() => ({}));
      const targetVersion = Number(body.target_version ?? body.version);
      const reason = body.reason !== undefined ? String(body.reason) : undefined;
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);

      const restored = await restoreContentVersion(client, {
        entityType,
        entityId,
        targetVersion,
        actor,
        reason,
        mediaStorage,
        requireCoverForPublish: await isCoverRequiredForPublish(),
        verifiedTrustThreshold: await getVerifiedTrustThreshold(),
      });

      await recordAdminAudit(
        "CONTENT_VERSION_RESTORED",
        `${entityType}:${entityId} from_v:${restored.previousVersion} new_v:${restored.version.version} status:${restored.restoredStatus}`,
        actor,
        ip,
        {
          entityType,
          entityId,
          before: restored.beforeSnapshot,
          after: restored.afterSnapshot,
        },
      );

      return jsonResponse({
        detail: `Restored ${entityType} #${entityId} from v${restored.previousVersion} as draft/review status (${restored.restoredStatus}) in v${restored.version.version}.`,
        version: restored.version,
        previous_version: restored.previousVersion,
        restored_status: restored.restoredStatus,
        requires_review: restored.requiresReview,
        warnings: restored.warnings,
      });
    } catch (err: any) {
      if (err instanceof ContentVersionError) {
        return jsonResponse(
          {
            error: err.message,
            detail: err.message,
            code: err.code,
            gate_failures: err.gateFailures || [],
          },
          err.status,
        );
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/history$/) && method === "GET") {
    const portalId = parseInt(pathname.match(/^\/api\/v1\/admin\/portals\/(\d+)\/history$/)![1], 10);
    try {
      const rows = await db
        .select({
          id: snapshots.id,
          portalId: snapshots.portalId,
          contentHash: snapshots.contentHash,
          statusCode: snapshots.statusCode,
          responseTimeMs: snapshots.responseTimeMs,
          scrapeMethodUsed: snapshots.scrapeMethodUsed,
          hasChange: snapshots.hasChange,
          triggeredAlert: snapshots.triggeredAlert,
          createdAt: snapshots.createdAt,
        })
        .from(snapshots)
        .where(eq(snapshots.portalId, portalId))
        .orderBy(desc(snapshots.createdAt))
        .limit(30);

      const mapped = rows.map((s) => ({
        id: s.id,
        portal: s.portalId || portalId,
        content_hash: s.contentHash,
        status_code: s.statusCode,
        response_time_ms: s.responseTimeMs,
        scrape_method_used: s.scrapeMethodUsed || "HTTP",
        has_change: Boolean(s.hasChange),
        triggered_alert: Boolean(s.triggeredAlert),
        created_at: s.createdAt || new Date().toISOString(),
        timestamp: s.createdAt || new Date().toISOString(),
      }));

      return jsonResponse(mapped);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/broadcast" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const text = String(body.text ?? body.message ?? "");
      const subject = String(body.subject ?? "");
      if (!text.trim()) {
        return jsonResponse({ error: "Broadcast message text is required." }, 400);
      }

      if (!bot || !process.env.TELEGRAM_CHANNEL_ID) {
        return jsonResponse(
          { error: "Telegram broadcast is not configured: TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID is missing." },
          503,
        );
      }
      try {
        await broadcastMessage(subject, text);
      } catch (e: any) {
        console.error("Telegram broadcast failed:", e);
        return jsonResponse({ error: "Failed to post broadcast to the Telegram channel." }, 502);
      }
      await recordAdminAudit("TELEGRAM_MANUAL_BROADCAST", `subject:${subject.slice(0, 80)}`, currentStaffAuth?.username || "admin", clientIp(request));

      return jsonResponse({
        status: "success",
        channel_posted: true,
        telegram_recipients_count: 1,
        email_recipients_count: 0,
        total_delivered: 1,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 13. Public Site Config, Public CMS Pages & Admin Settings / CMS (Phase 1 Gate 3 + Phase 2 Gate 4) ─────
  const loadCmsDbMapCached = async (): Promise<Record<string, Record<string, unknown>>> => {
    return getCachedOrLoad("cms:all-rows", 900_000, async () => {
      const dbByKey: Record<string, Record<string, unknown>> = {};
      try {
        const res = await client.execute("SELECT * FROM cms_pages ORDER BY id ASC");
        for (const r of res.rows as Record<string, unknown>[]) {
          const mapped = mapDbCmsPageRowToApi(r);
          dbByKey[mapped.page_key.toLowerCase()] = mapped;
        }
      } catch (err: any) {
        if (/no such table/i.test(String(err?.message || err))) {
          return {};
        }
        throw err;
      }
      return dbByKey;
    });
  };

  if (pathname === "/api/v1/site-config" && method === "GET") {
    try {
      const staffAuth = await getAuthUser(request, "admin").catch(() => null);
      const isStaff = Boolean(staffAuth?.isStaff);

      const loadSiteConfig = async (staffMode: boolean) => {
        let transientError = false;
        const [cfg, cmsMap, seoVerification] = await Promise.all([
          settingsFlagsStore.getPublicSiteConfig({ isStaff: staffMode }),
          loadCmsDbMapCached().catch(() => {
            transientError = true;
            return {} as Record<string, Record<string, unknown>>;
          }),
          getPublicSeoVerification(client, { throwOnTransient: true }).catch((err: any) => {
            if (!/no such table/i.test(String(err?.message || err))) {
              transientError = true;
            }
            return {
              google: "kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk",
              bing: "",
            };
          }),
        ]);

        let siteChromeContent = getDefaultCmsPage("site_chrome")?.content ?? {};
        try {
          const chromeRow = cmsMap["site_chrome"];
          if (chromeRow && chromeRow.is_active !== false) {
            const merged = mergeCmsPageWithFallback("site_chrome", chromeRow);
            if (merged) siteChromeContent = merged.content;
          }
        } catch {
          // Fallback to code default site_chrome if cms_pages payload invalid
        }

        return {
          _transientError: transientError,
          data: {
            ...cfg,
            site_chrome: siteChromeContent,
            seo_verification: seoVerification,
          },
        };
      };

      const resolved = isStaff
        ? await loadSiteConfig(true)
        : await getCachedOrLoad("site-config:public", 300_000, () => loadSiteConfig(false), {
            shouldCache: (v) => !v._transientError,
          });

      return jsonResponse(
        resolved.data,
        200,
        isStaff || resolved._transientError
          ? { ...NO_STORE_CDN_HEADERS, Vary: "Cookie, Authorization" }
          : {
              "Cache-Control": "public, max-age=30, s-maxage=900, stale-while-revalidate=3600",
              "CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
              "Vercel-CDN-Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
              Vary: "Cookie, Authorization",
            },
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/cms" && method === "GET") {
    try {
      const pageTypeFilter = String(url.searchParams.get("page_type") || "").trim().toLowerCase();
      let cmsTransientError = false;
      const dbByKey = await loadCmsDbMapCached().catch(() => {
        cmsTransientError = true;
        return {} as Record<string, Record<string, unknown>>;
      });

      const keys = new Set<string>([
        ...ALL_DEFAULT_CMS_PAGES.map((p) => p.pageKey.toLowerCase()),
        ...Object.keys(dbByKey),
      ]);
      const results: Record<string, unknown>[] = [];
      const pages: Record<string, unknown> = {};
      for (const k of keys) {
        const dbRow = dbByKey[k];
        if (dbRow && !dbRow.is_active) continue;
        const merged = mergeCmsPageWithFallback(k, dbRow);
        if (!merged || !merged.isActive) continue;
        if (pageTypeFilter && merged.pageType !== pageTypeFilter) continue;
        results.push(merged);
        pages[merged.pageKey] = merged;
      }
      return jsonResponse(
        { results, pages, count: results.length },
        200,
        cmsTransientError ? NO_STORE_CDN_HEADERS : undefined,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  const publicCmsMatch = pathname.match(/^\/api\/v1\/cms\/([^/]+)$/);
  if (publicCmsMatch && method === "GET") {
    const rawKey = decodeURIComponent(publicCmsMatch[1]).trim().toLowerCase();
    if (!rawKey || !VALID_CMS_KEY_RE.test(rawKey)) {
      return jsonResponse({ error: "Invalid CMS page key." }, 400);
    }
    try {
      let cmsTransientError = false;
      const dbByKey = await loadCmsDbMapCached().catch(() => {
        cmsTransientError = true;
        return {} as Record<string, Record<string, unknown>>;
      });
      const dbRow = dbByKey[rawKey] ?? null;

      if (dbRow && !dbRow.is_active) {
        return jsonResponse(
          { error: "CMS page is inactive.", is_active: false },
          404,
          NO_STORE_CDN_HEADERS,
        );
      }

      const merged = mergeCmsPageWithFallback(rawKey, dbRow);
      if (!merged) {
        return jsonResponse({ error: "CMS page not found." }, 404, NO_STORE_CDN_HEADERS);
      }
      return jsonResponse(
        merged,
        200,
        cmsTransientError ? NO_STORE_CDN_HEADERS : undefined,
      );
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/cms-pages" && method === "GET") {
    try {
      await ensureContentSchema();
      const pageTypeFilter = String(url.searchParams.get("page_type") || "").trim().toLowerCase();
      const searchQ = String(url.searchParams.get("search") || "").trim().toLowerCase();
      const res = await client.execute(
        `SELECT * FROM cms_pages
         ORDER BY CASE page_type
           WHEN 'navigation' THEN 0
           WHEN 'homepage' THEN 1
           WHEN 'faq' THEN 2
           WHEN 'seo_hub' THEN 3
           ELSE 4
         END, page_key ASC`,
      );
      let results = (res.rows as Record<string, unknown>[]).map(mapDbCmsPageRowToApi);
      if (pageTypeFilter && pageTypeFilter !== "all") {
        results = results.filter((p) => p.page_type === pageTypeFilter);
      }
      if (searchQ) {
        results = results.filter(
          (p) =>
            p.page_key.toLowerCase().includes(searchQ) ||
            p.nav_label.toLowerCase().includes(searchQ) ||
            p.headline.toLowerCase().includes(searchQ) ||
            p.route_path.toLowerCase().includes(searchQ) ||
            p.seo_title.toLowerCase().includes(searchQ),
        );
      }
      return jsonResponse({ results, count: results.length });
    } catch (err: any) {
      return serverError(err);
    }
  }

  const adminCmsIdMatch = pathname.match(/^\/api\/v1\/admin\/cms-pages\/(\d+)$/);
  if (adminCmsIdMatch && method === "GET") {
    const id = parseInt(adminCmsIdMatch[1], 10);
    try {
      await ensureContentSchema();
      const res = await client.execute({
        sql: "SELECT * FROM cms_pages WHERE id = ? LIMIT 1",
        args: [id],
      });
      const row = res.rows[0] as Record<string, unknown> | undefined;
      if (!row) return jsonResponse({ error: "CMS page not found." }, 404);
      return jsonResponse(mapDbCmsPageRowToApi(row));
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/cms-pages" && method === "POST") {
    try {
      await ensureContentSchema();
      await ensureAuditDiffSchema();
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return jsonResponse({ error: "JSON object body required." }, 400);
      }
      const val = normalizeAndValidateCmsPageInput(body, null);
      if (!val.ok) return jsonResponse({ error: val.error }, 400);
      const d = val.data;

      const dup = await client.execute({
        sql: "SELECT id FROM cms_pages WHERE LOWER(page_key) = LOWER(?) LIMIT 1",
        args: [String(d.page_key)],
      });
      if (dup.rows.length > 0) {
        return jsonResponse(
          { error: `CMS page '${d.page_key}' already exists. Edit the existing record instead.` },
          409,
        );
      }

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const nowStamp = new Date().toISOString();
      const tx = await client.transaction("write");
      let insertedRow: Record<string, unknown> | null = null;
      try {
        const ins = await tx.execute({
          sql: `INSERT INTO cms_pages (
                  page_key, page_type, route_path, nav_label, eyebrow,
                  headline, subtitle, seo_title, seo_description, content_json,
                  is_active, checked_date, updated_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`,
          args: [
            String(d.page_key),
            String(d.page_type),
            String(d.route_path),
            String(d.nav_label),
            String(d.eyebrow),
            String(d.headline),
            String(d.subtitle),
            String(d.seo_title),
            String(d.seo_description),
            String(d.content_json),
            d.is_active ? 1 : 0,
            String(d.checked_date),
            actor,
            nowStamp,
            nowStamp,
          ],
        });
        insertedRow = (ins.rows[0] as Record<string, unknown>) || null;
        if (insertedRow) {
          await recordContentVersion(tx, {
            entityType: "cms_page",
            entityId: Number(insertedRow.id),
            action: "CREATED",
            actor,
            afterSnapshot: snapshotCmsPageRecord(insertedRow),
          });
        }
        await tx.commit();
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }

      const mapped = insertedRow ? mapDbCmsPageRowToApi(insertedRow) : null;
      if (mapped) {
        await recordAdminAudit("CMS_PAGE_CREATED", `cms_page:${mapped.id} key:${mapped.page_key}`, actor, ip, {
          entityType: "cms_page",
          entityId: mapped.id,
          after: snapshotCmsPageRecord(insertedRow!),
        });
      }
      return jsonResponse({ detail: "CMS page created.", page: mapped }, 201);
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (adminCmsIdMatch && method === "PATCH") {
    const id = parseInt(adminCmsIdMatch[1], 10);
    try {
      await ensureContentSchema();
      await ensureAuditDiffSchema();
      const curRes = await client.execute({
        sql: "SELECT * FROM cms_pages WHERE id = ? LIMIT 1",
        args: [id],
      });
      const existingRow = curRes.rows[0] as Record<string, unknown> | undefined;
      if (!existingRow) return jsonResponse({ error: "CMS page not found." }, 404);

      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return jsonResponse({ error: "JSON object body required." }, 400);
      }

      const val = normalizeAndValidateCmsPageInput(body, existingRow);
      if (!val.ok) return jsonResponse({ error: val.error }, 400);
      const d = val.data;

      if (String(d.page_key) !== String(existingRow.page_key)) {
        return jsonResponse({ error: "page_key cannot be changed on an existing CMS page." }, 400);
      }

      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const nowStamp = new Date().toISOString();
      const reason = body.reason ? String(body.reason).trim().slice(0, 300) : "";

      const beforeSnap = snapshotCmsPageRecord(existingRow);
      let updatedRow: Record<string, unknown> | null = null;
      const tx = await client.transaction("write");
      try {
        const upd = await tx.execute({
          sql: `UPDATE cms_pages SET
                  page_type = ?,
                  route_path = ?,
                  nav_label = ?,
                  eyebrow = ?,
                  headline = ?,
                  subtitle = ?,
                  seo_title = ?,
                  seo_description = ?,
                  content_json = ?,
                  is_active = ?,
                  checked_date = ?,
                  updated_by = ?,
                  updated_at = ?
                WHERE id = ?
                RETURNING *`,
          args: [
            String(d.page_type),
            String(d.route_path),
            String(d.nav_label),
            String(d.eyebrow),
            String(d.headline),
            String(d.subtitle),
            String(d.seo_title),
            String(d.seo_description),
            String(d.content_json),
            d.is_active ? 1 : 0,
            String(d.checked_date),
            actor,
            nowStamp,
            id,
          ],
        });
        updatedRow = (upd.rows[0] as Record<string, unknown>) || null;
        if (updatedRow) {
          await recordContentVersion(tx, {
            entityType: "cms_page",
            entityId: id,
            action: "UPDATED",
            actor,
            reason,
            beforeSnapshot: beforeSnap,
            afterSnapshot: snapshotCmsPageRecord(updatedRow),
          });
        }
        await tx.commit();
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }

      const mapped = updatedRow ? mapDbCmsPageRowToApi(updatedRow) : null;
      if (mapped && updatedRow) {
        const afterSnap = snapshotCmsPageRecord(updatedRow);
        await recordAdminAudit("CMS_PAGE_UPDATED", `cms_page:${id} key:${mapped.page_key}`, actor, ip, {
          entityType: "cms_page",
          entityId: id,
          before: beforeSnap,
          after: afterSnap,
        });
      }
      return jsonResponse({ detail: "CMS page updated.", page: mapped });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/preview-tokens" && method === "GET") {
    try {
      const entityType = String(url.searchParams.get("entity_type") || "").trim();
      const entityId = parseInt(String(url.searchParams.get("entity_id") || "0"), 10);
      if ((entityType !== "alert" && entityType !== "blog_post") || !Number.isFinite(entityId) || entityId <= 0) {
        return jsonResponse({ error: "entity_type (alert|blog_post) and positive entity_id are required." }, 400);
      }
      const readPerm = entityType === "alert" ? "alerts:read" : "blog:read";
      if (currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, readPerm)) {
        return jsonResponse({ error: `Forbidden: requires ${readPerm}.` }, 403);
      }
      const results = await listPreviewTokens(client, entityType, entityId);
      return jsonResponse({ results, count: results.length });
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/preview-tokens" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const entityType = String(body.entity_type || "").trim();
      const entityId = Number(body.entity_id || 0);
      if ((entityType !== "alert" && entityType !== "blog_post") || !Number.isInteger(entityId) || entityId <= 0) {
        return jsonResponse({ error: "entity_type (alert|blog_post) and positive integer entity_id are required." }, 400);
      }
      const writePerm = entityType === "alert" ? "alerts:edit" : "blog:write";
      if (currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, writePerm)) {
        return jsonResponse({ error: `Forbidden: creating preview links requires ${writePerm}.` }, 403);
      }

      let previewUrlPath = "";
      if (entityType === "alert") {
        const [a] = await db.select({ id: alerts.id, title: alerts.title }).from(alerts).where(eq(alerts.id, entityId)).limit(1);
        if (!a) return jsonResponse({ error: "Alert not found." }, 404);
        previewUrlPath = `/jobs/${jobSlug(a.title, formatRef(a.id))}`;
      } else {
        const [p] = await db.select({ id: blogPosts.id, slug: blogPosts.slug }).from(blogPosts).where(eq(blogPosts.id, entityId)).limit(1);
        if (!p) return jsonResponse({ error: "Blog post not found." }, 404);
        previewUrlPath = `/blog/${p.slug}`;
      }

      const actor = currentStaffAuth?.username || "admin";
      const actorId = currentStaffAuth?.id ?? null;
      const ttlHours = body.ttl_hours !== undefined ? Number(body.ttl_hours) : 24;
      const issued = await issuePreviewToken(client, {
        entityType,
        entityId,
        actorId,
        actorName: actor,
        ttlHours,
      });
      const previewUrl = `${previewUrlPath}?preview_token=${encodeURIComponent(issued.token)}`;
      await recordAdminAudit(
        "PREVIEW_TOKEN_ISSUED",
        `entity:${entityType}:${entityId} tokenId:${issued.id} ttlHours:${issued.ttlHours}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({
        ...issued,
        previewPath: previewUrl,
        previewUrl: `${SITE_ORIGIN}${previewUrl}`,
      }, 201);
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/preview-tokens\/(\d+)\/revoke$/) && method === "POST") {
    const tokenId = parseInt(pathname.match(/^\/api\/v1\/admin\/preview-tokens\/(\d+)\/revoke$/)![1], 10);
    try {
      const lookup = await client.execute({
        sql: "SELECT id, entity_type, entity_id FROM preview_tokens WHERE id = ? LIMIT 1",
        args: [tokenId],
      });
      const row = lookup.rows[0] as { id?: unknown; entity_type?: unknown; entity_id?: unknown } | undefined;
      if (!row) return jsonResponse({ error: "Preview token not found." }, 404);
      const entityType = String(row.entity_type || "");
      const writePerm = entityType === "alert" ? "alerts:edit" : "blog:write";
      if (currentStaffAuth && !hasAdminPermission(currentStaffAuth.role, writePerm)) {
        return jsonResponse({ error: `Forbidden: revoking preview links requires ${writePerm}.` }, 403);
      }
      await revokePreviewToken(client, tokenId);
      const actor = currentStaffAuth?.username || "admin";
      await recordAdminAudit(
        "PREVIEW_TOKEN_REVOKED",
        `tokenId:${tokenId} entity:${entityType}:${row.entity_id}`,
        actor,
        clientIp(request),
      );
      return jsonResponse({ detail: "Preview token revoked.", revoked: true, id: tokenId });
    } catch (err: unknown) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/settings" && method === "GET") {
    try {
      const catParam = String(url.searchParams.get("category") || "").trim() as SettingCategory | "";
      const validCats = new Set<SettingCategory>(["site", "editorial", "notifications", "seo", "operations"]);
      const category = catParam && validCats.has(catParam) ? catParam : undefined;
      const results = await settingsFlagsStore.listSettings(category);
      return jsonResponse({
        results,
        count: results.length,
        categories: ["site", "editorial", "notifications", "seo", "operations"],
        can_edit: currentStaffAuth ? hasAdminPermission(currentStaffAuth.role, "settings:write") : false,
        can_edit_super_admin_settings: currentStaffAuth?.role === "super_admin",
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/settings" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      assertNoSecretInSettingInput(String(body.key || body.setting_key || ""), body.value);
      return jsonResponse(
        {
          error: "Arbitrary custom settings cannot be created at runtime. Only typed registry settings may be updated.",
          code: "UNKNOWN_SETTING_KEY",
        },
        400,
      );
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)\/history$/) && method === "GET") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)\/history$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
      const results = await settingsFlagsStore.getSettingHistory(key, limit);
      return jsonResponse({ results, count: results.length });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)\/rollback$/) && method === "POST") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)\/rollback$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const def = getSettingDefinition(key);
      if (def?.requiresSuperAdmin && currentStaffAuth?.role === "super_admin") {
        const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `setting_rollback:${key}`);
        if (stepUpBlock) return stepUpBlock;
      }
      const body = await request.json().catch(() => ({}));
      const targetVersion = Number(body.target_version ?? body.version);
      const expectedVersion =
        body.expected_version !== undefined ? Number(body.expected_version) : undefined;
      const reason = body.reason !== undefined ? String(body.reason) : undefined;
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);

      const res = await settingsFlagsStore.rollbackSetting({
        key,
        targetVersion,
        actor,
        actorRole: currentStaffAuth!.role,
        reason,
        expectedVersion,
      });

      await recordAdminAudit(
        "SETTING_ROLLED_BACK",
        `key:${res.setting.key} to_v:${res.rolledBackFromVersion} new_v:${res.setting.version} prev:${JSON.stringify(res.previousValue)} next:${JSON.stringify(res.setting.value)}`,
        actor,
        ip,
        {
          entityType: "setting",
          entityId: res.setting.key,
          before: { value: res.previousValue },
          after: { value: res.setting.value, version: res.setting.version },
        },
      );
      return jsonResponse({
        setting: res.setting,
        rolled_back_from_version: res.rolledBackFromVersion,
      });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)$/) && method === "GET") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const setting = await settingsFlagsStore.getSetting(key);
      return jsonResponse({ setting });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)$/) && method === "PATCH") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/settings\/([^/]+)$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const def = getSettingDefinition(key);
      if (def?.requiresSuperAdmin && currentStaffAuth?.role === "super_admin") {
        const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `setting_update:${key}`);
        if (stepUpBlock) return stepUpBlock;
      }
      const body = await request.json().catch(() => ({}));
      if (body.value === undefined) {
        return jsonResponse({ error: "Setting 'value' is required.", code: "INVALID_TYPE" }, 400);
      }
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const expectedVersion =
        body.expected_version !== undefined ? Number(body.expected_version) : undefined;
      const reason = body.reason !== undefined ? String(body.reason) : "";

      const res = await settingsFlagsStore.updateSetting({
        key,
        value: body.value,
        actor,
        actorRole: currentStaffAuth!.role,
        reason,
        expectedVersion,
      });

      if (res.changed) {
        await recordAdminAudit(
          "SETTING_UPDATED",
          `key:${res.setting.key} v:${res.setting.version} prev:${JSON.stringify(res.previousValue)} next:${JSON.stringify(res.setting.value)}`,
          actor,
          ip,
          {
            entityType: "setting",
            entityId: res.setting.key,
            before: { value: res.previousValue },
            after: { value: res.setting.value, version: res.setting.version },
          },
        );
      }
      return jsonResponse({
        setting: res.setting,
        previous_value: res.previousValue,
        changed: res.changed,
      });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/feature-flags" && method === "GET") {
    try {
      const results = await settingsFlagsStore.listFeatureFlags();
      return jsonResponse({
        results,
        count: results.length,
        can_edit: currentStaffAuth ? hasAdminPermission(currentStaffAuth.role, "flags:write") : false,
        can_edit_super_admin_flags: currentStaffAuth?.role === "super_admin",
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/feature-flags" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      assertNoSecretInSettingInput(String(body.key || body.flag_key || ""), body);
      return jsonResponse(
        {
          error: "Arbitrary feature flags cannot be created at runtime. Only registered safe flags may be updated.",
          code: "UNKNOWN_FLAG_KEY",
        },
        400,
      );
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)\/history$/) && method === "GET") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)\/history$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const limit = Math.min(200, Math.max(1, parseInt(url.searchParams.get("limit") || "50", 10) || 50));
      const results = await settingsFlagsStore.getFeatureFlagHistory(key, limit);
      return jsonResponse({ results, count: results.length });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)\/rollback$/) && method === "POST") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)\/rollback$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const def = getFeatureFlagDefinition(key);
      if (def?.requiresSuperAdmin && currentStaffAuth?.role === "super_admin") {
        const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `flag_rollback:${key}`);
        if (stepUpBlock) return stepUpBlock;
      }
      const body = await request.json().catch(() => ({}));
      const targetVersion = Number(body.target_version ?? body.version);
      const expectedVersion =
        body.expected_version !== undefined ? Number(body.expected_version) : undefined;
      const reason = body.reason !== undefined ? String(body.reason) : undefined;
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);

      const res = await settingsFlagsStore.rollbackFeatureFlag({
        key,
        targetVersion,
        actor,
        actorRole: currentStaffAuth!.role,
        reason,
        expectedVersion,
      });

      await recordAdminAudit(
        "FEATURE_FLAG_ROLLED_BACK",
        `flag:${res.flag.key} to_v:${res.rolledBackFromVersion} new_v:${res.flag.version} enabled:${res.flag.enabled} mode:${res.flag.rolloutMode}`,
        actor,
        ip,
        {
          entityType: "feature_flag",
          entityId: res.flag.key,
          before: { rolled_back_from_version: res.rolledBackFromVersion },
          after: { enabled: res.flag.enabled, rollout_mode: res.flag.rolloutMode, version: res.flag.version },
        },
      );
      return jsonResponse({
        flag: res.flag,
        rolled_back_from_version: res.rolledBackFromVersion,
      });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)$/) && method === "GET") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const flag = await settingsFlagsStore.getFeatureFlag(key);
      return jsonResponse({ flag });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)$/) && method === "PATCH") {
    const rawKey = pathname.match(/^\/api\/v1\/admin\/feature-flags\/([^/]+)$/)![1];
    try {
      const key = decodeURIComponent(rawKey);
      const def = getFeatureFlagDefinition(key);
      if (def?.requiresSuperAdmin && currentStaffAuth?.role === "super_admin") {
        const stepUpBlock = await requireStepUpAuth(request, currentStaffAuth, `flag_update:${key}`);
        if (stepUpBlock) return stepUpBlock;
      }
      const body = await request.json().catch(() => ({}));
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const expectedVersion =
        body.expected_version !== undefined ? Number(body.expected_version) : undefined;
      const reason = body.reason !== undefined ? String(body.reason) : "";

      const res = await settingsFlagsStore.updateFeatureFlag({
        key,
        enabled: body.enabled,
        rolloutMode: body.rollout_mode ?? body.rolloutMode,
        actor,
        actorRole: currentStaffAuth!.role,
        reason,
        expectedVersion,
      });

      if (res.changed) {
        await recordAdminAudit(
          "FEATURE_FLAG_UPDATED",
          `flag:${res.flag.key} v:${res.flag.version} enabled:${res.flag.enabled} mode:${res.flag.rolloutMode}`,
          actor,
          ip,
          {
            entityType: "feature_flag",
            entityId: res.flag.key,
            before: { version: res.flag.version - 1 },
            after: { enabled: res.flag.enabled, rollout_mode: res.flag.rolloutMode, version: res.flag.version },
          },
        );
      }
      return jsonResponse({ flag: res.flag, changed: res.changed });
    } catch (err: any) {
      const mapped = handleSettingsFlagsError(err);
      if (mapped) return mapped;
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/integrations/status" && method === "GET") {
    try {
      const results = await settingsFlagsStore.getIntegrationStatus();
      return jsonResponse({
        results,
        count: results.length,
        note: "Secrets remain exclusively in server environment variables and are never stored in the database or returned to Admin.",
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  // ─── 14. Admin Redirect Manager (Gate 4) ────────────────────────────────────
  if (pathname === "/api/v1/admin/redirects" && method === "GET") {
    try {
      const search = String(url.searchParams.get("search") || "").trim();
      const statusRaw = String(url.searchParams.get("status") || "all").trim();
      const status = statusRaw === "active" || statusRaw === "inactive" ? statusRaw : "all";
      const typeRaw = String(url.searchParams.get("type") || "all").trim();
      const type: "all" | RedirectType = typeRaw === "path" || typeRaw === "blog_slug" ? typeRaw : "all";
      const listed = await redirectManager.listRedirects({
        search,
        status,
        type,
        page: url.searchParams.get("page") ? parseInt(url.searchParams.get("page") || "1", 10) : null,
        pageSize: url.searchParams.get("page_size") ? parseInt(url.searchParams.get("page_size") || "25", 10) : null,
      });
      return jsonResponse({
        results: listed.results,
        count: listed.count,
        page: listed.page,
        page_size: listed.pageSize,
        total_pages: listed.totalPages,
        total: listed.total,
        active_count: listed.activeCount,
        legacy_count: listed.legacyCount,
        can_write: currentStaffAuth ? hasAdminPermission(currentStaffAuth.role, "redirects:write") : false,
        can_delete: currentStaffAuth ? hasAdminPermission(currentStaffAuth.role, "redirects:delete") : false,
      });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/) && method === "GET") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/)![1], 10);
    try {
      await redirectManager.ensureLegacySeeded();
      const item = await redirectManager.getById(id);
      if (!item) return jsonResponse({ error: "Redirect rule not found.", code: "NOT_FOUND" }, 404);
      return jsonResponse({ redirect: item });
    } catch (err: any) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/redirects" && method === "POST") {
    try {
      const body = await request.json().catch(() => ({}));
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const created = await redirectManager.createRedirect({
        sourcePath: body.source_path ?? body.sourcePath,
        targetPath: body.target_path ?? body.targetPath,
        statusCode: body.status_code ?? body.statusCode,
        redirectType: body.redirect_type ?? body.redirectType,
        isActive: body.is_active ?? body.isActive,
        notes: body.notes,
        actor,
      });
      await recordAdminAudit(
        "REDIRECT_CREATED",
        `id:${created.id} ${created.sourcePath} -> ${created.targetPath} (${created.statusCode})`,
        actor,
        ip,
        {
          entityType: "redirect",
          entityId: created.id,
          before: null,
          after: { source_path: created.sourcePath, target_path: created.targetPath, status_code: created.statusCode, is_active: created.isActive },
        },
      );
      return jsonResponse({ redirect: created }, 201);
    } catch (err: any) {
      if (err instanceof RedirectValidationError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      if (err instanceof RedirectConflictError) {
        return jsonResponse({ error: err.message, code: err.code }, 409);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/) && method === "PATCH") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/)![1], 10);
    try {
      const body = await request.json().catch(() => ({}));
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const { redirect: updated, previous } = await redirectManager.updateRedirect(id, {
        sourcePath: body.source_path ?? body.sourcePath,
        targetPath: body.target_path ?? body.targetPath,
        statusCode: body.status_code ?? body.statusCode,
        redirectType: body.redirect_type ?? body.redirectType,
        isActive: body.is_active ?? body.isActive,
        notes: body.notes,
        actor,
      });
      await recordAdminAudit(
        updated.isActive !== previous.isActive &&
        updated.sourcePath === previous.sourcePath &&
        updated.targetPath === previous.targetPath
          ? "REDIRECT_TOGGLED"
          : "REDIRECT_UPDATED",
        `id:${updated.id} ${previous.sourcePath}->${previous.targetPath}(active=${previous.isActive}) => ${updated.sourcePath}->${updated.targetPath}(active=${updated.isActive})`,
        actor,
        ip,
        {
          entityType: "redirect",
          entityId: updated.id,
          before: { source_path: previous.sourcePath, target_path: previous.targetPath, status_code: previous.statusCode, is_active: previous.isActive },
          after: { source_path: updated.sourcePath, target_path: updated.targetPath, status_code: updated.statusCode, is_active: updated.isActive },
        },
      );
      return jsonResponse({ redirect: updated, previous });
    } catch (err: any) {
      if (err instanceof RedirectValidationError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      if (err instanceof RedirectConflictError) {
        return jsonResponse({ error: err.message, code: err.code }, 409);
      }
      return serverError(err);
    }
  }

  if (pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/) && method === "DELETE") {
    const id = parseInt(pathname.match(/^\/api\/v1\/admin\/redirects\/(\d+)$/)![1], 10);
    try {
      const actor = currentStaffAuth?.username || "admin";
      const ip = clientIp(request);
      const deleted = await redirectManager.deleteRedirect(id, actor);
      await recordAdminAudit(
        "REDIRECT_DELETED",
        `id:${deleted.id} ${deleted.sourcePath} -> ${deleted.targetPath}`,
        actor,
        ip,
        {
          entityType: "redirect",
          entityId: deleted.id,
          before: { source_path: deleted.sourcePath, target_path: deleted.targetPath, status_code: deleted.statusCode, is_active: deleted.isActive },
          after: null,
        },
      );
      return jsonResponse({ ok: true, deleted });
    } catch (err: any) {
      if (err instanceof RedirectValidationError) {
        return jsonResponse({ error: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // ─── 8c. Durable Background Operations & Cron Tick (Gate 7) ─────────────────
  // Explicit content-change signal for cron/worker CDN purges. Content
  // handlers record a split purge plan from their actual result counts;
  // a failed content job records a conservative broad invalidate (it may
  // have partially committed). The plan travels to the outer wrapper via
  // an internal header that is stripped before the client. No signal =
  // no purge: notification/backup/session/reminder/no-op ticks are silent.
  interface CachePurgeCollector {
    plan: CachePurgePlan | null;
  }
  const withCachePurgeSignal = (
    response: Response,
    collector: CachePurgeCollector,
  ): Response => {
    const serialized = serializeCachePurgePlan(collector.plan);
    if (!serialized) return response;
    const headers = new Headers(response.headers);
    headers.set(INTERNAL_CACHE_PURGE_HEADER, serialized);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
  const buildBackgroundJobHandlers = (collector?: CachePurgeCollector): JobHandlerMap => {
    const trackContentJob = (
      jobType: string,
      handler: (payload: Record<string, unknown>) => Promise<Record<string, unknown>>,
    ) => async (payload: Record<string, unknown>) => {
      try {
        const result = await handler(payload);
        if (collector) {
          collector.plan = mergeCachePurgePlans(
            collector.plan,
            workerContentCachePurgePlan(jobType, result),
          );
        }
        return result;
      } catch (err) {
        if (collector) {
          collector.plan = mergeCachePurgePlans(
            collector.plan,
            workerContentCachePurgePlan(jobType, null, true),
          );
        }
        throw err;
      }
    };
    return {
    notification_queue_drain: async (payload) => {
      await ensureNotificationTables();
      const rawLimit = Number(payload.limit ?? 50);
      const limit = Math.max(1, Math.min(100, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 50));
      const emailDigestSetting = await settingsFlagsStore
        .getSetting("notifications.email_digest_enabled")
        .catch(() => null);
      return drainNotificationQueue(client, {
        limit,
        emailDigestEnabled: emailDigestSetting?.value !== false,
        unsubscribeUrlBuilder: buildUnsubscribeUrl,
        actor: "NotificationQueueWorker",
      });
    },
    email_retry_queued: async (payload) => {
      await ensureNotificationTables();
      const rawLimit = Number(payload.limit ?? 50);
      const limit = Math.max(1, Math.min(100, Number.isFinite(rawLimit) ? Math.trunc(rawLimit) : 50));
      const emailDigestSetting = await settingsFlagsStore
        .getSetting("notifications.email_digest_enabled")
        .catch(() => null);
      const drain = await drainNotificationQueue(client, {
        limit,
        emailDigestEnabled: emailDigestSetting?.value !== false,
        unsubscribeUrlBuilder: buildUnsubscribeUrl,
        actor: "EmailRetryWorker",
      });
      return {
        attempted: drain.attempted,
        sent: drain.sent,
        failed: drain.failed,
        dead_lettered: drain.deadLettered,
        paused: drain.paused,
        email_configured: drain.emailConfigured,
      };
    },
    media_usage_reconcile: async () => {
      const report = await mediaStorage.reconcileUsages();
      return {
        reconciledAt: report.reconciledAt,
        scannedEntities: report.scannedEntities,
        recordedUsages: report.recordedUsages,
        reconciledAssets: report.reconciledAssets,
        orphanAssets: report.orphanAssets,
        brokenReferences: report.brokenReferences,
      };
    },
    expired_invites_cleanup: async () => {
      const nowIso = new Date().toISOString();
      const res = await client
        .execute({
          sql: `UPDATE staff_invitations
                SET status = 'expired', updated_at = ?
                WHERE status = 'pending' AND expires_at <= ?
                RETURNING id`,
          args: [nowIso, nowIso],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      return {
        expired_count: res.rows.length,
        checked_at: nowIso,
      };
    },
    session_rate_limit_prune: async () => {
      const nowMs = Date.now();
      const sessionsRes = await client
        .execute({
          sql: `DELETE FROM auth_sessions WHERE expires_at < datetime('now', '-14 days') RETURNING id`,
          args: [],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      const rateRes = await client
        .execute({
          sql: `DELETE FROM rate_limits WHERE reset_at < ? RETURNING bucket_key`,
          args: [nowMs],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      return {
        deleted_sessions: sessionsRes.rows.length,
        deleted_rate_limits: rateRes.rows.length,
        pruned_at: new Date(nowMs).toISOString(),
      };
    },
    portal_health_digest: async () => {
      const [alertsRes, agenciesRes, portalsRes] = await Promise.all([
        client.execute(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status = 'APPROVED' THEN 1 ELSE 0 END) AS approved,
                  SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) AS pending
           FROM alerts`,
        ),
        client.execute(`SELECT COUNT(*) AS total FROM agencies`),
        client.execute(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN status = 'online' THEN 1 ELSE 0 END) AS healthy,
                  SUM(CASE WHEN status = 'offline' OR consecutive_failures > 0 THEN 1 ELSE 0 END) AS degraded
           FROM portals`,
        ),
      ]);
      const aRow = alertsRes.rows[0] ?? {};
      const agRow = agenciesRes.rows[0] ?? {};
      const pRow = portalsRes.rows[0] ?? {};
      return {
        alerts_total: Number(aRow.total ?? 0),
        alerts_approved: Number(aRow.approved ?? 0),
        alerts_pending: Number(aRow.pending ?? 0),
        agencies_total: Number(agRow.total ?? 0),
        portals_total: Number(pRow.total ?? 0),
        portals_healthy: Number(pRow.healthy ?? 0),
        portals_degraded: Number(pRow.degraded ?? 0),
        generated_at: new Date().toISOString(),
      };
    },
    portal_health_checks: trackContentJob("portal_health_checks", async (payload) => {
      const limit = Number(payload.limit || 15);
      return runPortalHealthBatch(client, { limit, checkedBy: "ScheduledPortalMonitor" });
    }),
    link_check_official_urls: async (payload) => {
      const limit = Number(payload.limit || 20);
      return runAlertLinkCheckBatch(client, { limit, checkedBy: "ScheduledLinkChecker" });
    },
    job_scheduled_publish: trackContentJob("job_scheduled_publish", async () => {
      const [requireCover, verifiedThreshold, requireIndependentReviewer] = await Promise.all([
        isCoverRequiredForPublish(),
        getVerifiedTrustThreshold(),
        getRequireIndependentReviewer(),
      ]);
      return runScheduledJobPublishes(client, {
        requireCoverForPublish: requireCover,
        verifiedThreshold,
        requireIndependentReviewer,
      });
    }),
    blog_scheduled_publish: trackContentJob("blog_scheduled_publish", async () => {
      const [requireCover, requireIndependentReviewer] = await Promise.all([
        isCoverRequiredForPublish(),
        getRequireIndependentReviewer(),
      ]);
      return runScheduledBlogPublishes(client, {
        requireCoverForPublish: requireCover,
        requireIndependentReviewer,
      });
    }),
    job_auto_expire: trackContentJob("job_auto_expire", async () => {
      const enabled = await getAutoExpireEnabled();
      return runAutoExpireAlerts(client, { enabled });
    }),
    job_deadline_reminders: async () => {
      const [windows, emailDigestEnabled] = await Promise.all([
        getReminderWindowsDays(),
        getEmailDigestEnabled(),
      ]);
      return runDeadlineReminders(client, {
        windows,
        emailDigestEnabled,
      });
    },
    backup_snapshot_record: async () => {
      await reconcileAdditiveSchemaColumns(client).catch(() => {});
      const snap = await recordBackupSnapshot(client, {
        triggerMode: "scheduled",
        actor: "ScheduledSnapshotWorker",
      });
      await recordAdminAudit(
        "BACKUP_SNAPSHOT_SCHEDULED",
        `key=${snap.snapshot_key} rows=${snap.total_rows} sha256=${snap.sha256.slice(0, 16)}`,
        "ScheduledSnapshotWorker",
        "127.0.0.1",
        { entityType: "backup_snapshot", entityId: String(snap.id), after: snap },
      );
      return snap as unknown as Record<string, unknown>;
    },
    full_backup_upload: async () => {
      if (!fullBackupConfigStatus().ready) {
        return { ok: false, skipped: "skipped_not_configured" };
      }
      const result = await runFullBackupUpload(client);
      await recordAdminAudit(
        "FULL_BACKUP_UPLOADED_SCHEDULED",
        `key=${result.object_key} rows=${result.total_rows} sha256=${result.plaintext_sha256.slice(0, 16)}`,
        "ScheduledFullBackupWorker",
        "127.0.0.1",
        { entityType: "full_backup", entityId: result.object_key, after: result },
      );
      return result as unknown as Record<string, unknown>;
    },
    };
  };

  if (pathname === "/api/v1/internal/cron/tick" && (method === "GET" || method === "POST")) {
    const cronAuth = verifyCronAuthorization(
      request.headers.get("authorization"),
      process.env.CRON_SECRET,
    );
    if (!cronAuth.ok) {
      await recordAdminAudit(
        "CRON_TICK_DENIED",
        `${cronAuth.code}: ${cronAuth.error}`,
        "cron-caller",
        clientIp(request),
      );
      return jsonResponse({ detail: cronAuth.error, code: cronAuth.code }, cronAuth.status);
    }
    const purgeCollector: CachePurgeCollector = { plan: null };
    try {
      const body = method === "POST" ? await request.json().catch(() => ({})) : {};
      const maxJobsRaw = Number((body as Record<string, unknown>)?.max_jobs ?? url.searchParams.get("max_jobs") ?? 20);
      const maxJobs = Math.max(1, Math.min(25, Number.isFinite(maxJobsRaw) ? Math.trunc(maxJobsRaw) : 20));
      // Source label only (read after auth): lets admin distinguish the
      // external 15-minute cron from the daily Vercel backstop tick.
      const rawSource = String(request.headers.get("x-cron-source") || "").toLowerCase().trim();
      const tickSource = rawSource === "external" || rawSource === "vercel" ? rawSource : "unknown";
      const summary = await runWorkerBatch(client, {
        maxJobs,
        includeDueSchedules: true,
        actor: "CronScheduler",
        handlers: buildBackgroundJobHandlers(purgeCollector),
        // 15-minute lease: long handlers (portal sweep, link check, full
        // backup) must not be reclaimed by the next tick mid-run. A
        // crashed job becomes reclaimable at the following tick.
        leaseSeconds: 900,
      });
      await recordAdminAudit(
        "CRON_TICK_EXECUTED",
        `source=${tickSource} Worker ${summary.workerId}: due_enqueued=${summary.dueSchedulesEnqueued}, processed=${summary.processed}, succeeded=${summary.succeeded}, requeued=${summary.requeued}, dead_lettered=${summary.deadLettered}`,
        "CronScheduler",
        clientIp(request),
        {
          entityType: "background_worker",
          entityId: summary.workerId,
          after: { ...summary, source: tickSource },
        },
      );
      return withCachePurgeSignal(jsonResponse(summary), purgeCollector);
    } catch (err) {
      // Authorized tick failed outside per-job handling. Purge only if a
      // content handler already recorded an actual/partial change.
      return withCachePurgeSignal(serverError(err), purgeCollector);
    } finally {
      invalidateBroadPublicAndAdminCaches();
    }
  }

  if (pathname === "/api/v1/admin/ops/jobs" && method === "GET") {
    try {
      await ensureScheduledTasksSeeded(client);
      const status = url.searchParams.get("status") || "all";
      const jobType = url.searchParams.get("job_type") || "all";
      const limit = Number(url.searchParams.get("limit") || 30);
      const offset = Number(url.searchParams.get("offset") || 0);
      const [listing, stats] = await Promise.all([
        listBackgroundJobs(client, { status, jobType, limit, offset }),
        getBackgroundJobStats(client),
      ]);
      // Scheduler honesty (24 Dec 2026 bug report): task intervals only
      // run when the tick endpoint is called. Vercel cron calls it once
      // daily (06:00 UTC); an external cron every 15 minutes is the
      // owner setup step. Report last real tick so admin never implies
      // 5/15-minute execution that is not happening.
      let lastCronTickAt: string | null = null;
      let lastExternalTickAt: string | null = null;
      let cronTicksLast24h = 0;
      try {
        const tickRes = await client.execute(
          "SELECT MAX(created_at) AS last_tick, MAX(CASE WHEN details LIKE 'source=external%' THEN created_at END) AS last_external_tick, SUM(CASE WHEN created_at >= datetime('now', '-24 hours') THEN 1 ELSE 0 END) AS ticks_24h FROM audit_logs WHERE action = 'CRON_TICK_EXECUTED'",
        );
        const row = tickRes.rows[0] as Record<string, unknown> | undefined;
        lastCronTickAt = row?.last_tick ? String(row.last_tick) : null;
        lastExternalTickAt = row?.last_external_tick ? String(row.last_external_tick) : null;
        cronTicksLast24h = Number(row?.ticks_24h ?? 0) || 0;
      } catch {
        lastCronTickAt = null;
      }
      return jsonResponse({
        ...listing,
        stats,
        supported_job_types: SUPPORTED_JOB_TYPES,
        scheduler: {
          tick_path: "/api/v1/internal/cron/tick",
          cron_secret_configured: String(process.env.CRON_SECRET || "").trim().length >= 16,
          vercel_cron: "daily 06:00 UTC (07:00 WAT)",
          external_cron_expected: "every 15 minutes",
          last_cron_tick_at: lastCronTickAt,
          last_external_tick_at: lastExternalTickAt,
          cron_ticks_last_24h: cronTicksLast24h,
        },
      });
    } catch (err) {
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/ops/jobs" && method === "POST") {
    const actor = currentStaffAuth?.username || "Admin";
    try {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return jsonResponse({ detail: "JSON object body required." }, 400);
      }
      const res = await enqueueBackgroundJob(client, {
        jobType: String(body.job_type ?? ""),
        idempotencyKey: typeof body.idempotency_key === "string" ? body.idempotency_key : null,
        payload:
          body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
            ? (body.payload as Record<string, unknown>)
            : {},
        priority: body.priority !== undefined ? Number(body.priority) : undefined,
        maxAttempts: body.max_attempts !== undefined ? Number(body.max_attempts) : undefined,
        runAfter: typeof body.run_after === "string" ? body.run_after : undefined,
        triggeredBy: actor,
      });
      if (!res.deduplicated) {
        await recordAdminAudit(
          "JOB_ENQUEUED",
          `Enqueued ${res.job.jobType} #${res.job.id} (key=${res.job.idempotencyKey || "none"})`,
          actor,
          clientIp(request),
          {
            entityType: "background_job",
            entityId: String(res.job.id),
            after: { ...res.job },
          },
        );
      }
      return jsonResponse(res, res.deduplicated ? 200 : 201);
    } catch (err) {
      if (err instanceof BackgroundJobError) {
        return jsonResponse({ detail: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/ops\/jobs\/\d+\/retry$/.test(pathname) && method === "POST") {
    const id = Number(pathname.split("/").slice(-2, -1)[0]);
    const actor = currentStaffAuth?.username || "Admin";
    try {
      const { before, after } = await retryBackgroundJob(client, id, actor);
      await recordAdminAudit(
        "JOB_RETRIED",
        `Reset job #${id} (${after.jobType}) from ${before.status} to queued`,
        actor,
        clientIp(request),
        {
          entityType: "background_job",
          entityId: String(id),
          before: { ...before },
          after: { ...after },
        },
      );
      return jsonResponse({ job: after });
    } catch (err) {
      if (err instanceof BackgroundJobError) {
        return jsonResponse({ detail: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/ops\/jobs\/\d+\/cancel$/.test(pathname) && method === "POST") {
    const id = Number(pathname.split("/").slice(-2, -1)[0]);
    const actor = currentStaffAuth?.username || "Admin";
    try {
      const { before, after } = await cancelBackgroundJob(client, id, actor);
      await recordAdminAudit(
        "JOB_CANCELLED",
        `Cancelled queued job #${id} (${after.jobType})`,
        actor,
        clientIp(request),
        {
          entityType: "background_job",
          entityId: String(id),
          before: { ...before },
          after: { ...after },
        },
      );
      return jsonResponse({ job: after });
    } catch (err) {
      if (err instanceof BackgroundJobError) {
        return jsonResponse({ detail: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  if (pathname === "/api/v1/admin/ops/worker/run" && method === "POST") {
    const actor = currentStaffAuth?.username || "Admin";
    const purgeCollector: CachePurgeCollector = { plan: null };
    try {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const maxJobsRaw = Number(body?.max_jobs ?? 5);
      const maxJobs = Math.max(1, Math.min(25, Number.isFinite(maxJobsRaw) ? Math.trunc(maxJobsRaw) : 5));
      const includeDueSchedules = body?.include_due_schedules !== false;
      const summary = await runWorkerBatch(client, {
        maxJobs,
        includeDueSchedules,
        actor,
        handlers: buildBackgroundJobHandlers(purgeCollector),
        leaseSeconds: 900,
      });
      await recordAdminAudit(
        "JOB_WORKER_RUN",
        `Manual worker ${summary.workerId} processed ${summary.processed} jobs (succeeded=${summary.succeeded}, requeued=${summary.requeued}, dead_lettered=${summary.deadLettered})`,
        actor,
        clientIp(request),
        {
          entityType: "background_worker",
          entityId: summary.workerId,
          after: { ...summary },
        },
      );
      return withCachePurgeSignal(jsonResponse(summary), purgeCollector);
    } catch (err) {
      return withCachePurgeSignal(serverError(err), purgeCollector);
    }
  }

  if (pathname === "/api/v1/admin/ops/schedules" && method === "GET") {
    try {
      const schedules = await listScheduledTasks(client);
      return jsonResponse({ schedules });
    } catch (err) {
      return serverError(err);
    }
  }

  if (/^\/api\/v1\/admin\/ops\/schedules\/[^/]+$/.test(pathname) && method === "PATCH") {
    let taskKey = "";
    try {
      taskKey = decodeURIComponent(pathname.slice("/api/v1/admin/ops/schedules/".length));
    } catch {
      return jsonResponse({ detail: "Invalid task key." }, 400);
    }
    const actor = currentStaffAuth?.username || "Admin";
    try {
      const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
      if (!body || typeof body !== "object") {
        return jsonResponse({ detail: "JSON object body required." }, 400);
      }
      const { before, after } = await updateScheduledTask(client, taskKey, {
        enabled: body.enabled !== undefined ? Boolean(body.enabled) : undefined,
        intervalMinutes:
          body.interval_minutes !== undefined ? Number(body.interval_minutes) : undefined,
        actor,
      });
      await recordAdminAudit(
        "JOB_SCHEDULE_UPDATED",
        `Updated scheduled task '${taskKey}' (enabled=${after.enabled}, interval=${after.intervalMinutes}m)`,
        actor,
        clientIp(request),
        {
          entityType: "scheduled_task",
          entityId: taskKey,
          before: { ...before },
          after: { ...after },
        },
      );
      return jsonResponse({ schedule: after });
    } catch (err) {
      if (err instanceof BackgroundJobError) {
        return jsonResponse({ detail: err.message, code: err.code }, err.status);
      }
      return serverError(err);
    }
  }

  // ─── 9. Telegram Webhook ───────────────────────────────────────────────────
  if (pathname === "/api/telegram/webhook" && method === "POST") {
    if (!bot) return jsonResponse({ error: "Telegram bot not configured" }, 503);

    const secretToken = request.headers.get("X-Telegram-Bot-Api-Secret-Token");
    const expectedSecret = process.env.TELEGRAM_SECRET_TOKEN;

    // Fail closed: without a configured secret anyone could POST
    // forged Telegram updates. Set TELEGRAM_SECRET_TOKEN (and the
    // same value as secret_token in setWebhook) to enable the bot.
    if (!expectedSecret) {
      return jsonResponse({ error: "Telegram webhook secret not configured" }, 503);
    }
    const secretOk =
      typeof secretToken === "string" &&
      secretToken.length === expectedSecret.length &&
      crypto.timingSafeEqual(Buffer.from(secretToken), Buffer.from(expectedSecret));
    if (!secretOk) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    try {
      const update = await request.json();
      await bot.handleUpdate(update);
      return jsonResponse({ ok: true });
    } catch (err: any) {
      console.error("Telegram webhook error:", err);
      return serverError(err);
    }
  }



  // Not an API route
  return null;
}

// CORS: only the site's own origins may read API responses cross-origin.
// The Origin header is reflected back only when it is exactly one of
// these; any other origin gets no Access-Control-Allow-Origin header at
// all, so browsers block the read. Same-origin requests need no header.
const ALLOWED_CORS_ORIGINS = new Set([
  "https://www.recruitmentalert.com.ng",
  "https://recruitmentalert.com.ng",
]);

function invalidateBroadPublicAndAdminCaches(): void {
  settingsFlagsStore.invalidatePublicSiteConfigCache();
  redirectManager.invalidateCache();
  invalidateTaxonomyCache(client);
  invalidateReadCache(
    "admin:",
    "jobs:",
    "agencies:",
    "blog:",
    "institutions:",
    "site-config:",
    "cms:",
    "taxonomies:",
  );
}

function invalidateReadCachesForMutation(pathname: string): void {
  // Dashboard summary components are aggregate staff-only data cached 30s;
  // any successful admin write can change counts/audit/recent alerts.
  if (pathname.startsWith("/api/v1/admin/")) {
    invalidateReadCache("admin:");
  }
  if (
    pathname === "/api/v1/analytics/collect" ||
    pathname.startsWith("/api/v1/auth/") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/v1/me/") ||
    pathname.startsWith("/api/me/") ||
    pathname.startsWith("/api/v1/keyword-subscriptions")
  ) {
    return;
  }

  if (pathname.startsWith("/api/v1/admin/blog")) {
    invalidateReadCache("blog:");
    return;
  }
  if (
    pathname.startsWith("/api/v1/admin/agencies") ||
    pathname.startsWith("/api/v1/admin/status-hubs") ||
    pathname.startsWith("/api/v1/admin/portals")
  ) {
    invalidateReadCache("agencies:", "jobs:");
    return;
  }
  if (pathname.startsWith("/api/v1/admin/alerts") || pathname.startsWith("/api/v1/admin/jobs")) {
    invalidateReadCache("jobs:", "agencies:");
    return;
  }
  if (pathname.startsWith("/api/v1/admin/institutions")) {
    invalidateReadCache("institutions:");
    return;
  }
  if (pathname.startsWith("/api/v1/admin/cms")) {
    invalidateReadCache("cms:", "site-config:");
    return;
  }
  if (
    pathname.startsWith("/api/v1/admin/settings") ||
    pathname.startsWith("/api/v1/admin/feature-flags") ||
    pathname.startsWith("/api/v1/admin/seo")
  ) {
    settingsFlagsStore.invalidatePublicSiteConfigCache();
    invalidateReadCache("site-config:");
    return;
  }
  if (pathname.startsWith("/api/v1/admin/media")) {
    invalidateReadCache("jobs:", "agencies:", "blog:", "institutions:");
    return;
  }
  if (pathname.startsWith("/api/v1/admin/redirects")) {
    redirectManager.invalidateCache();
    return;
  }
  if (
    pathname.startsWith("/api/v1/admin/taxonomies") ||
    pathname.startsWith("/api/v1/admin/domains")
  ) {
    invalidateTaxonomyCache(client);
    invalidateReadCache("taxonomies:", "jobs:", "agencies:");
    return;
  }
  if (
    pathname.startsWith("/api/v1/automation/") ||
    pathname === "/api/v1/internal/cron/tick" ||
    pathname.startsWith("/api/v1/admin/content-versions") ||
    pathname.startsWith("/api/v1/admin/ops") ||
    pathname.startsWith("/api/v1/admin/parity") ||
    pathname.startsWith("/api/v1/admin/backups") ||
    pathname.startsWith("/api/v1/admin/system")
  ) {
    invalidateBroadPublicAndAdminCaches();
  }
}

async function readSmallJsonClone(
  source: Request | Response,
): Promise<unknown> {
  const declared = source.headers.get("content-length");
  const contentLength = declared === null ? null : Number(declared);
  if (contentLength !== null && (!Number.isFinite(contentLength) || contentLength > 262_144)) {
    return null;
  }
  // Requests: require a declared small length before touching a cloned
  // stream. Reading one tee branch while the handler has not consumed
  // the other can deadlock on large bodies (oversized-logo smoke check).
  // Responses are already fully produced by the handler, so a bounded
  // clone read is safe even without a declared length; the reader below
  // cancels past 256KB. jsonResponse now also declares Content-Length.
  if (source instanceof Request && (contentLength === null || contentLength <= 0)) {
    return null;
  }
  const contentType = (source.headers.get("content-type") || "").toLowerCase();
  if (contentType && !contentType.includes("json")) return null;
  const body = source.clone().body;
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 262_144) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(bytes);
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function handleApiRequest(request: Request): Promise<Response | null> {
  const requestUrl = new URL(request.url);
  const requestPathname = requestUrl.pathname.replace(/\/$/, "") || "/";
  const requestMethod = request.method.toUpperCase();
  const isCronTick = requestPathname === "/api/v1/internal/cron/tick";
  const isWorkerRun = requestPathname === "/api/v1/admin/ops/worker/run";
  const isContentMutation =
    requestMethod !== "GET" &&
    requestMethod !== "HEAD" &&
    (/^\/api\/v1\/admin\/(blog|agencies|status-hubs|portals|alerts|jobs|institutions|cms|cms-pages|settings|feature-flags|seo|media|redirects|taxonomies|domains|content-versions|domain-verifications)(\/|$)/.test(
      requestPathname,
    ) ||
      requestPathname === "/api/v1/admin/covers/save" ||
      requestPathname.startsWith("/api/v1/automation/"));
  // Clone before the handler consumes the body. Only small JSON payloads
  // are inspected, solely to identify the saved entity and unpublish /
  // archive / closed states for the CDN purge plan.
  const mutationRequestBody = isContentMutation
    ? await readSmallJsonClone(request)
    : null;

  const response = await handleApiRequestInternal(request);
  if (!response) return response;
  const url = requestUrl;
  const pathname = requestPathname;
  const method = requestMethod;
  const successfulMutation =
    response.status >= 200 &&
    response.status < 300 &&
    ((method !== "GET" && method !== "HEAD") || isCronTick);
  // Explicit internal signal from the authorized cron/worker handler:
  // present only when a content job actually changed (or partially
  // changed) public content. Never infer purge from a 500 alone, and
  // never accept the signal on any other route. Stripped below.
  const signalPlan =
    isCronTick || isWorkerRun
      ? parseCachePurgePlanSignal(response.headers.get(INTERNAL_CACHE_PURGE_HEADER))
      : null;
  if (successfulMutation || signalPlan) {
    invalidateReadCachesForMutation(pathname);
    if (signalPlan) {
      await purgeMutationCache(signalPlan);
    } else if (successfulMutation && isContentMutation) {
      const mutationResponseBody = await readSmallJsonClone(response);
      await purgeMutationCache(
        mutationCachePurgePlan({
          pathname,
          method,
          requestBody: mutationRequestBody,
          responseBody: mutationResponseBody,
        }),
      );
    }
  }
  const origin = request.headers.get("origin") || "";
  const headers = new Headers(response.headers);
  headers.delete(INTERNAL_CACHE_PURGE_HEADER);
  headers.delete("access-control-allow-origin");
  headers.append("vary", "Origin");
  if (ALLOWED_CORS_ORIGINS.has(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
  }
  if (!headers.has("cache-control")) {
    const isPrivatePath =
      pathname.startsWith("/api/auth/") ||
      pathname.startsWith("/api/v1/auth/") ||
      pathname.startsWith("/api/v1/admin/") ||
      pathname.startsWith("/api/v1/internal/") ||
      pathname.startsWith("/api/v1/me/") ||
      pathname.startsWith("/api/me/") ||
      pathname.startsWith("/api/v1/notifications") ||
      pathname.startsWith("/api/notifications") ||
      pathname === "/api/v1/audit-log";
    if (isPrivatePath || method !== "GET") {
      headers.set("cache-control", "no-store, private");
    } else if (
      response.status === 200 &&
      (pathname.startsWith("/api/v1/jobs") ||
        pathname.startsWith("/api/v1/agencies") ||
        pathname.startsWith("/api/v1/blog") ||
        pathname.startsWith("/api/v1/institutions") ||
        pathname.startsWith("/api/v1/cms"))
    ) {
      // Public read APIs feed hydration/client navigation. Edge TTL
      // fifteen fresh minutes + SWR (CPU batch 24 Dec 2026); mutations
      // already invalidate the in-memory read caches, and preview/staff
      // responses set private headers before reaching this fallback.
      headers.set("cache-control", "public, max-age=30, s-maxage=900, stale-while-revalidate=3600");
      headers.set("cdn-cache-control", "public, s-maxage=900, stale-while-revalidate=3600");
      headers.set("vercel-cdn-cache-control", "public, s-maxage=900, stale-while-revalidate=3600");
    }
  }
  // Tag only after fallback cache headers are settled and only when the
  // final response is explicitly public/cacheable. This strips any tag a
  // handler might have set on staff, draft, degraded, private, or error
  // responses while preserving Cache-Control/CDN/Vary/CORS exactly.
  if (
    isPublicCacheableResponse({
      method,
      pathname,
      searchParams: url.searchParams,
      status: response.status,
      headers,
    })
  ) {
    applyVercelCacheTags(headers, publicApiCacheTags(pathname, url.searchParams));
  } else if (
    !(
      method === "GET" &&
      response.status === 302 &&
      pathname.startsWith("/api/v1/media/") &&
      (headers.get("cache-control") || "").includes("public") &&
      !(headers.get("cache-control") || "").includes("no-store")
    )
  ) {
    // Preserve only the tagged public media redirect (R2 delivery);
    // every other non-cacheable response loses any handler-set tag.
    headers.delete("vercel-cache-tag");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
