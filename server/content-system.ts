// RecruitmentAlert Admin System — content lives in the database.
//
// Posting = uploading. Jobs, blog articles, agency logos and cover
// images are database records edited in admin; code deploys are only
// for features. This module owns:
//   1. Idempotent schema additions (media_assets table + content
//      columns) applied at runtime, so no manual migration step can
//      be forgotten on deploy.
//   2. One-time, idempotent migration of the content that used to be
//      hardcoded in code (structured job descriptions, static blog
//      articles, agency logos, job/blog covers in public/) into the
//      database. Existing DB content always wins; nothing is
//      overwritten except empty/wall-of-text job descriptions, which
//      is exactly what the structured versions were written to fix.
//   3. Media storage helpers: uploaded images are retained base64 in
//      media_assets during the R2 transition and served by
//      /api/v1/media/<kind>/<key>. R2 dual-write/delivery are env-gated
//      and off by default.
import type { Client } from "@libsql/client";
import { readFile } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { client } from "../db/index";
import { redirectManager } from "./redirects-instance";
import { AGENCY_LOGO_SLUGS, agencyLogoIsWide, agencyLogoNeedsDarkChip, agencyLogoSlug } from "../src/lib/agencyLogos";
import {
  AGENCY_STATUS_UPDATE_ENTRIES,
  RELATED_AGENCY_STATUS_SLUGS,
} from "../src/lib/agencyStatusUpdates";
import {
  AGENCY_PROFILE_ENTRIES,
  isTemplatedAgencyDescription,
  normalizeAgencyProfileKey,
} from "../src/lib/agencyProfiles";
import { ALL_DEFAULT_CMS_PAGES } from "../src/lib/cmsDefaults";
import { BLOG_COVER_ENTRIES } from "../src/lib/blogCovers";
import { blogPosts as staticBlogPosts } from "../src/lib/blogData";
import { JOB_COVER_ENTRIES } from "../src/lib/jobCovers";
import {
  structuredJobDescriptions,
  jobPositionSummaries,
} from "../src/lib/jobStructuredContent";
import { jobFactCorrections } from "../src/lib/jobFactCorrections";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  MEDIA_KINDS,
  TursoMediaStorageAdapter,
  buildMediaUrl,
  parseMediaUrl,
  validateMediaUpload,
  type ImageValidationResult,
  type MediaKind,
  type MediaVerificationStatus,
} from "./media-storage";

export { MEDIA_KINDS, type MediaKind };
export const mediaStorage = new TursoMediaStorageAdapter(client);

/**
 * Unwraps single-element `<svg><image href="data:image/...;base64,..."/></svg>`
 * shells so browsers and social crawlers receive raw raster bytes instead of
 * an SVG wrapper (+33% overhead, unsupported by WhatsApp/Telegram OG cards).
 * Pure vector SVGs (or SVGs with extra vector elements) return null unchanged.
 */
