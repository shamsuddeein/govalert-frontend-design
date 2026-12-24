import type { Client, Transaction } from "@libsql/client";
import { agencyLogoIsInitialsFallback } from "../src/lib/logoFallback";
import { normalizeOfficialDomainCandidate } from "./domain-verification";
import {
  buildEntityUsageSyncStatements,
  type TursoMediaStorageAdapter,
} from "./media-storage";
import { upgradeContentVersionsCheckIfNeeded, withSqliteBusyRetry } from "./schema-migrations";
import { isSafePublicHttpsUrl } from "./institutions-taxonomies-service";

export type VersionedEntityType = "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";

export const VALID_VERSIONED_ENTITIES: readonly VersionedEntityType[] = [
  "alert",
  "blog_post",
  "agency",
  "agency_status_hub",
  "cms_page",
] as const;

export interface FieldDiffEntry {
  before: unknown;
  after: unknown;
}

export interface ContentVersionRecord {
  id: number;
  entityType: VersionedEntityType;
  entityId: number;
  version: number;
  action: string;
  actor: string;
  reason: string;
  snapshot: Record<string, unknown>;
  changedFields: string[];
  diff: Record<string, FieldDiffEntry>;
  createdAt: string;
}

export interface AuditDiffPayload {
  entityType?: string | null;
  entityId?: string | number | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  diff?: Record<string, FieldDiffEntry> | null;
}

export class ContentVersionError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly gateFailures?: string[];

  constructor(message: string, code: string, status = 400, gateFailures?: string[]) {
    super(message);
    this.name = "ContentVersionError";
    this.code = code;
    this.status = status;
    this.gateFailures = gateFailures;
  }
}

const SENSITIVE_KEY_RE = /(password|secret|token|private_key|api_key|data_base64|data_url|recovery_codes|token_hash|encrypted)/i;
const VOLATILE_DIFF_KEYS = new Set(["updated_at", "updatedAt", "created_at", "createdAt", "last_checked_at", "lastCheckedAt"]);
const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const AGGREGATORS = [
  "blogspot.com",
  "wordpress.com",
  "facebook.com",
  "x.com",
  "twitter.com",
  "t.me",
  "whatsapp.com",
];
const SHARED_OFFICIAL_HOSTS = ["fcc.gov.ng"];

function isValidIsoDate(val: unknown): val is string {
  const s = String(val || "").trim();
  if (!ISO_DATE_RE.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d;
}

function todayUtcIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseOfficialDomains(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((d) => String(d).trim()).filter(Boolean);
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith("[")) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) return parsed.map((d) => String(d).trim()).filter(Boolean);
    } catch {
      // fall through
    }
  }
  return str.split(",").map((d) => d.trim()).filter(Boolean);
}

