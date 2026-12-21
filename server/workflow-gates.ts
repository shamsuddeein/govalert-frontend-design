import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import { validateJwtSecret } from "./auth-security";
import type { AdminRole } from "./rbac";

export const VALID_WORKFLOW_STATUSES = [
  "draft",
  "in_review",
  "approved",
  "scheduled",
  "published",
  "archived",
  "expired",
] as const;

export type WorkflowStatus = (typeof VALID_WORKFLOW_STATUSES)[number];

export interface TrustBreakdownItem {
  key: string;
  label: string;
  points: number;
  maxPoints: number;
  passed: boolean;
  detail: string;
}

export interface TrustScoreBreakdown {
  storedScore: number;
  computedScore: number;
  effectiveScore: number;
  verifiedThreshold: number;
  verifiedEligible: boolean;
  items: TrustBreakdownItem[];
}

export interface ChecklistItem {
  key: string;
  label: string;
  passed: boolean;
  severity: "blocker" | "warning" | "info";
  detail: string;
}

export interface DuplicateAlertCandidate {
  id: number;
  title: string;
  status: string;
  closingDate: string | null;
  deadline: string | null;
}

export interface AlertPublishChecklist {
  canPublish: boolean;
  blockers: string[];
  warnings: string[];
  items: ChecklistItem[];
  emDashFields: string[];
  duplicates: DuplicateAlertCandidate[];
  trustBreakdown: TrustScoreBreakdown;
  coverMissingWithExceptionAllowed: boolean;
}

