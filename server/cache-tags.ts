// Vercel CDN cache tags for public RecruitmentAlert responses.
//
// The CDN strips Vercel-Cache-Tag before the response reaches a client.
// Tags are dependency labels, not authorization data: only public,
// cacheable 200 responses receive them. Admin/content mutations purge the
// affected labels so a fresh copy can replace the edge copy without
// shortening the TTLs that protect Vercel CPU.
//
// Known remaining gaps (documented, not silently claimed fixed):
// - robots.txt / llms.txt / IndexNow key file: public max-age only, no
//   s-maxage, so the CDN does not store a purgeable copy; tagging alone
//   would not help. They refresh within their short max-age/SWR window.
// - Permanent redirects and the OG-share SVG redirect: no explicit CDN
//   cache policy/tag; targets are stable by design (slug redirects are
//   permanent, og-share.png is a static asset).
// - Static hashed assets: immutable deployment assets, replaced by URL.
// - Media 304 responses: not tagged (a 304 has no stored body to purge;
//   the preceding 200/302 carries the media entity tag).
// - Blog slug rename: the old slug is not in the mutation payload, so
//   only broad blog invalidation runs; the old page relies on its
//   redirect + TTL. Agency/status-hub content-version restore likewise
//   has no slug in the response and invalidates broad agency tags only.

export type CachePurgeMode = "invalidate" | "delete";
export type CacheTagPurgeFn = (
  tags: string[],
  mode: CachePurgeMode,
) => Promise<void> | void;

export interface CachePurgeResult {
  attempted: boolean;
  ok: boolean;
  skipped?: "empty" | "not-vercel";
  tags: string[];
  mode: CachePurgeMode;
  error?: string;
}

/**
 * Split purge plan. Hard deletion (foreground revalidation, stampede risk)
 * is reserved for entity/page-entity tags of content that was deleted or
 * unpublished. Broad dependency tags (lists, home, sitemap, cms,
 * site-config, media, institutions, taxonomies) are ALWAYS background
 * invalidations. makeCachePurgePlan enforces that invariant even if a
 * caller misclassifies a broad tag as deletable.
 */
export interface CachePurgePlan {
  deleteTags: string[];
  invalidateTags: string[];
}

export interface CachePurgePlanResult {
  attempted: boolean;
  ok: boolean;
  deleteTags: string[];
  invalidateTags: string[];
  results: CachePurgeResult[];
}

/** Internal handler -> wrapper signal header. Stripped before the client. */
export const INTERNAL_CACHE_PURGE_HEADER = "x-internal-cache-purge-plan";

const MAX_TAGS_PER_PURGE = 64;
const MAX_TAG_LENGTH = 128;
const MAX_ENTITY_PART_LENGTH = 96;

export const ALL_PUBLIC_CACHE_TAGS = [
  "page-home",
  "page-jobs",
  "page-agencies",
  "page-blog",
  "page-institutions",
  "jobs-list",
  "agencies-list",
  "blog-list",
  "cms",
  "site-config",
  "taxonomies",
  "institutions",
  "media",
  "sitemap",
] as const;

let purgeOverrideForTests: CacheTagPurgeFn | null = null;

/** Test seam. Production code must not call this. */
export function setCacheTagPurgeForTests(fn: CacheTagPurgeFn | null): void {
  purgeOverrideForTests = fn;
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function sanitizeCacheTagPart(value: unknown): string {
  return decodeSegment(String(value ?? ""))
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "")
    .slice(0, MAX_ENTITY_PART_LENGTH)
    .replace(/[-._]+$/g, "");
}

export function entityCacheTag(prefix: string, value: unknown): string | null {
  const cleanPrefix = sanitizeCacheTagPart(prefix);
  const cleanValue = sanitizeCacheTagPart(value);
  if (!cleanPrefix || !cleanValue) return null;
  return `${cleanPrefix}-${cleanValue}`.slice(0, MAX_TAG_LENGTH).replace(/[-._]+$/g, "");
}

export function normalizeCacheTags(tags: Iterable<unknown>): string[] {
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const raw of tags) {
    const tag = String(raw ?? "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^[-._]+|[-._]+$/g, "")
      .slice(0, MAX_TAG_LENGTH)
      .replace(/[-._]+$/g, "");
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    normalized.push(tag);
    if (normalized.length >= MAX_TAGS_PER_PURGE) break;
  }
  return normalized;
}

function cleanPathname(pathname: string): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path || "/";
}

function hasPreviewParams(searchParams?: URLSearchParams): boolean {
  if (!searchParams) return false;
  return searchParams.has("preview") || searchParams.has("preview_token");
}

function jobRefFromSegment(segment: string): string {
  const clean = sanitizeCacheTagPart(segment);
  const suffix = clean.match(/(?:^|-)(\d{4}-ga)$/);
  return suffix ? suffix[1] : clean;
}

/**
 * Dependency tags for a public API GET. Detail responses also carry their
 * broad list tag: an admin mutation that only knows a numeric id can then
 * purge the list tag and still refresh every cached detail variant.
 */
