import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";

export const MEDIA_KINDS = ["logo", "job-cover", "blog-cover"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export type MediaEntityType = "alert" | "blog_post" | "agency" | "institution";
export type MediaUsageRole = "job_cover" | "blog_cover" | "agency_logo" | "institution_logo";
export type MediaVerificationStatus = "unverified" | "verified" | "rejected";

export const MAX_LOGO_BYTES = 250 * 1024; // 250 KB
export const MAX_MEDIA_BYTES = Math.floor(1.5 * 1024 * 1024); // 1.5 MB
export const MAX_LOGO_DIMENSION = 2048;
export const MAX_COVER_DIMENSION = 4096;

export const ALLOWED_UPLOAD_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export const MEDIA_RECONCILIATION_MARKER = "media-usages-reconciled-v1";

export type DbLike = Pick<Client, "execute" | "batch">;

export interface ValidatedImageUpload {
  ok: true;
  mimeType: string;
  dataBase64: string;
  byteSize: number;
  sha256: string;
  width: number;
  height: number;
}

export interface InvalidImageUpload {
  ok: false;
  error: string;
}

export type ImageValidationResult = ValidatedImageUpload | InvalidImageUpload;

export interface MediaStoredAsset {
  id: number;
  kind: MediaKind;
  ownerKey: string;
  url: string;
  mimeType: string;
  dataBase64: string;
  byteSize: number;
  sha256: string | null;
  width: number | null;
  height: number | null;
  altText: string | null;
  sourceUrl: string | null;
  verificationStatus: MediaVerificationStatus;
  uploadedBy: string | null;
  storageProvider: string;
  reconciledAt: string | null;
  deletedAt: string | null;
  deletedBy: string | null;
  deleteReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MediaAssetSummary extends Omit<MediaStoredAsset, "dataBase64"> {
  usageCount: number;
  isQuarantined: boolean;
  isReconciled: boolean;
  isOrphan: boolean;
}

export interface MediaPutInput {
  kind: MediaKind;
  ownerKey: string;
  mimeType: string;
  dataBase64: string;
  byteSize?: number;
  sha256?: string | null;
  width?: number | null;
  height?: number | null;
  altText?: string | null;
  sourceUrl?: string | null;
  verificationStatus?: MediaVerificationStatus;
  uploadedBy?: string | null;
  markReconciled?: boolean;
}

export interface MediaListFilter {
  kind?: MediaKind | "all";
  status?: "active" | "quarantined" | "orphans" | "unreconciled" | "all";
  search?: string;
  limit?: number;
  offset?: number;
}

export interface MediaListResult {
  results: MediaAssetSummary[];
  count: number;
  total: number;
  orphan_count: number;
  quarantined_count: number;
  unreconciled_count: number;
  reconciled: boolean;
}

export type MediaQuarantineResult =
  | { ok: true; asset: MediaAssetSummary }
  | {
      ok: false;
      status: 404 | 409;
      code: "NOT_FOUND" | "ALREADY_QUARANTINED" | "UNRECONCILED" | "IN_USE";
      error: string;
      usageCount?: number;
    };

export type MediaRestoreResult =
  | { ok: true; asset: MediaAssetSummary }
  | {
      ok: false;
      status: 404 | 409;
      code: "NOT_FOUND" | "NOT_QUARANTINED";
      error: string;
    };

export interface MediaReconciliationReport {
  reconciledAt: string;
  scannedEntities: number;
  recordedUsages: number;
  reconciledAssets: number;
  orphanAssets: number;
  brokenReferences: number;
}

export type MediaReplaceResult =
  | {
      ok: true;
      oldAsset: MediaAssetSummary;
      newAsset: MediaAssetSummary;
      updatedReferences: number;
      oldQuarantined: boolean;
    }
  | {
      ok: false;
      status: 400 | 404 | 409 | 500;
      error: string;
    };

/**
 * Provider-neutral media storage interface.
 * Gate 2 implements `TursoMediaStorageAdapter` only (no external paid providers).
 */
export interface MediaStorageAdapter {
  readonly providerName: string;
  put(input: MediaPutInput): Promise<MediaStoredAsset>;
  get(
    kind: string,
    ownerKey: string,
    options?: { includeQuarantined?: boolean },
  ): Promise<MediaStoredAsset | null>;
  getById(id: number, options?: { includeQuarantined?: boolean }): Promise<MediaStoredAsset | null>;
  list(filter?: MediaListFilter): Promise<MediaListResult>;
  quarantineById(id: number, actor: string, reason: string): Promise<MediaQuarantineResult>;
  quarantineByExactKey(
    kind: MediaKind,
    ownerKey: string,
    actor: string,
    reason: string,
  ): Promise<MediaQuarantineResult>;
  restoreById(id: number, actor: string): Promise<MediaRestoreResult>;
}

// ─── Exact Key / URL Helpers (NO Prefix / LIKE / Wildcard Matching) ───────────

export function isMediaKind(value: unknown): value is MediaKind {
  return typeof value === "string" && (MEDIA_KINDS as readonly string[]).includes(value);
}

export function buildMediaUrl(kind: MediaKind, key: string, version?: string | null): string {
  const base = `/api/v1/media/${kind}/${encodeURIComponent(key)}`;
  return version ? `${base}?v=${encodeURIComponent(version)}` : base;
}

export function isValidMediaOwnerKey(key: string): boolean {
  if (!key || key.length > 200) return false;
  if (key.includes("/") || key.includes("\\") || key.includes("..")) return false;
  for (let i = 0; i < key.length; i += 1) {
    const code = key.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return false;
  }
  return true;
}

/**
 * Parses an exact `/api/v1/media/<kind>/<ownerKey>[?v=...]` reference.
 * Returns null for external URLs, static `/agencies/*.svg` paths, or malformed paths.
 */
export function parseMediaUrl(
  rawUrl: string | null | undefined,
): { kind: MediaKind; ownerKey: string } | null {
  if (!rawUrl) return null;
  const trimmed = String(rawUrl).trim();
  if (!trimmed.startsWith("/api/v1/media/")) return null;
  const pathOnly = trimmed.split(/[?#]/, 1)[0];
  const rest = pathOnly.slice("/api/v1/media/".length);
  const slashIdx = rest.indexOf("/");
  if (slashIdx <= 0) return null;
  const rawKind = rest.slice(0, slashIdx);
  const rawKey = rest.slice(slashIdx + 1);
  if (!rawKey || rawKey.includes("/")) return null;
  let kind: string;
  let ownerKey: string;
  try {
    kind = decodeURIComponent(rawKind);
    ownerKey = decodeURIComponent(rawKey);
  } catch {
    return null;
  }
  if (!isMediaKind(kind) || !isValidMediaOwnerKey(ownerKey)) return null;
  return { kind, ownerKey };
}

/**
 * Builds literal equality matchers for `/api/v1/media/<kind>/<encodedKey>`
 * and `/api/v1/media/<kind>/<encodedKey>?...` using SQL `substr()` (zero `LIKE`
 * wildcards and immune to prefix collisions such as `0039-GA` vs `0039-GA-<hash>`
 * vs `00390-GA`).
 */
export function buildExactMediaUrlMatchers(kind: MediaKind, ownerKey: string): {
  exactBase: string;
  queryPrefix: string;
  queryPrefixLen: number;
} {
  const exactBase = `/api/v1/media/${kind}/${encodeURIComponent(ownerKey)}`;
  const queryPrefix = `${exactBase}?`;
  return { exactBase, queryPrefix, queryPrefixLen: queryPrefix.length };
}

function nowIso(): string {
  return new Date().toISOString();
}

function versionStamp(iso: string): string {
  return iso.replace(/[^0-9]/g, "").slice(0, 14);
}

// ─── Binary Magic-Byte, Dimension, SHA-256 & SVG Safety Validation ───────────

export function matchesImageMagicBytes(mimeType: string, buf: Buffer): boolean {
  if (mimeType === "image/png") {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mimeType === "image/jpeg") {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    const header = buf.subarray(0, 6).toString("ascii");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (mimeType === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

/**
 * Pure-Node image dimension parser for PNG, GIF, JPEG, and WebP binary headers.
 * Returns null if the binary header is truncated or malformed.
 */
export function parseImageDimensions(
  mimeType: string,
  buf: Buffer,
): { width: number; height: number } | null {
  if (mimeType === "image/png") {
    if (buf.length < 24) return null;
    if (buf.subarray(12, 16).toString("ascii") !== "IHDR") return null;
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (mimeType === "image/gif") {
    if (buf.length < 10) return null;
    const width = buf.readUInt16LE(6);
    const height = buf.readUInt16LE(8);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (mimeType === "image/jpeg") {
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
    let offset = 2;
    while (offset + 1 < buf.length) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      while (offset < buf.length && buf[offset] === 0xff) offset += 1;
      if (offset >= buf.length) break;
      const marker = buf[offset];
      offset += 1;
      // Standalone markers without length payload
      if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (offset + 2 > buf.length) break;
      const segLength = buf.readUInt16BE(offset);
      if (segLength < 2 || offset + segLength > buf.length) break;
      // Start of Frame (SOF) markers containing image dimensions
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof) {
        if (segLength < 7) return null;
        const height = buf.readUInt16BE(offset + 3);
        const width = buf.readUInt16BE(offset + 5);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      offset += segLength;
    }
    return null;
  }

  if (mimeType === "image/webp") {
    if (buf.length < 21) return null;
    const chunk = buf.subarray(12, 16).toString("ascii");
    if (chunk === "VP8X") {
      if (buf.length < 30) return null;
      const width = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
      const height = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8L") {
      if (buf.length < 25 || buf[20] !== 0x2f) return null;
      const bits = buf.readUInt32LE(21);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    if (chunk === "VP8 ") {
      if (buf.length < 30) return null;
      if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
      const width = buf.readUInt16LE(26) & 0x3fff;
      const height = buf.readUInt16LE(28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }
    return null;
  }

  return null;
}

/**
 * Rejects dangerous SVG constructs (scripts, event handlers, javascript: URIs,
 * foreignObject, embedded active elements, external href loads).
 */
export function validateSvgSafety(svgText: string): { ok: true } | { ok: false; error: string } {
  const raw = String(svgText || "");
  if (!raw.trim()) return { ok: false, error: "SVG content is empty." };
  const checks: Array<{ re: RegExp; reason: string }> = [
    { re: /<script\b/i, reason: "SVG must not contain <script> elements." },
    { re: /\bon[a-z]+\s*=/i, reason: "SVG must not contain inline event handlers." },
    { re: /javascript\s*:/i, reason: "SVG must not contain javascript: URIs." },
    { re: /vbscript\s*:/i, reason: "SVG must not contain vbscript: URIs." },
    { re: /data\s*:\s*text\/html/i, reason: "SVG must not embed data:text/html payloads." },
    { re: /<foreignObject\b/i, reason: "SVG must not contain <foreignObject> elements." },
    { re: /<(?:iframe|object|embed|applet)\b/i, reason: "SVG must not contain embedded active elements." },
    { re: /\b(?:xlink:)?href\s*=\s*["']\s*https?:\/\//i, reason: "SVG must not reference external http(s) resources." },
  ];
  for (const check of checks) {
    if (check.re.test(raw)) return { ok: false, error: check.reason };
  }
  return { ok: true };
}

/**
 * Validates an admin-uploaded image data URL:
 * - Raster MIME allowlist only (SVG uploads refused)
 * - Byte-size limits (250 KB logo, 1.5 MB cover)
 * - Magic-byte verification + SVG/script disguise check
 * - Binary image dimension parsing & upper-bound check
 * - SHA-256 digest of decoded bytes
 */
export function validateMediaUpload(
  dataUrl: unknown,
  kind: MediaKind = "job-cover",
): ImageValidationResult {
  const raw = String(dataUrl || "").trim();
  const match = raw.match(/^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) {
    return { ok: false, error: "Image must be uploaded as a PNG, JPEG, WebP or GIF file." };
  }
  const mimeType = match[1].toLowerCase();
  if (mimeType === "image/svg+xml") {
    return { ok: false, error: "SVG uploads are not accepted. Upload a PNG, JPEG, WebP or GIF image." };
  }
  if (!ALLOWED_UPLOAD_MIMES.has(mimeType)) {
    return { ok: false, error: `Image type ${mimeType} is not accepted. Use PNG, JPEG, WebP or GIF.` };
  }

  const maxBytes = kind === "logo" ? MAX_LOGO_BYTES : MAX_MEDIA_BYTES;
  const limitLabel = kind === "logo" ? "250 KB" : "1.5 MB";
  const maxDim = kind === "logo" ? MAX_LOGO_DIMENSION : MAX_COVER_DIMENSION;
  const dataBase64 = match[2].replace(/\s+/g, "");
  const estimatedSize = Math.floor((dataBase64.length * 3) / 4);
  if (estimatedSize === 0) return { ok: false, error: "Uploaded image is empty." };
  if (estimatedSize > maxBytes + 16) {
    return {
      ok: false,
      error: `Image is too large. Keep ${kind === "logo" ? "logo " : ""}uploads under ${limitLabel}.`,
    };
  }

  const buf = Buffer.from(dataBase64, "base64");
  if (buf.length === 0) return { ok: false, error: "Uploaded image is empty." };
  if (buf.length > maxBytes) {
    return {
      ok: false,
      error: `Image is too large. Keep ${kind === "logo" ? "logo " : ""}uploads under ${limitLabel}.`,
    };
  }

  if (!matchesImageMagicBytes(mimeType, buf)) {
    return {
      ok: false,
      error: "Uploaded file contents do not match a valid PNG, JPEG, WebP or GIF image.",
    };
  }

  const dims = parseImageDimensions(mimeType, buf);
  if (!dims) {
    return {
      ok: false,
      error: "Uploaded image header is corrupted or unreadable (could not determine image dimensions).",
    };
  }
  if (dims.width > maxDim || dims.height > maxDim) {
    return {
      ok: false,
      error: `Image dimensions (${dims.width}x${dims.height}) exceed the maximum allowed ${maxDim}x${maxDim} px.`,
    };
  }

  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return {
    ok: true,
    mimeType,
    dataBase64,
    byteSize: buf.length,
    sha256,
    width: dims.width,
    height: dims.height,
  };
}

export function computeBase64Sha256(dataBase64: string): string {
  return crypto.createHash("sha256").update(Buffer.from(dataBase64, "base64")).digest("hex");
}

// ─── TursoMediaStorageAdapter (Provider-Neutral Interface Implementation) ────

function mapAssetRow(row: Record<string, unknown>): MediaStoredAsset {
  const kind = String(row.kind || "job-cover") as MediaKind;
  const ownerKey = String(row.owner_key || "");
  const updatedAt = String(row.updated_at || row.created_at || "");
  const verificationRaw = String(row.verification_status || "unverified");
  const verificationStatus: MediaVerificationStatus =
    verificationRaw === "verified" || verificationRaw === "rejected" ? verificationRaw : "unverified";

  return {
    id: Number(row.id),
    kind,
    ownerKey,
    url: buildMediaUrl(kind, ownerKey, updatedAt ? versionStamp(updatedAt) : undefined),
    mimeType: String(row.mime_type || ""),
    dataBase64: String(row.data_base64 || ""),
    byteSize: Number(row.byte_size || 0),
    sha256: row.sha256 ? String(row.sha256) : null,
    width: row.width === null || row.width === undefined ? null : Number(row.width),
    height: row.height === null || row.height === undefined ? null : Number(row.height),
    altText: row.alt_text ? String(row.alt_text) : null,
    sourceUrl: row.source_url ? String(row.source_url) : null,
    verificationStatus,
    uploadedBy: row.uploaded_by ? String(row.uploaded_by) : null,
    storageProvider: String(row.storage_provider || "turso"),
    reconciledAt: row.reconciled_at ? String(row.reconciled_at) : null,
    deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    deletedBy: row.deleted_by ? String(row.deleted_by) : null,
    deleteReason: row.delete_reason ? String(row.delete_reason) : null,
    createdAt: String(row.created_at || ""),
    updatedAt,
  };
}

function toSummary(asset: MediaStoredAsset, usageCount: number): MediaAssetSummary {
  const { dataBase64: _omit, ...rest } = asset;
  void _omit;
  const isQuarantined = Boolean(asset.deletedAt);
  const isReconciled = Boolean(asset.reconciledAt) && isMediaKind(asset.kind);
  const isOrphan = !isQuarantined && isReconciled && usageCount === 0;
  return {
    ...rest,
    usageCount,
    isQuarantined,
    isReconciled,
    isOrphan,
  };
}

export class TursoMediaStorageAdapter implements MediaStorageAdapter {
  public readonly providerName = "turso";
  private readonly dbClient: DbLike;
  private schemaReadyPromise: Promise<void> | null = null;

  constructor(dbClient: DbLike) {
    this.dbClient = dbClient;
  }

  public async ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = (async () => {
        await this.dbClient.execute(`CREATE TABLE IF NOT EXISTS media_assets (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          kind TEXT NOT NULL,
          owner_key TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          data_base64 TEXT NOT NULL,
          byte_size INTEGER NOT NULL DEFAULT 0,
          sha256 TEXT,
          width INTEGER,
          height INTEGER,
          alt_text TEXT,
          source_url TEXT,
          verification_status TEXT NOT NULL DEFAULT 'unverified',
          uploaded_by TEXT,
          storage_provider TEXT NOT NULL DEFAULT 'turso',
          reconciled_at TEXT,
          deleted_at TEXT,
          deleted_by TEXT,
          delete_reason TEXT,
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(kind, owner_key)
        )`);
        await this.dbClient.execute(`CREATE TABLE IF NOT EXISTS content_migrations (
          name TEXT PRIMARY KEY,
          detail TEXT,
          applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`);
        await reconcileAdditiveSchemaColumns(this.dbClient);
      })().catch((err) => {
        this.schemaReadyPromise = null;
        throw err;
      });
    }
    return this.schemaReadyPromise;
  }

  public async isReconciled(): Promise<boolean> {
    await this.ensureSchema();
    const res = await this.dbClient.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [MEDIA_RECONCILIATION_MARKER],
    });
    return res.rows.length > 0;
  }

  private async getExistingReferenceTables(): Promise<Set<string>> {
    const res = await this.dbClient.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('alerts', 'blog_posts', 'agencies', 'institutions')",
    );
    return new Set((res.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
  }

  /**
   * Scans every referencing table (`alerts`, `blog_posts`, `agencies`, `institutions`)
   * and rebuilds `media_usages` from exact parsed `/api/v1/media/<kind>/<key>` references,
   * then stamps `reconciled_at` on all known-kind `media_assets` rows.
   */
  public async reconcileUsages(): Promise<MediaReconciliationReport> {
    await this.ensureSchema();
    const now = nowIso();
    const tables = await this.getExistingReferenceTables();

    const usages: Array<{
      kind: MediaKind;
      key: string;
      entityType: MediaEntityType;
      entityId: number;
      role: MediaUsageRole;
    }> = [];
    let scannedEntities = 0;

    const scanTable = async (
      tableName: string,
      colName: string,
      entityType: MediaEntityType,
      role: MediaUsageRole,
    ) => {
      if (!tables.has(tableName)) return;
      const colInfo = await this.dbClient.execute(`PRAGMA table_info("${tableName}")`);
      const hasCol = (colInfo.rows as Array<{ name?: unknown }>).some((r) => String(r.name) === colName);
      if (!hasCol) return;
      const res = await this.dbClient.execute(
        `SELECT id, "${colName}" AS media_ref FROM "${tableName}" WHERE "${colName}" IS NOT NULL AND "${colName}" != ''`,
      );
      for (const row of res.rows as Array<{ id?: unknown; media_ref?: unknown }>) {
        scannedEntities += 1;
        const parsed = parseMediaUrl(row.media_ref ? String(row.media_ref) : null);
        if (!parsed) continue;
        usages.push({
          kind: parsed.kind,
          key: parsed.ownerKey,
          entityType,
          entityId: Number(row.id),
          role,
        });
      }
    };

    await scanTable("alerts", "cover_image_url", "alert", "job_cover");
    await scanTable("blog_posts", "cover_image_url", "blog_post", "blog_cover");
    await scanTable("agencies", "logo_url", "agency", "agency_logo");
    await scanTable("institutions", "logo_url", "institution", "institution_logo");

    const statements: Array<{ sql: string; args: Array<string | number | null> }> = [
      { sql: "DELETE FROM media_usages", args: [] },
    ];
    for (const u of usages) {
      statements.push({
        sql: `INSERT OR IGNORE INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [u.kind, u.key, u.entityType, u.entityId, u.role, now],
      });
    }
    statements.push({
      sql: `UPDATE media_assets SET reconciled_at = ? WHERE kind IN ('logo', 'job-cover', 'blog-cover')`,
      args: [now],
    });
    statements.push({
      sql: `INSERT INTO content_migrations (name, detail, applied_at)
            VALUES (?, ?, ?)
            ON CONFLICT(name) DO UPDATE SET detail = excluded.detail, applied_at = excluded.applied_at`,
      args: [
        MEDIA_RECONCILIATION_MARKER,
        `scanned:${scannedEntities} usages:${usages.length}`,
        now,
      ],
    });

    await this.dbClient.batch(statements);

    // Compute exact counts after reconciliation
    const assetsRes = await this.dbClient.execute(
      "SELECT kind, owner_key, deleted_at, reconciled_at FROM media_assets",
    );
    const activeKnownKeys = new Set<string>();
    let reconciledAssets = 0;
    for (const r of assetsRes.rows as Array<{
      kind?: unknown;
      owner_key?: unknown;
      deleted_at?: unknown;
      reconciled_at?: unknown;
    }>) {
      if (r.reconciled_at) reconciledAssets += 1;
      if (!r.deleted_at) activeKnownKeys.add(`${String(r.kind)}::${String(r.owner_key)}`);
    }

    const usedKeys = new Set(usages.map((u) => `${u.kind}::${u.key}`));
    let brokenReferences = 0;
    for (const u of usages) {
      if (!activeKnownKeys.has(`${u.kind}::${u.key}`)) brokenReferences += 1;
    }

    let orphanAssets = 0;
    for (const r of assetsRes.rows as Array<{
      kind?: unknown;
      owner_key?: unknown;
      deleted_at?: unknown;
      reconciled_at?: unknown;
    }>) {
      if (!r.deleted_at && r.reconciled_at && !usedKeys.has(`${String(r.kind)}::${String(r.owner_key)}`)) {
        orphanAssets += 1;
      }
    }

    return {
      reconciledAt: now,
      scannedEntities,
      recordedUsages: usages.length,
      reconciledAssets,
      orphanAssets,
      brokenReferences,
    };
  }

  /**
   * Synchronizes the exact usage row(s) for a single entity slot (`(entityType, entityId, role)`).
   */
  public async syncEntityUsage(
    entityType: MediaEntityType,
    entityId: number,
    role: MediaUsageRole,
    mediaUrlValue: string | null | undefined,
  ): Promise<void> {
    await this.ensureSchema();
    const now = nowIso();
    const parsed = parseMediaUrl(mediaUrlValue);
    const statements: Array<{ sql: string; args: Array<string | number | null> }> = [
      {
        sql: "DELETE FROM media_usages WHERE entity_type = ? AND entity_id = ? AND usage_role = ?",
        args: [entityType, entityId, role],
      },
    ];
    if (parsed) {
      statements.push({
        sql: `INSERT OR IGNORE INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [parsed.kind, parsed.ownerKey, entityType, entityId, role, now],
      });
      statements.push({
        sql: "UPDATE media_assets SET reconciled_at = COALESCE(reconciled_at, ?) WHERE kind = ? AND owner_key = ?",
        args: [now, parsed.kind, parsed.ownerKey],
      });
    }
    await this.dbClient.batch(statements);
  }

  public async removeEntityUsages(entityType: MediaEntityType, entityId: number): Promise<void> {
    await this.ensureSchema();
    await this.dbClient.execute({
      sql: "DELETE FROM media_usages WHERE entity_type = ? AND entity_id = ?",
      args: [entityType, entityId],
    });
  }

  public async countExactLiveUsages(kind: MediaKind, ownerKey: string): Promise<number> {
    await this.ensureSchema();
    const tables = await this.getExistingReferenceTables();
    const { exactBase, queryPrefix, queryPrefixLen } = buildExactMediaUrlMatchers(kind, ownerKey);

    const usageRes = await this.dbClient.execute({
      sql: "SELECT COUNT(*) AS c FROM media_usages WHERE media_kind = ? AND media_key = ?",
      args: [kind, ownerKey],
    });
    let total = Number((usageRes.rows[0] as { c?: unknown } | undefined)?.c || 0);

    const checkLiveCol = async (tableName: string, colName: string) => {
      if (!tables.has(tableName)) return 0;
      const colInfo = await this.dbClient.execute(`PRAGMA table_info("${tableName}")`);
      const hasCol = (colInfo.rows as Array<{ name?: unknown }>).some((r) => String(r.name) === colName);
      if (!hasCol) return 0;
      const res = await this.dbClient.execute({
        sql: `SELECT COUNT(*) AS c FROM "${tableName}" WHERE "${colName}" = ? OR substr("${colName}", 1, ?) = ?`,
        args: [exactBase, queryPrefixLen, queryPrefix],
      });
      return Number((res.rows[0] as { c?: unknown } | undefined)?.c || 0);
    };

    const liveDirect =
      (await checkLiveCol("alerts", "cover_image_url")) +
      (await checkLiveCol("blog_posts", "cover_image_url")) +
      (await checkLiveCol("agencies", "logo_url")) +
      (await checkLiveCol("institutions", "logo_url"));

    // Use the maximum of tracked usages and live entity references so stale tracking
    // can never undercount a live reference.
    if (liveDirect > total) total = liveDirect;
    return total;
  }

  public async put(input: MediaPutInput): Promise<MediaStoredAsset> {
    await this.ensureSchema();
    if (!isMediaKind(input.kind)) {
      throw new Error(`Unsupported media kind: ${String(input.kind)}`);
    }
    if (!isValidMediaOwnerKey(input.ownerKey)) {
      throw new Error(`Invalid media owner_key: ${String(input.ownerKey)}`);
    }
    if (input.mimeType === "image/svg+xml") {
      const svgText = Buffer.from(input.dataBase64, "base64").toString("utf8");
      const safety = validateSvgSafety(svgText);
      if (!safety.ok) throw new Error(safety.error);
    }

    const buf = Buffer.from(input.dataBase64, "base64");
    const byteSize = input.byteSize ?? buf.length;
    const sha256 = input.sha256 ?? crypto.createHash("sha256").update(buf).digest("hex");
    let width = input.width ?? null;
    let height = input.height ?? null;
    if ((width === null || height === null) && ALLOWED_UPLOAD_MIMES.has(input.mimeType)) {
      const dims = parseImageDimensions(input.mimeType, buf);
      if (dims) {
        width = dims.width;
        height = dims.height;
      }
    }

    const now = nowIso();
    const shouldMarkReconciled =
      input.markReconciled !== undefined ? input.markReconciled : await this.isReconciled();
    const reconciledAt = shouldMarkReconciled ? now : null;

    await this.dbClient.execute({
      sql: `INSERT INTO media_assets (
              kind, owner_key, mime_type, data_base64, byte_size,
              sha256, width, height, alt_text, source_url,
              verification_status, uploaded_by, storage_provider,
              reconciled_at, deleted_at, deleted_by, delete_reason,
              created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'turso', ?, NULL, NULL, NULL, ?, ?)
            ON CONFLICT(kind, owner_key) DO UPDATE SET
              mime_type = excluded.mime_type,
              data_base64 = excluded.data_base64,
              byte_size = excluded.byte_size,
              sha256 = excluded.sha256,
              width = excluded.width,
              height = excluded.height,
              alt_text = COALESCE(excluded.alt_text, media_assets.alt_text),
              source_url = COALESCE(excluded.source_url, media_assets.source_url),
              verification_status = COALESCE(excluded.verification_status, media_assets.verification_status),
              uploaded_by = COALESCE(excluded.uploaded_by, media_assets.uploaded_by),
              storage_provider = 'turso',
              reconciled_at = COALESCE(excluded.reconciled_at, media_assets.reconciled_at),
              deleted_at = NULL,
              deleted_by = NULL,
              delete_reason = NULL,
              updated_at = excluded.updated_at`,
      args: [
        input.kind,
        input.ownerKey,
        input.mimeType,
        input.dataBase64,
        byteSize,
        sha256,
        width,
        height,
        input.altText ?? null,
        input.sourceUrl ?? null,
        input.verificationStatus ?? "unverified",
        input.uploadedBy ?? null,
        reconciledAt,
        now,
        now,
      ],
    });

    const stored = await this.get(input.kind, input.ownerKey, { includeQuarantined: true });
    if (!stored) {
      throw new Error(`Failed to read back stored media asset ${input.kind}/${input.ownerKey}`);
    }
    return stored;
  }

  public async get(
    kind: string,
    ownerKey: string,
    options?: { includeQuarantined?: boolean },
  ): Promise<MediaStoredAsset | null> {
    await this.ensureSchema();
    const sql = options?.includeQuarantined
      ? "SELECT * FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1"
      : "SELECT * FROM media_assets WHERE kind = ? AND owner_key = ? AND deleted_at IS NULL LIMIT 1";
    const res = await this.dbClient.execute({ sql, args: [kind, ownerKey] });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    return row ? mapAssetRow(row) : null;
  }

  public async getById(
    id: number,
    options?: { includeQuarantined?: boolean },
  ): Promise<MediaStoredAsset | null> {
    await this.ensureSchema();
    const sql = options?.includeQuarantined
      ? "SELECT * FROM media_assets WHERE id = ? LIMIT 1"
      : "SELECT * FROM media_assets WHERE id = ? AND deleted_at IS NULL LIMIT 1";
    const res = await this.dbClient.execute({ sql, args: [id] });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    return row ? mapAssetRow(row) : null;
  }

  public async updateMetadata(
    id: number,
    patch: { altText?: string | null; sourceUrl?: string | null; verificationStatus?: MediaVerificationStatus },
  ): Promise<MediaAssetSummary | null> {
    await this.ensureSchema();
    const existing = await this.getById(id, { includeQuarantined: true });
    if (!existing) return null;
    const now = nowIso();
    await this.dbClient.execute({
      sql: `UPDATE media_assets
            SET alt_text = ?, source_url = ?, verification_status = ?, updated_at = ?
            WHERE id = ?`,
      args: [
        patch.altText !== undefined ? patch.altText : existing.altText,
        patch.sourceUrl !== undefined ? patch.sourceUrl : existing.sourceUrl,
        patch.verificationStatus !== undefined ? patch.verificationStatus : existing.verificationStatus,
        now,
        id,
      ],
    });
    const updated = await this.getById(id, { includeQuarantined: true });
    if (!updated) return null;
    const usageCount = await this.countExactLiveUsages(updated.kind, updated.ownerKey);
    return toSummary(updated, usageCount);
  }

  public async list(filter: MediaListFilter = {}): Promise<MediaListResult> {
    await this.ensureSchema();
    const reconciled = await this.isReconciled();
    const rowsRes = await this.dbClient.execute(
      `SELECT m.id, m.kind, m.owner_key, m.mime_type, m.byte_size, m.sha256,
              m.width, m.height, m.alt_text, m.source_url, m.verification_status,
              m.uploaded_by, m.storage_provider, m.reconciled_at,
              m.deleted_at, m.deleted_by, m.delete_reason, m.created_at, m.updated_at,
              (SELECT COUNT(*) FROM media_usages u WHERE u.media_kind = m.kind AND u.media_key = m.owner_key) AS usage_count
       FROM media_assets m
       ORDER BY m.updated_at DESC, m.id DESC`,
    );

    const allSummaries: MediaAssetSummary[] = (rowsRes.rows as Array<Record<string, unknown>>).map((row) => {
      const asset = mapAssetRow({ ...row, data_base64: "" });
      return toSummary(asset, Number(row.usage_count || 0));
    });

    const orphanCount = allSummaries.filter((a) => a.isOrphan).length;
    const quarantinedCount = allSummaries.filter((a) => a.isQuarantined).length;
    const unreconciledCount = allSummaries.filter((a) => !a.isReconciled && !a.isQuarantined).length;

    const kindFilter = filter.kind && filter.kind !== "all" ? filter.kind : null;
    const statusFilter = filter.status || "active";
    const search = String(filter.search || "").trim().toLowerCase();

    const filtered = allSummaries.filter((a) => {
      if (kindFilter && a.kind !== kindFilter) return false;
      if (statusFilter === "active" && a.isQuarantined) return false;
      if (statusFilter === "quarantined" && !a.isQuarantined) return false;
      if (statusFilter === "orphans" && !a.isOrphan) return false;
      if (statusFilter === "unreconciled" && (a.isReconciled || a.isQuarantined)) return false;
      if (search) {
        const hay = `${a.ownerKey} ${a.kind} ${a.altText || ""} ${a.sha256 || ""}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const offset = Math.max(0, filter.offset ?? 0);
    const limit = Math.max(1, Math.min(200, filter.limit ?? 50));
    const pageRows = filtered.slice(offset, offset + limit);

    return {
      results: pageRows,
      count: filtered.length,
      total: allSummaries.length,
      orphan_count: orphanCount,
      quarantined_count: quarantinedCount,
      unreconciled_count: unreconciledCount,
      reconciled,
    };
  }

  /**
   * Soft-deletes (quarantines) an exact `media_assets` row by ID.
   *
   * Safety guarantees:
   * - Exact `(id, kind, owner_key)` equality only — zero prefix/LIKE/wildcard deletion.
   * - Refuses if global reconciliation has not run OR this asset is unreconciled/unknown kind.
   * - Atomic SQL `UPDATE ... WHERE NOT EXISTS (...)` refuses if any tracked usage OR any
   *   live entity row (`alerts`, `blog_posts`, `agencies`, `institutions`) still references it.
   * - Never hard-deletes bytes (Gate 2 quarantine-first rule).
   */
  public async quarantineById(
    id: number,
    actor: string,
    reason: string,
  ): Promise<MediaQuarantineResult> {
    await this.ensureSchema();
    const existing = await this.getById(id, { includeQuarantined: true });
    if (!existing) {
      return { ok: false, status: 404, code: "NOT_FOUND", error: "Media asset not found." };
    }
    if (existing.deletedAt) {
      return {
        ok: false,
        status: 409,
        code: "ALREADY_QUARANTINED",
        error: "Media asset is already quarantined.",
      };
    }

    const globallyReconciled = await this.isReconciled();
    if (!globallyReconciled || !existing.reconciledAt || !isMediaKind(existing.kind)) {
      return {
        ok: false,
        status: 409,
        code: "UNRECONCILED",
        error: "Cannot quarantine an unreconciled or unknown media asset. Run media usage reconciliation first.",
      };
    }

    const tables = await this.getExistingReferenceTables();
    const { exactBase, queryPrefix, queryPrefixLen } = buildExactMediaUrlMatchers(
      existing.kind,
      existing.ownerKey,
    );

    const notExistsClauses: string[] = [
      "NOT EXISTS (SELECT 1 FROM media_usages WHERE media_kind = ? AND media_key = ?)",
    ];
    const now = nowIso();
    const args: Array<string | number | null> = [
      now,
      actor || "admin",
      reason.trim() || "Quarantined",
      now,
      existing.id,
      existing.kind,
      existing.ownerKey,
      existing.kind,
      existing.ownerKey,
    ];

    const addLiveTableGuard = async (tableName: string, colName: string) => {
      if (!tables.has(tableName)) return;
      const colInfo = await this.dbClient.execute(`PRAGMA table_info("${tableName}")`);
      const hasCol = (colInfo.rows as Array<{ name?: unknown }>).some((r) => String(r.name) === colName);
      if (!hasCol) return;
      notExistsClauses.push(
        `NOT EXISTS (SELECT 1 FROM "${tableName}" WHERE "${colName}" = ? OR substr("${colName}", 1, ?) = ?)`,
      );
      args.push(exactBase, queryPrefixLen, queryPrefix);
    };

    await addLiveTableGuard("alerts", "cover_image_url");
    await addLiveTableGuard("blog_posts", "cover_image_url");
    await addLiveTableGuard("agencies", "logo_url");
    await addLiveTableGuard("institutions", "logo_url");

    const updateRes = await this.dbClient.execute({
      sql: `UPDATE media_assets
            SET deleted_at = ?, deleted_by = ?, delete_reason = ?, updated_at = ?
            WHERE id = ?
              AND kind = ?
              AND owner_key = ?
              AND deleted_at IS NULL
              AND reconciled_at IS NOT NULL
              AND ${notExistsClauses.join(" AND ")}`,
      args,
    });

    if (Number(updateRes.rowsAffected || 0) === 0) {
      const latest = await this.getById(id, { includeQuarantined: true });
      if (!latest) {
        return { ok: false, status: 404, code: "NOT_FOUND", error: "Media asset not found." };
      }
      if (latest.deletedAt) {
        return {
          ok: false,
          status: 409,
          code: "ALREADY_QUARANTINED",
          error: "Media asset is already quarantined.",
        };
      }
      const usageCount = await this.countExactLiveUsages(existing.kind, existing.ownerKey);
      return {
        ok: false,
        status: 409,
        code: "IN_USE",
        error: `Cannot quarantine media asset while ${usageCount || 1} reference(s) remain.`,
        usageCount: usageCount || 1,
      };
    }

    const quarantined = await this.getById(id, { includeQuarantined: true });
    return {
      ok: true,
      asset: toSummary(quarantined!, 0),
    };
  }

  public async quarantineByExactKey(
    kind: MediaKind,
    ownerKey: string,
    actor: string,
    reason: string,
  ): Promise<MediaQuarantineResult> {
    await this.ensureSchema();
    const asset = await this.get(kind, ownerKey, { includeQuarantined: true });
    if (!asset) {
      return { ok: false, status: 404, code: "NOT_FOUND", error: "Media asset not found." };
    }
    return this.quarantineById(asset.id, actor, reason);
  }

  public async restoreById(id: number, _actor: string): Promise<MediaRestoreResult> {
    await this.ensureSchema();
    const existing = await this.getById(id, { includeQuarantined: true });
    if (!existing) {
      return { ok: false, status: 404, code: "NOT_FOUND", error: "Media asset not found." };
    }
    if (!existing.deletedAt) {
      return {
        ok: false,
        status: 409,
        code: "NOT_QUARANTINED",
        error: "Media asset is not quarantined.",
      };
    }
    const now = nowIso();
    await this.dbClient.execute({
      sql: `UPDATE media_assets
            SET deleted_at = NULL, deleted_by = NULL, delete_reason = NULL, updated_at = ?
            WHERE id = ? AND deleted_at IS NOT NULL`,
      args: [now, id],
    });
    const restored = await this.getById(id, { includeQuarantined: true });
    const usageCount = await this.countExactLiveUsages(restored!.kind, restored!.ownerKey);
    return {
      ok: true,
      asset: toSummary(restored!, usageCount),
    };
  }

  /**
   * Transactional-in-effect replacement of an existing media asset:
   * 1. Validate and upload the new asset first.
   * 2. Atomically re-point all exact entity references + `media_usages` to the new asset.
   *    If the reference update fails, the old asset remains intact and the unused new asset
   *    is safely quarantined (zero broken references).
   * 3. Only after references succeed, quarantine the exact old asset if its usage count is now 0.
   */
  public async replaceAssetById(
    id: number,
    dataUrl: unknown,
    actor: string,
    options?: {
      altText?: string | null;
      sourceUrl?: string | null;
      verificationStatus?: MediaVerificationStatus;
      reason?: string;
      beforeReferenceUpdate?: () => Promise<void>;
    },
  ): Promise<MediaReplaceResult> {
    await this.ensureSchema();
    const oldAsset = await this.getById(id, { includeQuarantined: true });
    if (!oldAsset) {
      return { ok: false, status: 404, error: "Media asset not found." };
    }
    if (oldAsset.deletedAt) {
      return {
        ok: false,
        status: 409,
        error: "Cannot replace a quarantined media asset. Restore it first.",
      };
    }

    const validated = validateMediaUpload(dataUrl, oldAsset.kind);
    if (!validated.ok) {
      return { ok: false, status: 400, error: validated.error };
    }

    // Derive a clean versioned exact ownerKey without stacking multiple 16-hex hashes.
    const stem = oldAsset.ownerKey.replace(/-[a-f0-9]{16}$/i, "");
    const newOwnerKey = `${stem}-${validated.sha256.slice(0, 16)}`;
    const isSameKey = newOwnerKey === oldAsset.ownerKey;

    // Step 1: Upload new asset first.
    const newAsset = await this.put({
      kind: oldAsset.kind,
      ownerKey: newOwnerKey,
      mimeType: validated.mimeType,
      dataBase64: validated.dataBase64,
      byteSize: validated.byteSize,
      sha256: validated.sha256,
      width: validated.width,
      height: validated.height,
      altText: options?.altText !== undefined ? options.altText : oldAsset.altText,
      sourceUrl: options?.sourceUrl !== undefined ? options.sourceUrl : oldAsset.sourceUrl,
      verificationStatus:
        options?.verificationStatus !== undefined
          ? options.verificationStatus
          : oldAsset.verificationStatus,
      uploadedBy: actor,
      markReconciled: true,
    });

    // Step 2: Atomically update all exact references from oldAsset -> newAsset.
    const tables = await this.getExistingReferenceTables();
    const { exactBase, queryPrefix, queryPrefixLen } = buildExactMediaUrlMatchers(
      oldAsset.kind,
      oldAsset.ownerKey,
    );

    const updateStatements: Array<{ sql: string; args: Array<string | number | null> }> = [];
    const addReferenceUpdate = async (tableName: string, colName: string) => {
      if (!tables.has(tableName)) return;
      const colInfo = await this.dbClient.execute(`PRAGMA table_info("${tableName}")`);
      const hasCol = (colInfo.rows as Array<{ name?: unknown }>).some((r) => String(r.name) === colName);
      if (!hasCol) return;
      updateStatements.push({
        sql: `UPDATE "${tableName}" SET "${colName}" = ? WHERE "${colName}" = ? OR substr("${colName}", 1, ?) = ?`,
        args: [newAsset.url, exactBase, queryPrefixLen, queryPrefix],
      });
    };

    await addReferenceUpdate("alerts", "cover_image_url");
    await addReferenceUpdate("blog_posts", "cover_image_url");
    await addReferenceUpdate("agencies", "logo_url");
    await addReferenceUpdate("institutions", "logo_url");

    if (!isSameKey) {
      updateStatements.push({
        sql: "UPDATE OR IGNORE media_usages SET media_key = ? WHERE media_kind = ? AND media_key = ?",
        args: [newAsset.ownerKey, oldAsset.kind, oldAsset.ownerKey],
      });
      updateStatements.push({
        sql: "DELETE FROM media_usages WHERE media_kind = ? AND media_key = ?",
        args: [oldAsset.kind, oldAsset.ownerKey],
      });
    }

    let updatedReferences = 0;
    try {
      if (options?.beforeReferenceUpdate) {
        await options.beforeReferenceUpdate();
      }
      if (updateStatements.length > 0) {
        const batchResults = await this.dbClient.batch(updateStatements);
        // Count entity table rows updated (exclude media_usages statements)
        const entityStmtCount = isSameKey ? batchResults.length : Math.max(0, batchResults.length - 2);
        for (let i = 0; i < entityStmtCount; i++) {
          updatedReferences += Number(batchResults[i]?.rowsAffected || 0);
        }
      }
    } catch (err: unknown) {
      // Failure during reference update must leave oldAsset intact and never leave
      // a broken reference. Quarantine the newly uploaded unused asset if distinct.
      if (!isSameKey) {
        await this.quarantineById(
          newAsset.id,
          actor,
          "Rollback: reference update failed during media replace",
        ).catch(() => {});
      }
      return {
        ok: false,
        status: 500,
        error: err instanceof Error ? err.message : "Failed to update references during media replacement.",
      };
    }

    // Step 3: Only after references succeed, quarantine exact old asset if unused.
    let oldQuarantined = false;
    let finalOldAsset: MediaAssetSummary;
    if (!isSameKey) {
      const qRes = await this.quarantineById(
        oldAsset.id,
        actor,
        options?.reason || `Replaced by ${newAsset.ownerKey}`,
      );
      oldQuarantined = qRes.ok;
      if (qRes.ok) {
        finalOldAsset = qRes.asset;
      } else {
        const reloadedOld = await this.getById(oldAsset.id, { includeQuarantined: true });
        const oldUsages = await this.countExactLiveUsages(oldAsset.kind, oldAsset.ownerKey);
        finalOldAsset = toSummary(reloadedOld || oldAsset, oldUsages);
      }
    } else {
      const sameUsages = await this.countExactLiveUsages(newAsset.kind, newAsset.ownerKey);
      finalOldAsset = toSummary(newAsset, sameUsages);
    }

    const newUsages = await this.countExactLiveUsages(newAsset.kind, newAsset.ownerKey);
    return {
      ok: true,
      oldAsset: finalOldAsset,
      newAsset: toSummary(newAsset, newUsages),
      updatedReferences,
      oldQuarantined,
    };
  }
}