export function extractRasterFromSvgWrapper(
  svgText: string,
): { mimeType: string; dataBase64: string } | null {
  const trimmed = svgText.trim();
  const m = trimmed.match(
    /^<svg\b[^>]*>\s*<image\b[^>]*\b(?:xlink:)?href=["']data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)["'][^>]*\/?>(?:\s*<\/image>)?\s*<\/svg>$/i,
  );
  if (!m) return null;
  const rawMime = m[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const dataBase64 = m[2].replace(/\s+/g, "");
  if (!dataBase64) return null;
  return { mimeType, dataBase64 };
}

export function mediaUrl(kind: MediaKind, key: string, version?: string | null): string {
  return buildMediaUrl(kind, key, version);
}

function nowIso(): string {
  return new Date().toISOString();
}

// ─── Schema additions ──────────────────────────────────────────────

async function tableColumns(table: string): Promise<Set<string>> {
  const res = await client.execute(`PRAGMA table_info("${table}")`);
  return new Set((res.rows as any[]).map((r) => String(r.name)));
}

async function addColumnsIfMissing(
  table: string,
  additions: Array<{ column: string; ddl: string }>,
): Promise<void> {
  const cols = await tableColumns(table);
  if (cols.size === 0) return; // table itself missing (fresh local DB creates it elsewhere)
  for (const { column, ddl } of additions) {
    if (!cols.has(column)) {
      await client.execute(`ALTER TABLE "${table}" ADD COLUMN ${ddl}`);
    }
  }
}

let schemaReady: Promise<void> | null = null;

/**
 * Written after ensureContentSchema completes. Direct callers (media meta
 * for R2 redirects, admin media/content routes) hit this on the first
 * request of every cold instance; marker present means one SELECT instead
 * of schema batches + sequential column checks. Bump when the schema
 * ensured below changes.
 */
export const CONTENT_SCHEMA_MARKER = "content-schema-v1-2026-12-23";

export function ensureContentSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const marker = await client
        .execute({
          sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
          args: [CONTENT_SCHEMA_MARKER],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      if (marker.rows.length > 0) return;
      await client.batch([
        {
          sql: `CREATE TABLE IF NOT EXISTS media_assets (
            id integer PRIMARY KEY AUTOINCREMENT,
            kind text NOT NULL,
            owner_key text NOT NULL,
            mime_type text NOT NULL,
            data_base64 text NOT NULL,
            byte_size integer NOT NULL DEFAULT 0,
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(kind, owner_key)
          )`,
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS content_migrations (
            name text PRIMARY KEY,
            detail text,
            applied_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
      ]);
      await addColumnsIfMissing("media_assets", [
        { column: "object_key", ddl: "object_key text" },
        { column: "public_url", ddl: "public_url text" },
        { column: "migrated_at", ddl: "migrated_at text" },
        { column: "migration_verified_at", ddl: "migration_verified_at text" },
      ]);
      // Job content fields the admin form owns (single PRAGMA per table).
      await addColumnsIfMissing("alerts", [
        { column: "cover_image_url", ddl: "cover_image_url text" },
        { column: "apply_url", ddl: "apply_url text" },
        { column: "original_published_date", ddl: "original_published_date text" },
        { column: "last_checked_at", ddl: "last_checked_at text" },
        { column: "positions_summary", ddl: "positions_summary text" },
        { column: "intro", ddl: "intro text" },
      ]);
      // Agency appearance hints.
      await addColumnsIfMissing("agencies", [
        { column: "logo_needs_dark_chip", ddl: "logo_needs_dark_chip INTEGER NOT NULL DEFAULT 0" },
        { column: "logo_is_wide", ddl: "logo_is_wide INTEGER NOT NULL DEFAULT 0" },
      ]);
      // Blog cover.
      await addColumnsIfMissing("blog_posts", [
        { column: "cover_image_url", ddl: "cover_image_url text" },
      ]);
      await client.batch([
        {
          sql: `CREATE TABLE IF NOT EXISTS agency_status_hubs (
            id integer PRIMARY KEY AUTOINCREMENT,
            agency_id integer REFERENCES agencies(id) ON DELETE SET NULL,
            agency_slug text NOT NULL UNIQUE,
            checked_date text NOT NULL,
            checked_label text NOT NULL,
            headline text NOT NULL,
            summary text NOT NULL,
            last_exercise text NOT NULL DEFAULT '',
            official_portal_label text NOT NULL DEFAULT '',
            official_portal_url text NOT NULL DEFAULT '',
            how_to_check text NOT NULL DEFAULT '',
            warning text NOT NULL DEFAULT '',
            next_step text NOT NULL DEFAULT '',
            applications_open integer NOT NULL DEFAULT 0,
            fee_answer text,
            status_heading text,
            candidate_hub integer NOT NULL DEFAULT 0,
            candidate_alert_heading text,
            candidate_alert_text text,
            portal_safety_text text,
            closing_safety_text text,
            seo_title text,
            seo_description text,
            guide_links_json text NOT NULL DEFAULT '[]',
            key_dates_json text NOT NULL DEFAULT '[]',
            fees_json text NOT NULL DEFAULT '[]',
            official_links_json text NOT NULL DEFAULT '[]',
            steps_json text NOT NULL DEFAULT '[]',
            cover_image text,
            cover_alt text,
            faqs_json text NOT NULL DEFAULT '[]',
            related_slugs_json text NOT NULL DEFAULT '[]',
            is_active integer NOT NULL DEFAULT 1,
            updated_by text NOT NULL DEFAULT 'System',
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE UNIQUE INDEX IF NOT EXISTS idx_agency_status_hubs_slug ON agency_status_hubs(agency_slug)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_active ON agency_status_hubs(is_active, agency_slug)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_agency_id ON agency_status_hubs(agency_id)",
          args: [],
        },
        {
          sql: `CREATE TABLE IF NOT EXISTS cms_pages (
            id integer PRIMARY KEY AUTOINCREMENT,
            page_key text NOT NULL UNIQUE,
            page_type text NOT NULL DEFAULT 'page',
            route_path text NOT NULL DEFAULT '/',
            nav_label text NOT NULL DEFAULT '',
            eyebrow text NOT NULL DEFAULT '',
            headline text NOT NULL DEFAULT '',
            subtitle text NOT NULL DEFAULT '',
            seo_title text NOT NULL DEFAULT '',
            seo_description text NOT NULL DEFAULT '',
            content_json text NOT NULL DEFAULT '{}',
            is_active integer NOT NULL DEFAULT 1,
            checked_date text NOT NULL DEFAULT '',
            updated_by text NOT NULL DEFAULT 'System',
            created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          args: [],
        },
        {
          sql: "CREATE UNIQUE INDEX IF NOT EXISTS idx_cms_pages_key ON cms_pages(page_key)",
          args: [],
        },
        {
          sql: "CREATE INDEX IF NOT EXISTS idx_cms_pages_type_active ON cms_pages(page_type, is_active, page_key)",
          args: [],
        },
      ]);
      await reconcileAdditiveSchemaColumns(client);
      await client
        .execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
          args: [CONTENT_SCHEMA_MARKER, "content schema ensured"],
        })
        .catch(() => undefined);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  return schemaReady;
}

// ─── Media storage (backed by provider-neutral MediaStorageAdapter) ──────────

export async function storeMedia(
  kind: MediaKind,
  ownerKey: string,
  mimeType: string,
  dataBase64: string,
  meta?: {
    altText?: string | null;
    sourceUrl?: string | null;
    verificationStatus?: MediaVerificationStatus;
    uploadedBy?: string | null;
    markReconciled?: boolean;
    allowLegacyMigrationSvg?: boolean;
    allowIdempotentExisting?: boolean;
  },
): Promise<string> {
  await ensureContentSchema();
  const stored = await mediaStorage.put({
    kind,
    ownerKey,
    mimeType,
    dataBase64,
    altText: meta?.altText,
    sourceUrl: meta?.sourceUrl,
    verificationStatus: meta?.verificationStatus,
    uploadedBy: meta?.uploadedBy,
    markReconciled: meta?.markReconciled,
    allowLegacyMigrationSvg: meta?.allowLegacyMigrationSvg,
    allowIdempotentExisting: meta?.allowIdempotentExisting,
  });
  return stored.url;
}

export async function getMedia(
  kind: string,
  ownerKey: string,
): Promise<{ mimeType: string; dataBase64: string; updatedAt: string } | null> {
  await ensureContentSchema();
  const stored = await mediaStorage.get(kind, ownerKey, { includeQuarantined: false });
  if (!stored) return null;
  return {
    mimeType: stored.mimeType,
    dataBase64: stored.dataBase64,
    updatedAt: stored.updatedAt,
  };
}

export async function getMediaMeta(
  kind: string,
  ownerKey: string,
): Promise<{
  mimeType: string;
  updatedAt: string;
  sha256: string;
  byteSize: number;
  publicUrl: string | null;
  migrationVerifiedAt: string | null;
} | null> {
  await ensureContentSchema();
  return mediaStorage.getMeta(kind, ownerKey, { includeQuarantined: false });
}

// Validate an admin-uploaded image (data URL from the browser file picker):
// raster-only MIME allowlist, size limits, magic-byte verification, binary
// dimensions, and SHA-256 checksum.
export function parseUploadedImage(
  dataUrl: unknown,
  kind: MediaKind = "job-cover",
): ImageValidationResult {
  return validateMediaUpload(dataUrl, kind);
}

// ─── One-time content migration ────────────────────────────────────

export const MIGRATION_NAME = "admin-system-v1";
export const BACKFILL_V2_MARKER = "admin-system-v7-ptdf-grant-2026-12-20";
const TRUSTED_PUBLIC_ORIGIN = "https://www.recruitmentalert.com.ng";
const PUBLIC_ROOT = resolve(process.cwd(), "public");
let migrationPromise: Promise<{ migrated: boolean; detail: string }> | null = null;

// Read repo-bundled static assets directly from public/ on disk (zero
// SSRF surface). Only falls back to the hardcoded canonical production
// origin if public/ is absent in a serverless bundle — never trusts a
// request Host header.
async function loadPublicAssetAsBase64(assetPath: string): Promise<string | null> {
  const normalizedRel = assetPath.replace(/^\/+/, "");
  const fullPath = resolve(PUBLIC_ROOT, normalizedRel);
  if (fullPath.startsWith(PUBLIC_ROOT + sep)) {
    try {
      const buf = await readFile(fullPath);
      if (buf.length > 0) return buf.toString("base64");
    } catch {
      // Fall back to canonical production origin only if local disk asset isn't present.
    }
  }
  try {
    const res = await fetch(`${TRUSTED_PUBLIC_ORIGIN}/${normalizedRel}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return null;
    return buf.toString("base64");
  } catch {
    return null;
  }
}

// Legacy asset locations in public/, keyed the way the registries keyed
// them. This is the seed list for the one-time migration only; after
// it runs, the database is the source and new content never touches
// these files.
const LEGACY_LOGOS = [
  "army", "asceta", "bauchi-jsc", "cbn", "cdcfib", "credicorp", "dss", "efcc", "fcsc",
  "ffs", "fmard", "fmd", "fmenv", "fmf", "fmi", "fmj", "fmoe", "fmoh",
  "fmw", "fortune-university", "fpe", "frsc", "fuek", "fuhso", "icpc", "inec", "jamb", "kaduna-subeb", "naf",
  "nafdac", "navy", "nb", "nbte", "ncaa", "ncc", "ncos", "ncs", "nda", "ndlea",
  "nhia", "nimasa", "nimc", "nis", "nitda", "njc", "nmdpra", "nnpc",
  "noh", "npa", "nysc", "npc", "npf", "nrc", "nrs", "nscdc", "nuc", "nuprc",
  "ogunteach", "psc", "scn", "trcn", "ubec", "uduth", "unizik",
];

const LEGACY_JOB_COVERS: Record<string, string> = {
  "0032-GA": "0032-GA-v3.svg",
  "0033-GA": "0033-GA-v3.svg",
  "0034-GA": "0034-GA-v3.svg",
  "0035-GA": "0035-GA-v3.svg",
  "0036-GA": "0036-GA-v3.svg",
  "0037-GA": "0037-GA-v3.svg",
  "0038-GA": "0038-GA.svg",
};

const LEGACY_BLOG_COVERS: Record<string, string> = {
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included":
    "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included-v3.svg",
  "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications":
    "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications-v3.svg",
  "how-to-spot-a-fake-nnpc-recruitment": "how-to-spot-a-fake-nnpc-recruitment-v3.svg",
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026":
    "official-gov-ng-recruitment-portals-the-verified-list-for-2026-v3.svg",
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment":
    "why-legitimate-nigerian-government-jobs-never-ask-for-payment-v3.svg",
  "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone":
    "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone-v3.svg",
  "documents-to-prepare-before-government-recruitment":
    "documents-to-prepare-before-government-recruitment.svg",
  "how-to-write-your-cv-for-nigerian-government-jobs":
    "how-to-write-your-cv-for-nigerian-government-jobs.svg",
  "what-happens-after-you-apply-government-recruitment":
    "what-happens-after-you-apply-government-recruitment.svg",
};

function formatRef(id: number): string {
  return `${id.toString().padStart(4, "0")}-GA`;
}

async function runMigration(): Promise<string> {
  const counts = { logos: 0, jobCovers: 0, blogCovers: 0, blogInserted: 0, jobsStructured: 0 };

  // 1. Agency logos -> media_assets + agencies.logo_url.
  const agencyRows = await client.execute(
    "SELECT id, acronym, slug, logo_url FROM agencies",
  ).catch(() => ({ rows: [] as any[] }));
  const agencyByKey = new Map<string, any>();
  for (const row of agencyRows.rows as any[]) {
    const acronym = String(row.acronym || "").toLowerCase();
    const rowSlug = String(row.slug || "").toLowerCase();
    const mappedSlug = agencyLogoSlug(row.acronym);
    if (acronym) agencyByKey.set(acronym, row);
    if (rowSlug) agencyByKey.set(rowSlug, row);
    if (mappedSlug) agencyByKey.set(mappedSlug, row);
  }
  const unwrapSvgIfRaster = (b64: string): { mimeType: string; dataBase64: string } => {
    const unwrapped = extractRasterFromSvgWrapper(Buffer.from(b64, "base64").toString("utf8"));
    return unwrapped || { mimeType: "image/svg+xml", dataBase64: b64 };
  };
  for (const slug of Array.from(new Set([...LEGACY_LOGOS, ...AGENCY_LOGO_SLUGS]))) {
    const existing = await getMedia("logo", slug);
    const agency = agencyByKey.get(slug);
    const agencyLogoUrl = String(agency?.logo_url || "");
    const agencyParsed = parseMediaUrl(agencyLogoUrl);
    if (
      !existing &&
      agencyParsed &&
      agencyParsed.kind === "logo" &&
      agencyParsed.ownerKey !== slug &&
      (await getMedia("logo", agencyParsed.ownerKey))
    ) {
      continue;
    }
    let url = mediaUrl("logo", slug);
    if (!existing) {
      const b64 = await loadPublicAssetAsBase64(`/agencies/${slug}.svg`);
      if (!b64) continue;
      const asset = unwrapSvgIfRaster(b64);
      url = await storeMedia("logo", slug, asset.mimeType, asset.dataBase64, {
        allowLegacyMigrationSvg: true,
        allowIdempotentExisting: true,
      });
      counts.logos++;
    }
    if (agency && !agencyLogoUrl.includes("/api/v1/media/")) {
      await client.execute({
        sql: "UPDATE agencies SET logo_url = ? WHERE id = ?",
        args: [url, agency.id],
      }).catch(() => undefined);
    }
  }

  // 2. Job covers -> media_assets + alerts.cover_image_url, and the
  //    structured descriptions / position summaries into the alerts
  //    rows (only where the DB text is empty or unstructured).
  const alertRows = await client.execute(
    "SELECT id, description, cover_image_url, positions_summary FROM alerts",
  ).catch(() => ({ rows: [] as any[] }));
  for (const row of alertRows.rows as any[]) {
    const ref = formatRef(Number(row.id));
    const updates: string[] = [];
    const args: any[] = [];
    const structured = structuredJobDescriptions[ref];
    const dbDescription = String(row.description || "");
    if (structured && !dbDescription.includes("## ")) {
      updates.push("description = ?");
      args.push(structured);
      counts.jobsStructured++;
    }
    if (jobPositionSummaries[ref] && !row.positions_summary) {
      updates.push("positions_summary = ?");
      args.push(jobPositionSummaries[ref]);
    }
    const coverFile = LEGACY_JOB_COVERS[ref];
    const curAlertCover = String(row.cover_image_url || "");
    const parsedAlertCover = parseMediaUrl(curAlertCover);
    const hasCustomActiveCover =
      parsedAlertCover &&
      parsedAlertCover.kind === "job-cover" &&
      parsedAlertCover.ownerKey !== ref &&
      Boolean(await getMedia("job-cover", parsedAlertCover.ownerKey));
    if (coverFile && !hasCustomActiveCover && !curAlertCover.includes("/api/v1/media/")) {
      const existing = await getMedia("job-cover", ref);
      let url = mediaUrl("job-cover", ref);
      let coverStored = Boolean(existing);
      if (!existing) {
        const b64 = await loadPublicAssetAsBase64(`/jobs/${coverFile}`);
        if (b64) {
          const asset = unwrapSvgIfRaster(b64);
          url = await storeMedia("job-cover", ref, asset.mimeType, asset.dataBase64, {
            allowLegacyMigrationSvg: true,
            allowIdempotentExisting: true,
          });
          counts.jobCovers++;
          coverStored = true;
        }
      }
      if (coverStored) {
        updates.push("cover_image_url = ?");
        args.push(url);
      }
    }
    if (updates.length > 0) {
      args.push(row.id);
      await client.execute({
        sql: `UPDATE alerts SET ${updates.join(", ")} WHERE id = ?`,
        args,
      }).catch(() => undefined);
    }
  }

  // 3. Static blog articles -> blog_posts rows (insert missing only, deduped by slug & normalized title),
  //    then every canonical cover -> media_assets + cover_image_url.
  for (const post of staticBlogPosts) {
    const canonicalSlug = BLOG_SLUG_REDIRECTS[post.slug] ?? post.slug;
    const existing = await client.execute({
      sql: "SELECT id FROM blog_posts WHERE slug = ? OR LOWER(TRIM(title)) = LOWER(TRIM(?)) LIMIT 1",
      args: [canonicalSlug, post.title],
    }).catch(() => ({ rows: [] as any[] }));
    if (existing.rows.length > 0) continue;
    const now = nowIso();
    const published = post.published_date || now;
    await client.execute({
      sql: `INSERT INTO blog_posts (
              title, slug, excerpt, category, author, read_time, is_published,
              created_at, updated_at, body, meta_description, published_date,
              reading_time, content
            ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(slug) DO NOTHING`,
      args: [
        post.title,
        canonicalSlug,
        post.excerpt || "",
        post.category || "recruitment",
        post.author || "Shamsuddeen Yusuf",
        post.readTime || "5 min read",
        published,
        now,
        post.content || "",
        post.meta_description || post.excerpt || "",
        published,
        5,
        post.content || "",
      ],
    }).then(() => counts.blogInserted++).catch(() => undefined);
  }
  const v1BlogCoversRes = await client
    .execute("SELECT slug, cover_image_url FROM blog_posts")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const v1BlogCoverBySlug = new Map<string, string>();
  for (const r of v1BlogCoversRes.rows as Array<Record<string, unknown>>) {
    const s = String(r.slug || "").trim();
    if (s) v1BlogCoverBySlug.set(s, String(r.cover_image_url || ""));
  }
  for (const [slug, file] of Object.entries(LEGACY_BLOG_COVERS)) {
    if (BLOG_SLUG_REDIRECTS[slug]) continue;
    const existing = await getMedia("blog-cover", slug);
    const curCover = v1BlogCoverBySlug.get(slug) || "";
    const parsedBlogCover = parseMediaUrl(curCover);
    if (
      !existing &&
      parsedBlogCover &&
      parsedBlogCover.kind === "blog-cover" &&
      parsedBlogCover.ownerKey !== slug &&
      (await getMedia("blog-cover", parsedBlogCover.ownerKey))
    ) {
      continue;
    }
    let url = mediaUrl("blog-cover", slug);
    if (!existing) {
      const b64 = await loadPublicAssetAsBase64(`/blog/${file}`);
      if (!b64) continue;
      const asset = unwrapSvgIfRaster(b64);
      url = await storeMedia("blog-cover", slug, asset.mimeType, asset.dataBase64, {
        allowLegacyMigrationSvg: true,
        allowIdempotentExisting: true,
      });
      counts.blogCovers++;
    }
    await client.execute({
      sql: "UPDATE blog_posts SET cover_image_url = ? WHERE slug = ? AND (cover_image_url IS NULL OR cover_image_url = '')",
      args: [url, slug],
    }).catch(() => undefined);
  }

  return JSON.stringify(counts);
}

// Runs the one-time migration if it has not run yet. Safe to call on
// every request: after the marker row exists it is one indexed lookup,
// and concurrent first requests share one promise per instance. The
// migration itself is idempotent, so a race across instances is
// harmless (INSERT ... ON CONFLICT, insert-missing-only).
// Verified fact corrections (src/lib/jobFactCorrections.ts): each
// version applies once, recorded in content_migrations, updating the
// alerts row so every surface reads the corrected facts. Runs even
// when the one-time admin-system migration already applied.
async function applyJobFactCorrections(): Promise<void> {
  for (const correction of jobFactCorrections) {
    const done = await client.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [correction.version],
    }).catch(() => ({ rows: [] as any[] }));
    if (done.rows.length > 0) continue;
    const updated = await client.execute({
      sql: `UPDATE alerts
            SET description = ?, closing_date = ?, deadline = ?,
                positions_summary = ?, last_checked_at = ?,
                updated_at = ?
            WHERE id = ?`,
      args: [
        correction.description,
        correction.closingDate,
        correction.deadline,
        correction.positionsSummary,
        correction.lastCheckedAt,
        nowIso(),
        correction.alertId,
      ],
    }).catch((err) => {
      console.warn("Job fact correction failed (will retry):", correction.version, err);
      return null;
    });
    if (!updated) continue;
    await client.execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
      args: [correction.version, `alert ${correction.alertId} corrected`, nowIso()],
    }).catch(() => undefined);
  }
}

export async function runCoversAndBlogsBackfill(): Promise<{
  logos: number;
  jobCovers: number;
  blogCovers: number;
  blogInserted: number;
  metaBackfilled: number;
}> {
  const counts = { logos: 0, jobCovers: 0, blogCovers: 0, blogInserted: 0, metaBackfilled: 0 };
  const unwrapSvgIfRaster = (b64: string): { mimeType: string; dataBase64: string } => {
    const unwrapped = extractRasterFromSvgWrapper(Buffer.from(b64, "base64").toString("utf8"));
    return unwrapped || { mimeType: "image/svg+xml", dataBase64: b64 };
  };

  // 1. Backfill any missing agency logos & empty/legacy logo URLs (never overwrites custom /api/v1/media/ URLs)
  const agencyRows = await client
    .execute("SELECT id, acronym, slug, logo_url FROM agencies")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const agencyByKey = new Map<string, Record<string, unknown>>();
  for (const row of agencyRows.rows as Array<Record<string, unknown>>) {
    const acronym = String(row.acronym || "").toLowerCase();
    const rowSlug = String(row.slug || "").toLowerCase();
    const mappedSlug = agencyLogoSlug(String(row.acronym || ""));
    if (acronym) agencyByKey.set(acronym, row);
    if (rowSlug) agencyByKey.set(rowSlug, row);
    if (mappedSlug) agencyByKey.set(mappedSlug, row);
  }
  for (const slug of Array.from(new Set([...LEGACY_LOGOS, ...AGENCY_LOGO_SLUGS]))) {
    const existing = await getMedia("logo", slug);
    const agency = agencyByKey.get(slug);
    const agencyLogoUrl = String(agency?.logo_url || "");
    const agencyParsed = parseMediaUrl(agencyLogoUrl);
    let hasActiveCustomLogo = false;
    if (!existing && agencyParsed && agencyParsed.kind === "logo" && agencyParsed.ownerKey !== slug) {
      hasActiveCustomLogo = Boolean(await getMedia("logo", agencyParsed.ownerKey));
    }
    if (hasActiveCustomLogo) continue;

    let url = mediaUrl("logo", slug);
    if (!existing) {
      const b64 = await loadPublicAssetAsBase64(`/agencies/${slug}.svg`);
      if (!b64) continue;
      const asset = unwrapSvgIfRaster(b64);
      url = await storeMedia("logo", slug, asset.mimeType, asset.dataBase64, {
        allowLegacyMigrationSvg: true,
        allowIdempotentExisting: true,
      });
      counts.logos++;
    }
    if (agency && !agencyLogoUrl.includes("/api/v1/media/")) {
      await client
        .execute({
          sql: "UPDATE agencies SET logo_url = ? WHERE id = ?",
          args: [url, Number(agency.id)],
        })
        .catch(() => undefined);
    }
  }

  // 2. Backfill job covers -> media_assets + alerts.cover_image_url (empty or legacy /jobs/ only)
  const alertRows = await client
    .execute("SELECT id, cover_image_url FROM alerts")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const alertByRef = new Map<string, { id: number; coverUrl: string }>();
  for (const row of alertRows.rows as Array<Record<string, unknown>>) {
    const id = Number(row.id);
    if (!Number.isFinite(id) || id <= 0) continue;
    alertByRef.set(formatRef(id), { id, coverUrl: String(row.cover_image_url || "") });
  }
  for (const [ref, entry] of Object.entries(JOB_COVER_ENTRIES)) {
    const targetAlert = alertByRef.get(ref);
    const existing = await getMedia("job-cover", ref);
    const alertParsed = parseMediaUrl(targetAlert?.coverUrl);
    if (
      !existing &&
      alertParsed &&
      alertParsed.kind === "job-cover" &&
      alertParsed.ownerKey !== ref &&
      (await getMedia("job-cover", alertParsed.ownerKey))
    ) {
      continue; // Existing alert already has an active /api/v1/media/ cover; do not create unused duplicate
    }
    let url = mediaUrl("job-cover", ref);
    let coverAvailable = Boolean(existing);
    if (!existing) {
      const b64 = await loadPublicAssetAsBase64(`/jobs/${entry.file}`);
      if (b64) {
        const asset = unwrapSvgIfRaster(b64);
        url = await storeMedia("job-cover", ref, asset.mimeType, asset.dataBase64, {
          allowLegacyMigrationSvg: true,
          allowIdempotentExisting: true,
        });
        counts.jobCovers++;
        coverAvailable = true;
      }
    }
    if (
      coverAvailable &&
      targetAlert &&
      (!targetAlert.coverUrl || targetAlert.coverUrl.startsWith("/jobs/"))
    ) {
      await client
        .execute({
          sql: "UPDATE alerts SET cover_image_url = ? WHERE id = ? AND (cover_image_url IS NULL OR cover_image_url = '' OR cover_image_url LIKE '/jobs/%')",
          args: [url, targetAlert.id],
        })
        .catch(() => undefined);
    }
  }

  // 3. Backfill canonical static blog posts (insert missing only, deduped by slug & normalized title)
  for (const post of staticBlogPosts) {
    const canonicalSlug = BLOG_SLUG_REDIRECTS[post.slug] ?? post.slug;
    const existing = await client
      .execute({
        sql: "SELECT id, meta_description FROM blog_posts WHERE slug = ? OR LOWER(TRIM(title)) = LOWER(TRIM(?)) LIMIT 1",
        args: [canonicalSlug, post.title],
      })
      .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
    const fallbackMeta = (post.meta_description || post.excerpt || post.title || "").trim();
    if (existing.rows.length > 0) {
      // One-time verified corrections (v6 marker): refresh EFCC/FRSC status
      // pages in place, same slug, so live truth matches static data.
      if (
        canonicalSlug === "efcc-recruitment-shortlist-status-2026" ||
        canonicalSlug === "frsc-recruitment-shortlist-training-status-2026"
      ) {
        await client
          .execute({
            sql: "UPDATE blog_posts SET title = ?, excerpt = ?, body = ?, content = ?, meta_description = ?, updated_at = ? WHERE slug = ?",
            args: [post.title, post.excerpt || "", post.content || "", post.content || "", fallbackMeta, nowIso(), canonicalSlug],
          })
          .catch(() => undefined);
      }
      const curMeta = String(existing.rows[0].meta_description || "").trim();
      if (!curMeta && fallbackMeta) {
        await client
          .execute({
            sql: "UPDATE blog_posts SET meta_description = ? WHERE id = ? AND (meta_description IS NULL OR meta_description = '')",
            args: [fallbackMeta, Number(existing.rows[0].id)],
          })
          .then((res) => {
            if (Number(res.rowsAffected || 0) > 0) counts.metaBackfilled++;
          })
          .catch(() => undefined);
      }
      continue;
    }

    const now = nowIso();
    const published = post.published_date || now;
    await client
      .execute({
        sql: `INSERT INTO blog_posts (
                title, slug, excerpt, category, author, read_time, is_published,
                created_at, updated_at, body, meta_description, published_date,
                reading_time, content
              ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(slug) DO NOTHING`,
        args: [
          post.title,
          canonicalSlug,
          post.excerpt || "",
          post.category || "recruitment",
          post.author || "Shamsuddeen Yusuf",
          post.readTime || "5 min read",
          published,
          now,
          post.content || "",
          fallbackMeta,
          published,
          5,
          post.content || "",
        ],
      })
      .then((res) => {
        if (Number(res.rowsAffected || 0) > 0) counts.blogInserted++;
      })
      .catch(() => undefined);
  }

  // 4. Backfill canonical blog covers -> media_assets + blog_posts.cover_image_url (skip aliases & custom /api/v1/media/)
  const blogCoverRows = await client
    .execute("SELECT slug, cover_image_url FROM blog_posts")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const blogCoverBySlug = new Map<string, string>();
  for (const row of blogCoverRows.rows as Array<Record<string, unknown>>) {
    const s = String(row.slug || "").trim();
    if (s) blogCoverBySlug.set(s, String(row.cover_image_url || ""));
  }
  for (const [slug, entry] of Object.entries(BLOG_COVER_ENTRIES)) {
    if (BLOG_SLUG_REDIRECTS[slug]) continue; // store canonical asset once cleanly
    const existing = await getMedia("blog-cover", slug);
    const currentPostCover = blogCoverBySlug.get(slug) || "";
    const postParsed = parseMediaUrl(currentPostCover);
    if (
      !existing &&
      postParsed &&
      postParsed.kind === "blog-cover" &&
      postParsed.ownerKey !== slug &&
      (await getMedia("blog-cover", postParsed.ownerKey))
    ) {
      continue; // Canonical blog post already has an active /api/v1/media/ cover; do not create unused duplicate
    }
    let url = mediaUrl("blog-cover", slug);
    let coverAvailable = Boolean(existing);
    if (!existing) {
      const b64 = await loadPublicAssetAsBase64(`/blog/${entry.file}`);
      if (b64) {
        const asset = unwrapSvgIfRaster(b64);
        url = await storeMedia("blog-cover", slug, asset.mimeType, asset.dataBase64, {
          allowLegacyMigrationSvg: true,
          allowIdempotentExisting: true,
        });
        counts.blogCovers++;
        coverAvailable = true;
      }
    }
    if (coverAvailable) {
      await client
        .execute({
          sql: "UPDATE blog_posts SET cover_image_url = ? WHERE slug = ? AND (cover_image_url IS NULL OR cover_image_url = '' OR cover_image_url LIKE '/blog/%')",
          args: [url, slug],
        })
        .catch(() => undefined);
    }
  }

  return counts;
}

export const BACKFILL_V3_AGENCY_MARKER = "admin-system-v3-agency-profiles-and-hints";

export function resolveBackfillAgencyProfileDescription(row: {
  slug?: unknown;
  acronym?: unknown;
  name?: unknown;
}): string | null {
  const rawSlug = String(row.slug || "").trim();
  const rawAcronym = String(row.acronym || "").trim();
  const rawName = String(row.name || "").trim();
  const mappedLogoSlug = agencyLogoSlug(rawAcronym);
  const candidates = [
    normalizeAgencyProfileKey(rawSlug),
    normalizeAgencyProfileKey(rawAcronym),
    normalizeAgencyProfileKey(rawName),
    normalizeAgencyProfileKey(mappedLogoSlug),
  ].filter(Boolean);

  for (const key of candidates) {
    const match = AGENCY_PROFILE_ENTRIES[key];
    if (match && match.trim().length > 0) {
      return match.trim();
    }
  }
  return null;
}

export async function runAgencyProfilesAndHintsBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{
  descriptionsUpdated: number;
  darkChipUpdated: number;
  wideUpdated: number;
  rowsInspected: number;
}> {
  const stats = {
    descriptionsUpdated: 0,
    darkChipUpdated: 0,
    wideUpdated: 0,
    rowsInspected: 0,
  };

  const colRes = await dbClient
    .execute("PRAGMA table_info(agencies)")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const cols = new Set((colRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
  if (cols.size === 0) return stats;

  if (!cols.has("logo_needs_dark_chip")) {
    await dbClient.execute(
      "ALTER TABLE agencies ADD COLUMN logo_needs_dark_chip INTEGER NOT NULL DEFAULT 0",
    );
    cols.add("logo_needs_dark_chip");
  }
  if (!cols.has("logo_is_wide")) {
    await dbClient.execute(
      "ALTER TABLE agencies ADD COLUMN logo_is_wide INTEGER NOT NULL DEFAULT 0",
    );
    cols.add("logo_is_wide");
  }

  const agencyRows = await dbClient
    .execute(
      "SELECT id, name, acronym, slug, description, logo_url, logo_needs_dark_chip, logo_is_wide FROM agencies",
    )
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));

  const hasUpdatedAt = cols.has("updated_at");
  const stamp = nowIso();

  for (const row of agencyRows.rows as Array<Record<string, unknown>>) {
    stats.rowsInspected++;
    const id = Number(row.id);
    if (!Number.isFinite(id) || id <= 0) continue;

    const name = row.name ? String(row.name) : "";
    const acronym = row.acronym ? String(row.acronym) : "";
    const rowSlug = row.slug ? String(row.slug) : "";
    const currentDesc = String(row.description || "").trim();
    const logoUrl = String(row.logo_url || "").trim();

    const setParts: string[] = [];
    const args: Array<string | number> = [];

    // 1. Backfill curated description ONLY when empty/placeholder/templated (never overwrite custom copy)
    const profileDesc = resolveBackfillAgencyProfileDescription({
      slug: rowSlug,
      acronym,
      name,
    });
    if (
      profileDesc &&
      (!currentDesc || isTemplatedAgencyDescription(currentDesc, name, acronym)) &&
      profileDesc !== currentDesc
    ) {
      setParts.push("description = ?");
      args.push(profileDesc);
      stats.descriptionsUpdated++;
    }

    // 2. Backfill logo appearance hints for known legacy library marks without overriding explicit custom uploads
    const sAcronym = agencyLogoSlug(acronym);
    const sSlug = agencyLogoSlug(rowSlug);
    const isLibraryOrEmptyLogo =
      !logoUrl ||
      !logoUrl.includes("/api/v1/media/") ||
      (Boolean(sAcronym) && logoUrl.includes(`/api/v1/media/logo/${sAcronym}`)) ||
      (Boolean(sSlug) && logoUrl.includes(`/api/v1/media/logo/${sSlug}`));

    const currentDarkChip = Number(row.logo_needs_dark_chip || 0) === 1;
    const expectedDarkChip =
      isLibraryOrEmptyLogo &&
      (agencyLogoNeedsDarkChip(acronym) || agencyLogoNeedsDarkChip(rowSlug));
    if (!currentDarkChip && expectedDarkChip) {
      setParts.push("logo_needs_dark_chip = ?");
      args.push(1);
      stats.darkChipUpdated++;
    }

    const currentWide = Number(row.logo_is_wide || 0) === 1;
    const expectedWide = agencyLogoIsWide(acronym) || agencyLogoIsWide(rowSlug);
    if (!currentWide && expectedWide) {
      setParts.push("logo_is_wide = ?");
      args.push(1);
      stats.wideUpdated++;
    }

    if (setParts.length > 0) {
      if (hasUpdatedAt) {
        setParts.push("updated_at = ?");
        args.push(stamp);
      }
      args.push(id);
      await dbClient.execute({
        sql: `UPDATE agencies SET ${setParts.join(", ")} WHERE id = ?`,
        args,
      });
    }
  }

  return stats;
}

export const BACKFILL_V4_STATUS_HUBS_MARKER = "admin-system-v4-agency-status-hubs";
export const BACKFILL_V5_LOGO_COVER_MARKER = "admin-system-v5-logo-cover-fill";

const SEEDED_HUB_AGENCIES = [
  {
    slug: "kaduna-subeb",
    name: "Kaduna State Universal Basic Education Board",
    acronym: "Kaduna SUBEB",
    category: "Education",
    description:
      AGENCY_PROFILE_ENTRIES["kaduna-subeb"] ||
      "Manages public primary and basic education schools across Kaduna State. Recruits Assistant Education Officers (GL07), Education Officers II (GL08) and Education Officers I (GL09).",
    officialDomains: ["portal.subeb.kdsg.gov.ng", "subeb.kdsg.gov.ng"],
    portalName: "Kaduna SUBEB Recruitment Portal",
    portalUrl: "https://portal.subeb.kdsg.gov.ng",
    portalLocationState: "Kaduna",
    vettedScore: 95,
    logoUrl: "/agencies/kaduna-subeb.svg",
    logoIsWide: true,
  },
  {
    // Cutover stage 2 (24 Dec 2026): NASIMS was the only status hub
    // with no DB agency row, rendered from a static fallback. Seed the
    // row (insert-missing-only) so the static path can be deleted.
    // NSIPA is the parent agency; logo asset already in media library.
    slug: "nasims",
    name: "National Social Investment Management System (NASIMS)",
    acronym: "NASIMS",
    category: "Federal Government",
    description:
      "NASIMS was the beneficiary portal for earlier N-Power cohorts. NSIPA is the parent agency to check for any new intake notice.",
    officialDomains: ["nsipa.gov.ng"],
    portalName: "NSIPA Official Website",
    portalUrl: "https://nsipa.gov.ng",
    portalLocationState: "",
    vettedScore: 90,
    logoUrl: "/api/v1/media/logo/nasims",
    logoIsWide: false,
  },
] as const;

export async function runStatusHubsBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{
  hubsInserted: number;
  agenciesSeeded: number;
  agenciesLinked: number;
  hubsTotal: number;
}> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS agency_status_hubs (
    id integer PRIMARY KEY AUTOINCREMENT,
    agency_id integer REFERENCES agencies(id) ON DELETE SET NULL,
    agency_slug text NOT NULL UNIQUE,
    checked_date text NOT NULL,
    checked_label text NOT NULL,
    headline text NOT NULL,
    summary text NOT NULL,
    last_exercise text NOT NULL DEFAULT '',
    official_portal_label text NOT NULL DEFAULT '',
    official_portal_url text NOT NULL DEFAULT '',
    how_to_check text NOT NULL DEFAULT '',
    warning text NOT NULL DEFAULT '',
    next_step text NOT NULL DEFAULT '',
    applications_open integer NOT NULL DEFAULT 0,
    fee_answer text,
    status_heading text,
    candidate_hub integer NOT NULL DEFAULT 0,
    candidate_alert_heading text,
    candidate_alert_text text,
    portal_safety_text text,
    closing_safety_text text,
    seo_title text,
    seo_description text,
    guide_links_json text NOT NULL DEFAULT '[]',
    key_dates_json text NOT NULL DEFAULT '[]',
    fees_json text NOT NULL DEFAULT '[]',
    official_links_json text NOT NULL DEFAULT '[]',
    steps_json text NOT NULL DEFAULT '[]',
    cover_image text,
    cover_alt text,
    faqs_json text NOT NULL DEFAULT '[]',
    related_slugs_json text NOT NULL DEFAULT '[]',
    is_active integer NOT NULL DEFAULT 1,
    updated_by text NOT NULL DEFAULT 'System',
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);

  const stamp = nowIso();
  let agenciesSeeded = 0;

  // Seed curated status-hub agencies (e.g. kaduna-subeb) ONLY if absent; never overwrite Admin edits.
  const agencyColsRes = await dbClient
    .execute("PRAGMA table_info(agencies)")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const agencyCols = new Set(
    (agencyColsRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")),
  );
  if (agencyCols.size > 0) {
    const portalsTableRes = await dbClient
      .execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'portals' LIMIT 1")
      .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
    const hasPortalsTable = portalsTableRes.rows.length > 0;

    for (const seedAgency of SEEDED_HUB_AGENCIES) {
      const existingAgencyRes = await dbClient
        .execute({
          sql: "SELECT id FROM agencies WHERE LOWER(slug) = LOWER(?) LIMIT 1",
          args: [seedAgency.slug],
        })
        .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));

      let seededAgencyId: number | null = existingAgencyRes.rows[0]
        ? Number((existingAgencyRes.rows[0] as { id?: unknown }).id)
        : null;

      if (seededAgencyId == null) {
        const cols: string[] = [
          "name",
          "acronym",
          "slug",
          "official_domains",
          "category",
          "description",
          "is_active",
        ];
        const args: Array<string | number> = [
          seedAgency.name,
          seedAgency.acronym,
          seedAgency.slug,
          JSON.stringify(seedAgency.officialDomains),
          seedAgency.category,
          seedAgency.description,
          1,
        ];
        if (agencyCols.has("logo_url")) {
          cols.push("logo_url");
          args.push(seedAgency.logoUrl);
        }
        if (agencyCols.has("logo_is_wide")) {
          cols.push("logo_is_wide");
          args.push(seedAgency.logoIsWide ? 1 : 0);
        }
        if (agencyCols.has("vetted_score")) {
          cols.push("vetted_score");
          args.push(seedAgency.vettedScore);
        }
        if (agencyCols.has("created_at")) {
          cols.push("created_at");
          args.push(stamp);
        }
        if (agencyCols.has("updated_at")) {
          cols.push("updated_at");
          args.push(stamp);
        }
        // Production agencies table has NOT NULL columns the code schema
        // leaves nullable (e.g. logo_url). Fill any remaining NOT NULL
        // column without a default so seeding cannot fail on schema drift.
        for (const col of agencyColsRes.rows as Array<{
          name?: unknown;
          type?: unknown;
          notnull?: unknown;
          dflt_value?: unknown;
          pk?: unknown;
        }>) {
          const colName = String(col.name || "");
          if (
            !colName ||
            cols.includes(colName) ||
            Number(col.pk || 0) > 0 ||
            Number(col.notnull || 0) === 0 ||
            col.dflt_value != null
          ) {
            continue;
          }
          cols.push(colName);
          args.push(/INT|REAL|NUM/i.test(String(col.type || "")) ? 0 : "");
        }
        const placeholders = cols.map(() => "?").join(", ");
        const insRes = await dbClient.execute({
          sql: `INSERT INTO agencies (${cols.join(", ")}) VALUES (${placeholders}) ON CONFLICT(slug) DO NOTHING`,
          args,
        });
        if (Number(insRes.rowsAffected || 0) > 0) {
          agenciesSeeded++;
        }
        const lookupRes = await dbClient.execute({
          sql: "SELECT id FROM agencies WHERE LOWER(slug) = LOWER(?) LIMIT 1",
          args: [seedAgency.slug],
        });
        seededAgencyId = lookupRes.rows[0]
          ? Number((lookupRes.rows[0] as { id?: unknown }).id)
          : null;
      }

      if (seededAgencyId != null && agencyCols.has("logo_url")) {
        // Fill only an empty logo (never overwrite an Admin upload) and
        // mark the wide wordmark so it renders readable.
        const wideSet = agencyCols.has("logo_is_wide")
          ? ", logo_is_wide = 1"
          : "";
        await dbClient
          .execute({
            sql: `UPDATE agencies SET logo_url = ?${wideSet} WHERE id = ? AND (logo_url IS NULL OR TRIM(logo_url) = '')`,
            args: [seedAgency.logoUrl, seededAgencyId],
          })
          .catch(() => undefined);
      }

      if (hasPortalsTable && seededAgencyId != null) {
        const existingPortals = await dbClient
          .execute({
            sql: "SELECT id FROM portals WHERE agency_id = ? LIMIT 1",
            args: [seededAgencyId],
          })
          .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
        if (existingPortals.rows.length === 0) {
          await dbClient
            .execute({
              sql: `INSERT INTO portals (
                      name, url, scrape_method, check_interval_minutes, is_active,
                      status, last_checked_at, last_successful_check_at, last_change_detected_at,
                      consecutive_failures, uptime_percentage, notes, created_at, updated_at,
                      agency_id, confidence, country, health_status, poll_interval,
                      priority, response_time_ms, tags, location_state
                    ) VALUES (
                      ?, ?, 'REQUESTS', 30, 1,
                      'unknown', '', '', '',
                      0, 0, '', ?, ?,
                      ?, 0, 'NG', 'UNKNOWN', 30,
                      'MEDIUM', 0, '[]', ?
                    )`,
              args: [
                seedAgency.portalName,
                seedAgency.portalUrl,
                stamp,
                stamp,
                seededAgencyId,
                seedAgency.portalLocationState,
              ],
            })
            .catch(() => undefined);
        }
      }
    }
  }

  const agenciesRes = await dbClient
    .execute("SELECT id, slug FROM agencies")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const agencyIdBySlug = new Map<string, number>();
  for (const row of agenciesRes.rows as Array<Record<string, unknown>>) {
    const s = String(row.slug || "").trim().toLowerCase();
    const id = Number(row.id);
    if (s && Number.isFinite(id) && id > 0) {
      agencyIdBySlug.set(s, id);
    }
  }

  const existingHubsRes = await dbClient
    .execute("SELECT id, agency_id, agency_slug FROM agency_status_hubs")
    .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  const existingHubBySlug = new Map<string, { id: number; agencyId: number | null }>();
  for (const row of existingHubsRes.rows as Array<Record<string, unknown>>) {
    const s = String(row.agency_slug || "").trim().toLowerCase();
    const id = Number(row.id);
    if (s && Number.isFinite(id) && id > 0) {
      existingHubBySlug.set(s, {
        id,
        agencyId: row.agency_id != null ? Number(row.agency_id) : null,
      });
    }
  }

  const entries = Object.entries(AGENCY_STATUS_UPDATE_ENTRIES);
  let hubsInserted = 0;
  let agenciesLinked = 0;

  for (const [rawSlug, hub] of entries) {
    const slug = rawSlug.trim().toLowerCase();
    if (!slug) continue;
    const matchedAgencyId = agencyIdBySlug.get(slug) ?? null;
    const existing = existingHubBySlug.get(slug);
    if (existing) {
      // Never overwrite Admin edits on existing status hubs; only link newly matched agency_id when null.
      if (existing.agencyId == null && matchedAgencyId != null) {
        await dbClient.execute({
          sql: "UPDATE agency_status_hubs SET agency_id = ? WHERE id = ? AND agency_id IS NULL",
          args: [matchedAgencyId, existing.id],
        });
        agenciesLinked++;
      }
      if (hub.coverImage) {
        await dbClient
          .execute({
            sql: "UPDATE agency_status_hubs SET cover_image = ?, cover_alt = COALESCE(NULLIF(TRIM(cover_alt), ''), ?) WHERE id = ? AND (cover_image IS NULL OR TRIM(cover_image) = '')",
            args: [hub.coverImage, hub.coverAlt ?? null, existing.id],
          })
          .catch(() => undefined);
      }
      continue;
    }

    const res = await dbClient.execute({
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
              1, 'migration:v4-status-hubs', ?, ?
            ) ON CONFLICT(agency_slug) DO NOTHING`,
      args: [
        matchedAgencyId,
        slug,
        hub.checkedDate,
        hub.checkedLabel,
        hub.headline,
        hub.summary,
        hub.lastExercise,
        hub.officialPortalLabel,
        hub.officialPortalUrl,
        hub.howToCheck,
        hub.warning,
        hub.nextStep,
        hub.applicationsOpen ? 1 : 0,
        hub.feeAnswer ?? null,
        hub.statusHeading ?? null,
        hub.candidateHub ? 1 : 0,
        hub.candidateAlertHeading ?? null,
        hub.candidateAlertText ?? null,
        hub.portalSafetyText ?? null,
        hub.closingSafetyText ?? null,
        hub.seoTitle ?? null,
        hub.seoDescription ?? null,
        JSON.stringify(hub.guideLinks ?? []),
        JSON.stringify(hub.keyDates ?? []),
        JSON.stringify(hub.fees ?? []),
        JSON.stringify(hub.officialLinks ?? []),
        JSON.stringify(hub.steps ?? []),
        hub.coverImage ?? null,
        hub.coverAlt ?? null,
        JSON.stringify(hub.faqs ?? []),
        JSON.stringify(RELATED_AGENCY_STATUS_SLUGS[slug] ?? []),
        stamp,
        stamp,
      ],
    });
    if (Number(res.rowsAffected || 0) > 0) {
      hubsInserted++;
    }
  }

  return {
    hubsInserted,
    agenciesSeeded,
    agenciesLinked,
    hubsTotal: entries.length,
  };
}

export const BACKFILL_V6_CMS_PAGES_MARKER = "admin-system-v6-cms-pages";

export async function runCmsPagesBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{
  inserted: number;
  total: number;
}> {
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS cms_pages (
    id integer PRIMARY KEY AUTOINCREMENT,
    page_key text NOT NULL UNIQUE,
    page_type text NOT NULL DEFAULT 'page',
    route_path text NOT NULL DEFAULT '/',
    nav_label text NOT NULL DEFAULT '',
    eyebrow text NOT NULL DEFAULT '',
    headline text NOT NULL DEFAULT '',
    subtitle text NOT NULL DEFAULT '',
    seo_title text NOT NULL DEFAULT '',
    seo_description text NOT NULL DEFAULT '',
    content_json text NOT NULL DEFAULT '{}',
    is_active integer NOT NULL DEFAULT 1,
    checked_date text NOT NULL DEFAULT '',
    updated_by text NOT NULL DEFAULT 'System',
    created_at text NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at text NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_cms_pages_key ON cms_pages(page_key)");
  await dbClient.execute("CREATE INDEX IF NOT EXISTS idx_cms_pages_type_active ON cms_pages(page_type, is_active, page_key)");

  const stamp = nowIso();
  let inserted = 0;
  for (const page of ALL_DEFAULT_CMS_PAGES) {
    const res = await dbClient.execute({
      sql: `INSERT INTO cms_pages (
              page_key, page_type, route_path, nav_label, eyebrow,
              headline, subtitle, seo_title, seo_description, content_json,
              is_active, checked_date, updated_by, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(page_key) DO NOTHING`,
      args: [
        page.pageKey,
        page.pageType,
        page.routePath,
        page.navLabel,
        page.eyebrow,
        page.headline,
        page.subtitle,
        page.seoTitle,
        page.seoDescription,
        JSON.stringify(page.content ?? {}),
        page.isActive ? 1 : 0,
        page.checkedDate || "",
        "migration:v6-cms-pages",
        stamp,
        stamp,
      ],
    });
    if (Number(res.rowsAffected || 0) > 0) {
      inserted++;
    }
  }

  return {
    inserted,
    total: ALL_DEFAULT_CMS_PAGES.length,
  };
}

export const BACKFILL_V8_JAMB_MOCK_CLOSED_MARKER = "admin-system-v8-jamb-mock-closed-2026-12-21";

// JAMB mock selection closed 20 Dec 2026. The status hub row in the
// database wins over the code fallback, so refresh that one row from
// the checked code entry, but only while it still carries the stale
// 19 Dec 2026 check. A later Admin edit (newer checked_date) is
// never overwritten.
export async function runJambMockClosedBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{ updated: number }> {
  return runStatusHubRefreshBackfill("jamb", "2026-12-19", "migration:v8-jamb-mock-closed", dbClient);
}

export async function runStatusHubRefreshBackfill(
  slug: string,
  staleCheckedDate: string,
  updatedBy: string,
  dbClient: Pick<Client, "execute"> = client,
): Promise<{ updated: number }> {
  const hub = AGENCY_STATUS_UPDATE_ENTRIES[slug];
  if (!hub) return { updated: 0 };
  const stamp = nowIso();
  const res = await dbClient.execute({
    sql: `UPDATE agency_status_hubs SET
            checked_date = ?, checked_label = ?, headline = ?, summary = ?,
            last_exercise = ?, official_portal_label = ?, official_portal_url = ?,
            how_to_check = ?, warning = ?, next_step = ?, applications_open = ?,
            fee_answer = ?, status_heading = ?, candidate_hub = ?,
            candidate_alert_heading = ?, candidate_alert_text = ?,
            portal_safety_text = ?, closing_safety_text = ?, seo_title = ?,
            seo_description = ?, guide_links_json = ?, key_dates_json = ?,
            fees_json = ?, official_links_json = ?, steps_json = ?,
            cover_image = COALESCE(NULLIF(TRIM(cover_image), ''), ?),
            cover_alt = COALESCE(NULLIF(TRIM(cover_alt), ''), ?),
            faqs_json = ?, related_slugs_json = ?,
            updated_by = ?, updated_at = ?
          WHERE LOWER(agency_slug) = ? AND checked_date <= ?`,
    args: [
      hub.checkedDate, hub.checkedLabel, hub.headline, hub.summary,
      hub.lastExercise, hub.officialPortalLabel, hub.officialPortalUrl,
      hub.howToCheck, hub.warning, hub.nextStep, hub.applicationsOpen ? 1 : 0,
      hub.feeAnswer ?? null, hub.statusHeading ?? null, hub.candidateHub ? 1 : 0,
      hub.candidateAlertHeading ?? null, hub.candidateAlertText ?? null,
      hub.portalSafetyText ?? null, hub.closingSafetyText ?? null,
      hub.seoTitle ?? null, hub.seoDescription ?? null,
      JSON.stringify(hub.guideLinks ?? []), JSON.stringify(hub.keyDates ?? []),
      JSON.stringify(hub.fees ?? []), JSON.stringify(hub.officialLinks ?? []),
      JSON.stringify(hub.steps ?? []), hub.coverImage ?? null,
      hub.coverAlt ?? null, JSON.stringify(hub.faqs ?? []),
      JSON.stringify(RELATED_AGENCY_STATUS_SLUGS[slug] ?? []), updatedBy, stamp, slug, staleCheckedDate,
    ],
  }).catch(() => ({ rowsAffected: 0 }));
  return { updated: Number(res.rowsAffected || 0) };
}

export const BACKFILL_V9_PAGE_AUDIT_MARKER = "admin-system-v9-page-audit-2026-12-21";

// 21 Dec 2026 full sitemap audit fixes: Kaduna SUBEB hub still said
// checked 19/20 Dec and "opens" after the portal opened; About,
// Privacy and Terms shared one generic meta description. Guarded:
// only stale/generic rows refresh, Admin edits are never overwritten.
export async function runPageAuditFixesBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{ subeb: number; cmsSeo: number }> {
  const subeb = await runStatusHubRefreshBackfill(
    "kaduna-subeb", "2026-12-20", "migration:v9-page-audit", dbClient,
  );
  let cmsSeo = 0;
  for (const page of ALL_DEFAULT_CMS_PAGES) {
    if (!["about", "privacy", "terms"].includes(page.pageKey)) continue;
    const res = await dbClient.execute({
      sql: `UPDATE cms_pages SET seo_description = ?, updated_by = 'migration:v9-page-audit', updated_at = ?
            WHERE page_key = ? AND seo_description LIKE 'RecruitmentAlert is not a government site%'`,
      args: [page.seoDescription, nowIso(), page.pageKey],
    }).catch(() => ({ rowsAffected: 0 }));
    cmsSeo += Number(res.rowsAffected || 0);
  }
  return { subeb: subeb.updated, cmsSeo };
}

export const BACKFILL_V10_GSC_LINK_MARKER = "admin-system-v10-gsc-link-2026-12-21";
export const BACKFILL_V11_NYSC_NAME_NOT_FOUND_MARKER = "admin-system-v11-nysc-name-not-found-2026-12-21";

export const BACKFILL_V12_NYSC_GUIDE_LINK_MARKER = "admin-system-v12-nysc-guide-link-2026-12-21";

export const BACKFILL_V13_CUTOVER_STAGE2_MARKER = "admin-system-v13-cutover-stage2-nasims-descriptions-2026-12-24";

export const BACKFILL_V14_NASIMS_LOGO_MEDIA_MARKER = "admin-system-v14-nasims-logo-media-url-2026-12-24";

// Append the NYSC name-not-found guide to the NYSC status hub guide
// links in the database (the DB row wins over the code fallback).
// Append-only: existing links and hub fields are untouched.
export async function runNyscGuideLinkBackfill(
  dbClient: Pick<Client, "execute"> = client,
): Promise<{ updated: number }> {
  const slug = "nysc-name-not-found-on-senate-list-what-to-do";
  const res = await dbClient.execute({
    sql: "SELECT guide_links_json FROM agency_status_hubs WHERE LOWER(agency_slug) = 'nysc' LIMIT 1",
    args: [],
  }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
  if (res.rows.length === 0) return { updated: 0 };
  let links: Array<{ slug: string; label: string }> = [];
  try { links = JSON.parse(String((res.rows[0] as any).guide_links_json || "[]")); } catch { links = []; }
  if (!Array.isArray(links) || links.some((l) => l?.slug === slug)) return { updated: 0 };
  const senateIdx = links.findIndex((l) => l?.slug === "nysc-senate-list-call-up-letter-how-to-check");
  const entry = { slug, label: "Name not found on senate list: what to do" };
  if (senateIdx >= 0) links.splice(senateIdx + 1, 0, entry); else links.push(entry);
  const upd = await dbClient.execute({
    sql: "UPDATE agency_status_hubs SET guide_links_json = ?, updated_at = ? WHERE LOWER(agency_slug) = 'nysc'",
    args: [JSON.stringify(links), nowIso()],
  }).catch(() => ({ rowsAffected: 0 }));
  return { updated: Number((upd as any).rowsAffected || 0) };
}
export async function runGscLinkFixBackfill(dbClient: Pick<Client, "execute"> = client) {
  const res = await dbClient.execute({
    sql: `UPDATE blog_posts SET content = REPLACE(content, '(/jobs/0037-GA)', '(/jobs/fuhso-otukpo-recruitment-2026-0037-ga)'), body = REPLACE(body, '(/jobs/0037-GA)', '(/jobs/fuhso-otukpo-recruitment-2026-0037-ga)'), updated_at = ?
          WHERE content LIKE '%(/jobs/0037-GA)%'`,
    args: [nowIso()],
  }).catch(() => ({ rowsAffected: 0 }));
  return { blogLinks: Number(res.rowsAffected || 0) };
}

/**
 * Every one-time marker ensureContentMigrated checks, including job-fact
 * corrections. Cold-start fast path: one SELECT for all markers; when every
 * marker is present the schema ensures, corrections and backfills are all
 * already applied, so skip their ~16 sequential Turso round trips on the
 * first request of every cold instance. Any missing marker (new backfill
 * deploy) or unreadable table (fresh DB) falls through to the full path.
 */
export const CONTENT_MIGRATION_MARKERS = [
  MIGRATION_NAME,
  BACKFILL_V2_MARKER,
  BACKFILL_V3_AGENCY_MARKER,
  BACKFILL_V4_STATUS_HUBS_MARKER,
  BACKFILL_V5_LOGO_COVER_MARKER,
  BACKFILL_V6_CMS_PAGES_MARKER,
  BACKFILL_V8_JAMB_MOCK_CLOSED_MARKER,
  BACKFILL_V9_PAGE_AUDIT_MARKER,
  BACKFILL_V10_GSC_LINK_MARKER,
  BACKFILL_V11_NYSC_NAME_NOT_FOUND_MARKER,
  BACKFILL_V12_NYSC_GUIDE_LINK_MARKER,
  BACKFILL_V13_CUTOVER_STAGE2_MARKER,
  BACKFILL_V14_NASIMS_LOGO_MEDIA_MARKER,
  ...jobFactCorrections.map((correction) => correction.version),
] as const;

async function readAppliedContentMarkers(): Promise<Map<string, string> | null> {
  try {
    const placeholders = CONTENT_MIGRATION_MARKERS.map(() => "?").join(",");
    const res = await client.execute({
      sql: `SELECT name, detail FROM content_migrations WHERE name IN (${placeholders})`,
      args: [...CONTENT_MIGRATION_MARKERS],
    });
    return new Map(
      res.rows.map((row) => [String((row as any).name), String((row as any).detail || "")]),
    );
  } catch {
    return null;
  }
}

export function ensureContentMigrated(_origin?: string): Promise<{ migrated: boolean; detail: string }> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const appliedMarkers = await readAppliedContentMarkers();
      if (
        appliedMarkers &&
        CONTENT_MIGRATION_MARKERS.every((marker) => appliedMarkers.has(marker))
      ) {
        return {
          migrated: false,
          detail: appliedMarkers.get(MIGRATION_NAME) || "already applied",
        };
      }
      await ensureContentSchema();
      await applyJobFactCorrections();
      const done = await client.execute({
        sql: "SELECT name, detail FROM content_migrations WHERE name = ? LIMIT 1",
        args: [MIGRATION_NAME],
      }).catch(() => ({ rows: [] as any[] }));
      let detail = "";
      let migrated = false;
      if (done.rows.length > 0) {
        detail = String((done.rows[0] as any).detail || "already applied");
      } else {
        detail = await runMigration();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [MIGRATION_NAME, detail, nowIso()],
        });
        migrated = true;
      }

      const v2Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V2_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v2Ran = false;
      if (v2Done.rows.length === 0) {
        const v2Counts = await runCoversAndBlogsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V2_MARKER, JSON.stringify(v2Counts), nowIso()],
        });
        v2Ran = true;
      }

      const v3Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V3_AGENCY_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v3Ran = false;
      if (v3Done.rows.length === 0) {
        const v3Counts = await runAgencyProfilesAndHintsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V3_AGENCY_MARKER, JSON.stringify(v3Counts), nowIso()],
        });
        v3Ran = true;
      }

      const v4Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V4_STATUS_HUBS_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v4Ran = false;
      if (v4Done.rows.length === 0) {
        const v4Counts = await runStatusHubsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V4_STATUS_HUBS_MARKER, JSON.stringify(v4Counts), nowIso()],
        });
        v4Ran = true;
      }

      const v5Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V5_LOGO_COVER_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v5Ran = false;
      if (v5Done.rows.length === 0) {
        // Idempotent empty-only fill: Kaduna SUBEB official logo and
        // status-hub covers (e.g. INEC) added after the v4 backfill.
        const v5Counts = await runStatusHubsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V5_LOGO_COVER_MARKER, JSON.stringify(v5Counts), nowIso()],
        });
        v5Ran = true;
      }

      const v6Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V6_CMS_PAGES_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v6Ran = false;
      if (v6Done.rows.length === 0) {
        const v6Counts = await runCmsPagesBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V6_CMS_PAGES_MARKER, JSON.stringify(v6Counts), nowIso()],
        });
        v6Ran = true;
      }

      const v8Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V8_JAMB_MOCK_CLOSED_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v8Ran = false;
      if (v8Done.rows.length === 0) {
        const v8Counts = await runJambMockClosedBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V8_JAMB_MOCK_CLOSED_MARKER, JSON.stringify(v8Counts), nowIso()],
        });
        v8Ran = true;
      }

      const v9Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V9_PAGE_AUDIT_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v9Ran = false;
      if (v9Done.rows.length === 0) {
        const v9Counts = await runPageAuditFixesBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V9_PAGE_AUDIT_MARKER, JSON.stringify(v9Counts), nowIso()],
        });
        v9Ran = true;
      }

      const v10Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V10_GSC_LINK_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v10Ran = false;
      if (v10Done.rows.length === 0) {
        const v10Counts = await runGscLinkFixBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V10_GSC_LINK_MARKER, JSON.stringify(v10Counts), nowIso()],
        });
        v10Ran = true;
      }

      const v11Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V11_NYSC_NAME_NOT_FOUND_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v11Ran = false;
      if (v11Done.rows.length === 0) {
        // Insert-missing-only: NYSC name-not-found guide added to
        // static blog data after the v2 backfill already applied.
        const v11Counts = await runCoversAndBlogsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V11_NYSC_NAME_NOT_FOUND_MARKER, JSON.stringify(v11Counts), nowIso()],
        });
        v11Ran = true;
      }

      const v12Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V12_NYSC_GUIDE_LINK_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v12Ran = false;
      if (v12Done.rows.length === 0) {
        const v12Counts = await runNyscGuideLinkBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V12_NYSC_GUIDE_LINK_MARKER, JSON.stringify(v12Counts), nowIso()],
        });
        v12Ran = true;
      }

      const v13Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V13_CUTOVER_STAGE2_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v13Ran = false;
      if (v13Done.rows.length === 0) {
        // Cutover stage 2: seed NASIMS agency row + link its status hub,
        // and backfill templated agency descriptions (Zamfara) from the
        // profile registry before runtime stops consulting it.
        const hubCounts = await runStatusHubsBackfill();
        const profileCounts = await runAgencyProfilesAndHintsBackfill();
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V13_CUTOVER_STAGE2_MARKER, JSON.stringify({ hubCounts, profileCounts }), nowIso()],
        });
        v13Ran = true;
      }

      const v14Done = await client.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [BACKFILL_V14_NASIMS_LOGO_MEDIA_MARKER],
      }).catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
      let v14Ran = false;
      if (v14Done.rows.length === 0) {
        // Stage 3 follow-up: NASIMS row seeded with the static file
        // path; point it at its DB media asset like every other agency.
        const res = await client.execute({
          sql: "UPDATE agencies SET logo_url = '/api/v1/media/logo/nasims', updated_at = ? WHERE slug = 'nasims' AND logo_url = '/agencies/nasims.svg'",
          args: [nowIso()],
        }).catch(() => ({ rowsAffected: 0 }));
        await client.execute({
          sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
          args: [BACKFILL_V14_NASIMS_LOGO_MEDIA_MARKER, JSON.stringify({ updated: Number((res as any).rowsAffected || 0) }), nowIso()],
        });
        v14Ran = true;
      }

      if (migrated || v2Ran || !(await mediaStorage.isReconciled())) {
        await mediaStorage.reconcileUsages();
      }
      if (migrated) {
        await redirectManager.ensureLegacySeeded("system:content-migration").catch(() => undefined);
      }
      return { migrated: migrated || v2Ran || v3Ran || v4Ran || v5Ran || v6Ran || v8Ran || v9Ran || v10Ran || v11Ran || v12Ran || v13Ran || v14Ran, detail };
    })().catch((err) => {
      // Never let a migration failure take the site down; the legacy
      // code fallbacks keep serving, and the next request retries.
      migrationPromise = null;
      console.warn("Content migration failed (will retry):", err);
      return { migrated: false, detail: `failed: ${err?.message || err}` };
    });
  }
  return migrationPromise;
}