export function publicApiCacheTags(
  pathname: string,
  searchParams?: URLSearchParams,
): string[] {
  const path = cleanPathname(pathname);
  if (hasPreviewParams(searchParams)) return [];

  if (path === "/api/v1/jobs") {
    return ["jobs-list", "page-home", "page-jobs", "sitemap"];
  }
  let match = path.match(/^\/api\/v1\/jobs\/([^/]+)(?:\/verification)?$/);
  if (match) {
    const ref = jobRefFromSegment(match[1]);
    return normalizeCacheTags([
      entityCacheTag("job", ref),
      entityCacheTag("page-job", ref),
      "jobs-list",
      "agencies-list",
      "cms",
      "site-config",
    ]);
  }

  if (path === "/api/v1/agencies") {
    return ["agencies-list", "page-agencies", "sitemap"];
  }
  match = path.match(/^\/api\/v1\/agencies\/([^/]+)$/);
  if (match) {
    const slug = sanitizeCacheTagPart(match[1]);
    return normalizeCacheTags([
      entityCacheTag("agency", slug),
      entityCacheTag("page-agency", slug),
      "agencies-list",
      "jobs-list",
      "cms",
      "site-config",
    ]);
  }

  if (path === "/api/v1/blog") {
    return ["blog-list", "page-blog", "sitemap"];
  }
  match = path.match(/^\/api\/v1\/blog\/([^/]+)$/);
  if (match) {
    const slug = sanitizeCacheTagPart(match[1]);
    return normalizeCacheTags([
      entityCacheTag("blog", slug),
      entityCacheTag("page-blog", slug),
      "blog-list",
      "cms",
      "site-config",
    ]);
  }

  if (path === "/api/v1/cms") return ["cms", "site-config"];
  match = path.match(/^\/api\/v1\/cms\/([^/]+)$/);
  if (match) {
    return normalizeCacheTags([
      entityCacheTag("cms", match[1]),
      "cms",
      "site-config",
    ]);
  }

  if (path === "/api/v1/site-config") return ["site-config", "cms"];
  if (path === "/api/v1/taxonomies") {
    return ["taxonomies", "jobs-list", "agencies-list", "institutions"];
  }
  if (path === "/api/v1/institutions") {
    return ["institutions", "page-institutions", "sitemap", "taxonomies"];
  }

  match = path.match(/^\/api\/v1\/media\/([^/]+)\/(.+)$/);
  if (match) {
    return normalizeCacheTags([
      entityCacheTag("media", `${match[1]}-${match[2]}`),
      "media",
    ]);
  }

  return [];
}

