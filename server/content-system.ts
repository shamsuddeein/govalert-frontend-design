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
import { client } from "../db/index";
import { redirectManager } from "./redirects-instance";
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

// ─── Historical content-migration markers ──────────────────────────
// Names of one-time migrations/backfills applied before stage 4b.
// Kept so the cold-start fast path still recognises a fully
// migrated production database in one SELECT. The backfill code
// itself is deleted; a database missing markers only gets schema
// ensures plus marker rows, never re-seeded content.
export const MIGRATION_NAME = "admin-system-v1";
export const BACKFILL_V2_MARKER = "admin-system-v7-ptdf-grant-2026-12-20";
export const BACKFILL_V3_AGENCY_MARKER = "admin-system-v3-agency-profiles-and-hints";
export const BACKFILL_V4_STATUS_HUBS_MARKER = "admin-system-v4-agency-status-hubs";
export const BACKFILL_V5_LOGO_COVER_MARKER = "admin-system-v5-logo-cover-fill";
export const BACKFILL_V6_CMS_PAGES_MARKER = "admin-system-v6-cms-pages";
export const BACKFILL_V8_JAMB_MOCK_CLOSED_MARKER = "admin-system-v8-jamb-mock-closed-2026-12-21";
export const BACKFILL_V9_PAGE_AUDIT_MARKER = "admin-system-v9-page-audit-2026-12-21";
export const BACKFILL_V10_GSC_LINK_MARKER = "admin-system-v10-gsc-link-2026-12-21";
export const BACKFILL_V11_NYSC_NAME_NOT_FOUND_MARKER = "admin-system-v11-nysc-name-not-found-2026-12-21";
export const BACKFILL_V12_NYSC_GUIDE_LINK_MARKER = "admin-system-v12-nysc-guide-link-2026-12-21";
export const BACKFILL_V13_CUTOVER_STAGE2_MARKER = "admin-system-v13-cutover-stage2-nasims-descriptions-2026-12-24";
export const BACKFILL_V14_NASIMS_LOGO_MEDIA_MARKER = "admin-system-v14-nasims-logo-media-url-2026-12-24";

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
  "job-correction-0038-unizik-2026-12-20-v4",
] as const;

let migrationPromise: Promise<{ migrated: boolean; detail: string }> | null = null;

export function ensureContentMigrated(_origin?: string): Promise<{ migrated: boolean; detail: string }> {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      const placeholders = CONTENT_MIGRATION_MARKERS.map(() => "?").join(",");
      const applied = await client
        .execute({
          sql: `SELECT name, detail FROM content_migrations WHERE name IN (${placeholders})`,
          args: [...CONTENT_MIGRATION_MARKERS],
        })
        .catch(() => null);
      if (applied && applied.rows.length >= CONTENT_MIGRATION_MARKERS.length) {
        const detailRow = (applied.rows as Array<Record<string, unknown>>).find(
          (row) => String(row.name) === MIGRATION_NAME,
        );
        return { migrated: false, detail: String(detailRow?.detail || "already applied") };
      }
      await ensureContentSchema();
      if (!(await mediaStorage.isReconciled().catch(() => true))) {
        await mediaStorage.reconcileUsages().catch(() => undefined);
      }
      await redirectManager.ensureLegacySeeded("system:content-migration").catch(() => undefined);
      for (const marker of CONTENT_MIGRATION_MARKERS) {
        await client
          .execute({
            sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
            args: [marker, "stage4b schema-only ensure", nowIso()],
          })
          .catch(() => undefined);
      }
      return { migrated: true, detail: "schema ensured (seed layer retired stage 4b)" };
    })().catch((err) => {
      migrationPromise = null;
      console.warn("Content migration failed (will retry):", err);
      return { migrated: false, detail: `failed: ${err?.message || err}` };
    });
  }
  return migrationPromise;
}