function normalizeUrlForDupCheck(raw: string): string {
  try {
    const u = new URL(raw.trim());
    return `${u.protocol}//${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/$/, "")}${u.search}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/$/, "");
  }
}

export function sanitizeForAuditJson(
  value: unknown,
  maxStringLen = 1200,
): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") {
    if (value.startsWith("data:image/") && value.length > 160) {
      return `[REDACTED_DATA_URL:${value.length}bytes]`;
    }
    if (value.length > maxStringLen) {
      return `${value.slice(0, maxStringLen)}…[+${value.length - maxStringLen} chars]`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 50).map((item) => sanitizeForAuditJson(item, maxStringLen));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeForAuditJson(v, maxStringLen);
      }
    }
    return out;
  }
  return String(value);
}

export function computeObjectDiff(
  beforeObj: Record<string, unknown> | null | undefined,
  afterObj: Record<string, unknown> | null | undefined,
): { changedFields: string[]; diff: Record<string, FieldDiffEntry> } {
  const before = (beforeObj && sanitizeForAuditJson(beforeObj)) as Record<string, unknown> | null;
  const after = (afterObj && sanitizeForAuditJson(afterObj)) as Record<string, unknown> | null;

  const keys = new Set<string>([
    ...Object.keys(before || {}),
    ...Object.keys(after || {}),
  ]);

  const diff: Record<string, FieldDiffEntry> = {};
  const changedFields: string[] = [];

  for (const key of keys) {
    if (VOLATILE_DIFF_KEYS.has(key)) continue;
    const prev = before ? before[key] ?? null : null;
    const next = after ? after[key] ?? null : null;
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      changedFields.push(key);
      diff[key] = { before: prev, after: next };
    }
  }

  return { changedFields, diff };
}

export function snapshotAlertRecord(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: Number(row.id),
    title: String(row.title || ""),
    event_type: String(row.event_type ?? row.eventType ?? "RECRUITMENT_OPEN"),
    agency_id: row.agency_id ?? row.agencyId ?? null,
    portal_id: row.portal_id ?? row.portalId ?? null,
    positions: String(row.positions || ""),
    positions_summary: row.positions_summary ?? row.positionsSummary ?? null,
    deadline: String(row.deadline || ""),
    closing_date: row.closing_date ?? row.closingDate ?? null,
    original_published_date: row.original_published_date ?? row.originalPublishedDate ?? null,
    location_state: row.location_state ?? row.locationState ?? null,
    location: row.location ?? null,
    intro: row.intro ?? null,
    description: row.description ?? null,
    requirements: row.requirements ?? null,
    content_excerpt: row.content_excerpt ?? row.contentExcerpt ?? null,
    source_url: String(row.source_url ?? row.sourceUrl ?? ""),
    apply_url: row.apply_url ?? row.applyUrl ?? null,
    cover_image_url: row.cover_image_url ?? row.coverImageUrl ?? null,
    seo_title: row.seo_title ?? row.seoTitle ?? null,
    seo_description: row.seo_description ?? row.seoDescription ?? null,
    trust_score: Number(row.trust_score ?? row.trustScore ?? 0),
    status: String(row.status || "PENDING"),
    is_verified: Boolean(row.is_verified ?? row.isVerified),
    verified_at: row.verified_at ?? row.verifiedAt ?? null,
    admin_notes: String(row.admin_notes ?? row.adminNotes ?? ""),
  };
}

export function snapshotBlogRecord(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: Number(row.id),
    title: String(row.title || ""),
    slug: String(row.slug || ""),
    excerpt: String(row.excerpt || ""),
    meta_description: String(row.meta_description ?? row.metaDescription ?? ""),
    content: String(row.content ?? row.body ?? ""),
    category: String(row.category || ""),
    author: String(row.author || ""),
    read_time: String(row.read_time ?? row.readTime ?? "4 min read"),
    published_date: row.published_date ?? row.publishedDate ?? null,
    cover_image_url: row.cover_image_url ?? row.coverImageUrl ?? null,
    is_published: Boolean(row.is_published ?? row.isPublished),
  };
}

export function snapshotAgencyRecord(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: Number(row.id),
    name: String(row.name || ""),
    acronym: String(row.acronym || ""),
    slug: String(row.slug || ""),
    category: String(row.category || "OTHER"),
    description: String(row.description || ""),
    official_domains: parseOfficialDomains(row.official_domains ?? row.officialDomains),
    logo_url: String(row.logo_url ?? row.logoUrl ?? ""),
    logo_needs_dark_chip:
      row.logo_needs_dark_chip !== undefined
        ? Boolean(row.logo_needs_dark_chip)
        : Boolean(row.logoNeedsDarkChip ?? false),
    logo_is_wide:
      row.logo_is_wide !== undefined
        ? Boolean(row.logo_is_wide)
        : Boolean(row.logoIsWide ?? false),
    vetted_score: Number(row.vetted_score ?? row.vettedScore ?? 0),
    is_active: row.is_active !== undefined ? Boolean(row.is_active) : Boolean(row.isActive ?? true),
  };
}

function parseJsonArrayValue(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  const str = String(raw || "").trim();
  if (!str) return [];
  try {
    const parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function snapshotAgencyStatusHubRecord(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: Number(row.id),
    agency_id:
      row.agency_id != null
        ? Number(row.agency_id)
        : row.agencyId != null
          ? Number(row.agencyId)
          : null,
    agency_slug: String(row.agency_slug ?? row.agencySlug ?? ""),
    checked_date: String(row.checked_date ?? row.checkedDate ?? ""),
    checked_label: String(row.checked_label ?? row.checkedLabel ?? ""),
    headline: String(row.headline || ""),
    summary: String(row.summary || ""),
    last_exercise: String(row.last_exercise ?? row.lastExercise ?? ""),
    official_portal_label: String(row.official_portal_label ?? row.officialPortalLabel ?? ""),
    official_portal_url: String(row.official_portal_url ?? row.officialPortalUrl ?? ""),
    how_to_check: String(row.how_to_check ?? row.howToCheck ?? ""),
    warning: String(row.warning || ""),
    next_step: String(row.next_step ?? row.nextStep ?? ""),
    applications_open:
      row.applications_open !== undefined
        ? Boolean(row.applications_open)
        : Boolean(row.applicationsOpen ?? false),
    fee_answer: (row.fee_answer ?? row.feeAnswer) ? String(row.fee_answer ?? row.feeAnswer) : null,
    status_heading: (row.status_heading ?? row.statusHeading) ? String(row.status_heading ?? row.statusHeading) : null,
    candidate_hub:
      row.candidate_hub !== undefined
        ? Boolean(row.candidate_hub)
        : Boolean(row.candidateHub ?? false),
    candidate_alert_heading:
      (row.candidate_alert_heading ?? row.candidateAlertHeading)
        ? String(row.candidate_alert_heading ?? row.candidateAlertHeading)
        : null,
    candidate_alert_text:
      (row.candidate_alert_text ?? row.candidateAlertText)
        ? String(row.candidate_alert_text ?? row.candidateAlertText)
        : null,
    portal_safety_text:
      (row.portal_safety_text ?? row.portalSafetyText)
        ? String(row.portal_safety_text ?? row.portalSafetyText)
        : null,
    closing_safety_text:
      (row.closing_safety_text ?? row.closingSafetyText)
        ? String(row.closing_safety_text ?? row.closingSafetyText)
        : null,
    seo_title: (row.seo_title ?? row.seoTitle) ? String(row.seo_title ?? row.seoTitle) : null,
    seo_description:
      (row.seo_description ?? row.seoDescription)
        ? String(row.seo_description ?? row.seoDescription)
        : null,
    guide_links: parseJsonArrayValue(row.guide_links ?? row.guide_links_json ?? row.guideLinksJson),
    key_dates: parseJsonArrayValue(row.key_dates ?? row.key_dates_json ?? row.keyDatesJson),
    fees: parseJsonArrayValue(row.fees ?? row.fees_json ?? row.feesJson),
    official_links: parseJsonArrayValue(
      row.official_links ?? row.official_links_json ?? row.officialLinksJson,
    ),
    steps: parseJsonArrayValue(row.steps ?? row.steps_json ?? row.stepsJson),
    cover_image: (row.cover_image ?? row.coverImage) ? String(row.cover_image ?? row.coverImage) : null,
    cover_alt: (row.cover_alt ?? row.coverAlt) ? String(row.cover_alt ?? row.coverAlt) : null,
    faqs: parseJsonArrayValue(row.faqs ?? row.faqs_json ?? row.faqsJson),
    related_slugs: parseJsonArrayValue(
      row.related_slugs ?? row.related_slugs_json ?? row.relatedSlugsJson,
    ),
    is_active: row.is_active !== undefined ? Boolean(row.is_active) : Boolean(row.isActive ?? true),
  };
}

function parseJsonObjectValue(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== "string" || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function snapshotCmsPageRecord(row: Record<string, unknown>): Record<string, unknown> {
  return {
    id: Number(row.id),
    page_key: String(row.page_key ?? row.pageKey ?? ""),
    page_type: String(row.page_type ?? row.pageType ?? "page"),
    route_path: String(row.route_path ?? row.routePath ?? "/"),
    nav_label: String(row.nav_label ?? row.navLabel ?? ""),
    eyebrow: String(row.eyebrow ?? ""),
    headline: String(row.headline ?? ""),
    subtitle: String(row.subtitle ?? ""),
    seo_title: String(row.seo_title ?? row.seoTitle ?? ""),
    seo_description: String(row.seo_description ?? row.seoDescription ?? ""),
    content: parseJsonObjectValue(row.content ?? row.content_json ?? row.contentJson),
    is_active: row.is_active !== undefined ? Boolean(row.is_active) : Boolean(row.isActive ?? true),
    checked_date: String(row.checked_date ?? row.checkedDate ?? ""),
  };
}

export async function ensureContentVersioningSchema(dbClient: Pick<Client, "execute">): Promise<void> {
  // Fast read-only check: skip DDL write locks when table + upgraded CHECK + triggers already exist.
  const [tableRes, tmpRes, trigRes] = await Promise.all([
    dbClient.execute("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'content_versions' LIMIT 1"),
    dbClient.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'content_versions__v2' LIMIT 1"),
    dbClient.execute("SELECT COUNT(*) AS c FROM sqlite_master WHERE type = 'trigger' AND name IN ('trg_content_versions_no_update', 'trg_content_versions_no_delete')"),
  ]);
  const existingTableSql = String((tableRes.rows[0] as { sql?: unknown } | undefined)?.sql || "");
  const hasTmpLeftover = tmpRes.rows.length > 0;
  const triggerCount = Number((trigRes.rows[0] as { c?: unknown } | undefined)?.c || 0);
  if (existingTableSql.includes("'cms_page'") && !hasTmpLeftover && triggerCount === 2) {
    return;
  }

  await withSqliteBusyRetry(async () => {
    await dbClient.execute(`CREATE TABLE IF NOT EXISTS content_versions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency', 'agency_status_hub', 'cms_page')),
      entity_id INTEGER NOT NULL,
      version INTEGER NOT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL DEFAULT 'System',
      reason TEXT NOT NULL DEFAULT '',
      snapshot_json TEXT NOT NULL,
      changed_fields_json TEXT NOT NULL DEFAULT '[]',
      diff_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(entity_type, entity_id, version)
    )`);
  });
  await upgradeContentVersionsCheckIfNeeded(dbClient);
  await withSqliteBusyRetry(async () => {
    await dbClient.execute(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_content_versions_entity_ver ON content_versions(entity_type, entity_id, version)",
    );
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_content_versions_entity_id ON content_versions(entity_type, entity_id, id DESC)",
    );
    await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_update
      BEFORE UPDATE ON content_versions
      BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END`);
    await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_delete
      BEFORE DELETE ON content_versions
      BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END`);
  });
}

function rowToVersionRecord(row: Record<string, unknown>): ContentVersionRecord {
  let snapshot: Record<string, unknown> = {};
  let changedFields: string[] = [];
  let diff: Record<string, FieldDiffEntry> = {};
  try {
    snapshot = JSON.parse(String(row.snapshot_json || "{}")) as Record<string, unknown>;
  } catch {
    snapshot = {};
  }
  try {
    const parsedFields = JSON.parse(String(row.changed_fields_json || "[]"));
    changedFields = Array.isArray(parsedFields) ? parsedFields.map(String) : [];
  } catch {
    changedFields = [];
  }
  try {
    diff = JSON.parse(String(row.diff_json || "{}")) as Record<string, FieldDiffEntry>;
  } catch {
    diff = {};
  }
  return {
    id: Number(row.id),
    entityType: String(row.entity_type) as VersionedEntityType,
    entityId: Number(row.entity_id),
    version: Number(row.version),
    action: String(row.action || "UPDATED"),
    actor: String(row.actor || "System"),
    reason: String(row.reason || ""),
    snapshot,
    changedFields,
    diff,
    createdAt: String(row.created_at || ""),
  };
}

export async function recordContentVersion(
  dbClient: Client | Transaction,
  params: {
    entityType: VersionedEntityType;
    entityId: number;
    action: string;
    actor: string;
    reason?: string;
    beforeSnapshot?: Record<string, unknown> | null;
    afterSnapshot: Record<string, unknown>;
  },
): Promise<ContentVersionRecord> {
  if ("execute" in dbClient && !("commit" in dbClient)) {
    await ensureContentVersioningSchema(dbClient);
  }

  const maxRes = await dbClient.execute({
    sql: "SELECT COALESCE(MAX(version), 0) AS max_ver FROM content_versions WHERE entity_type = ? AND entity_id = ?",
    args: [params.entityType, params.entityId],
  });
  const nextVersion = Number((maxRes.rows[0] as Record<string, unknown> | undefined)?.max_ver || 0) + 1;

  // Baseline capture: if a legacy entity existed before Gate 6 with 0 versions and has a
  // beforeSnapshot during an update, preserve v1 = pre-edit baseline and v2 = new state!
  let effectiveVersion = nextVersion;
  const nowIso = new Date().toISOString();
  if (effectiveVersion === 1 && params.beforeSnapshot && params.action !== "CREATED") {
    await dbClient.execute({
      sql: `INSERT INTO content_versions
            (entity_type, entity_id, version, action, actor, reason, snapshot_json, changed_fields_json, diff_json, created_at)
            VALUES (?, ?, 1, 'BASELINE', 'System', 'Captured prior to edit', ?, '[]', '{}', ?)`,
      args: [
        params.entityType,
        params.entityId,
        JSON.stringify(params.beforeSnapshot),
        nowIso,
      ],
    });
    effectiveVersion = 2;
  }

  const { changedFields, diff } = computeObjectDiff(params.beforeSnapshot, params.afterSnapshot);
  const ins = await dbClient.execute({
    sql: `INSERT INTO content_versions
          (entity_type, entity_id, version, action, actor, reason, snapshot_json, changed_fields_json, diff_json, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          RETURNING *`,
    args: [
      params.entityType,
      params.entityId,
      effectiveVersion,
      params.action,
      String(params.actor || "admin").trim() || "admin",
      String(params.reason || "").trim().slice(0, 300),
      JSON.stringify(params.afterSnapshot),
      JSON.stringify(changedFields),
      JSON.stringify(diff),
      nowIso,
    ],
  });
  return rowToVersionRecord(ins.rows[0] as Record<string, unknown>);
}

export async function listContentVersions(
  dbClient: Client,
  entityType: VersionedEntityType,
  entityId: number,
  limit = 50,
): Promise<ContentVersionRecord[]> {
  await ensureContentVersioningSchema(dbClient);
  const capped = Math.max(1, Math.min(200, Math.round(limit)));
  const res = await dbClient.execute({
    sql: `SELECT * FROM content_versions
          WHERE entity_type = ? AND entity_id = ?
          ORDER BY version DESC LIMIT ?`,
    args: [entityType, entityId, capped],
  });
  return (res.rows as Record<string, unknown>[]).map(rowToVersionRecord);
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, \t, \r) and applies RFC 4180 CSV escaping.
 */
export function sanitizeCsvCell(raw: unknown): string {
  if (raw === null || raw === undefined) return "";
  let s = typeof raw === "object" ? JSON.stringify(raw) : String(raw);
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildAuditLogsCsv(
  rows: Array<{
    id: number;
    created_at: string | null;
    action: string;
    actor: string;
    ip_address: string | null;
    entity_type: string | null;
    entity_id: string | null;
    details: string;
    diff_json: string | null;
    before_json: string | null;
    after_json: string | null;
  }>,
): string {
  const header = [
    "id",
    "created_at",
    "action",
    "actor",
    "ip_address",
    "entity_type",
    "entity_id",
    "details",
    "diff_json",
    "before_json",
    "after_json",
  ].join(",");

  const lines = [header];
  for (const r of rows) {
    lines.push(
      [
        r.id,
        r.created_at || "",
        r.action,
        r.actor,
        r.ip_address || "",
        r.entity_type || "",
        r.entity_id || "",
        r.details || "",
        r.diff_json || "",
        r.before_json || "",
        r.after_json || "",
      ]
        .map(sanitizeCsvCell)
        .join(","),
    );
  }
  return lines.join("\r\n");
}

function validateAlertSourceForRestore(
  rawUrl: unknown,
  officialDomains: string[],
): string | null {
  const urlStr = String(rawUrl || "").trim();
  if (!urlStr) {
    return "Original official source URL is required before an alert version can be restored.";
  }
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    return "Original source URL in snapshot is not a valid URL.";
  }
  if (parsed.protocol !== "https:") {
    return "Original source URL must use HTTPS.";
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  if (
    parsed.pathname === "/" ||
    parsed.pathname === "" ||
    /^\/(index|home)(\.[a-z]+)?\/?$/i.test(parsed.pathname)
  ) {
    return "An agency homepage URL cannot be restored as an official announcement source.";
  }
  if (AGGREGATORS.some((d) => host === d || host.endsWith(`.${d}`))) {
    return `Source host ${host} is a social or aggregator platform, not an official source.`;
  }
  const normDomains = officialDomains
    .map((d) => normalizeOfficialDomainCandidate(d))
    .filter((r): r is { ok: true; domain: string } => r.ok)
    .map((r) => r.domain);
  const matched = [...normDomains, ...SHARED_OFFICIAL_HOSTS].some(
    (d) => host === d || host.endsWith(`.${d}`),
  );
  if (!matched) {
    return normDomains.length > 0
      ? `Source host ${host} does not match the agency's currently approved official domains (${normDomains.join(", ")}).`
      : `Associated agency currently has no approved official domain matching ${host}.`;
  }
  return null;
}