/** Dependency tags for public SSR HTML and the sitemap. */
export function publicPageCacheTags(
  pathname: string,
  searchParams?: URLSearchParams,
): string[] {
  const path = cleanPathname(pathname);
  if (hasPreviewParams(searchParams)) return [];

  if (path === "/sitemap.xml") {
    return [
      "sitemap",
      "jobs-list",
      "agencies-list",
      "blog-list",
      "institutions",
      "cms",
      "site-config",
    ];
  }
  if (path === "/") {
    return [
      "page-home",
      "jobs-list",
      "agencies-list",
      "blog-list",
      "cms",
      "site-config",
    ];
  }
  if (
    path === "/jobs" ||
    path === "/closing-soon" ||
    path === "/latest-recruitment-in-nigeria" ||
    path === "/healthcare-jobs" ||
    path === "/university-jobs" ||
    path === "/jobs-by-state" ||
    path.startsWith("/jobs-by-state/")
  ) {
    return ["page-jobs", "jobs-list", "agencies-list", "taxonomies", "cms", "site-config"];
  }

  let match = path.match(/^\/(?:jobs|verification)\/([^/]+)$/);
  if (match) {
    const ref = jobRefFromSegment(match[1]);
    return normalizeCacheTags([
      entityCacheTag("page-job", ref),
      entityCacheTag("job", ref),
      "jobs-list",
      "agencies-list",
      "cms",
      "site-config",
    ]);
  }
  if (path === "/agencies") {
    return ["page-agencies", "agencies-list", "jobs-list", "cms", "site-config"];
  }
  match = path.match(/^\/agencies\/([^/]+)$/);
  if (match) {
    const slug = sanitizeCacheTagPart(match[1]);
    return normalizeCacheTags([
      entityCacheTag("page-agency", slug),
      entityCacheTag("agency", slug),
      "agencies-list",
      "jobs-list",
      "cms",
      "site-config",
    ]);
  }
  if (path === "/blog") {
    return ["page-blog", "blog-list", "cms", "site-config"];
  }
  match = path.match(/^\/blog\/([^/]+)$/);
  if (match) {
    const slug = sanitizeCacheTagPart(match[1]);
    return normalizeCacheTags([
      entityCacheTag("page-blog", slug),
      entityCacheTag("blog", slug),
      "blog-list",
      "cms",
      "site-config",
    ]);
  }
  if (path === "/institutions") {
    return ["page-institutions", "institutions", "taxonomies", "cms", "site-config"];
  }
  if (path === "/verification") {
    return ["page-jobs", "jobs-list", "cms", "site-config"];
  }

  // Other public SSR pages are still CMS/site-chrome dependent. A stable
  // path tag lets settings/CMS purges refresh them through cms/site-config.
  return normalizeCacheTags([
    entityCacheTag("page", path.replace(/^\//, "").replace(/\//g, "-") || "home"),
    "cms",
    "site-config",
  ]);
}

const PRIVATE_API_PREFIXES = [
  "/api/auth/",
  "/api/v1/auth/",
  "/api/v1/admin/",
  "/api/v1/internal/",
  "/api/v1/automation/",
  "/api/v1/me/",
  "/api/me/",
  "/api/v1/notifications",
  "/api/notifications",
];

/**
 * Final safety gate before a tag is attached. This deliberately requires
 * an explicit public s-maxage policy: a handler that forgot cache headers,
 * returned degraded/no-store data, set a cookie, or served staff/draft
 * content cannot accidentally become purgeable shared cache content.
 */
export function isPublicCacheableResponse(args: {
  method: string;
  pathname: string;
  searchParams?: URLSearchParams;
  status: number;
  headers: Headers;
}): boolean {
  if (args.method.toUpperCase() !== "GET" || args.status !== 200) return false;
  if (hasPreviewParams(args.searchParams)) return false;
  const path = cleanPathname(args.pathname);
  if (PRIVATE_API_PREFIXES.some((prefix) => path.startsWith(prefix))) return false;
  if (args.headers.has("set-cookie")) return false;

  const cacheControl = (args.headers.get("cache-control") || "").toLowerCase();
  const cdnCacheControl = [
    args.headers.get("cdn-cache-control") || "",
    args.headers.get("vercel-cdn-cache-control") || "",
  ]
    .join(",")
    .toLowerCase();
  const combined = `${cacheControl},${cdnCacheControl}`;
  if (
    combined.includes("private") ||
    combined.includes("no-store") ||
    combined.includes("no-cache")
  ) {
    return false;
  }
  return cacheControl.includes("public") && combined.includes("s-maxage");
}

export function applyVercelCacheTags(headers: Headers, tags: Iterable<unknown>): void {
  const normalized = normalizeCacheTags(tags);
  if (normalized.length === 0) {
    headers.delete("vercel-cache-tag");
    return;
  }
  headers.set("vercel-cache-tag", normalized.join(","));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

const ENTITY_DELETE_TAG_RE =
  /^(job|page-job|blog|page-blog|agency|page-agency|cms|media)-[a-z0-9]/;

/**
 * Broad dependency tags that must never be hard-deleted, checked BEFORE
 * the entity regex. The regex alone misclassifies broad tags whose shape
 * looks like an entity tag: blog-list matches ^blog-, and a real entity
 * whose slug/ref/key is literally "list" produces blog-list /
 * page-blog-list / agency-list / job-list / cms-list / media-list, which
 * collide with (or look exactly like) list-wide dependency tags. Denied
 * tags are demoted to background invalidation, so a real "list" entity
 * still refreshes through the broad list tag it collides with.
 */
const BROAD_CACHE_TAG_DENY_SET: ReadonlySet<string> = new Set([
  ...ALL_PUBLIC_CACHE_TAGS,
  // Singular/plural list variants and page-entity list collisions.
  "job-list",
  "agency-list",
  "page-job-list",
  "page-agency-list",
  "page-blog-list",
  "cms-list",
  "media-list",
  // Bare prefixes / broad roots with no entity suffix.
  "page",
  "job",
  "blog",
  "agency",
  "page-job",
  "page-blog",
  "page-agency",
]);

function isBroadCacheTag(tag: string): boolean {
  // Any *-list tag is treated as a list-wide dependency, never an entity.
  return tag.endsWith("-list") || BROAD_CACHE_TAG_DENY_SET.has(tag);
}

export function makeCachePurgePlan(
  deleteTags: Iterable<unknown> = [],
  invalidateTags: Iterable<unknown> = [],
): CachePurgePlan | null {
  const del: string[] = [];
  const inv: string[] = [];
  for (const tag of normalizeCacheTags(deleteTags)) {
    // Broad tags can never be hard-deleted; demote them to invalidate.
    // The deny set runs before the entity regex on purpose (see above).
    if (!isBroadCacheTag(tag) && ENTITY_DELETE_TAG_RE.test(tag)) del.push(tag);
    else inv.push(tag);
  }
  for (const tag of normalizeCacheTags(invalidateTags)) {
    if (!del.includes(tag)) inv.push(tag);
  }
  const plan = {
    deleteTags: normalizeCacheTags(del),
    invalidateTags: normalizeCacheTags(inv.filter((t) => !del.includes(t))),
  };
  return plan.deleteTags.length + plan.invalidateTags.length > 0 ? plan : null;
}

export function mergeCachePurgePlans(
  ...plans: Array<CachePurgePlan | null | undefined>
): CachePurgePlan | null {
  const del: string[] = [];
  const inv: string[] = [];
  for (const plan of plans) {
    if (!plan) continue;
    del.push(...plan.deleteTags);
    inv.push(...plan.invalidateTags);
  }
  return makeCachePurgePlan(del, inv);
}

/** Serialize a plan for the internal handler -> wrapper header signal. */
export function serializeCachePurgePlan(plan: CachePurgePlan | null): string | null {
  if (!plan) return null;
  const parts: string[] = [];
  if (plan.deleteTags.length) parts.push(`d:${plan.deleteTags.join(",")}`);
  if (plan.invalidateTags.length) parts.push(`i:${plan.invalidateTags.join(",")}`);
  return parts.length ? parts.join(";") : null;
}

export function parseCachePurgePlanSignal(
  value: string | null | undefined,
): CachePurgePlan | null {
  if (!value || value.length > 4096) return null;
  const del: string[] = [];
  const inv: string[] = [];
  for (const part of value.split(";")) {
    const [kind, rest] = [part.slice(0, 1), part.slice(2)];
    if (!rest || part[1] !== ":") continue;
    const tags = rest.split(",").filter(Boolean);
    if (kind === "d") del.push(...tags);
    else if (kind === "i") inv.push(...tags);
  }
  return makeCachePurgePlan(del, inv);
}

// --- Top-level transition semantics -------------------------------------
// Only TOP-LEVEL request/response fields describe the saved entity's
// transition. Nested objects (checklists, snapshots, settings flags,
// telegram results) routinely contain status/draft/false values that must
// never trigger a hard delete. Entity identity (slug/id) may additionally
// come from one known wrapper object (page/asset/verification/...).

const ENTITY_WRAPPER_KEYS = [
  "data",
  "page",
  "asset",
  "verification",
  "deleted",
  "post",
  "job",
  "alert",
  "agency",
  "institution",
  "oldAsset",
  "newAsset",
] as const;

function topRecord(body: unknown): Record<string, unknown> {
  return isRecord(body) ? body : {};
}

function entityFields(requestBody: unknown, responseBody: unknown): Map<string, string> {
  const out = new Map<string, string>();
  const keys = [
    "id",
    "ref",
    "reference",
    "slug",
    "agency_slug",
    "page_key",
    "pagekey",
    "key",
    "kind",
    "owner_key",
    "ownerkey",
  ];
  const collect = (body: unknown) => {
    const top = topRecord(body);
    const sources: Array<Record<string, unknown>> = [top];
    for (const wrapper of ENTITY_WRAPPER_KEYS) {
      if (isRecord(top[wrapper])) sources.push(top[wrapper] as Record<string, unknown>);
    }
    for (const source of sources) {
      for (const key of keys) {
        const raw = source[key];
        if (
          !out.has(key) &&
          (typeof raw === "string" || typeof raw === "number")
        ) {
          out.set(key, String(raw));
        }
      }
    }
  };
  collect(responseBody);
  collect(requestBody);
  return out;
}

interface Transition {
  status: string;
  workflow: string;
  eventType: string;
  isPublished: boolean | null;
  isActive: boolean | null;
  /** True when the REQUEST explicitly carried a transition field. */
  explicit: boolean;
}

function boolField(top: Record<string, unknown>, keys: string[]): boolean | null {
  for (const key of keys) {
    const raw = top[key];
    if (typeof raw === "boolean") return raw;
    if (typeof raw === "number") return raw !== 0;
    if (typeof raw === "string" && ["true", "false", "1", "0"].includes(raw.toLowerCase())) {
      return ["true", "1"].includes(raw.toLowerCase());
    }
  }
  return null;
}

function transitionOf(requestBody: unknown, responseBody: unknown): Transition {
  const req = topRecord(requestBody);
  const res = topRecord(responseBody);
  const pick = (keys: string[]): string => {
    for (const source of [res, req]) {
      for (const key of keys) {
        const raw = source[key];
        if (typeof raw === "string" && raw.trim()) return raw.trim().toLowerCase();
      }
    }
    return "";
  };
  const transitionKeys = [
    "status",
    "workflow_status",
    "workflowstatus",
    "event_type",
    "eventtype",
    "is_published",
    "ispublished",
    "published",
    "is_active",
    "isactive",
    "active",
    "action",
    "transition",
    "restored_status",
  ];
  return {
    status: pick(["status"]),
    workflow: pick(["workflow_status", "workflowstatus", "restored_status"]),
    eventType: pick(["event_type", "eventtype"]).toUpperCase(),
    isPublished:
      boolField(res, ["is_published", "ispublished", "published"]) ??
      boolField(req, ["is_published", "ispublished", "published"]),
    isActive:
      boolField(res, ["is_active", "isactive", "active"]) ??
      boolField(req, ["is_active", "isactive", "active"]),
    explicit: transitionKeys.some((key) => req[key] !== undefined),
  };
}

function isDryRun(requestBody: unknown, responseBody: unknown): boolean {
  const req = topRecord(requestBody);
  const res = topRecord(responseBody);
  return (
    req.dry_run === true ||
    req.dryRun === true ||
    res.dry_run === true ||
    res.dryRun === true
  );
}

const JOB_BROAD = ["jobs-list", "page-jobs", "page-home", "agencies-list", "page-agencies", "sitemap"];
const BLOG_BROAD = ["blog-list", "page-blog", "page-home", "sitemap"];
const AGENCY_BROAD = ["agencies-list", "page-agencies", "jobs-list", "page-jobs", "page-home", "sitemap"];
const CMS_BROAD = ["cms", "site-config", "page-home", "sitemap"];
const MEDIA_BROAD = [
  "media",
  "jobs-list",
  "page-jobs",
  "page-home",
  "agencies-list",
  "page-agencies",
  "blog-list",
  "page-blog",
  "institutions",
  "page-institutions",
];
const INSTITUTION_BROAD = ["institutions", "page-institutions", "taxonomies", "sitemap"];
const TAXONOMY_BROAD = [
  "taxonomies",
  "jobs-list",
  "page-jobs",
  "agencies-list",
  "page-agencies",
  "institutions",
  "page-institutions",
];

function jobEntityTags(ref: string | null | undefined): string[] {
  if (!ref) return [];
  return normalizeCacheTags([entityCacheTag("job", ref), entityCacheTag("page-job", ref)]);
}
function blogEntityTags(slug: string | null | undefined): string[] {
  if (!slug) return [];
  return normalizeCacheTags([entityCacheTag("blog", slug), entityCacheTag("page-blog", slug)]);
}
function agencyEntityTags(slug: string | null | undefined): string[] {
  if (!slug) return [];
  return normalizeCacheTags([
    entityCacheTag("agency", slug),
    entityCacheTag("page-agency", slug),
  ]);
}
function mediaEntityTag(
  fields: Map<string, string>,
  requestBody: unknown,
  responseBody: unknown,
): string | null {
  // Replace responses carry oldAsset/newAsset wrappers; entityFields picks
  // the first wrapper, so check both explicitly for the new asset.
  const kind = fields.get("kind");
  const owner = fields.get("owner_key") || fields.get("ownerkey");
  if (kind && owner) return entityCacheTag("media", `${kind}-${owner}`);
  for (const body of [responseBody, requestBody]) {
    const top = topRecord(body);
    for (const wrapper of ["newAsset", "asset", "oldAsset"]) {
      const rec = top[wrapper];
      if (isRecord(rec) && rec.kind && rec.ownerKey) {
        return entityCacheTag("media", `${String(rec.kind)}-${String(rec.ownerKey)}`);
      }
    }
    if (top.kind && top.owner_key) {
      return entityCacheTag("media", `${String(top.kind)}-${String(top.owner_key)}`);
    }
  }
  return null;
}

function jobRefFromFields(pathname: string, fields: Map<string, string>): string | null {
  const idMatch = pathname.match(/^\/api\/v1\/admin\/(?:alerts|jobs)\/(\d+)(?:\/|$)/);
  const numericId = idMatch?.[1] || fields.get("id");
  return (
    fields.get("ref") ||
    fields.get("reference") ||
    (numericId && /^\d+$/.test(numericId) ? `${numericId.padStart(4, "0")}-GA` : null)
  );
}

const UNPUBLISHED_WORKFLOWS = ["draft", "in_review", "scheduled", "archived", "expired", "held", "rejected"];
const UNPUBLISHED_JOB_STATUSES = ["pending", "held", "rejected", "superseded", "expired", "closed", "archived"];

/**
 * Map a successful mutation to a split CDN purge plan. Draft-only,
 * dry-run, report-only, and unknown/private mutations return null.
 * Cron/worker purges are NOT inferred here: they arrive via the explicit
 * internal signal header from the authorized handler.
 */
export function mutationCachePurgePlan(args: {
  pathname: string;
  method: string;
  requestBody?: unknown;
  responseBody?: unknown;
}): CachePurgePlan | null {
  const pathname = cleanPathname(args.pathname);
  const method = args.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return null;
  if (isDryRun(args.requestBody, args.responseBody)) return null;

  const fields = entityFields(args.requestBody, args.responseBody);
  const t = transitionOf(args.requestBody, args.responseBody);
  const req = topRecord(args.requestBody);
  const res = topRecord(args.responseBody);

  // --- Automation: draft-only jobs/blog never purge; media is narrow. ---
  if (pathname.startsWith("/api/v1/automation/")) {
    if (pathname === "/api/v1/automation/media" && method === "POST") {
      return makeCachePurgePlan([], [mediaEntityTag(fields, args.requestBody, args.responseBody), "media"]);
    }
    return null;
  }

  // --- Cron/worker: explicit signal only, never inferred from status. ---
  if (
    pathname === "/api/v1/internal/cron/tick" ||
    pathname === "/api/v1/admin/ops/worker/run" ||
    pathname.startsWith("/api/v1/admin/ops/")
  ) {
    return null;
  }

  // --- Report-only / no public change. ---
  if (
    pathname === "/api/v1/admin/link-checks/run" ||
    /^\/api\/v1\/admin\/alerts\/\d+\/check-links$/.test(pathname) ||
    pathname === "/api/v1/admin/media/reconcile" ||
    pathname === "/api/v1/admin/covers/generate" ||
    pathname.startsWith("/api/v1/admin/covers/templates") ||
    pathname === "/api/v1/admin/seo/indexnow/submit" ||
    pathname.startsWith("/api/v1/admin/backups") ||
    pathname.startsWith("/api/v1/admin/parity") ||
    pathname.startsWith("/api/v1/admin/system") ||
    pathname.startsWith("/api/v1/admin/preview-tokens")
  ) {
    return null;
  }

  // --- Jobs / alerts ---
  if (pathname.startsWith("/api/v1/admin/alerts") || pathname.startsWith("/api/v1/admin/jobs")) {
    const ref = jobRefFromFields(pathname, fields);
    const entity = jobEntityTags(ref);
    const agencySlug = fields.get("agency_slug");
    const broad = [...JOB_BROAD, ...agencyEntityTags(agencySlug)];
    const action = pathname.match(/^\/api\/v1\/admin\/(?:alerts|jobs)\/\d+\/([a-z-]+)$/)?.[1];

    if (pathname === "/api/v1/admin/alerts/import") return null; // PENDING drafts
    if (action === "clone" || action === "submit-review" || action === "schedule") return null;
    if (action === "reject" || action === "hold") {
      return makeCachePurgePlan(entity, broad);
    }
    if (action === "approve" || action === "publish") {
      return makeCachePurgePlan([], [...entity, ...broad]);
    }
    if (method === "DELETE") return makeCachePurgePlan(entity, broad);
    if (pathname === "/api/v1/admin/alerts" && method === "POST") {
      const published =
        t.status === "approved" || t.workflow === "published" || t.isPublished === true;
      return published ? makeCachePurgePlan([], [...entity, ...broad]) : null;
    }
    // PATCH/edit: explicit unpublish transition hard-deletes the entity;
    // a saved draft/pending row with no explicit transition changed
    // nothing public.
    const explicitUnpublish =
      t.explicit &&
      (UNPUBLISHED_JOB_STATUSES.includes(t.status) ||
        UNPUBLISHED_WORKFLOWS.includes(t.workflow) ||
        t.eventType === "RECRUITMENT_CLOSED" ||
        t.isPublished === false);
    if (explicitUnpublish) return makeCachePurgePlan(entity, broad);
    const savedUnpublished =
      UNPUBLISHED_JOB_STATUSES.includes(t.status) ||
      UNPUBLISHED_WORKFLOWS.includes(t.workflow) ||
      t.isPublished === false;
    if (savedUnpublished && !t.explicit) return null;
    return makeCachePurgePlan([], [...entity, ...broad]);
  }

  // --- Blog ---
  if (pathname.startsWith("/api/v1/admin/blog")) {
    const slug = fields.get("slug");
    const entity = blogEntityTags(slug);
    const action = pathname.match(/^\/api\/v1\/admin\/blog\/\d+\/([a-z-]+)$/)?.[1];
    if (action === "submit-review" || action === "schedule") return null;
    if (pathname === "/api/v1/admin/blog/dedupe") {
      // Dry-run by default (handled above); an applied dedupe removed
      // duplicate posts whose slugs are not in the response.
      return req.dry_run === false ? makeCachePurgePlan([], BLOG_BROAD) : null;
    }
    if (method === "DELETE") return makeCachePurgePlan(entity, BLOG_BROAD);
    if (pathname === "/api/v1/admin/blog" && method === "POST") {
      const published =
        t.isPublished === true || t.workflow === "published" || t.workflow === "approved";
      return published ? makeCachePurgePlan([], [...entity, ...BLOG_BROAD]) : null;
    }
    const explicitUnpublish =
      t.explicit &&
      (t.isPublished === false || UNPUBLISHED_WORKFLOWS.includes(t.workflow));
    if (explicitUnpublish) return makeCachePurgePlan(entity, BLOG_BROAD);
    const savedUnpublished = t.isPublished === false || UNPUBLISHED_WORKFLOWS.includes(t.workflow);
    if (savedUnpublished && !t.explicit) return null;
    return makeCachePurgePlan([], [...entity, ...BLOG_BROAD]);
  }

  // --- Agencies, status hubs, portals, domain verification ---
  if (/^\/api\/v1\/admin\/agencies\/\d+\/domains$/.test(pathname)) {
    return null; // pending submission; no public change
  }
  if (/^\/api\/v1\/admin\/domain-verifications\/\d+\/review$/.test(pathname)) {
    const slug = fields.get("agency_slug") || fields.get("slug");
    return makeCachePurgePlan([], [...agencyEntityTags(slug), ...AGENCY_BROAD]);
  }
  if (pathname.startsWith("/api/v1/admin/agencies")) {
    const slug = fields.get("agency_slug") || fields.get("slug");
    const entity = agencyEntityTags(slug);
    if (method === "DELETE") return makeCachePurgePlan(entity, AGENCY_BROAD);
    if (pathname === "/api/v1/admin/agencies" && method === "POST") {
      return t.isActive === false
        ? null
        : makeCachePurgePlan([], [...entity, ...AGENCY_BROAD]);
    }
    if (t.explicit && t.isActive === false) {
      return makeCachePurgePlan(entity, AGENCY_BROAD);
    }
    if (t.isActive === false && !t.explicit) return null; // inactive agency edit
    return makeCachePurgePlan([], [...entity, ...AGENCY_BROAD]);
  }
  if (pathname.startsWith("/api/v1/admin/status-hubs")) {
    const slug = fields.get("agency_slug") || fields.get("slug");
    return makeCachePurgePlan([], [...agencyEntityTags(slug), ...AGENCY_BROAD]);
  }
  if (pathname.startsWith("/api/v1/admin/portals")) {
    // Portal edits and health checks change public portal status fields.
    return makeCachePurgePlan([], AGENCY_BROAD);
  }

  // --- Institutions ---
  if (pathname.startsWith("/api/v1/admin/institutions")) {
    if (pathname === "/api/v1/admin/institutions/import") {
      const imported = Number(res.imported ?? 0);
      return imported > 0 ? makeCachePurgePlan([], INSTITUTION_BROAD) : null;
    }
    if (pathname === "/api/v1/admin/institutions/batch-publish-tier-a") {
      const published = Number(res.published_count ?? 0);
      return published > 0 ? makeCachePurgePlan([], INSTITUTION_BROAD) : null;
    }
    const wrapper = isRecord(res.institution) ? res.institution : {};
    const published =
      boolField(wrapper, ["is_published"]) ?? boolField(req, ["is_published"]);
    if (method === "POST" && pathname === "/api/v1/admin/institutions" && published === false) {
      return null;
    }
    if (published === false && !t.explicit && method === "PATCH") return null;
    return makeCachePurgePlan([], INSTITUTION_BROAD);
  }

  // --- CMS pages ---
  if (pathname.startsWith("/api/v1/admin/cms")) {
    const key = fields.get("page_key") || fields.get("pagekey") || fields.get("key");
    const entity = key ? [entityCacheTag("cms", key)].filter(Boolean) as string[] : [];
    const wrapper = isRecord(res.page) ? res.page : {};
    const active =
      boolField(wrapper, ["is_active"]) ??
      boolField(res, ["is_active"]) ??
      boolField(req, ["is_active"]);
    const explicitInactive = req.is_active === false || req.is_active === 0;
    if (explicitInactive) return makeCachePurgePlan(entity, CMS_BROAD);
    if (active === false) return null; // inactive page create/edit
    return makeCachePurgePlan([], [...entity, ...CMS_BROAD]);
  }

  // --- Settings / flags / SEO ---
  if (pathname === "/api/v1/admin/seo/sitemap/regenerate") {
    return makeCachePurgePlan([], ["sitemap"]);
  }
  if (
    pathname.startsWith("/api/v1/admin/settings") ||
    pathname.startsWith("/api/v1/admin/feature-flags") ||
    pathname.startsWith("/api/v1/admin/seo")
  ) {
    return makeCachePurgePlan([], ["site-config", "cms", "page-home", "sitemap"]);
  }

  // --- Media + generated covers ---
  if (pathname === "/api/v1/admin/covers/save") {
    const entity = mediaEntityTag(fields, args.requestBody, args.responseBody);
    return makeCachePurgePlan([], [entity, ...MEDIA_BROAD]);
  }
  if (pathname.startsWith("/api/v1/admin/media")) {
    const entity = mediaEntityTag(fields, args.requestBody, args.responseBody);
    if (pathname === "/api/v1/admin/media/dedupe") {
      return req.dry_run === false ? makeCachePurgePlan([], MEDIA_BROAD) : null;
    }
    if (pathname === "/api/v1/admin/media/r2-backfill") {
      return req.dry_run === false ? makeCachePurgePlan([], ["media"]) : null;
    }
    if (method === "DELETE") {
      return makeCachePurgePlan(entity ? [entity] : [], MEDIA_BROAD);
    }
    if (/^\/api\/v1\/admin\/media\/\d+\/replace$/.test(pathname)) {
      const top = topRecord(args.responseBody);
      const oldRec = isRecord(top.oldAsset) ? top.oldAsset : null;
      const oldEntity =
        oldRec?.kind && oldRec?.ownerKey
          ? entityCacheTag("media", `${String(oldRec.kind)}-${String(oldRec.ownerKey)}`)
          : null;
      const quarantined = top.oldQuarantined === true;
      return makeCachePurgePlan(
        quarantined && oldEntity ? [oldEntity] : [],
        [entity, ...MEDIA_BROAD],
      );
    }
    return makeCachePurgePlan([], [entity, ...MEDIA_BROAD]);
  }

  // --- Redirects / taxonomies / domains ---
  if (pathname.startsWith("/api/v1/admin/redirects")) {
    return makeCachePurgePlan([], [
      "page-home",
      "page-jobs",
      "page-agencies",
      "page-blog",
      "jobs-list",
      "agencies-list",
      "blog-list",
      "sitemap",
    ]);
  }
  if (
    pathname.startsWith("/api/v1/admin/taxonomies") ||
    pathname.startsWith("/api/v1/admin/domains")
  ) {
    return makeCachePurgePlan([], TAXONOMY_BROAD);
  }

  // --- Content-version restore (restores as draft/review) ---
  const restore = pathname.match(
    /^\/api\/v1\/admin\/content-versions\/(alert|blog_post|agency|agency_status_hub|cms_page)\/(\d+)\/restore$/,
  );
  if (restore) {
    const [, entityType, id] = restore;
    if (entityType === "alert") {
      const ref = `${id.padStart(4, "0")}-GA`;
      return makeCachePurgePlan(jobEntityTags(ref), JOB_BROAD);
    }
    if (entityType === "blog_post") {
      const slug = fields.get("slug");
      return makeCachePurgePlan(blogEntityTags(slug), BLOG_BROAD);
    }
    if (entityType === "cms_page") {
      const key = fields.get("page_key") || fields.get("key");
      const entity = key ? [entityCacheTag("cms", key)].filter(Boolean) as string[] : [];
      return makeCachePurgePlan(entity, CMS_BROAD);
    }
    // agency / agency_status_hub: entity slug not in the restore response.
    return makeCachePurgePlan([], AGENCY_BROAD);
  }

  return null;
}

/**
 * Conservative content-change plan for one background job, from its
 * top-level result counts. Notification/email/backup/session/invite/
 * reminder/digest/link-check/media-reconcile jobs change no public
 * fields and never purge. A failed content job may have partially
 * committed, so it invalidates (never hard-deletes) its broad tags.
 */
export function workerContentCachePurgePlan(
  jobType: string,
  result: unknown,
  attemptFailed = false,
): CachePurgePlan | null {
  const res = topRecord(result);
  const count = (key: string): number => {
    const value = Number(res[key] ?? 0);
    return Number.isFinite(value) ? value : 0;
  };
  const ids = (key: string): number[] =>
    Array.isArray(res[key])
      ? (res[key] as unknown[]).map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [];

  switch (jobType) {
    case "job_scheduled_publish": {
      if (attemptFailed) return makeCachePurgePlan([], JOB_BROAD);
      if (count("published") <= 0) return null;
      const entity = ids("publishedIds").flatMap((id) =>
        jobEntityTags(`${String(id).padStart(4, "0")}-GA`),
      );
      return makeCachePurgePlan([], [...entity, ...JOB_BROAD]);
    }
    case "blog_scheduled_publish": {
      if (attemptFailed) return makeCachePurgePlan([], BLOG_BROAD);
      return count("published") > 0 ? makeCachePurgePlan([], BLOG_BROAD) : null;
    }
    case "job_auto_expire": {
      if (attemptFailed) return makeCachePurgePlan([], JOB_BROAD);
      if (count("expiredCount") <= 0) return null;
      const entity = ids("expiredIds").flatMap((id) =>
        jobEntityTags(`${String(id).padStart(4, "0")}-GA`),
      );
      return makeCachePurgePlan(entity, JOB_BROAD);
    }
    case "portal_health_checks": {
      if (attemptFailed) return makeCachePurgePlan([], AGENCY_BROAD);
      return count("checked") > 0 ? makeCachePurgePlan([], AGENCY_BROAD) : null;
    }
    default:
      return null;
  }
}

function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
}

export const CACHE_PURGE_TIMEOUT_MS = 2000;

/**
 * Purge is best-effort and time-bounded. A hung or failing CDN purge must
 * never block or fail a successful database mutation; TTL expiry remains
 * the safety net. The underlying purge may still complete after timeout.
 */
export async function purgeCacheTags(
  tags: Iterable<unknown>,
  mode: CachePurgeMode = "invalidate",
  injectedPurge?: CacheTagPurgeFn,
  timeoutMs: number = CACHE_PURGE_TIMEOUT_MS,
): Promise<CachePurgeResult> {
  const normalized = normalizeCacheTags(tags);
  if (normalized.length === 0) {
    return { attempted: false, ok: true, skipped: "empty", tags: [], mode };
  }

  const purge = injectedPurge || purgeOverrideForTests;
  if (!purge && !isVercelRuntime()) {
    return { attempted: false, ok: true, skipped: "not-vercel", tags: normalized, mode };
  }

  const run = async (): Promise<void> => {
    if (purge) {
      await purge(normalized, mode);
      return;
    }
    const vercelFunctions = await import("@vercel/functions");
    if (mode === "delete") {
      await vercelFunctions.dangerouslyDeleteByTag(normalized);
    } else {
      await vercelFunctions.invalidateByTag(normalized);
    }
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`purge timed out after ${timeoutMs}ms`)),
          timeoutMs,
        );
      }),
    ]);
    return { attempted: true, ok: true, tags: normalized, mode };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      `[cache-tags] ${mode} purge failed for ${normalized.join(",")}: ${message}`,
    );
    return { attempted: true, ok: false, tags: normalized, mode, error: message };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Execute a split plan: one batched call per mode, in parallel. */
export async function purgeMutationCache(
  plan: CachePurgePlan | null,
): Promise<CachePurgePlanResult | null> {
  if (!plan) return null;
  const results = await Promise.all([
    purgeCacheTags(plan.deleteTags, "delete"),
    purgeCacheTags(plan.invalidateTags, "invalidate"),
  ]);
  return {
    attempted: results.some((r) => r.attempted),
    ok: results.every((r) => r.ok),
    deleteTags: plan.deleteTags,
    invalidateTags: plan.invalidateTags,
    results,
  };
}