export interface ReviewerGateResult {
  allowed: boolean;
  code?: "INDEPENDENT_REVIEWER_REQUIRED";
  reason?: string;
  soloOwnerPublish?: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(val: unknown): boolean {
  const s = String(val || "").trim();
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function lagosTodayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
}

function isSafeHttpUrl(raw: unknown): boolean {
  const s = String(raw || "").trim();
  if (!s) return false;
  try {
    const parsed = new URL(s);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeDuplicateTitleKey(title: string): string {
  return String(title || "")
    .toLowerCase()
    .replace(/\b20\d{2}\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function detectEmDashFields(fields: Record<string, unknown>): string[] {
  const offending: string[] = [];
  for (const [key, val] of Object.entries(fields)) {
    if (typeof val === "string" && val.includes("\u2014")) {
      offending.push(key);
    }
  }
  return offending;
}

export function hasLeadingSourceSection(intro: unknown, description: unknown): boolean {
  const sourceHeaderRe = /^(?:#+\s*)?(?:official\s+)?source\s*[:-]/i;
  const introLines = String(intro || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (introLines.some((line) => sourceHeaderRe.test(line))) {
    return true;
  }
  const descLines = String(description || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  // Check top opening lines of description (but not the final line of a brief description)
  const checkCount = descLines.length <= 2 ? Math.max(0, descLines.length - 1) : 2;
  return descLines.slice(0, checkCount).some((line) => sourceHeaderRe.test(line));
}

export function computeTrustScoreBreakdown(params: {
  sourceUrl?: unknown;
  domainMatched: boolean;
  originalPublishedDate?: unknown;
  closingDate?: unknown;
  coverImageUrl?: unknown;
  description?: unknown;
  storedTrustScore: number;
  verifiedThreshold?: number;
}): TrustScoreBreakdown {
  const verifiedThreshold = Math.max(80, Math.min(100, Number(params.verifiedThreshold) || 90));
  const hasSource = isSafeHttpUrl(params.sourceUrl);
  const hasPubDate = isValidIsoDate(params.originalPublishedDate);
  const hasClosing = isValidIsoDate(params.closingDate);
  const hasCoverAndBody =
    Boolean(String(params.coverImageUrl || "").trim()) &&
    String(params.description || "").trim().length >= 40;

  const items: TrustBreakdownItem[] = [
    {
      key: "official_source_url",
      label: "Official source URL recorded",
      points: hasSource ? 25 : 0,
      maxPoints: 25,
      passed: hasSource,
      detail: hasSource ? "Valid http(s) official source URL provided." : "Missing valid official source URL.",
    },
    {
      key: "approved_official_domain",
      label: "Approved agency official domain match",
      points: params.domainMatched ? 30 : 0,
      maxPoints: 30,
      passed: params.domainMatched,
      detail: params.domainMatched
        ? "Source host matches agency's independently approved domain registry."
        : "Source host is not yet an approved domain for this agency.",
    },
    {
      key: "original_published_date",
      label: "Original publication date recorded",
      points: hasPubDate ? 15 : 0,
      maxPoints: 15,
      passed: hasPubDate,
      detail: hasPubDate
        ? `Recorded original advert date (${String(params.originalPublishedDate).trim()}).`
        : "Missing original publication date (YYYY-MM-DD).",
    },
    {
      key: "actual_closing_date",
      label: "Actual closing date recorded",
      points: hasClosing ? 15 : 0,
      maxPoints: 15,
      passed: hasClosing,
      detail: hasClosing
        ? `Recorded actual closing date (${String(params.closingDate).trim()}).`
        : "Missing ISO closing date (YYYY-MM-DD).",
    },
    {
      key: "cover_and_content",
      label: "Cover asset & structured notice details",
      points: hasCoverAndBody ? 15 : 0,
      maxPoints: 15,
      passed: hasCoverAndBody,
      detail: hasCoverAndBody
        ? "Cover media and structured description present."
        : "Add a cover asset and structured job description (>= 40 chars).",
    },
  ];

  const computedScore = items.reduce((acc, it) => acc + it.points, 0);
  const storedScore = Math.max(0, Math.min(100, Math.round(Number(params.storedTrustScore) || 0)));
  const effectiveScore = Math.max(0, Math.min(100, storedScore));
  return {
    storedScore,
    computedScore,
    effectiveScore,
    verifiedThreshold,
    verifiedEligible: effectiveScore >= verifiedThreshold,
    items,
  };
}

export async function findDuplicateAlerts(
  dbClient: Pick<Client, "execute">,
  params: {
    excludeId?: number;
    agencyId?: number | null;
    title: string;
    closingDate?: string | null;
    deadline?: string | null;
  },
): Promise<DuplicateAlertCandidate[]> {
  if (!params.agencyId) return [];
  const normTitle = normalizeDuplicateTitleKey(params.title);
  if (!normTitle) return [];
  try {
    const res = await dbClient.execute({
      sql: `SELECT id, title, status, closing_date, deadline
            FROM alerts
            WHERE agency_id = ?
              AND status != 'REJECTED'
              AND (? IS NULL OR id != ?)`,
      args: [params.agencyId, params.excludeId ?? null, params.excludeId ?? null],
    });
    const out: DuplicateAlertCandidate[] = [];
    const targetClose = String(params.closingDate || "").trim();
    const targetDeadline = String(params.deadline || "").trim().toLowerCase();
    for (const r of (res.rows as Array<Record<string, unknown>>) || []) {
      const rowTitle = String(r.title || "");
      if (normalizeDuplicateTitleKey(rowTitle) !== normTitle) continue;
      const rowClose = String(r.closing_date || "").trim();
      const rowDeadline = String(r.deadline || "").trim().toLowerCase();
      const sameClosing =
        (targetClose && rowClose && targetClose === rowClose) ||
        (!targetClose && !rowClose && targetDeadline && rowDeadline && targetDeadline === rowDeadline);
      if (sameClosing || (!targetClose && !rowClose)) {
        out.push({
          id: Number(r.id),
          title: rowTitle,
          status: String(r.status || ""),
          closingDate: rowClose || null,
          deadline: r.deadline ? String(r.deadline) : null,
        });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export async function evaluateAlertPublishChecklist(
  dbClient: Pick<Client, "execute">,
  params: {
    alert: {
      id?: number;
      agencyId?: number | null;
      title?: unknown;
      positions?: unknown;
      positionsSummary?: unknown;
      requirements?: unknown;
      intro?: unknown;
      description?: unknown;
      deadline?: unknown;
      closingDate?: unknown;
      originalPublishedDate?: unknown;
      sourceUrl?: unknown;
      applyUrl?: unknown;
      coverImageUrl?: unknown;
      eventType?: unknown;
      trustScore?: number;
      exceptionReason?: unknown;
    };
    domainMatched: boolean;
    domainError?: string;
    requireCoverForPublish: boolean;
    verifiedThreshold: number;
    actorRole?: AdminRole;
    coverExceptionRequested?: boolean;
    exceptionReason?: string;
  },
): Promise<AlertPublishChecklist> {
  const a = params.alert;
  const titleStr = String(a.title || "").trim();
  const hasSource = isSafeHttpUrl(a.sourceUrl);
  const hasApplyLink = isSafeHttpUrl(a.applyUrl || a.sourceUrl);
  const hasPubDate = isValidIsoDate(a.originalPublishedDate);
  const closingStr = String(a.closingDate || "").trim();
  const hasClosing = isValidIsoDate(closingStr);
  const eventType = String(a.eventType || "RECRUITMENT_OPEN");
  const isExpired =
    hasClosing &&
    closingStr < lagosTodayIso() &&
    (eventType === "RECRUITMENT_OPEN" || eventType === "DEADLINE_EXTENDED");

  const emDashFields = detectEmDashFields({
    title: a.title,
    intro: a.intro,
    description: a.description,
    positions: a.positions,
    positions_summary: a.positionsSummary,
    requirements: a.requirements,
    deadline: a.deadline,
  });
  const earlySource = hasLeadingSourceSection(a.intro, a.description);
  const hasCover = Boolean(String(a.coverImageUrl || "").trim());
  const reasonText = String(params.exceptionReason || a.exceptionReason || "").trim();
  const coverExceptionValid =
    params.coverExceptionRequested === true &&
    params.actorRole === "super_admin" &&
    reasonText.length >= 10;

  const duplicates = await findDuplicateAlerts(dbClient, {
    excludeId: a.id,
    agencyId: a.agencyId ?? null,
    title: titleStr,
    closingDate: closingStr || null,
    deadline: a.deadline ? String(a.deadline) : null,
  });

  const trustBreakdown = computeTrustScoreBreakdown({
    sourceUrl: a.sourceUrl,
    domainMatched: params.domainMatched,
    originalPublishedDate: a.originalPublishedDate,
    closingDate: a.closingDate,
    coverImageUrl: a.coverImageUrl,
    description: a.description,
    storedTrustScore: Number(a.trustScore || 0),
    verifiedThreshold: params.verifiedThreshold,
  });

  const items: ChecklistItem[] = [
    {
      key: "title",
      label: "Short clear title",
      passed: titleStr.length >= 5,
      severity: "blocker",
      detail: titleStr.length >= 5 ? "Title provided." : "Job title is missing or too short.",
    },
    {
      key: "official_source",
      label: "Official source & approved domain",
      passed: hasSource && params.domainMatched,
      severity: "blocker",
      detail:
        hasSource && params.domainMatched
          ? "Source URL matches an independently approved official domain."
          : params.domainError || "Source URL does not match an approved official agency domain.",
    },
    {
      key: "original_published_date",
      label: "Original advert publication date",
      passed: hasPubDate,
      severity: "blocker",
      detail: hasPubDate ? `Original publication date: ${String(a.originalPublishedDate).trim()}` : "Original publication date (YYYY-MM-DD) is required before publishing.",
    },
    {
      key: "closing_date",
      label: "Actual closing date (non-expired unless closed update)",
      passed: hasClosing && !isExpired,
      severity: "blocker",
      detail: !hasClosing
        ? "Actual closing date (YYYY-MM-DD) is required before publishing."
        : isExpired
          ? `Closing date ${closingStr} is already in the past; mark as RECRUITMENT_CLOSED or update deadline.`
          : `Closing date: ${closingStr}`,
    },
    {
      key: "apply_url",
      label: "Official apply link & placement",
      passed: hasApplyLink && !earlySource,
      severity: "blocker",
      detail: !hasApplyLink
        ? "Valid official application/source URL required at the end."
        : earlySource
          ? "Do not place a Source heading near the beginning of intro/description; official apply link belongs at the end."
          : "Official apply link confirmed at end of notice.",
    },
    {
      key: "no_em_dash",
      label: "Clean copy without em dashes",
      passed: emDashFields.length === 0,
      severity: "blocker",
      detail:
        emDashFields.length === 0
          ? "No em dashes found in visible job copy."
          : `Remove em dashes (\u2014) from: ${emDashFields.join(", ")}.`,
    },
    {
      key: "cover_asset",
      label: "Required cover image (or logged Super Admin exception)",
      passed: !params.requireCoverForPublish || hasCover || coverExceptionValid,
      severity: "blocker",
      detail: hasCover
        ? "Cover image attached."
        : !params.requireCoverForPublish
          ? "No cover attached (editorial cover policy is currently optional)."
          : coverExceptionValid
            ? `Super Admin exception logged: ${reasonText}`
            : "Cover image is required before publication (only Super Admin can log a cover exception with reason >= 10 chars).",
    },
    {
      key: "duplicate_check",
      label: "Duplicate notice check (agency, role, closing date)",
      passed: duplicates.length === 0,
      severity: "warning",
      detail:
        duplicates.length === 0
          ? "No matching active duplicate found for this agency/role/closing date."
          : `Potential duplicate(s): ${duplicates.map((d) => `#${d.id} (${d.status})`).join(", ")}.`,
    },
    {
      key: "trust_score",
      label: `Verified trust threshold (>= ${trustBreakdown.verifiedThreshold})`,
      passed: trustBreakdown.verifiedEligible,
      severity: "info",
      detail: trustBreakdown.verifiedEligible
        ? `Trust score ${trustBreakdown.effectiveScore}/${trustBreakdown.verifiedThreshold} qualifies for Verified badge.`
        : `Trust score ${trustBreakdown.effectiveScore}/${trustBreakdown.verifiedThreshold} (will publish without Verified badge).`,
    },
  ];

  const blockers = items.filter((i) => i.severity === "blocker" && !i.passed).map((i) => i.detail);
  const warnings = items.filter((i) => i.severity === "warning" && !i.passed).map((i) => i.detail);
  return {
    canPublish: blockers.length === 0,
    blockers,
    warnings,
    items,
    emDashFields,
    duplicates,
    trustBreakdown,
    coverMissingWithExceptionAllowed:
      params.requireCoverForPublish && !hasCover && params.actorRole === "super_admin",
  };
}

/**
 * Blog editorial publication checklist:
 * - Blocks em dashes (\u2014) in visible fields (`title`, `excerpt`, `meta_description`, `content`, `category`).
 * - Enforces `editorial.require_cover_for_publish` unless `super_admin` logs a cover exception >= 10 chars.
 */
export interface BlogPublishChecklist {
  canPublish: boolean;
  blockers: string[];
  emDashFields: string[];
  coverMissingWithExceptionAllowed: boolean;
}

export function evaluateBlogPublishChecklist(params: {
  title?: unknown;
  excerpt?: unknown;
  metaDescription?: unknown;
  content?: unknown;
  category?: unknown;
  coverImageUrl?: unknown;
  requireCoverForPublish: boolean;
  actorRole?: AdminRole;
  coverExceptionRequested?: boolean;
  exceptionReason?: string;
}): BlogPublishChecklist {
  const emDashFields = detectEmDashFields({
    title: params.title,
    excerpt: params.excerpt,
    meta_description: params.metaDescription,
    content: params.content,
    category: params.category,
  });
  const hasCover = Boolean(String(params.coverImageUrl || "").trim());
  const reasonText = String(params.exceptionReason || "").trim();
  const coverExceptionValid =
    params.coverExceptionRequested === true &&
    params.actorRole === "super_admin" &&
    reasonText.length >= 10;

  const blockers: string[] = [];
  if (emDashFields.length > 0) {
    blockers.push(`Remove em dashes (\u2014) from: ${emDashFields.join(", ")}.`);
  }
  if (params.requireCoverForPublish && !hasCover && !coverExceptionValid) {
    blockers.push(
      "Blog cover image is required before publication (only Super Admin can log a cover exception with reason >= 10 chars).",
    );
  }
  return {
    canPublish: blockers.length === 0,
    blockers,
    emDashFields,
    coverMissingWithExceptionAllowed:
      params.requireCoverForPublish && !hasCover && params.actorRole === "super_admin",
  };
}

/**
 * Redacts signed `preview_token` query parameters or JSON fields before server logging
 * so expiring draft preview links are never persisted to stdout/error/audit logs.
 */
export function redactPreviewToken(input: unknown): string {
  const raw =
    input instanceof Error
      ? input.stack || input.message
      : typeof input === "string"
        ? input
        : (() => {
            try {
              return JSON.stringify(input);
            } catch {
              return String(input);
            }
          })();
  return String(raw || "")
    .replace(/([?&]preview_token=)[^&\s"'`]+/gi, "$1[REDACTED]")
    .replace(/(%3Fpreview_token%3D|%26preview_token%3D)[^%\s"'`&]+/gi, "$1[REDACTED]")
    .replace(/("preview_token"\s*:\s*")[^"]+(")/gi, "$1[REDACTED]$2");
}

/**
 * D1 Independent Reviewer Gate:
 * - Always forbids self-approval when `requireIndependentReviewer` is enabled.
 * - Always forbids non-admin authors (`editor` / `content_manager`) from approving their own submissions.
 * - Permits solo `super_admin` / `administrator` publishing when `requireIndependentReviewer` is false,
 *   while flagging `soloOwnerPublish: true` for audit transparency.
 */
export function checkIndependentReviewerGate(params: {
  entityType: "alert" | "blog_post";
  createdById: number | null | undefined;
  actingUserId: number | null | undefined;
  actingRole: AdminRole;
  requireIndependentReviewer: boolean;
}): ReviewerGateResult {
  const { entityType, createdById, actingUserId, actingRole, requireIndependentReviewer } = params;
  if (!createdById || !actingUserId || createdById !== actingUserId) {
    return { allowed: true, soloOwnerPublish: false };
  }

  const isElevated = actingRole === "super_admin" || actingRole === "administrator";
  if (requireIndependentReviewer || !isElevated) {
    return {
      allowed: false,
      code: "INDEPENDENT_REVIEWER_REQUIRED",
      reason:
        requireIndependentReviewer
          ? `Strict independent review is enabled: the author of this ${entityType === "alert" ? "job notice" : "blog post"} cannot approve or publish their own submission.`
          : `Role "${actingRole}" cannot self-approve a submitted ${entityType === "alert" ? "job notice" : "blog post"}; an independent reviewer is required.`,
    };
  }

  return { allowed: true, soloOwnerPublish: true };
}

// ─── D4 Signed, Expiring, Revocable Preview Tokens ───────────────────────────

const DEV_PREVIEW_FALLBACK_SECRET = "dev-preview-signing-fallback-only-for-local-tests-0123456789";

function getPreviewSigningSecret(): string {
  const candidate =
    String(process.env.PREVIEW_SIGNING_SECRET || "").trim() ||
    String(process.env.JWT_SECRET || "").trim();
  const isProd =
    process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  if (candidate) {
    if (isProd) {
      const check = validateJwtSecret(candidate, { isProduction: true });
      if (!check.ok) {
        throw new Error(`Preview signing secret invalid in production: ${check.reason}`);
      }
    }
    return candidate;
  }
  if (isProd) {
    throw new Error("PREVIEW_SIGNING_SECRET or JWT_SECRET is required in production.");
  }
  return DEV_PREVIEW_FALLBACK_SECRET;
}

export function hashPreviewToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

function signPreviewPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
}

export interface IssuedPreviewToken {
  id: number;
  entityType: "alert" | "blog_post";
  entityId: number;
  token: string;
  expiresAt: string;
  ttlHours: number;
  createdBy: string;
}

export async function issuePreviewToken(
  dbClient: Pick<Client, "execute">,
  params: {
    entityType: "alert" | "blog_post";
    entityId: number;
    actorId: number | null;
    actorName: string;
    ttlHours?: number;
  },
): Promise<IssuedPreviewToken> {
  const ttlHours = Math.max(1, Math.min(72, Math.floor(Number(params.ttlHours) || 24)));
  const expMs = Date.now() + ttlHours * 3600 * 1000;
  const expiresAt = new Date(expMs).toISOString();
  const jti = crypto.randomBytes(16).toString("hex");
  const payloadObj = {
    v: 1,
    t: params.entityType,
    id: params.entityId,
    exp: Math.floor(expMs / 1000),
    jti,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), "utf8").toString("base64url");
  const sig = signPreviewPayload(payloadB64, getPreviewSigningSecret());
  const rawToken = `${payloadB64}.${sig}`;
  const tokenHash = hashPreviewToken(rawToken);

  const res = await dbClient.execute({
    sql: `INSERT INTO preview_tokens (
            token_hash, entity_type, entity_id, created_by_id, created_by, expires_at
          ) VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    args: [tokenHash, params.entityType, params.entityId, params.actorId ?? null, params.actorName, expiresAt],
  });
  const id = Number(res.rows[0]?.id || 0);
  return {
    id,
    entityType: params.entityType,
    entityId: params.entityId,
    token: rawToken,
    expiresAt,
    ttlHours,
    createdBy: params.actorName,
  };
}

export async function verifyPreviewToken(
  dbClient: Pick<Client, "execute">,
  rawToken: string,
  expectedEntityType: "alert" | "blog_post",
  expectedEntityId: number,
): Promise<{ valid: boolean; tokenId?: number; expiresAt?: string; reason?: string }> {
  const token = String(rawToken || "").trim();
  if (!token || !token.includes(".")) return { valid: false, reason: "malformed" };
  const parts = token.split(".");
  if (parts.length !== 2) return { valid: false, reason: "malformed" };
  const [payloadB64, sig] = parts;
  let secret: string;
  try {
    secret = getPreviewSigningSecret();
  } catch {
    return { valid: false, reason: "signing_unavailable" };
  }
  const expectedSig = signPreviewPayload(payloadB64, secret);
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: "invalid_signature" };
  }

  let parsed: { v?: number; t?: string; id?: number; exp?: number } = {};
  try {
    parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { valid: false, reason: "invalid_payload" };
  }
  if (
    parsed.t !== expectedEntityType ||
    Number(parsed.id) !== Number(expectedEntityId) ||
    typeof parsed.exp !== "number"
  ) {
    return { valid: false, reason: "scope_mismatch" };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (parsed.exp <= nowSec) {
    return { valid: false, reason: "expired" };
  }

  const tokenHash = hashPreviewToken(token);
  const rowRes = await dbClient.execute({
    sql: `SELECT id, expires_at, revoked_at
          FROM preview_tokens
          WHERE token_hash = ? AND entity_type = ? AND entity_id = ?
          LIMIT 1`,
    args: [tokenHash, expectedEntityType, expectedEntityId],
  });
  const row = rowRes.rows[0] as { id?: unknown; expires_at?: unknown; revoked_at?: unknown } | undefined;
  if (!row) return { valid: false, reason: "not_found" };
  if (row.revoked_at) return { valid: false, reason: "revoked" };
  const expiresAtStr = String(row.expires_at || "");
  if (!expiresAtStr || Date.parse(expiresAtStr) <= Date.now()) {
    return { valid: false, reason: "expired" };
  }

  const tokenId = Number(row.id);
  await dbClient
    .execute({
      sql: `UPDATE preview_tokens
            SET access_count = COALESCE(access_count, 0) + 1,
                last_accessed_at = CURRENT_TIMESTAMP
            WHERE id = ?`,
      args: [tokenId],
    })
    .catch(() => {});

  return { valid: true, tokenId, expiresAt: expiresAtStr };
}

export interface PreviewTokenSummary {
  id: number;
  entityType: "alert" | "blog_post";
  entityId: number;
  createdBy: string;
  expiresAt: string;
  revokedAt: string | null;
  lastAccessedAt: string | null;
  accessCount: number;
  createdAt: string;
  isActive: boolean;
}

export async function listPreviewTokens(
  dbClient: Pick<Client, "execute">,
  entityType: "alert" | "blog_post",
  entityId: number,
): Promise<PreviewTokenSummary[]> {
  const res = await dbClient.execute({
    sql: `SELECT id, entity_type, entity_id, created_by, expires_at, revoked_at,
                 last_accessed_at, access_count, created_at
          FROM preview_tokens
          WHERE entity_type = ? AND entity_id = ?
          ORDER BY id DESC
          LIMIT 25`,
    args: [entityType, entityId],
  });
  const nowMs = Date.now();
  return ((res.rows as Array<Record<string, unknown>>) || []).map((r) => {
    const expiresAt = String(r.expires_at || "");
    const revokedAt = r.revoked_at ? String(r.revoked_at) : null;
    return {
      id: Number(r.id),
      entityType: r.entity_type as "alert" | "blog_post",
      entityId: Number(r.entity_id),
      createdBy: String(r.created_by || ""),
      expiresAt,
      revokedAt,
      lastAccessedAt: r.last_accessed_at ? String(r.last_accessed_at) : null,
      accessCount: Number(r.access_count || 0),
      createdAt: String(r.created_at || ""),
      isActive: !revokedAt && Date.parse(expiresAt) > nowMs,
    };
  });
}

export async function revokePreviewToken(
  dbClient: Pick<Client, "execute">,
  tokenId: number,
): Promise<boolean> {
  const res = await dbClient.execute({
    sql: `UPDATE preview_tokens
          SET revoked_at = COALESCE(revoked_at, CURRENT_TIMESTAMP)
          WHERE id = ?`,
    args: [tokenId],
  });
  return Number(res.rowsAffected || 0) > 0;
}