/**
 * Architectural Correction D — Trust-gated content restoration:
 *  - Never automatically reinstates APPROVED / PUBLISHED / verified state.
 *  - Restored alerts always enter PENDING review with `is_verified = false`, `verified_at = null`.
 *  - Restored blog posts always enter unpublished draft state (`is_published = false`).
 *  - Restored agencies preserve currently approved `official_domains` (never re-approving old unverified domains).
 *  - Re-validates all current editorial, source, date, expiry, domain, logo, cover, duplicate & active-media gates.
 */
export async function restoreContentVersion(
  dbClient: Client,
  params: {
    entityType: VersionedEntityType;
    entityId: number;
    targetVersion: number;
    actor: string;
    reason?: string;
    mediaStorage: Pick<
      TursoMediaStorageAdapter,
      "assertActiveMediaReference" | "assertActiveEmbeddedMediaRefs"
    >;
    requireCoverForPublish: boolean;
    verifiedTrustThreshold: number;
  },
): Promise<{
  version: ContentVersionRecord;
  previousVersion: number;
  restoredStatus: string;
  requiresReview: boolean;
  warnings: string[];
  beforeSnapshot: Record<string, unknown>;
  afterSnapshot: Record<string, unknown>;
}> {
  await ensureContentVersioningSchema(dbClient);
  if (!Number.isInteger(params.targetVersion) || params.targetVersion < 1) {
    throw new ContentVersionError("target_version must be a positive integer.", "INVALID_VERSION", 400);
  }

  const verRes = await dbClient.execute({
    sql: `SELECT * FROM content_versions
          WHERE entity_type = ? AND entity_id = ? AND version = ?
          LIMIT 1`,
    args: [params.entityType, params.entityId, params.targetVersion],
  });
  const targetRow = verRes.rows[0] as Record<string, unknown> | undefined;
  if (!targetRow) {
    throw new ContentVersionError(
      `Version v${params.targetVersion} was not found for ${params.entityType}:${params.entityId}.`,
      "VERSION_NOT_FOUND",
      404,
    );
  }
  const targetRecord = rowToVersionRecord(targetRow);
  const snap = targetRecord.snapshot;
  const warnings: string[] = [];
  const gateFailures: string[] = [];
  const nowIso = new Date().toISOString();
  const cleanReason =
    String(params.reason || "").trim().slice(0, 300) ||
    `Restored from v${params.targetVersion} (submitted for fresh review)`;

  if (params.entityType === "alert") {
    const curRes = await dbClient.execute({
      sql: "SELECT * FROM alerts WHERE id = ? LIMIT 1",
      args: [params.entityId],
    });
    const currentRow = curRes.rows[0] as Record<string, unknown> | undefined;
    if (!currentRow) {
      throw new ContentVersionError("Alert no longer exists.", "ENTITY_NOT_FOUND", 404);
    }
    const beforeSnapshot = snapshotAlertRecord(currentRow);

    const title = String(snap.title || "").trim();
    const positions = String(snap.positions || "").trim();
    const deadline = String(snap.deadline || "").trim();
    const description = String(snap.description || "").trim();
    const requirements = String(snap.requirements || "").trim();
    const sourceUrl = String(snap.source_url || "").trim();
    const applyUrl = snap.apply_url ? String(snap.apply_url).trim() : null;
    const origPubDate = String(snap.original_published_date || "").trim();
    const closingDate = snap.closing_date ? String(snap.closing_date).trim() : null;
    const coverImageUrl = snap.cover_image_url ? String(snap.cover_image_url).trim() : null;
    const agencyId = snap.agency_id != null ? Number(snap.agency_id) : null;
    const trustScore = Number(snap.trust_score ?? 0);

    if (!title) gateFailures.push("Title is required.");
    if (!positions) gateFailures.push("Positions summary is required.");
    if (!deadline) gateFailures.push("Deadline text is required.");
    if (!description) gateFailures.push("Description is required.");
    if (!requirements) gateFailures.push("Requirements are required.");

    if (!origPubDate || !isValidIsoDate(origPubDate)) {
      gateFailures.push("A valid ISO original publication date (YYYY-MM-DD) is required.");
    }
    if (closingDate) {
      if (!isValidIsoDate(closingDate)) {
        gateFailures.push("Closing date must be a valid calendar ISO date (YYYY-MM-DD).");
      } else if (closingDate < todayUtcIsoDate()) {
        gateFailures.push(
          `Snapshot closing date (${closingDate}) has already expired. Edit live record with current dates instead of restoring an expired announcement.`,
        );
      }
    }
    if (!Number.isFinite(trustScore) || trustScore < 0 || trustScore > 100) {
      gateFailures.push("Trust score must be between 0 and 100.");
    } else if (trustScore < params.verifiedTrustThreshold) {
      warnings.push(
        `Trust score (${trustScore}) is below the current verified floor (${params.verifiedTrustThreshold}). Review before approving.`,
      );
    }
    if (applyUrl && !isSafePublicHttpsUrl(applyUrl)) {
      gateFailures.push("apply_url must be a valid public https:// URL.");
    }

    // Check agency official domains & genuine logo
    let officialDomains: string[] = [];
    if (!agencyId) {
      gateFailures.push("Associated agency ID is required.");
    } else {
      const agRes = await dbClient.execute({
        sql: "SELECT id, name, acronym, is_active, official_domains, logo_url FROM agencies WHERE id = ? LIMIT 1",
        args: [agencyId],
      });
      const agRow = agRes.rows[0] as Record<string, unknown> | undefined;
      if (!agRow) {
        gateFailures.push(`Associated agency (${agencyId}) no longer exists.`);
      } else {
        if (Number(agRow.is_active ?? 1) === 0 || agRow.is_active === false) {
          gateFailures.push(`Associated agency "${agRow.name}" is inactive.`);
        }
        officialDomains = parseOfficialDomains(agRow.official_domains);
        const logoUrl = String(agRow.logo_url || "").trim();
        const acronym = String(agRow.acronym || "").trim();
        if (agencyLogoIsInitialsFallback(acronym, logoUrl)) {
          gateFailures.push(
            `Agency "${agRow.name}" does not have a genuine official logo (only initials/missing fallback). Upload an authentic official logo before restoring.`,
          );
        } else if (logoUrl) {
          const logoCheck = await params.mediaStorage.assertActiveMediaReference(logoUrl, "logo");
          if (!logoCheck.ok) {
            gateFailures.push(`Agency logo check failed: ${logoCheck.error}`);
          }
        }
      }
    }

    const sourceErr = validateAlertSourceForRestore(sourceUrl, officialDomains);
    if (sourceErr) gateFailures.push(sourceErr);

    // Duplicate source URL check across OTHER alerts
    if (sourceUrl) {
      const normTarget = normalizeUrlForDupCheck(sourceUrl);
      const otherRes = await dbClient.execute({
        sql: "SELECT id, title, source_url FROM alerts WHERE id != ?",
        args: [params.entityId],
      });
      const dup = (otherRes.rows as Record<string, unknown>[]).find(
        (r) => normalizeUrlForDupCheck(String(r.source_url || "")) === normTarget,
      );
      if (dup) {
        gateFailures.push(
          `Duplicate source URL conflict with existing alert #${dup.id} ("${dup.title}").`,
        );
      }
    }

    // Cover & embedded media integrity checks
    if (params.requireCoverForPublish && !coverImageUrl) {
      gateFailures.push("Current editorial policy requires a cover image before an alert can be restored.");
    }
    if (coverImageUrl) {
      const coverCheck = await params.mediaStorage.assertActiveMediaReference(coverImageUrl, "job-cover");
      if (!coverCheck.ok) {
        gateFailures.push(`Cover image check failed: ${coverCheck.error}`);
      }
    }
    const embCheck = await params.mediaStorage.assertActiveEmbeddedMediaRefs([
      description,
      snap.intro ? String(snap.intro) : "",
    ]);
    if (!embCheck.ok) {
      gateFailures.push(`Embedded content media check failed: ${embCheck.error}`);
    }

    if (gateFailures.length > 0) {
      throw new ContentVersionError(
        `Cannot restore alert #${params.entityId} to v${params.targetVersion}: ${gateFailures.join(" ")}`,
        "RESTORE_GATE_FAILED",
        400,
        gateFailures,
      );
    }

    // Correction D invariant: NEVER reinstate old APPROVED / verified state.
    const tx = await dbClient.transaction("write");
    try {
      await tx.execute({
        sql: `UPDATE alerts SET
                title = ?,
                event_type = ?,
                agency_id = ?,
                portal_id = ?,
                positions = ?,
                positions_summary = ?,
                deadline = ?,
                closing_date = ?,
                original_published_date = ?,
                location_state = ?,
                location = ?,
                intro = ?,
                description = ?,
                requirements = ?,
                content_excerpt = ?,
                source_url = ?,
                apply_url = ?,
                cover_image_url = ?,
                seo_title = ?,
                seo_description = ?,
                trust_score = ?,
                admin_notes = ?,
                status = 'PENDING',
                is_verified = 0,
                verified_at = NULL,
                updated_at = ?
              WHERE id = ?`,
        args: [
          title,
          String(snap.event_type || "RECRUITMENT_OPEN"),
          agencyId,
          snap.portal_id != null ? Number(snap.portal_id) : null,
          positions,
          snap.positions_summary ? String(snap.positions_summary) : null,
          deadline,
          closingDate,
          origPubDate,
          snap.location_state ? String(snap.location_state) : null,
          snap.location ? String(snap.location) : null,
          snap.intro ? String(snap.intro) : null,
          description,
          requirements,
          snap.content_excerpt ? String(snap.content_excerpt) : null,
          sourceUrl,
          applyUrl,
          coverImageUrl,
          snap.seo_title ? String(snap.seo_title) : null,
          snap.seo_description ? String(snap.seo_description) : null,
          trustScore,
          String(snap.admin_notes || ""),
          nowIso,
          params.entityId,
        ],
      });

      const usageStmts = buildEntityUsageSyncStatements({
        entityType: "alert",
        entityId: params.entityId,
        dedicatedRole: "job_cover",
        dedicatedUrl: coverImageUrl,
        contentRole: "alert_content",
        contentTexts: [description, snap.intro ? String(snap.intro) : null],
        now: nowIso,
      });
      for (const stmt of usageStmts) {
        await tx.execute(stmt);
      }

      const afterRes = await tx.execute({
        sql: "SELECT * FROM alerts WHERE id = ? LIMIT 1",
        args: [params.entityId],
      });
      const afterSnapshot = snapshotAlertRecord(afterRes.rows[0] as Record<string, unknown>);
      const recorded = await recordContentVersion(tx, {
        entityType: "alert",
        entityId: params.entityId,
        action: "RESTORED",
        actor: params.actor,
        reason: cleanReason,
        beforeSnapshot,
        afterSnapshot,
      });
      await tx.commit();

      return {
        version: recorded,
        previousVersion: params.targetVersion,
        restoredStatus: "PENDING",
        requiresReview: true,
        warnings,
        beforeSnapshot,
        afterSnapshot,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      if (err instanceof ContentVersionError) throw err;
      throw err;
    }
  }

  if (params.entityType === "blog_post") {
    const curRes = await dbClient.execute({
      sql: "SELECT * FROM blog_posts WHERE id = ? LIMIT 1",
      args: [params.entityId],
    });
    const currentRow = curRes.rows[0] as Record<string, unknown> | undefined;
    if (!currentRow) {
      throw new ContentVersionError("Blog post no longer exists.", "ENTITY_NOT_FOUND", 404);
    }
    const beforeSnapshot = snapshotBlogRecord(currentRow);

    const title = String(snap.title || "").trim();
    const slug = String(snap.slug || "").trim().toLowerCase();
    const content = String(snap.content || "").trim();
    const excerpt = String(snap.excerpt || title).trim();
    const coverImageUrl = snap.cover_image_url ? String(snap.cover_image_url).trim() : null;

    if (!title) gateFailures.push("Blog title is required.");
    if (!slug || !VALID_SLUG_RE.test(slug)) gateFailures.push("Blog slug is invalid.");
    if (!content) gateFailures.push("Blog content is required.");

    if (slug) {
      const dupSlugRes = await dbClient.execute({
        sql: "SELECT id FROM blog_posts WHERE slug = ? AND id != ? LIMIT 1",
        args: [slug, params.entityId],
      });
      if (dupSlugRes.rows.length > 0) {
        gateFailures.push(`Blog slug '${slug}' is already used by post #${dupSlugRes.rows[0].id}.`);
      }
    }
    if (params.requireCoverForPublish && !coverImageUrl) {
      gateFailures.push("Current editorial policy requires a cover image before restoring.");
    }
    if (coverImageUrl) {
      const coverCheck = await params.mediaStorage.assertActiveMediaReference(coverImageUrl, "blog-cover");
      if (!coverCheck.ok) gateFailures.push(`Blog cover image check failed: ${coverCheck.error}`);
    }
    const embCheck = await params.mediaStorage.assertActiveEmbeddedMediaRefs([content]);
    if (!embCheck.ok) gateFailures.push(`Embedded media check failed: ${embCheck.error}`);

    if (gateFailures.length > 0) {
      throw new ContentVersionError(
        `Cannot restore blog post #${params.entityId} to v${params.targetVersion}: ${gateFailures.join(" ")}`,
        "RESTORE_GATE_FAILED",
        400,
        gateFailures,
      );
    }

    // Correction D invariant: never auto-reinstate is_published = 1; restore as unpublished draft.
    const tx = await dbClient.transaction("write");
    try {
      await tx.execute({
        sql: `UPDATE blog_posts SET
                title = ?,
                slug = ?,
                excerpt = ?,
                content = ?,
                body = ?,
                meta_description = ?,
                category = ?,
                author = ?,
                read_time = ?,
                published_date = ?,
                cover_image_url = ?,
                is_published = 0,
                updated_at = ?
              WHERE id = ?`,
        args: [
          title,
          slug,
          excerpt,
          content,
          content,
          snap.meta_description !== undefined ? String(snap.meta_description || "").trim() : excerpt,
          String(snap.category || "Verification Guide"),
          String(snap.author || "RecruitmentAlert Verification Desk"),
          String(snap.read_time || "4 min read"),
          snap.published_date ? String(snap.published_date) : nowIso,
          coverImageUrl,
          nowIso,
          params.entityId,
        ],
      });

      const usageStmts = buildEntityUsageSyncStatements({
        entityType: "blog_post",
        entityId: params.entityId,
        dedicatedRole: "blog_cover",
        dedicatedUrl: coverImageUrl,
        contentRole: "blog_content",
        contentTexts: [content],
        now: nowIso,
      });
      for (const stmt of usageStmts) {
        await tx.execute(stmt);
      }

      const afterRes = await tx.execute({
        sql: "SELECT * FROM blog_posts WHERE id = ? LIMIT 1",
        args: [params.entityId],
      });
      const afterSnapshot = snapshotBlogRecord(afterRes.rows[0] as Record<string, unknown>);
      const recorded = await recordContentVersion(tx, {
        entityType: "blog_post",
        entityId: params.entityId,
        action: "RESTORED",
        actor: params.actor,
        reason: cleanReason,
        beforeSnapshot,
        afterSnapshot,
      });
      await tx.commit();

      return {
        version: recorded,
        previousVersion: params.targetVersion,
        restoredStatus: "DRAFT",
        requiresReview: true,
        warnings,
        beforeSnapshot,
        afterSnapshot,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      if (err instanceof ContentVersionError) throw err;
      throw err;
    }
  }

  if (params.entityType === "agency_status_hub") {
    const curRes = await dbClient.execute({
      sql: "SELECT * FROM agency_status_hubs WHERE id = ? LIMIT 1",
      args: [params.entityId],
    });
    const currentRow = curRes.rows[0] as Record<string, unknown> | undefined;
    if (!currentRow) {
      throw new ContentVersionError("Status hub no longer exists.", "ENTITY_NOT_FOUND", 404);
    }
    const beforeSnapshot = snapshotAgencyStatusHubRecord(currentRow);

    const agencySlug = String(snap.agency_slug || "").trim().toLowerCase();
    const checkedDate = String(snap.checked_date || "").trim();
    const checkedLabel = String(snap.checked_label || "").trim();
    const headline = String(snap.headline || "").trim();
    const summary = String(snap.summary || "").trim();
    const lastExercise = String(snap.last_exercise || "").trim();
    const officialPortalLabel = String(snap.official_portal_label || "").trim();
    const officialPortalUrl = String(snap.official_portal_url || "").trim();
    const howToCheck = String(snap.how_to_check || "").trim();
    const warning = String(snap.warning || "").trim();
    const nextStep = String(snap.next_step || "").trim();
    const applicationsOpen = Boolean(snap.applications_open);
    const feeAnswer = snap.fee_answer ? String(snap.fee_answer).trim() : null;
    const statusHeading = snap.status_heading ? String(snap.status_heading).trim() : null;
    const candidateHub = Boolean(snap.candidate_hub);
    const candidateAlertHeading = snap.candidate_alert_heading ? String(snap.candidate_alert_heading).trim() : null;
    const candidateAlertText = snap.candidate_alert_text ? String(snap.candidate_alert_text).trim() : null;
    const portalSafetyText = snap.portal_safety_text ? String(snap.portal_safety_text).trim() : null;
    const closingSafetyText = snap.closing_safety_text ? String(snap.closing_safety_text).trim() : null;
    const seoTitle = snap.seo_title ? String(snap.seo_title).trim() : null;
    const seoDescription = snap.seo_description ? String(snap.seo_description).trim() : null;
    const guideLinks = parseJsonArrayValue(snap.guide_links);
    const keyDates = parseJsonArrayValue(snap.key_dates);
    const fees = parseJsonArrayValue(snap.fees);
    const officialLinks = parseJsonArrayValue(snap.official_links);
    const steps = parseJsonArrayValue(snap.steps);
    const coverImage = snap.cover_image ? String(snap.cover_image).trim() : null;
    const coverAlt = snap.cover_alt ? String(snap.cover_alt).trim() : null;
    const faqs = parseJsonArrayValue(snap.faqs);
    const relatedSlugs = parseJsonArrayValue(snap.related_slugs);
    const isActive = snap.is_active !== undefined ? Boolean(snap.is_active) : true;

    if (!agencySlug || !VALID_SLUG_RE.test(agencySlug)) {
      gateFailures.push("Status hub agency_slug is invalid.");
    }
    if (!isValidIsoDate(checkedDate)) {
      gateFailures.push("checked_date must be a valid YYYY-MM-DD date.");
    }
    if (!checkedLabel) gateFailures.push("checked_label is required.");
    if (!headline) gateFailures.push("headline is required.");
    if (!summary) gateFailures.push("summary is required.");
    if (officialPortalUrl && !isSafePublicHttpsUrl(officialPortalUrl)) {
      gateFailures.push("official_portal_url must be a valid public https:// URL.");
    }
    if (coverImage) {
      const coverCheck = await params.mediaStorage.assertActiveMediaReference(coverImage);
      if (!coverCheck.ok) {
        gateFailures.push(`Status hub cover image check failed: ${coverCheck.error}`);
      }
    }

    if (gateFailures.length > 0) {
      throw new ContentVersionError(
        `Cannot restore status hub #${params.entityId} to v${params.targetVersion}: ${gateFailures.join(" ")}`,
        "RESTORE_GATE_FAILED",
        400,
        gateFailures,
      );
    }

    const tx = await dbClient.transaction("write");
    try {
      await tx.execute({
        sql: `UPDATE agency_status_hubs SET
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
          checkedDate,
          checkedLabel,
          headline,
          summary,
          lastExercise,
          officialPortalLabel,
          officialPortalUrl,
          howToCheck,
          warning,
          nextStep,
          applicationsOpen ? 1 : 0,
          feeAnswer,
          statusHeading,
          candidateHub ? 1 : 0,
          candidateAlertHeading,
          candidateAlertText,
          portalSafetyText,
          closingSafetyText,
          seoTitle,
          seoDescription,
          JSON.stringify(guideLinks),
          JSON.stringify(keyDates),
          JSON.stringify(fees),
          JSON.stringify(officialLinks),
          JSON.stringify(steps),
          coverImage,
          coverAlt,
          JSON.stringify(faqs),
          JSON.stringify(relatedSlugs),
          isActive ? 1 : 0,
          params.actor,
          nowIso,
          params.entityId,
        ],
      });

      const usageStmts = buildEntityUsageSyncStatements({
        entityType: "agency_status_hub",
        entityId: params.entityId,
        dedicatedRole: "status_hub_cover",
        dedicatedUrl: coverImage,
        contentRole: "status_hub_content",
        contentTexts: [summary, howToCheck, warning, nextStep],
        now: nowIso,
      });
      for (const stmt of usageStmts) {
        await tx.execute(stmt);
      }

      const afterRes = await tx.execute({
        sql: "SELECT * FROM agency_status_hubs WHERE id = ? LIMIT 1",
        args: [params.entityId],
      });
      const afterSnapshot = snapshotAgencyStatusHubRecord(afterRes.rows[0] as Record<string, unknown>);
      const recorded = await recordContentVersion(tx, {
        entityType: "agency_status_hub",
        entityId: params.entityId,
        action: "RESTORED",
        actor: params.actor,
        reason: cleanReason,
        beforeSnapshot,
        afterSnapshot,
      });
      await tx.commit();

      return {
        version: recorded,
        previousVersion: params.targetVersion,
        restoredStatus: isActive ? "ACTIVE" : "INACTIVE",
        requiresReview: false,
        warnings,
        beforeSnapshot,
        afterSnapshot,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      if (err instanceof ContentVersionError) throw err;
      throw err;
    }
  }

  if (params.entityType === "cms_page") {
    const curRes = await dbClient.execute({
      sql: "SELECT * FROM cms_pages WHERE id = ? LIMIT 1",
      args: [params.entityId],
    });
    const currentRow = curRes.rows[0] as Record<string, unknown> | undefined;
    if (!currentRow) {
      throw new ContentVersionError("CMS page no longer exists.", "ENTITY_NOT_FOUND", 404);
    }
    const beforeSnapshot = snapshotCmsPageRecord(currentRow);

    const pageKey = String(snap.page_key || "").trim().toLowerCase();
    const pageType = String(snap.page_type || "page").trim();
    const routePath = String(snap.route_path || "/").trim();
    const navLabel = String(snap.nav_label || "").trim();
    const eyebrow = String(snap.eyebrow || "").trim();
    const headline = String(snap.headline || "").trim();
    const subtitle = String(snap.subtitle || "").trim();
    const seoTitle = String(snap.seo_title || "").trim();
    const seoDescription = String(snap.seo_description || "").trim();
    const checkedDate = String(snap.checked_date || "").trim();
    const contentObj = parseJsonObjectValue(snap.content);
    const isActive = snap.is_active !== undefined ? Boolean(snap.is_active) : true;

    if (!pageKey || !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(pageKey)) {
      gateFailures.push("CMS page_key is invalid.");
    }
    if (
      !routePath.startsWith("/") ||
      routePath.startsWith("//") ||
      routePath.includes("\\") ||
      /[\\\s\r\n<>"]/.test(routePath)
    ) {
      gateFailures.push("CMS route_path must be a safe internal '/' path without backslashes.");
    }
    if (!headline) {
      gateFailures.push("CMS headline is required.");
    }
    if (checkedDate && !isValidIsoDate(checkedDate)) {
      gateFailures.push("checked_date must be empty or a valid YYYY-MM-DD date.");
    }
    const serializedContent = JSON.stringify(contentObj);
    if (/(?:javascript|vbscript|data:text\/html):/i.test(serializedContent)) {
      gateFailures.push("CMS content contains unsafe URI schemes.");
    }

    if (gateFailures.length > 0) {
      throw new ContentVersionError(
        `Cannot restore CMS page #${params.entityId} to v${params.targetVersion}: ${gateFailures.join(" ")}`,
        "RESTORE_GATE_FAILED",
        400,
        gateFailures,
      );
    }

    const tx = await dbClient.transaction("write");
    try {
      await tx.execute({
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
              WHERE id = ?`,
        args: [
          pageType,
          routePath,
          navLabel,
          eyebrow,
          headline,
          subtitle,
          seoTitle,
          seoDescription,
          serializedContent,
          isActive ? 1 : 0,
          checkedDate,
          params.actor,
          nowIso,
          params.entityId,
        ],
      });

      const afterRes = await tx.execute({
        sql: "SELECT * FROM cms_pages WHERE id = ? LIMIT 1",
        args: [params.entityId],
      });
      const afterSnapshot = snapshotCmsPageRecord(afterRes.rows[0] as Record<string, unknown>);
      const recorded = await recordContentVersion(tx, {
        entityType: "cms_page",
        entityId: params.entityId,
        action: "RESTORED",
        actor: params.actor,
        reason: cleanReason,
        beforeSnapshot,
        afterSnapshot,
      });
      await tx.commit();

      return {
        version: recorded,
        previousVersion: params.targetVersion,
        restoredStatus: isActive ? "ACTIVE" : "INACTIVE",
        requiresReview: false,
        warnings,
        beforeSnapshot,
        afterSnapshot,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      if (err instanceof ContentVersionError) throw err;
      throw err;
    }
  }

  // entityType === "agency"
  const curRes = await dbClient.execute({
    sql: "SELECT * FROM agencies WHERE id = ? LIMIT 1",
    args: [params.entityId],
  });
  const currentRow = curRes.rows[0] as Record<string, unknown> | undefined;
  if (!currentRow) {
    throw new ContentVersionError("Agency no longer exists.", "ENTITY_NOT_FOUND", 404);
  }
  const beforeSnapshot = snapshotAgencyRecord(currentRow);

  const name = String(snap.name || "").trim();
  const acronym = String(snap.acronym || "").trim();
  const slug = String(snap.slug || "").trim().toLowerCase();
  const category = String(snap.category || "OTHER").trim();
  const description = String(snap.description || "").trim();
  const logoUrl = String(snap.logo_url || "").trim();
  const logoNeedsDarkChip = Boolean(snap.logo_needs_dark_chip ?? false);
  const logoIsWide = Boolean(snap.logo_is_wide ?? false);
  const vettedScore = Math.max(0, Math.min(100, Number(snap.vetted_score ?? 0)));

  if (!name || !acronym) gateFailures.push("Agency name and acronym are required.");
  if (!slug || !VALID_SLUG_RE.test(slug)) gateFailures.push("Agency slug is invalid.");
  if (slug) {
    const dupSlugRes = await dbClient.execute({
      sql: "SELECT id FROM agencies WHERE slug = ? AND id != ? LIMIT 1",
      args: [slug, params.entityId],
    });
    if (dupSlugRes.rows.length > 0) {
      gateFailures.push(`Agency slug '${slug}' is already assigned to agency #${dupSlugRes.rows[0].id}.`);
    }
  }
  if (agencyLogoIsInitialsFallback(acronym, logoUrl)) {
    gateFailures.push("Agency restore requires a genuine official logo (not missing/initials fallback).");
  } else if (logoUrl) {
    const logoCheck = await params.mediaStorage.assertActiveMediaReference(logoUrl, "logo");
    if (!logoCheck.ok) gateFailures.push(`Agency logo check failed: ${logoCheck.error}`);
  }
  const embCheck = await params.mediaStorage.assertActiveEmbeddedMediaRefs([description]);
  if (!embCheck.ok) gateFailures.push(`Agency description media check failed: ${embCheck.error}`);

  if (gateFailures.length > 0) {
    throw new ContentVersionError(
      `Cannot restore agency #${params.entityId} to v${params.targetVersion}: ${gateFailures.join(" ")}`,
      "RESTORE_GATE_FAILED",
      400,
      gateFailures,
    );
  }

  // Never overwrite official_domains during restore — keep independently verified current domains!
  const currentDomains = parseOfficialDomains(currentRow.official_domains);
  const snapshotDomains = parseOfficialDomains(snap.official_domains);
  if (JSON.stringify([...currentDomains].sort()) !== JSON.stringify([...snapshotDomains].sort())) {
    warnings.push(
      "Official domains remain governed by Agency Domain Verification and were NOT overwritten by the historical snapshot.",
    );
  }

  const tx = await dbClient.transaction("write");
  try {
    await tx.execute({
      sql: `UPDATE agencies SET
              name = ?,
              acronym = ?,
              slug = ?,
              category = ?,
              description = ?,
              logo_url = ?,
              logo_needs_dark_chip = ?,
              logo_is_wide = ?,
              vetted_score = ?,
              updated_at = ?
            WHERE id = ?`,
      args: [
        name,
        acronym,
        slug,
        category,
        description,
        logoUrl,
        logoNeedsDarkChip ? 1 : 0,
        logoIsWide ? 1 : 0,
        vettedScore,
        nowIso,
        params.entityId,
      ],
    });

    const usageStmts = buildEntityUsageSyncStatements({
      entityType: "agency",
      entityId: params.entityId,
      dedicatedRole: "agency_logo",
      dedicatedUrl: logoUrl,
      contentRole: "agency_content",
      contentTexts: [description],
      now: nowIso,
    });
    for (const stmt of usageStmts) {
      await tx.execute(stmt);
    }

    const afterRes = await tx.execute({
      sql: "SELECT * FROM agencies WHERE id = ? LIMIT 1",
      args: [params.entityId],
    });
    const afterSnapshot = snapshotAgencyRecord(afterRes.rows[0] as Record<string, unknown>);
    const recorded = await recordContentVersion(tx, {
      entityType: "agency",
      entityId: params.entityId,
      action: "RESTORED",
      actor: params.actor,
      reason: cleanReason,
      beforeSnapshot,
      afterSnapshot,
    });
    await tx.commit();

    return {
      version: recorded,
      previousVersion: params.targetVersion,
      restoredStatus: "ACTIVE",
      requiresReview: false,
      warnings,
      beforeSnapshot,
      afterSnapshot,
    };
  } catch (err) {
    await tx.rollback().catch(() => {});
    if (err instanceof ContentVersionError) throw err;
    throw err;
  }
}
