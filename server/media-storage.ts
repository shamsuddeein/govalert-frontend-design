import crypto from "node:crypto";
import zlib from "node:zlib";
import type { Client, InStatement, Transaction } from "@libsql/client";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";
import {
  mediaStorageMode,
  r2ClientFromEnv,
  type MediaStorageMode,
  type R2MediaClient,
  type R2StoredObject,
} from "./r2-media";

export const MEDIA_KINDS = ["logo", "job-cover", "blog-cover"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export type MediaEntityType = "alert" | "blog_post" | "agency" | "institution" | "agency_status_hub";
export type MediaUsageRole =
  | "job_cover"
  | "blog_cover"
  | "agency_logo"
  | "institution_logo"
  | "status_hub_cover"
  | "alert_content"
  | "blog_content"
  | "agency_content"
  | "status_hub_content";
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

export const SAME_SITE_ORIGINS = new Set([
  "https://www.recruitmentalert.com.ng",
  "https://recruitmentalert.com.ng",
]);

export const MEDIA_RECONCILIATION_MARKER = "media-usages-reconciled-v1";
export const MEDIA_SCHEMA_MARKER = "media-schema-reconcile-v1-2026-12-23";

export type DbLike = Pick<Client, "execute" | "batch" | "transaction">;
type Queryable = Pick<Client, "execute"> | Pick<Transaction, "execute">;

export class MediaKeyConflictError extends Error {
  public readonly status = 409;
  public readonly code = "KEY_CONFLICT";
  constructor(message: string) {
    super(message);
    this.name = "MediaKeyConflictError";
  }
}

export class MediaValidationError extends Error {
  public readonly status = 400;
  public readonly code = "INVALID_MEDIA";
  constructor(message: string) {
    super(message);
    this.name = "MediaValidationError";
  }
}

export class ReconciliationSchemaError extends Error {
  public readonly status = 500;
  public readonly code = "RECONCILIATION_SCHEMA_INCOMPLETE";
  constructor(message: string) {
    super(message);
    this.name = "ReconciliationSchemaError";
  }
}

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
  objectKey: string | null;
  publicUrl: string | null;
  migratedAt: string | null;
  migrationVerifiedAt: string | null;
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
  altText?: string | null;
  sourceUrl?: string | null;
  verificationStatus?: MediaVerificationStatus;
  uploadedBy?: string | null;
  markReconciled?: boolean;
  /** Internal flag for one-time legacy SVG migration only; never exposed to upload endpoints. */
  allowLegacyMigrationSvg?: boolean;
  /** Internal flag for idempotent legacy migration seeder (returns existing active row untouched). */
  allowIdempotentExisting?: boolean;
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

export interface ActiveMediaRefCheck {
  ok: true;
  parsed: { kind: MediaKind; ownerKey: string } | null;
}

export interface InvalidMediaRefCheck {
  ok: false;
  status: 400 | 409;
  error: string;
}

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
 * Parses an exact `/api/v1/media/<kind>/<ownerKey>[?query][#fragment]` reference,
 * supporting both relative paths and same-site absolute RecruitmentAlert URLs.
 * Rejects external origins, path traversal, extra path segments, and unknown kinds.
 */
export function parseMediaUrl(
  rawUrl: string | null | undefined,
): { kind: MediaKind; ownerKey: string } | null {
  if (!rawUrl) return null;
  let trimmed = String(rawUrl).trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (!SAME_SITE_ORIGINS.has(parsed.origin.toLowerCase())) return null;
    trimmed = parsed.pathname + parsed.search + parsed.hash;
  }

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
 * Extracts every unique relative or same-site absolute `/api/v1/media/<kind>/<key>`
 * reference embedded in Markdown, HTML, or plain text content.
 */
export function extractAllMediaRefsFromText(
  text: string | null | undefined,
): Array<{ kind: MediaKind; ownerKey: string; rawMatch: string }> {
  if (!text) return [];
  const raw = String(text);
  const re =
    /(?:https?:\/\/[^\s"'<>)\]/]+|(?<![a-z0-9._:-]))\/api\/v1\/media\/[a-z0-9-]+\/[^\s"'<>)\]]+/gi;
  const seen = new Set<string>();
  const refs: Array<{ kind: MediaKind; ownerKey: string; rawMatch: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    // Strip trailing sentence punctuation that is not part of a URL
    const candidate = m[0].replace(/[.,;:!?]+$/, "");
    const parsed = parseMediaUrl(candidate);
    if (!parsed) continue;
    const dedupe = `${parsed.kind}::${parsed.ownerKey}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    refs.push({ kind: parsed.kind, ownerKey: parsed.ownerKey, rawMatch: candidate });
  }
  return refs;
}

/**
 * Returns true if a single URL string references the exact `(kind, ownerKey)` asset
 * (handles relative, same-site absolute, `?query`, `#fragment`, and percent-encoding).
 */
export function urlMatchesExactMediaAsset(
  rawUrl: string | null | undefined,
  kind: MediaKind,
  ownerKey: string,
): boolean {
  const parsed = parseMediaUrl(rawUrl);
  return Boolean(parsed && parsed.kind === kind && parsed.ownerKey === ownerKey);
}

/**
 * Replaces exact occurrences of an old media asset URL inside embedded text
 * without touching similar keys (e.g. `0039-GA` will never replace `0039-GA-<hash>` or `00390-GA`).
 */
export function replaceExactMediaRefsInText(
  text: string,
  oldKind: MediaKind,
  oldKey: string,
  newRelativeUrl: string,
): { text: string; changed: boolean } {
  let changed = false;
  const re =
    /(?:https?:\/\/[^\s"'<>)\]/]+|(?<![a-z0-9._:-]))\/api\/v1\/media\/[a-z0-9-]+\/[^\s"'<>)\]]+/gi;
  const updated = text.replace(re, (match) => {
    const trailingPunct = match.match(/[.,;:!?]+$/)?.[0] || "";
    const candidate = trailingPunct ? match.slice(0, -trailingPunct.length) : match;
    const parsed = parseMediaUrl(candidate);
    if (!parsed || parsed.kind !== oldKind || parsed.ownerKey !== oldKey) {
      return match;
    }
    changed = true;
    const originMatch = candidate.match(/^(https?:\/\/(?:www\.)?recruitmentalert\.com\.ng)/i);
    const hashMatch = candidate.match(/(#[^\s"'<>)\]]*)$/);
    const prefix = originMatch ? originMatch[1] : "";
    const fragment = hashMatch ? hashMatch[1] : "";
    return `${prefix}${newRelativeUrl}${fragment}${trailingPunct}`;
  });
  return { text: updated, changed };
}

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

// ─── Pure-Node CRC-32 & Full Binary Raster Image Validation ──────────────────

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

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
 * Decodes and structurally validates a complete PNG container:
 * - Verifies signature, chunk boundaries, and CRC-32 checksum on every chunk
 * - Validates IHDR first, bit depth / color type, and non-zero dimensions
 * - Collects all IDAT chunks and inflates the zlib pixel stream with bounded output
 * - Verifies exact decompressed scanline byte length for non-interlaced PNGs
 * - Requires a valid zero-length IEND terminator chunk
 */
function decodeAndValidatePng(
  buf: Buffer,
  maxDim: number,
): { width: number; height: number } | null {
  if (!matchesImageMagicBytes("image/png", buf) || buf.length < 33) return null;
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = -1;
  let interlace = 0;
  let sawIhdr = false;
  let sawIend = false;
  const idatChunks: Buffer[] = [];

  while (offset + 12 <= buf.length) {
    const length = buf.readUInt32BE(offset);
    if (offset + 12 + length > buf.length) return null;
    const typeBuf = buf.subarray(offset + 4, offset + 8);
    const type = typeBuf.toString("ascii");
    if (!/^[A-Za-z]{4}$/.test(type)) return null;

    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    const storedCrc = buf.readUInt32BE(dataEnd);
    const computedCrc = crc32(buf.subarray(offset + 4, dataEnd));
    if (storedCrc !== computedCrc) return null;

    if (!sawIhdr) {
      if (type !== "IHDR" || length !== 13) return null;
      width = buf.readUInt32BE(dataStart);
      height = buf.readUInt32BE(dataStart + 4);
      bitDepth = buf[dataStart + 8];
      colorType = buf[dataStart + 9];
      const compression = buf[dataStart + 10];
      const filter = buf[dataStart + 11];
      interlace = buf[dataStart + 12];
      if (width < 1 || height < 1 || width > maxDim || height > maxDim) return null;
      if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) return null;
      sawIhdr = true;
    } else if (type === "IDAT") {
      idatChunks.push(buf.subarray(dataStart, dataEnd));
    } else if (type === "IEND") {
      if (length !== 0) return null;
      sawIend = true;
      offset = dataEnd + 4;
      break;
    }

    offset = dataEnd + 4;
  }

  if (!sawIhdr || !sawIend || idatChunks.length === 0) return null;

  // Compute channels per pixel from PNG color type
  const channelsMap: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
  const channels = channelsMap[colorType];
  if (!channels) return null;
  if (![1, 2, 4, 8, 16].includes(bitDepth)) return null;

  const bitsPerPixel = channels * bitDepth;
  const rowBytes = Math.ceil((width * bitsPerPixel) / 8);
  const expectedUncompressed = height * (1 + rowBytes);
  // Protect against decompression bombs (max 64 MB uncompressed scanlines)
  const maxInflateBytes = Math.min(64 * 1024 * 1024, Math.max(expectedUncompressed * 2, 1024 * 1024));

  let inflated: Buffer;
  try {
    inflated = zlib.inflateSync(Buffer.concat(idatChunks), { maxOutputLength: maxInflateBytes });
  } catch {
    return null;
  }
  if (interlace === 0 && inflated.length !== expectedUncompressed) {
    return null;
  }
  if (inflated.length === 0) return null;
  return { width, height };
}

/**
 * Validates a complete JPEG container:
 * - SOI (FF D8), valid SOF dimensions within bounds, SOS (FF DA) with non-empty entropy data,
 *   and EOI (FF D9) terminator.
 */
function decodeAndValidateJpeg(
  buf: Buffer,
  maxDim: number,
): { width: number; height: number } | null {
  if (!matchesImageMagicBytes("image/jpeg", buf) || buf.length < 16) return null;
  let offset = 2;
  let width = 0;
  let height = 0;
  let sawSof = false;
  let sawSos = false;

  while (offset + 1 < buf.length) {
    if (buf[offset] !== 0xff) return null;
    while (offset < buf.length && buf[offset] === 0xff) offset += 1;
    if (offset >= buf.length) return null;
    const marker = buf[offset];
    offset += 1;

    if (marker === 0xd9) return null; // EOI before SOS
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

    if (offset + 2 > buf.length) return null;
    const segLength = buf.readUInt16BE(offset);
    if (segLength < 2 || offset + segLength > buf.length) return null;

    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segLength < 8) return null;
      height = buf.readUInt16BE(offset + 3);
      width = buf.readUInt16BE(offset + 5);
      if (width < 1 || height < 1 || width > maxDim || height > maxDim) return null;
      sawSof = true;
    }

    offset += segLength;

    if (marker === 0xda) {
      // SOS header consumed; entropy-coded scan must exist and terminate with EOI (FF D9)
      sawSos = true;
      break;
    }
  }

  if (!sawSof || !sawSos) return null;
  // Require at least 1 byte of entropy data + FF D9 EOI
  if (offset + 3 > buf.length) return null;
  let sawEoi = false;
  for (let i = buf.length - 2; i >= offset; i -= 1) {
    if (buf[i] === 0xff && buf[i + 1] === 0xd9) {
      sawEoi = i > offset;
      break;
    }
  }
  return sawEoi ? { width, height } : null;
}

/**
 * Validates a complete GIF87a/GIF89a container:
 * - Header, logical screen descriptor, optional GCT, at least one Image Descriptor (0x2C)
 *   with valid LZW minimum code size (2..11) and data sub-blocks, ending with trailer (0x3B).
 */
function decodeAndValidateGif(
  buf: Buffer,
  maxDim: number,
): { width: number; height: number } | null {
  if (!matchesImageMagicBytes("image/gif", buf) || buf.length < 26) return null;
  const width = buf.readUInt16LE(6);
  const height = buf.readUInt16LE(8);
  if (width < 1 || height < 1 || width > maxDim || height > maxDim) return null;

  const packed = buf[10];
  let offset = 13;
  if ((packed & 0x80) !== 0) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    offset += gctSize;
  }
  if (offset >= buf.length) return null;

  let sawImage = false;
  let sawTrailer = false;

  while (offset < buf.length) {
    const intro = buf[offset];
    offset += 1;
    if (intro === 0x3b) {
      sawTrailer = true;
      break;
    }
    if (intro === 0x21) {
      // Extension block: label + sub-blocks until 0x00
      if (offset >= buf.length) return null;
      offset += 1; // label
      while (offset < buf.length) {
        const subLen = buf[offset];
        offset += 1;
        if (subLen === 0) break;
        offset += subLen;
        if (offset > buf.length) return null;
      }
      continue;
    }
    if (intro === 0x2c) {
      // Image descriptor (9 bytes)
      if (offset + 9 > buf.length) return null;
      const imgW = buf.readUInt16LE(offset + 4);
      const imgH = buf.readUInt16LE(offset + 6);
      if (imgW < 1 || imgH < 1) return null;
      const imgPacked = buf[offset + 8];
      offset += 9;
      if ((imgPacked & 0x80) !== 0) {
        const lctSize = 3 * (1 << ((imgPacked & 0x07) + 1));
        offset += lctSize;
      }
      if (offset >= buf.length) return null;
      const lzwMinCodeSize = buf[offset];
      offset += 1;
      if (lzwMinCodeSize < 2 || lzwMinCodeSize > 11) return null;
      let dataBytes = 0;
      let terminated = false;
      while (offset < buf.length) {
        const subLen = buf[offset];
        offset += 1;
        if (subLen === 0) {
          terminated = true;
          break;
        }
        dataBytes += subLen;
        offset += subLen;
        if (offset > buf.length) return null;
      }
      if (!terminated || dataBytes === 0) return null;
      sawImage = true;
      continue;
    }
    return null;
  }

  return sawImage && sawTrailer ? { width, height } : null;
}

/**
 * Validates a complete WebP RIFF container (VP8 / VP8L / VP8X) with exact RIFF
 * and sub-chunk length verification and non-empty bitstream payload.
 */
function decodeAndValidateWebp(
  buf: Buffer,
  maxDim: number,
): { width: number; height: number } | null {
  if (!matchesImageMagicBytes("image/webp", buf) || buf.length < 24) return null;
  const riffSize = buf.readUInt32LE(4);
  if (riffSize + 8 !== buf.length) return null;

  let offset = 12;
  let width = 0;
  let height = 0;
  let sawImagePayload = false;

  while (offset + 8 <= buf.length) {
    const chunkType = buf.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > buf.length) return null;

    if (chunkType === "VP8X") {
      if (chunkSize !== 10) return null;
      width = 1 + (buf[dataStart + 4] | (buf[dataStart + 5] << 8) | (buf[dataStart + 6] << 16));
      height = 1 + (buf[dataStart + 7] | (buf[dataStart + 8] << 8) | (buf[dataStart + 9] << 16));
    } else if (chunkType === "VP8L") {
      if (chunkSize < 6 || buf[dataStart] !== 0x2f) return null;
      const bits = buf.readUInt32LE(dataStart + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
      sawImagePayload = true;
    } else if (chunkType === "VP8 ") {
      if (chunkSize < 14) return null;
      if (buf[dataStart + 3] !== 0x9d || buf[dataStart + 4] !== 0x01 || buf[dataStart + 5] !== 0x2a) {
        return null;
      }
      width = buf.readUInt16LE(dataStart + 6) & 0x3fff;
      height = buf.readUInt16LE(dataStart + 8) & 0x3fff;
      sawImagePayload = true;
    }

    offset = dataEnd + (chunkSize % 2);
  }

  if (!sawImagePayload || width < 1 || height < 1 || width > maxDim || height > maxDim) {
    return null;
  }
  return { width, height };
}

/**
 * Structurally validates and decodes image dimensions for PNG, JPEG, GIF, and WebP.
 * Rejects truncated or header-only fake payloads.
 */
export function parseImageDimensions(
  mimeType: string,
  buf: Buffer,
  maxDim = MAX_COVER_DIMENSION,
): { width: number; height: number } | null {
  if (mimeType === "image/png") return decodeAndValidatePng(buf, maxDim);
  if (mimeType === "image/jpeg") return decodeAndValidateJpeg(buf, maxDim);
  if (mimeType === "image/gif") return decodeAndValidateGif(buf, maxDim);
  if (mimeType === "image/webp") return decodeAndValidateWebp(buf, maxDim);
  return null;
}

function decodeXmlEntities(input: string): string {
  let out = input;
  for (let pass = 0; pass < 3; pass += 1) {
    const prev = out;
    out = out
      .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
        const cp = parseInt(hex, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&#([0-9]+);?/g, (_, dec) => {
        const cp = parseInt(dec, 10);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&colon;/gi, ":")
      .replace(/&tab;/gi, "\t")
      .replace(/&newline;/gi, "\n")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&apos;/gi, "'")
      .replace(/&amp;/gi, "&");
    if (out === prev) break;
  }
  return out;
}

/**
 * Hardened SVG safety guard that decodes XML entities and strips comments before
 * checking for scripts, XXE/DOCTYPE, event handlers, animation/use gadgets,
 * javascript:/vbscript:/non-raster data: URIs, and external URL references.
 */
export function validateSvgSafety(svgText: string): { ok: true } | { ok: false; error: string } {
  const raw = String(svgText || "");
  if (!raw.trim()) return { ok: false, error: "SVG content is empty." };

  const withoutComments = raw.replace(/<!--[\s\S]*?-->/g, "");
  const normalized = decodeXmlEntities(withoutComments);
  // Also construct a whitespace/control-char stripped lowercase copy for obfuscated URI schemes like "java\nscript:"
  let compact = "";
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (code > 0x20 && !/\s/.test(normalized[i])) {
      compact += normalized[i].toLowerCase();
    }
  }

  const checks: Array<{ target: "norm" | "compact"; re: RegExp; reason: string }> = [
    { target: "norm", re: /<!\s*(?:doctype|entity)\b/i, reason: "SVG must not contain DOCTYPE or ENTITY declarations." },
    { target: "norm", re: /<\s*script\b/i, reason: "SVG must not contain <script> elements." },
    { target: "norm", re: /<\s*foreignobject\b/i, reason: "SVG must not contain <foreignObject> elements." },
    { target: "norm", re: /<\s*(?:iframe|object|embed|applet|handler)\b/i, reason: "SVG must not contain embedded active elements." },
    { target: "norm", re: /<\s*(?:animate|animatemotion|animatetransform|set)\b/i, reason: "SVG must not contain SMIL animation/set elements." },
    { target: "norm", re: /<\s*use\b/i, reason: "SVG must not contain <use> reference elements." },
    { target: "norm", re: /\bon[a-z0-9_-]*\s*=/i, reason: "SVG must not contain inline event handlers." },
    { target: "compact", re: /javascript:/i, reason: "SVG must not contain javascript: URIs." },
    { target: "compact", re: /vbscript:/i, reason: "SVG must not contain vbscript: URIs." },
    { target: "compact", re: /data:(?!image\/(?:png|jpeg|jpg|webp);base64,)/i, reason: "SVG may only embed raster data:image/(png|jpeg|webp);base64 URIs." },
    { target: "norm", re: /@import\b/i, reason: "SVG must not contain CSS @import rules." },
    { target: "norm", re: /url\s*\(\s*['"]?\s*(?:https?:|\/\/)/i, reason: "SVG must not reference external resources in CSS url()." },
    { target: "norm", re: /\b(?:xlink:)?href\s*=\s*['"]?\s*(?:https?:|\/\/)/i, reason: "SVG must not reference external http(s) or protocol-relative resources." },
  ];

  for (const check of checks) {
    const haystack = check.target === "compact" ? compact : normalized;
    if (check.re.test(haystack)) {
      return { ok: false, error: check.reason };
    }
  }
  return { ok: true };
}

/**
 * Validates raw decoded raster bytes + MIME type at the storage boundary.
 */
export function validateDecodedRasterImage(
  mimeType: string,
  buf: Buffer,
  kind: MediaKind = "job-cover",
): ImageValidationResult {
  const normalizedMime = mimeType.toLowerCase();
  if (normalizedMime === "image/svg+xml") {
    return { ok: false, error: "SVG uploads are not accepted. Upload a PNG, JPEG, WebP or GIF image." };
  }
  if (!ALLOWED_UPLOAD_MIMES.has(normalizedMime)) {
    return { ok: false, error: `Image type ${normalizedMime} is not accepted. Use PNG, JPEG, WebP or GIF.` };
  }

  const maxBytes = kind === "logo" ? MAX_LOGO_BYTES : MAX_MEDIA_BYTES;
  const limitLabel = kind === "logo" ? "250 KB" : "1.5 MB";
  const maxDim = kind === "logo" ? MAX_LOGO_DIMENSION : MAX_COVER_DIMENSION;

  if (buf.length === 0) return { ok: false, error: "Uploaded image is empty." };
  if (buf.length > maxBytes) {
    return {
      ok: false,
      error: `Image is too large. Keep ${kind === "logo" ? "logo " : ""}uploads under ${limitLabel}.`,
    };
  }
  if (!matchesImageMagicBytes(normalizedMime, buf)) {
    return {
      ok: false,
      error: "Uploaded file contents do not match a valid PNG, JPEG, WebP or GIF image.",
    };
  }

  const dims = parseImageDimensions(normalizedMime, buf, maxDim);
  if (!dims) {
    return {
      ok: false,
      error: `Uploaded image is invalid, truncated, or exceeds ${maxDim}x${maxDim} px.`,
    };
  }

  const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
  return {
    ok: true,
    mimeType: normalizedMime,
    dataBase64: buf.toString("base64"),
    byteSize: buf.length,
    sha256,
    width: dims.width,
    height: dims.height,
  };
}

/**
 * Validates an admin-uploaded image data URL:
 * - Raster MIME allowlist only (SVG uploads refused)
 * - Byte-size limits (250 KB logo, 1.5 MB cover)
 * - Full binary container decode (PNG CRC/IHDR/zlib-IDAT/IEND, JPEG SOF/SOS/EOI, GIF LZW/trailer, WebP RIFF/payload)
 * - Dimension bounds & SHA-256 digest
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
  return validateDecodedRasterImage(mimeType, buf, kind);
}

export function computeBase64Sha256(dataBase64: string): string {
  return crypto.createHash("sha256").update(Buffer.from(dataBase64, "base64")).digest("hex");
}

// ─── TursoMediaStorageAdapter (Provider-Neutral Interface Implementation) ────

const REQUIRED_RECONCILIATION_SCHEMA: Array<{ table: string; columns: string[] }> = [
  { table: "alerts", columns: ["id", "cover_image_url", "description"] },
  { table: "blog_posts", columns: ["id", "cover_image_url", "content", "body"] },
  { table: "agencies", columns: ["id", "logo_url", "description"] },
  { table: "institutions", columns: ["id", "logo_url"] },
];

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
    objectKey: row.object_key ? String(row.object_key) : null,
    publicUrl: row.public_url ? String(row.public_url) : null,
    migratedAt: row.migrated_at ? String(row.migrated_at) : null,
    migrationVerifiedAt: row.migration_verified_at ? String(row.migration_verified_at) : null,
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

/**
 * Builds SQL statements to atomically sync all `media_usages` rows (dedicated URL + embedded text)
 * for a single entity inside the SAME write transaction as the entity INSERT/UPDATE.
 */
export function buildEntityUsageSyncStatements(params: {
  entityType: MediaEntityType;
  entityId: number;
  dedicatedRole?: MediaUsageRole;
  dedicatedUrl?: string | null;
  contentRole?: MediaUsageRole;
  contentTexts?: Array<string | null | undefined>;
  now?: string;
}): InStatement[] {
  const now = params.now || nowIso();
  const statements: InStatement[] = [];
  const rolesToClear: MediaUsageRole[] = [];
  if (params.dedicatedRole) rolesToClear.push(params.dedicatedRole);
  if (params.contentRole) rolesToClear.push(params.contentRole);

  if (rolesToClear.length === 0) return statements;

  for (const role of rolesToClear) {
    statements.push({
      sql: "DELETE FROM media_usages WHERE entity_type = ? AND entity_id = ? AND usage_role = ?",
      args: [params.entityType, params.entityId, role],
    });
  }

  const seen = new Set<string>();
  const addUsage = (kind: MediaKind, key: string, role: MediaUsageRole) => {
    const sig = `${kind}::${key}::${role}`;
    if (seen.has(sig)) return;
    seen.add(sig);
    statements.push({
      sql: `INSERT OR IGNORE INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role, created_at)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [kind, key, params.entityType, params.entityId, role, now],
    });
  };

  if (params.dedicatedRole && params.dedicatedUrl) {
    const parsed = parseMediaUrl(params.dedicatedUrl);
    if (parsed) {
      addUsage(parsed.kind, parsed.ownerKey, params.dedicatedRole);
    }
  }

  if (params.contentRole && params.contentTexts) {
    for (const txt of params.contentTexts) {
      for (const ref of extractAllMediaRefsFromText(txt)) {
        addUsage(ref.kind, ref.ownerKey, params.contentRole);
      }
    }
  }

  return statements;
}

export class TursoMediaStorageAdapter implements MediaStorageAdapter {
  public readonly providerName = "turso";
  private readonly dbClient: DbLike;
  private readonly r2Client: R2MediaClient | null;
  private readonly storageMode: MediaStorageMode;
  private schemaReadyPromise: Promise<void> | null = null;

  constructor(
    dbClient: DbLike,
    options?: { r2Client?: R2MediaClient | null; storageMode?: MediaStorageMode },
  ) {
    this.dbClient = dbClient;
    this.storageMode = options?.storageMode || mediaStorageMode();
    this.r2Client =
      options?.r2Client !== undefined
        ? options.r2Client
        : this.storageMode === "turso"
          ? null
          : r2ClientFromEnv();
  }

  public get mode(): MediaStorageMode {
    return this.storageMode;
  }

  private async uploadToR2(input: {
    kind: MediaKind;
    ownerKey: string;
    mimeType: string;
    bytes: Buffer;
    sha256: string;
  }): Promise<R2StoredObject> {
    if (!this.r2Client) {
      throw new Error(
        "MEDIA_STORAGE_MODE requires R2, but R2_ACCOUNT_ID/R2_ACCESS_KEY_ID/R2_SECRET_ACCESS_KEY are not configured.",
      );
    }
    return this.r2Client.putObject(input);
  }

  private async markR2Migrated(
    asset: Pick<MediaStoredAsset, "id">,
    object: R2StoredObject,
    q: Queryable = this.dbClient,
  ): Promise<void> {
    const now = nowIso();
    await q.execute({
      sql: `UPDATE media_assets
            SET object_key = ?, public_url = ?, migrated_at = COALESCE(migrated_at, ?),
                migration_verified_at = ?, byte_size = ?, sha256 = ?,
                storage_provider = CASE WHEN ? = 'r2' THEN 'r2' ELSE storage_provider END
            WHERE id = ?`,
      args: [
        object.objectKey,
        object.publicUrl,
        now,
        now,
        object.byteSize,
        object.sha256,
        this.storageMode,
        asset.id,
      ],
    });
  }

  /**
   * Backfill one existing asset to R2 and verify it. Database bytes are
   * retained; delivery remains controlled separately by MEDIA_DELIVERY_MODE.
   */
  public async migrateExistingToR2(
    kind: string,
    ownerKey: string,
  ): Promise<MediaStoredAsset> {
    await this.ensureSchema();
    const asset = await this.get(kind, ownerKey, { includeQuarantined: false });
    if (!asset) throw new Error(`Media asset ${kind}/${ownerKey} not found.`);
    const bytes = Buffer.from(asset.dataBase64, "base64");
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    if (asset.sha256 && asset.sha256.toLowerCase() !== sha256) {
      throw new Error(`Media asset ${kind}/${ownerKey} SHA-256 metadata mismatch; refusing migration.`);
    }
    // Recorded byte_size can be wrong for legacy SVG-wrapper assets (it held
    // the served raster size, not the stored bytes). The stored bytes are the
    // source of truth: a recorded SHA-256 mismatch above still refuses, and
    // markR2Migrated repairs byte_size/sha256 from the verified object.
    if (bytes.length === 0) {
      throw new Error(`Media asset ${kind}/${ownerKey} has empty stored bytes; refusing migration.`);
    }
    const object = await this.uploadToR2({
      kind: asset.kind,
      ownerKey: asset.ownerKey,
      mimeType: asset.mimeType,
      bytes,
      sha256,
    });
    await this.markR2Migrated(asset, object);
    const updated = await this.get(kind, ownerKey, { includeQuarantined: false });
    if (!updated?.objectKey || !updated.publicUrl || !updated.migrationVerifiedAt) {
      throw new Error(`Media asset ${kind}/${ownerKey} migration metadata was not recorded.`);
    }
    return updated;
  }

  public async ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = (async () => {
        // Cold-start fast path: marker present means the table creation +
        // additive-column reconciliation below already ran against this
        // database (marker is written last). One SELECT replaces dozens of
        // sequential CREATE/PRAGMA/index round trips on the first media
        // request of every cold instance. Bump the marker version whenever
        // the schema ensured below changes.
        const marker = await this.dbClient
          .execute({
            sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
            args: [MEDIA_SCHEMA_MARKER],
          })
          .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
        if (marker.rows.length > 0) return;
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
          object_key TEXT,
          public_url TEXT,
          migrated_at TEXT,
          migration_verified_at TEXT,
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
        await this.dbClient
          .execute({
            sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
            args: [MEDIA_SCHEMA_MARKER, "media schema ensured"],
          })
          .catch(() => undefined);
      })().catch((err) => {
        this.schemaReadyPromise = null;
        throw err;
      });
    }
    return this.schemaReadyPromise;
  }

  public async isReconciled(q: Queryable = this.dbClient): Promise<boolean> {
    if (q === this.dbClient) await this.ensureSchema();
    const res = await q.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [MEDIA_RECONCILIATION_MARKER],
    });
    return res.rows.length > 0;
  }

  private async verifyRequiredReconciliationSchema(q: Queryable): Promise<void> {
    const tablesRes = await q.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('alerts', 'blog_posts', 'agencies', 'institutions')",
    );
    const presentTables = new Set(
      (tablesRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")),
    );
    const missing: string[] = [];

    for (const req of REQUIRED_RECONCILIATION_SCHEMA) {
      if (!presentTables.has(req.table)) {
        missing.push(`table:${req.table}`);
        continue;
      }
      const colsRes = await q.execute(`PRAGMA table_info("${req.table}")`);
      const presentCols = new Set(
        (colsRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")),
      );
      for (const col of req.columns) {
        if (!presentCols.has(col)) {
          missing.push(`${req.table}.${col}`);
        }
      }
    }

    if (missing.length > 0) {
      throw new ReconciliationSchemaError(
        `Cannot reconcile media usages: required schema elements are missing (${missing.join(", ")}).`,
      );
    }
  }

  /**
   * Verifies that a manually supplied media URL (if it points to `/api/v1/media/...`,
   * relative or same-site absolute) references an existing, active (non-quarantined)
   * asset of the expected kind.
   */
  public async assertActiveMediaReference(
    rawUrl: string | null | undefined,
    expectedKind?: MediaKind,
    q: Queryable = this.dbClient,
  ): Promise<ActiveMediaRefCheck | InvalidMediaRefCheck> {
    if (q === this.dbClient) await this.ensureSchema();
    if (!rawUrl || !String(rawUrl).trim()) return { ok: true, parsed: null };
    const trimmed = String(rawUrl).trim();
    const looksLikeMediaUrl =
      trimmed.startsWith("/api/v1/media/") ||
      /^https?:\/\/(?:www\.)?recruitmentalert\.com\.ng\/api\/v1\/media\//i.test(trimmed);
    if (!looksLikeMediaUrl) return { ok: true, parsed: null };

    const parsed = parseMediaUrl(trimmed);
    if (!parsed) {
      return { ok: false, status: 400, error: "Malformed internal media URL." };
    }
    if (expectedKind && parsed.kind !== expectedKind) {
      return {
        ok: false,
        status: 400,
        error: `Media URL kind '${parsed.kind}' does not match expected '${expectedKind}'.`,
      };
    }
    const res = await q.execute({
      sql: "SELECT id, deleted_at FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1",
      args: [parsed.kind, parsed.ownerKey],
    });
    const row = res.rows[0] as { id?: unknown; deleted_at?: unknown } | undefined;
    if (!row) {
      return {
        ok: false,
        status: 400,
        error: `Referenced media asset '${parsed.kind}/${parsed.ownerKey}' does not exist.`,
      };
    }
    if (row.deleted_at) {
      return {
        ok: false,
        status: 409,
        error: `Referenced media asset '${parsed.kind}/${parsed.ownerKey}' is quarantined. Restore it before referencing.`,
      };
    }
    return { ok: true, parsed };
  }

  /**
   * Validates that every embedded `/api/v1/media/...` URL inside text fields points to an active asset.
   */
  public async assertActiveEmbeddedMediaRefs(
    texts: Array<string | null | undefined>,
    q: Queryable = this.dbClient,
  ): Promise<{ ok: true } | InvalidMediaRefCheck> {
    if (q === this.dbClient) await this.ensureSchema();
    for (const txt of texts) {
      for (const ref of extractAllMediaRefsFromText(txt)) {
        const res = await q.execute({
          sql: "SELECT id, deleted_at FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1",
          args: [ref.kind, ref.ownerKey],
        });
        const row = res.rows[0] as { id?: unknown; deleted_at?: unknown } | undefined;
        if (!row) {
          return {
            ok: false,
            status: 400,
            error: `Embedded media asset '${ref.kind}/${ref.ownerKey}' does not exist.`,
          };
        }
        if (row.deleted_at) {
          return {
            ok: false,
            status: 409,
            error: `Embedded media asset '${ref.kind}/${ref.ownerKey}' is quarantined. Restore it before referencing.`,
          };
        }
      }
    }
    return { ok: true };
  }

  /**
   * Allocates a strictly unique `owner_key` that does not collide with ANY existing
   * (active OR quarantined) row in `media_assets`.
   */
  public async allocateUniqueOwnerKey(
    kind: MediaKind,
    stem: string,
    sha256: string,
    q: Queryable = this.dbClient,
  ): Promise<string> {
    if (q === this.dbClient) await this.ensureSchema();
    const cleanStem = stem.replace(/-[a-f0-9]{16}$/i, "").replace(/-[a-f0-9]{12}-[a-f0-9]{8}$/i, "");
    const deterministic = `${cleanStem}-${sha256.slice(0, 16)}`;
    const existsRes = await q.execute({
      sql: "SELECT 1 FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1",
      args: [kind, deterministic],
    });
    if (existsRes.rows.length === 0) {
      return deterministic;
    }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidate = `${cleanStem}-${sha256.slice(0, 12)}-${crypto.randomBytes(4).toString("hex")}`;
      const check = await q.execute({
        sql: "SELECT 1 FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1",
        args: [kind, candidate],
      });
      if (check.rows.length === 0) return candidate;
    }
    throw new MediaKeyConflictError(`Could not allocate unique owner_key for ${kind}/${cleanStem}.`);
  }

  /**
   * Runs full, fail-closed usage reconciliation inside a single IMMEDIATE write transaction:
   * - Refuses and rolls back if any required table or column is missing (never stamps marker).
   * - Scans all 4 dedicated columns AND embedded text columns (alerts.description/intro,
   *   blog_posts.content/body, agencies.description) for relative, same-site absolute,
   *   query-string, and fragment references.
   * - Rebuilds `media_usages` atomically without losing concurrent usages.
   */
  public async reconcileUsages(): Promise<MediaReconciliationReport> {
    await this.ensureSchema();
    const now = nowIso();
    const tx = await this.dbClient.transaction("write");
    try {
      await this.verifyRequiredReconciliationSchema(tx);

      const activeAssetsRes = await tx.execute(
        "SELECT kind, owner_key, deleted_at FROM media_assets",
      );
      const activeKnownKeys = new Set<string>();
      for (const r of activeAssetsRes.rows as Array<{
        kind?: unknown;
        owner_key?: unknown;
        deleted_at?: unknown;
      }>) {
        if (!r.deleted_at && isMediaKind(String(r.kind || ""))) {
          activeKnownKeys.add(`${String(r.kind)}::${String(r.owner_key)}`);
        }
      }

      const discovered: Array<{
        kind: MediaKind;
        key: string;
        entityType: MediaEntityType;
        entityId: number;
        role: MediaUsageRole;
      }> = [];
      const seenSig = new Set<string>();
      let scannedEntities = 0;

      const recordRef = (
        kind: MediaKind,
        key: string,
        entityType: MediaEntityType,
        entityId: number,
        role: MediaUsageRole,
      ) => {
        const sig = `${kind}::${key}::${entityType}::${entityId}::${role}`;
        if (seenSig.has(sig)) return;
        seenSig.add(sig);
        discovered.push({ kind, key, entityType, entityId, role });
      };

      // Check optional `alerts.intro` column presence (added at runtime in content-system)
      const alertColsRes = await tx.execute("PRAGMA table_info(alerts)");
      const hasAlertIntro = (alertColsRes.rows as Array<{ name?: unknown }>).some(
        (r) => String(r.name) === "intro",
      );

      // 1. alerts (dedicated cover_image_url + embedded description/intro)
      const alertsRes = await tx.execute(
        hasAlertIntro
          ? "SELECT id, cover_image_url, description, intro FROM alerts"
          : "SELECT id, cover_image_url, description, NULL AS intro FROM alerts",
      );
      for (const row of alertsRes.rows as Array<Record<string, unknown>>) {
        const id = Number(row.id);
        const cover = row.cover_image_url ? String(row.cover_image_url) : "";
        const desc = row.description ? String(row.description) : "";
        const intro = row.intro ? String(row.intro) : "";
        if (cover || desc || intro) scannedEntities += 1;
        const parsedCover = parseMediaUrl(cover);
        if (parsedCover) recordRef(parsedCover.kind, parsedCover.ownerKey, "alert", id, "job_cover");
        for (const ref of extractAllMediaRefsFromText(desc)) {
          recordRef(ref.kind, ref.ownerKey, "alert", id, "alert_content");
        }
        for (const ref of extractAllMediaRefsFromText(intro)) {
          recordRef(ref.kind, ref.ownerKey, "alert", id, "alert_content");
        }
      }

      // 2. blog_posts (dedicated cover_image_url + embedded content/body)
      const blogRes = await tx.execute("SELECT id, cover_image_url, content, body FROM blog_posts");
      for (const row of blogRes.rows as Array<Record<string, unknown>>) {
        const id = Number(row.id);
        const cover = row.cover_image_url ? String(row.cover_image_url) : "";
        const content = row.content ? String(row.content) : "";
        const body = row.body ? String(row.body) : "";
        if (cover || content || body) scannedEntities += 1;
        const parsedCover = parseMediaUrl(cover);
        if (parsedCover) recordRef(parsedCover.kind, parsedCover.ownerKey, "blog_post", id, "blog_cover");
        for (const ref of extractAllMediaRefsFromText(content)) {
          recordRef(ref.kind, ref.ownerKey, "blog_post", id, "blog_content");
        }
        for (const ref of extractAllMediaRefsFromText(body)) {
          recordRef(ref.kind, ref.ownerKey, "blog_post", id, "blog_content");
        }
      }

      // 3. agencies (dedicated logo_url + embedded description)
      const agenciesRes = await tx.execute("SELECT id, logo_url, description FROM agencies");
      for (const row of agenciesRes.rows as Array<Record<string, unknown>>) {
        const id = Number(row.id);
        const logo = row.logo_url ? String(row.logo_url) : "";
        const desc = row.description ? String(row.description) : "";
        if (logo || desc) scannedEntities += 1;
        const parsedLogo = parseMediaUrl(logo);
        if (parsedLogo) recordRef(parsedLogo.kind, parsedLogo.ownerKey, "agency", id, "agency_logo");
        for (const ref of extractAllMediaRefsFromText(desc)) {
          recordRef(ref.kind, ref.ownerKey, "agency", id, "agency_content");
        }
      }

      // 4. institutions (dedicated logo_url)
      const instRes = await tx.execute(
        "SELECT id, logo_url FROM institutions WHERE logo_url IS NOT NULL AND logo_url != ''",
      );
      for (const row of instRes.rows as Array<Record<string, unknown>>) {
        scannedEntities += 1;
        const parsedLogo = parseMediaUrl(row.logo_url ? String(row.logo_url) : null);
        if (parsedLogo) {
          recordRef(parsedLogo.kind, parsedLogo.ownerKey, "institution", Number(row.id), "institution_logo");
        }
      }

      // 5. agency_status_hubs (dedicated cover_image + embedded text fields, when table exists)
      const hubsTableRes = await tx.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'agency_status_hubs' LIMIT 1",
      );
      if (hubsTableRes.rows.length > 0) {
        const hubsRes = await tx.execute(
          "SELECT id, cover_image, summary, how_to_check, warning, next_step FROM agency_status_hubs",
        );
        for (const row of hubsRes.rows as Array<Record<string, unknown>>) {
          const id = Number(row.id);
          const cover = row.cover_image ? String(row.cover_image) : "";
          const texts = [
            row.summary ? String(row.summary) : "",
            row.how_to_check ? String(row.how_to_check) : "",
            row.warning ? String(row.warning) : "",
            row.next_step ? String(row.next_step) : "",
          ];
          if (cover || texts.some(Boolean)) scannedEntities += 1;
          const parsedCover = parseMediaUrl(cover);
          if (parsedCover) {
            recordRef(parsedCover.kind, parsedCover.ownerKey, "agency_status_hub", id, "status_hub_cover");
          }
          for (const t of texts) {
            for (const ref of extractAllMediaRefsFromText(t)) {
              recordRef(ref.kind, ref.ownerKey, "agency_status_hub", id, "status_hub_content");
            }
          }
        }
      }

      await tx.execute("DELETE FROM media_usages");

      let recordedUsages = 0;
      let brokenReferences = 0;
      const usedKeys = new Set<string>();

      for (const u of discovered) {
        const assetKey = `${u.kind}::${u.key}`;
        if (!activeKnownKeys.has(assetKey)) {
          brokenReferences += 1;
          continue;
        }
        await tx.execute({
          sql: `INSERT OR IGNORE INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role, created_at)
                VALUES (?, ?, ?, ?, ?, ?)`,
          args: [u.kind, u.key, u.entityType, u.entityId, u.role, now],
        });
        recordedUsages += 1;
        usedKeys.add(assetKey);
      }

      await tx.execute({
        sql: "UPDATE media_assets SET reconciled_at = ? WHERE kind IN ('logo', 'job-cover', 'blog-cover')",
        args: [now],
      });

      await tx.execute({
        sql: `INSERT INTO content_migrations (name, detail, applied_at)
              VALUES (?, ?, ?)
              ON CONFLICT(name) DO UPDATE SET detail = excluded.detail, applied_at = excluded.applied_at`,
        args: [
          MEDIA_RECONCILIATION_MARKER,
          `scanned:${scannedEntities} usages:${recordedUsages} broken:${brokenReferences}`,
          now,
        ],
      });

      let reconciledAssets = 0;
      let orphanAssets = 0;
      for (const r of activeAssetsRes.rows as Array<{
        kind?: unknown;
        owner_key?: unknown;
        deleted_at?: unknown;
      }>) {
        const k = String(r.kind || "");
        if (!isMediaKind(k)) continue;
        reconciledAssets += 1;
        if (!r.deleted_at && !usedKeys.has(`${k}::${String(r.owner_key)}`)) {
          orphanAssets += 1;
        }
      }

      await tx.commit();
      return {
        reconciledAt: now,
        scannedEntities,
        recordedUsages,
        reconciledAssets,
        orphanAssets,
        brokenReferences,
      };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  /**
   * Synchronizes usage for a single entity inside an atomic write transaction.
   * Refuses if the target media asset is missing or quarantined (enforced both
   * explicitly and by the SQLite BEFORE INSERT trigger).
   */
  public async syncEntityUsage(
    entityType: MediaEntityType,
    entityId: number,
    role: MediaUsageRole,
    mediaUrlValue: string | null | undefined,
  ): Promise<void> {
    await this.ensureSchema();
    const tx = await this.dbClient.transaction("write");
    try {
      const check = await this.assertActiveMediaReference(mediaUrlValue, undefined, tx);
      if (!check.ok) {
        throw new MediaValidationError(check.error);
      }
      const stmts = buildEntityUsageSyncStatements({
        entityType,
        entityId,
        dedicatedRole: role,
        dedicatedUrl: mediaUrlValue,
      });
      for (const s of stmts) {
        await tx.execute(s);
      }
      if (check.parsed) {
        await tx.execute({
          sql: "UPDATE media_assets SET reconciled_at = COALESCE(reconciled_at, ?) WHERE kind = ? AND owner_key = ? AND deleted_at IS NULL",
          args: [nowIso(), check.parsed.kind, check.parsed.ownerKey],
        });
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  /**
   * Computes the exact deduplicated UNION of all live references to `(kind, ownerKey)`
   * across `media_usages`, all 4 dedicated URL columns, and all embedded content columns.
   */
  public async listExactLiveUsageKeys(
    kind: MediaKind,
    ownerKey: string,
    q: Queryable = this.dbClient,
  ): Promise<Set<string>> {
    if (q === this.dbClient) await this.ensureSchema();
    const union = new Set<string>();

    const trackedRes = await q.execute({
      sql: "SELECT entity_type, entity_id, usage_role FROM media_usages WHERE media_kind = ? AND media_key = ?",
      args: [kind, ownerKey],
    });
    for (const r of trackedRes.rows as Array<{
      entity_type?: unknown;
      entity_id?: unknown;
      usage_role?: unknown;
    }>) {
      union.add(`${String(r.entity_type)}:${Number(r.entity_id)}:${String(r.usage_role)}`);
    }

    const tablesRes = await q.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('alerts', 'blog_posts', 'agencies', 'institutions')",
    );
    const tables = new Set((tablesRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

    if (tables.has("alerts")) {
      const alertCols = new Set(
        ((await q.execute("PRAGMA table_info(alerts)")).rows as Array<{ name?: unknown }>).map((r) => String(r.name)),
      );
      const hasIntro = alertCols.has("intro");
      const res = await q.execute(
        hasIntro
          ? "SELECT id, cover_image_url, description, intro FROM alerts"
          : "SELECT id, cover_image_url, description, NULL AS intro FROM alerts",
      );
      for (const r of res.rows as Array<Record<string, unknown>>) {
        const id = Number(r.id);
        if (urlMatchesExactMediaAsset(r.cover_image_url ? String(r.cover_image_url) : null, kind, ownerKey)) {
          union.add(`alert:${id}:job_cover`);
        }
        if (
          extractAllMediaRefsFromText(r.description ? String(r.description) : null).some(
            (ref) => ref.kind === kind && ref.ownerKey === ownerKey,
          ) ||
          extractAllMediaRefsFromText(r.intro ? String(r.intro) : null).some(
            (ref) => ref.kind === kind && ref.ownerKey === ownerKey,
          )
        ) {
          union.add(`alert:${id}:alert_content`);
        }
      }
    }

    if (tables.has("blog_posts")) {
      const res = await q.execute("SELECT id, cover_image_url, content, body FROM blog_posts");
      for (const r of res.rows as Array<Record<string, unknown>>) {
        const id = Number(r.id);
        if (urlMatchesExactMediaAsset(r.cover_image_url ? String(r.cover_image_url) : null, kind, ownerKey)) {
          union.add(`blog_post:${id}:blog_cover`);
        }
        if (
          extractAllMediaRefsFromText(r.content ? String(r.content) : null).some(
            (ref) => ref.kind === kind && ref.ownerKey === ownerKey,
          ) ||
          extractAllMediaRefsFromText(r.body ? String(r.body) : null).some(
            (ref) => ref.kind === kind && ref.ownerKey === ownerKey,
          )
        ) {
          union.add(`blog_post:${id}:blog_content`);
        }
      }
    }

    if (tables.has("agencies")) {
      const res = await q.execute("SELECT id, logo_url, description FROM agencies");
      for (const r of res.rows as Array<Record<string, unknown>>) {
        const id = Number(r.id);
        if (urlMatchesExactMediaAsset(r.logo_url ? String(r.logo_url) : null, kind, ownerKey)) {
          union.add(`agency:${id}:agency_logo`);
        }
        if (
          extractAllMediaRefsFromText(r.description ? String(r.description) : null).some(
            (ref) => ref.kind === kind && ref.ownerKey === ownerKey,
          )
        ) {
          union.add(`agency:${id}:agency_content`);
        }
      }
    }

    if (tables.has("institutions")) {
      const res = await q.execute(
        "SELECT id, logo_url FROM institutions WHERE logo_url IS NOT NULL AND logo_url != ''",
      );
      for (const r of res.rows as Array<Record<string, unknown>>) {
        if (urlMatchesExactMediaAsset(r.logo_url ? String(r.logo_url) : null, kind, ownerKey)) {
          union.add(`institution:${Number(r.id)}:institution_logo`);
        }
      }
    }

    return union;
  }

  public async countExactLiveUsages(
    kind: MediaKind,
    ownerKey: string,
    q: Queryable = this.dbClient,
  ): Promise<number> {
    const union = await this.listExactLiveUsageKeys(kind, ownerKey, q);
    return union.size;
  }

  /**
   * Immutable storage boundary write:
   * - Unconditionally decodes and validates raster bytes (never trusts caller metadata).
   * - Never overwrites an existing `(kind, owner_key)` row and never silently clears `deleted_at`.
   * - Throws `MediaKeyConflictError` (409) if the exact key already exists (unless internal
   *   `allowIdempotentExisting` is set for legacy migration, which returns the existing active row untouched).
   */
  public async put(input: MediaPutInput, q: Queryable = this.dbClient): Promise<MediaStoredAsset> {
    if (q === this.dbClient) await this.ensureSchema();
    if (!isMediaKind(input.kind)) {
      throw new MediaValidationError(`Unsupported media kind: ${String(input.kind)}`);
    }
    if (!isValidMediaOwnerKey(input.ownerKey)) {
      throw new MediaValidationError(`Invalid media owner_key: ${String(input.ownerKey)}`);
    }

    const rawB64 = String(input.dataBase64 || "").replace(/\s+/g, "");
    if (!rawB64) {
      throw new MediaValidationError("Uploaded image is empty.");
    }
    const buf = Buffer.from(rawB64, "base64");
    const mimeType = String(input.mimeType || "").toLowerCase();

    let byteSize: number;
    let sha256: string;
    let width: number | null = null;
    let height: number | null = null;
    let normalizedBase64: string;

    if (mimeType === "image/svg+xml") {
      if (!input.allowLegacyMigrationSvg) {
        throw new MediaValidationError("SVG uploads are not accepted. Upload a PNG, JPEG, WebP or GIF image.");
      }
      const svgText = buf.toString("utf8");
      const safety = validateSvgSafety(svgText);
      if (!safety.ok) throw new MediaValidationError(safety.error);
      byteSize = buf.length;
      sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      normalizedBase64 = buf.toString("base64");
    } else {
      const validated = validateDecodedRasterImage(mimeType, buf, input.kind);
      if (!validated.ok) {
        throw new MediaValidationError(validated.error);
      }
      byteSize = validated.byteSize;
      sha256 = validated.sha256;
      width = validated.width;
      height = validated.height;
      normalizedBase64 = validated.dataBase64;
    }

    const now = nowIso();
    const externalWriteAllowed = q === this.dbClient;
    let r2Object: R2StoredObject | null = null;
    if (this.storageMode === "r2" && externalWriteAllowed) {
      r2Object = await this.uploadToR2({
        kind: input.kind,
        ownerKey: input.ownerKey,
        mimeType,
        bytes: Buffer.from(normalizedBase64, "base64"),
        sha256,
      });
    }
    const shouldMarkReconciled =
      input.markReconciled !== undefined ? input.markReconciled : await this.isReconciled(q);
    const reconciledAt = shouldMarkReconciled ? now : null;

    try {
      await q.execute({
        sql: `INSERT INTO media_assets (
                kind, owner_key, mime_type, data_base64, byte_size,
                sha256, width, height, alt_text, source_url,
                verification_status, uploaded_by, storage_provider,
                object_key, public_url, migrated_at, migration_verified_at,
                reconciled_at, deleted_at, deleted_by, delete_reason,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?)`,
        args: [
          input.kind,
          input.ownerKey,
          mimeType,
          normalizedBase64,
          byteSize,
          sha256,
          width,
          height,
          input.altText ?? null,
          input.sourceUrl ?? null,
          input.verificationStatus ?? "unverified",
          input.uploadedBy ?? null,
          r2Object ? "r2" : "turso",
          r2Object?.objectKey ?? null,
          r2Object?.publicUrl ?? null,
          r2Object ? now : null,
          r2Object ? now : null,
          reconciledAt,
          now,
          now,
        ],
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/UNIQUE constraint failed/i.test(msg)) {
        if (input.allowIdempotentExisting) {
          const existing = await this.get(input.kind, input.ownerKey, { includeQuarantined: false }, q);
          if (existing) return existing;
        }
        throw new MediaKeyConflictError(
          `Media asset '${input.kind}/${input.ownerKey}' already exists. Overwriting or silently restoring existing keys is forbidden.`,
        );
      }
      throw err;
    }

    let stored = await this.get(input.kind, input.ownerKey, { includeQuarantined: true }, q);
    if (!stored) {
      throw new Error(`Failed to read back stored media asset ${input.kind}/${input.ownerKey}`);
    }
    if (this.storageMode === "dual" && externalWriteAllowed && !stored.deletedAt) {
      try {
        const object = await this.uploadToR2({
          kind: input.kind,
          ownerKey: input.ownerKey,
          mimeType,
          bytes: Buffer.from(normalizedBase64, "base64"),
          sha256,
        });
        await this.markR2Migrated(stored, object);
        stored = (await this.get(input.kind, input.ownerKey, { includeQuarantined: true })) || stored;
      } catch (err) {
        // Dual mode is transitional: Turso bytes are already safely stored and
        // remain the delivery source. Leave migration fields empty so the
        // backfill can retry; never fail an otherwise stored upload or leak
        // credential-bearing error detail.
        console.error(
          `R2 dual-write failed for ${input.kind}/${input.ownerKey}: ${
            err instanceof Error ? err.message : "unknown error"
          }`,
        );
      }
    }
    return stored;
  }

  public async getMeta(
    kind: string,
    ownerKey: string,
    options?: { includeQuarantined?: boolean },
    q: Queryable = this.dbClient,
  ): Promise<{
    mimeType: string;
    updatedAt: string;
    sha256: string;
    byteSize: number;
    publicUrl: string | null;
    migrationVerifiedAt: string | null;
  } | null> {
    if (q === this.dbClient) await this.ensureSchema();
    const sql = options?.includeQuarantined
      ? "SELECT mime_type, updated_at, sha256, byte_size, public_url, migration_verified_at FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1"
      : "SELECT mime_type, updated_at, sha256, byte_size, public_url, migration_verified_at FROM media_assets WHERE kind = ? AND owner_key = ? AND deleted_at IS NULL LIMIT 1";
    const res = await q.execute({ sql, args: [kind, ownerKey] });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      mimeType: String(row.mime_type || ""),
      updatedAt: String(row.updated_at || ""),
      sha256: String(row.sha256 || ""),
      byteSize: Number(row.byte_size || 0),
      publicUrl: row.public_url ? String(row.public_url) : null,
      migrationVerifiedAt: row.migration_verified_at ? String(row.migration_verified_at) : null,
    };
  }

  public async get(
    kind: string,
    ownerKey: string,
    options?: { includeQuarantined?: boolean },
    q: Queryable = this.dbClient,
  ): Promise<MediaStoredAsset | null> {
    if (q === this.dbClient) await this.ensureSchema();
    const sql = options?.includeQuarantined
      ? "SELECT * FROM media_assets WHERE kind = ? AND owner_key = ? LIMIT 1"
      : "SELECT * FROM media_assets WHERE kind = ? AND owner_key = ? AND deleted_at IS NULL LIMIT 1";
    const res = await q.execute({ sql, args: [kind, ownerKey] });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    return row ? mapAssetRow(row) : null;
  }

  public async getById(
    id: number,
    options?: { includeQuarantined?: boolean },
    q: Queryable = this.dbClient,
  ): Promise<MediaStoredAsset | null> {
    if (q === this.dbClient) await this.ensureSchema();
    const sql = options?.includeQuarantined
      ? "SELECT * FROM media_assets WHERE id = ? LIMIT 1"
      : "SELECT * FROM media_assets WHERE id = ? AND deleted_at IS NULL LIMIT 1";
    const res = await q.execute({ sql, args: [id] });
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
    const kindFilter = filter.kind && filter.kind !== "all" ? filter.kind : null;
    const statusFilter = filter.status || "active";
    const search = String(filter.search || "").trim().toLowerCase();
    const offset = Math.max(0, filter.offset ?? 0);
    const limit = Math.max(1, Math.min(200, filter.limit ?? 50));

    // Shared scope clauses (kind + search) ensure rows, filtered count, pagination,
    // and scoped status counts all execute over the exact same dataset.
    const scopeClauses: string[] = [];
    const scopeArgs: Array<string | number> = [];
    if (kindFilter) {
      scopeClauses.push("m.kind = ?");
      scopeArgs.push(kindFilter);
    }
    if (search) {
      const escaped = search.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
      const likePattern = `%${escaped}%`;
      scopeClauses.push(
        "(LOWER(m.owner_key) LIKE ? ESCAPE '\\' OR LOWER(m.kind) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(m.alt_text, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(m.sha256, '')) LIKE ? ESCAPE '\\')",
      );
      scopeArgs.push(likePattern, likePattern, likePattern, likePattern);
    }
    const scopeWhereSql = scopeClauses.length > 0 ? `WHERE ${scopeClauses.join(" AND ")}` : "";

    const filterClauses = [...scopeClauses];
    if (statusFilter === "active") {
      filterClauses.push("m.deleted_at IS NULL");
    } else if (statusFilter === "quarantined") {
      filterClauses.push("m.deleted_at IS NOT NULL");
    } else if (statusFilter === "orphans") {
      filterClauses.push(
        "m.deleted_at IS NULL AND m.reconciled_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM media_usages u WHERE u.media_kind = m.kind AND u.media_key = m.owner_key)",
      );
    } else if (statusFilter === "unreconciled") {
      filterClauses.push("m.deleted_at IS NULL AND m.reconciled_at IS NULL");
    }
    const filterWhereSql = filterClauses.length > 0 ? `WHERE ${filterClauses.join(" AND ")}` : "";

    const [rowsRes, countRes, statsRes] = await Promise.all([
      this.dbClient.execute({
        sql: `SELECT m.id, m.kind, m.owner_key, m.mime_type, m.byte_size, m.sha256,
                     m.width, m.height, m.alt_text, m.source_url, m.verification_status,
                     m.uploaded_by, m.storage_provider, m.object_key, m.public_url,
                     m.migrated_at, m.migration_verified_at, m.reconciled_at,
                     m.deleted_at, m.deleted_by, m.delete_reason, m.created_at, m.updated_at,
                     (SELECT COUNT(*) FROM media_usages u WHERE u.media_kind = m.kind AND u.media_key = m.owner_key) AS usage_count
              FROM media_assets m
              ${filterWhereSql}
              ORDER BY m.updated_at DESC, m.id DESC
              LIMIT ? OFFSET ?`,
        args: [...scopeArgs, limit, offset],
      }),
      this.dbClient.execute({
        sql: `SELECT COUNT(*) AS filtered_count FROM media_assets m ${filterWhereSql}`,
        args: scopeArgs,
      }),
      this.dbClient.execute({
        sql: `SELECT
                SUM(CASE WHEN m.deleted_at IS NULL AND m.reconciled_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM media_usages u WHERE u.media_kind = m.kind AND u.media_key = m.owner_key) THEN 1 ELSE 0 END) AS orphan_count,
                SUM(CASE WHEN m.deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS quarantined_count,
                SUM(CASE WHEN m.deleted_at IS NULL AND m.reconciled_at IS NULL THEN 1 ELSE 0 END) AS unreconciled_count
              FROM media_assets m
              ${scopeWhereSql}`,
        args: scopeArgs,
      }),
    ]);

    const pageRows: MediaAssetSummary[] = (rowsRes.rows as Array<Record<string, unknown>>).map((row) => {
      const asset = mapAssetRow({ ...row, data_base64: "" });
      return toSummary(asset, Number(row.usage_count || 0));
    });

    const filteredCount = Number((countRes.rows[0] as Record<string, unknown> | undefined)?.filtered_count || 0);
    const statRow = (statsRes.rows[0] as Record<string, unknown> | undefined) || {};
    const orphanCount = Number(statRow.orphan_count || 0);
    const quarantinedCount = Number(statRow.quarantined_count || 0);
    const unreconciledCount = Number(statRow.unreconciled_count || 0);

    return {
      results: pageRows,
      count: filteredCount,
      total: filteredCount,
      orphan_count: orphanCount,
      quarantined_count: quarantinedCount,
      unreconciled_count: unreconciledCount,
      reconciled,
    };
  }

  /**
   * Soft-deletes (quarantines) an exact `media_assets` row inside a single IMMEDIATE
   * write transaction:
   * - Exact `(id, kind, owner_key)` equality only — zero prefix/LIKE/wildcard deletion.
   * - Refuses if global reconciliation has not run OR this asset is unreconciled/unknown kind.
   * - Checks full UNION of `media_usages` + all live dedicated & embedded entity references
   *   while holding the SQLite write lock, backed by `trg_media_assets_block_quarantine_in_use`.
   * - Never hard-deletes bytes (Gate 2 quarantine-first rule).
   */
  public async quarantineById(
    id: number,
    actor: string,
    reason: string,
  ): Promise<MediaQuarantineResult> {
    await this.ensureSchema();
    const tx = await this.dbClient.transaction("write");
    try {
      const existing = await this.getById(id, { includeQuarantined: true }, tx);
      if (!existing) {
        await tx.rollback();
        return { ok: false, status: 404, code: "NOT_FOUND", error: "Media asset not found." };
      }
      if (existing.deletedAt) {
        await tx.rollback();
        return {
          ok: false,
          status: 409,
          code: "ALREADY_QUARANTINED",
          error: "Media asset is already quarantined.",
        };
      }

      const globallyReconciled = await this.isReconciled(tx);
      if (!globallyReconciled || !existing.reconciledAt || !isMediaKind(existing.kind)) {
        await tx.rollback();
        return {
          ok: false,
          status: 409,
          code: "UNRECONCILED",
          error: "Cannot quarantine an unreconciled or unknown media asset. Run media usage reconciliation first.",
        };
      }

      const liveUsages = await this.listExactLiveUsageKeys(existing.kind, existing.ownerKey, tx);
      if (liveUsages.size > 0) {
        await tx.rollback();
        return {
          ok: false,
          status: 409,
          code: "IN_USE",
          error: `Cannot quarantine media asset while ${liveUsages.size} reference(s) remain.`,
          usageCount: liveUsages.size,
        };
      }

      const now = nowIso();
      const updateRes = await tx.execute({
        sql: `UPDATE media_assets
              SET deleted_at = ?, deleted_by = ?, delete_reason = ?, updated_at = ?
              WHERE id = ?
                AND kind = ?
                AND owner_key = ?
                AND deleted_at IS NULL
                AND reconciled_at IS NOT NULL`,
        args: [
          now,
          actor || "admin",
          reason.trim() || "Quarantined",
          now,
          existing.id,
          existing.kind,
          existing.ownerKey,
        ],
      });

      if (Number(updateRes.rowsAffected || 0) === 0) {
        await tx.rollback();
        return {
          ok: false,
          status: 409,
          code: "ALREADY_QUARANTINED",
          error: "Media asset could not be quarantined.",
        };
      }

      const quarantined = await this.getById(id, { includeQuarantined: true }, tx);
      await tx.commit();
      return {
        ok: true,
        asset: toSummary(quarantined!, 0),
      };
    } catch (err: unknown) {
      await tx.rollback().catch(() => {});
      const msg = err instanceof Error ? err.message : String(err);
      if (/MEDIA_ASSET_IN_USE/i.test(msg)) {
        const usageCount = await this.countExactLiveUsages(
          (await this.getById(id, { includeQuarantined: true }))?.kind || "job-cover",
          (await this.getById(id, { includeQuarantined: true }))?.ownerKey || "",
        ).catch(() => 1);
        return {
          ok: false,
          status: 409,
          code: "IN_USE",
          error: `Cannot quarantine media asset while ${usageCount || 1} reference(s) remain.`,
          usageCount: usageCount || 1,
        };
      }
      throw err;
    }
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
   * Transactional replacement of an existing media asset:
   * 1. Validates upload and allocates a strictly unique new key (never overwrites any pre-existing row).
   * 2. Inserts the brand-new immutable asset.
   * 3. Inside a single IMMEDIATE write transaction, re-points EVERY exact dedicated and embedded
   *    reference across `alerts`, `blog_posts`, `agencies`, `institutions`, and `media_usages`.
   *    If the transaction fails, all references roll back cleanly and only the brand-new unused
   *    asset is quarantined (old asset and all pre-existing keys remain 100% untouched).
   * 4. Only if `options.quarantineOld === true` (caller verified `media:delete`) and remaining
   *    usage count is 0, soft-quarantines the exact old asset.
   */
  public async replaceAssetById(
    id: number,
    dataUrl: unknown,
    actor: string,
    options?: {
      altText?: string | null;
      sourceUrl?: string | null;
      reason?: string;
      /** Caller must enforce `media:delete` permission before setting this to true. */
      quarantineOld?: boolean;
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

    const newOwnerKey = await this.allocateUniqueOwnerKey(
      oldAsset.kind,
      oldAsset.ownerKey,
      validated.sha256,
    );

    // Step 1: Insert brand-new immutable asset (never overwrites existing keys).
    const newAsset = await this.put({
      kind: oldAsset.kind,
      ownerKey: newOwnerKey,
      mimeType: validated.mimeType,
      dataBase64: validated.dataBase64,
      altText: options?.altText !== undefined ? options.altText : oldAsset.altText,
      sourceUrl: options?.sourceUrl !== undefined ? options.sourceUrl : oldAsset.sourceUrl,
      verificationStatus: "unverified",
      uploadedBy: actor,
      markReconciled: await this.isReconciled(),
    });

    // Step 2: Atomically re-point all exact dedicated + embedded references inside one write tx.
    let updatedReferences = 0;
    const tx = await this.dbClient.transaction("write");
    try {
      if (options?.beforeReferenceUpdate) {
        await options.beforeReferenceUpdate();
      }

      const tablesRes = await tx.execute(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('alerts', 'blog_posts', 'agencies', 'institutions')",
      );
      const tables = new Set((tablesRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

      if (tables.has("alerts")) {
        const alertCols = new Set(
          ((await tx.execute("PRAGMA table_info(alerts)")).rows as Array<{ name?: unknown }>).map((r) => String(r.name)),
        );
        const hasIntro = alertCols.has("intro");
        const rows = (
          await tx.execute(
            hasIntro
              ? "SELECT id, cover_image_url, description, intro FROM alerts"
              : "SELECT id, cover_image_url, description, NULL AS intro FROM alerts",
          )
        ).rows as Array<Record<string, unknown>>;
        for (const r of rows) {
          let rowChanged = false;
          let nextCover = r.cover_image_url ? String(r.cover_image_url) : null;
          if (urlMatchesExactMediaAsset(nextCover, oldAsset.kind, oldAsset.ownerKey)) {
            nextCover = newAsset.url;
            rowChanged = true;
          }
          let nextDesc = r.description ? String(r.description) : null;
          if (nextDesc) {
            const rep = replaceExactMediaRefsInText(nextDesc, oldAsset.kind, oldAsset.ownerKey, newAsset.url);
            if (rep.changed) {
              nextDesc = rep.text;
              rowChanged = true;
            }
          }
          let nextIntro = r.intro ? String(r.intro) : null;
          if (hasIntro && nextIntro) {
            const rep = replaceExactMediaRefsInText(nextIntro, oldAsset.kind, oldAsset.ownerKey, newAsset.url);
            if (rep.changed) {
              nextIntro = rep.text;
              rowChanged = true;
            }
          }
          if (rowChanged) {
            await tx.execute(
              hasIntro
                ? {
                    sql: "UPDATE alerts SET cover_image_url = ?, description = ?, intro = ? WHERE id = ?",
                    args: [nextCover, nextDesc, nextIntro, Number(r.id)],
                  }
                : {
                    sql: "UPDATE alerts SET cover_image_url = ?, description = ? WHERE id = ?",
                    args: [nextCover, nextDesc, Number(r.id)],
                  },
            );
            updatedReferences += 1;
          }
        }
      }

      if (tables.has("blog_posts")) {
        const rows = (await tx.execute("SELECT id, cover_image_url, content, body FROM blog_posts"))
          .rows as Array<Record<string, unknown>>;
        for (const r of rows) {
          let rowChanged = false;
          let nextCover = r.cover_image_url ? String(r.cover_image_url) : null;
          if (urlMatchesExactMediaAsset(nextCover, oldAsset.kind, oldAsset.ownerKey)) {
            nextCover = newAsset.url;
            rowChanged = true;
          }
          let nextContent = r.content ? String(r.content) : null;
          if (nextContent) {
            const rep = replaceExactMediaRefsInText(nextContent, oldAsset.kind, oldAsset.ownerKey, newAsset.url);
            if (rep.changed) {
              nextContent = rep.text;
              rowChanged = true;
            }
          }
          let nextBody = r.body ? String(r.body) : null;
          if (nextBody) {
            const rep = replaceExactMediaRefsInText(nextBody, oldAsset.kind, oldAsset.ownerKey, newAsset.url);
            if (rep.changed) {
              nextBody = rep.text;
              rowChanged = true;
            }
          }
          if (rowChanged) {
            await tx.execute({
              sql: "UPDATE blog_posts SET cover_image_url = ?, content = ?, body = ? WHERE id = ?",
              args: [nextCover, nextContent, nextBody, Number(r.id)],
            });
            updatedReferences += 1;
          }
        }
      }

      if (tables.has("agencies")) {
        const rows = (await tx.execute("SELECT id, logo_url, description FROM agencies"))
          .rows as Array<Record<string, unknown>>;
        for (const r of rows) {
          let rowChanged = false;
          let nextLogo = r.logo_url ? String(r.logo_url) : null;
          if (urlMatchesExactMediaAsset(nextLogo, oldAsset.kind, oldAsset.ownerKey)) {
            nextLogo = newAsset.url;
            rowChanged = true;
          }
          let nextDesc = r.description ? String(r.description) : null;
          if (nextDesc) {
            const rep = replaceExactMediaRefsInText(nextDesc, oldAsset.kind, oldAsset.ownerKey, newAsset.url);
            if (rep.changed) {
              nextDesc = rep.text;
              rowChanged = true;
            }
          }
          if (rowChanged) {
            await tx.execute({
              sql: "UPDATE agencies SET logo_url = ?, description = ? WHERE id = ?",
              args: [nextLogo, nextDesc, Number(r.id)],
            });
            updatedReferences += 1;
          }
        }
      }

      if (tables.has("institutions")) {
        const rows = (
          await tx.execute(
            "SELECT id, logo_url FROM institutions WHERE logo_url IS NOT NULL AND logo_url != ''",
          )
        ).rows as Array<Record<string, unknown>>;
        for (const r of rows) {
          if (urlMatchesExactMediaAsset(String(r.logo_url), oldAsset.kind, oldAsset.ownerKey)) {
            await tx.execute({
              sql: "UPDATE institutions SET logo_url = ? WHERE id = ?",
              args: [newAsset.url, Number(r.id)],
            });
            updatedReferences += 1;
          }
        }
      }

      await tx.execute({
        sql: "UPDATE OR IGNORE media_usages SET media_key = ? WHERE media_kind = ? AND media_key = ?",
        args: [newAsset.ownerKey, oldAsset.kind, oldAsset.ownerKey],
      });
      await tx.execute({
        sql: "DELETE FROM media_usages WHERE media_kind = ? AND media_key = ?",
        args: [oldAsset.kind, oldAsset.ownerKey],
      });

      await tx.commit();
    } catch (err: unknown) {
      await tx.rollback().catch(() => {});
      // Quarantine ONLY the brand-new unused asset created by this call (never oldAsset or pre-existing keys).
      await this.quarantineById(
        newAsset.id,
        actor,
        "Rollback: reference update failed during media replace",
      ).catch(() => {});
      return {
        ok: false,
        status: 500,
        error: err instanceof Error ? err.message : "Failed to update references during media replacement.",
      };
    }

    // Step 3: Quarantine exact old asset ONLY if explicitly authorized (`quarantineOld === true`).
    let oldQuarantined = false;
    let finalOldAsset: MediaAssetSummary;
    if (options?.quarantineOld === true) {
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
      const oldUsages = await this.countExactLiveUsages(oldAsset.kind, oldAsset.ownerKey);
      finalOldAsset = toSummary(oldAsset, oldUsages);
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
