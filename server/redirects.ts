import type { Client, Transaction } from "@libsql/client";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "../src/lib/permanent-redirects";
import { reconcileAdditiveSchemaColumns } from "./schema-migrations";

export type RedirectType = "path" | "blog_slug";
export const VALID_REDIRECT_TYPES: readonly RedirectType[] = ["path", "blog_slug"] as const;
export const VALID_REDIRECT_STATUS_CODES: readonly number[] = [301, 302, 307, 308] as const;

export const REDIRECTS_SEED_MARKER = "redirects_v2_clean_seeded";
const LEGACY_REDIRECTS_SEED_MARKER = "redirects_v1_seeded";

const PLACEHOLDER_SEGMENTS = new Set(["undefined", "null", "nan"]);

/**
 * Returns true when any path segment is a route template placeholder ($param, %24param,
 * :param, [param], {param}) or JS serialization artifact (undefined, null, nan).
 */
export function isPlaceholderRedirectPath(rawPath: string): boolean {
  const pathOnly = String(rawPath || "").split("?")[0] || "";
  if (pathOnly.includes("$") || /%24/i.test(pathOnly)) return true;

  let decoded = pathOnly;
  for (let pass = 0; pass < 3; pass += 1) {
    try {
      const next = decodeURIComponent(decoded);
      if (next.includes("$") || /%24/i.test(next)) return true;
      if (next === decoded) break;
      decoded = next;
    } catch {
      break;
    }
  }

  const segments = decoded.split("/").filter(Boolean);
  for (const seg of segments) {
    const trimmed = seg.trim();
    const lower = trimmed.toLowerCase();
    if (PLACEHOLDER_SEGMENTS.has(lower)) return true;
    if (trimmed.startsWith("$") || trimmed.startsWith(":")) return true;
    if (/^\[[^\]]+\]$/.test(trimmed) || /^\{[^}]+\}$/.test(trimmed)) return true;
  }
  return false;
}

const PROTECTED_EXACT_SOURCES = new Set<string>([
  "/",
  "/api",
  "/admin",
  "/sitemap.xml",
  "/robots.txt",
  "/manifest.json",
  "/offline.html",
  "/service-worker.js",
]);

const PROTECTED_SOURCE_PREFIXES = ["/api/", "/admin/"];

export interface LegacyRedirectSeed {
  sourcePath: string;
  targetPath: string;
  statusCode: 301;
  redirectType: RedirectType;
  notes: string;
}

export interface RedirectRecord {
  id: number;
  sourcePath: string;
  targetPath: string;
  statusCode: number;
  redirectType: RedirectType;
  isActive: boolean;
  isLegacySeed: boolean;
  notes: string;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export class RedirectValidationError extends Error {
  public readonly status: number;
  public readonly code: string;
  constructor(message: string, code = "REDIRECT_VALIDATION_FAILED", status = 400) {
    super(message);
    this.name = "RedirectValidationError";
    this.code = code;
    this.status = status;
  }
}

export class RedirectConflictError extends Error {
  public readonly status = 409;
  public readonly code: string;
  constructor(message: string, code = "REDIRECT_CONFLICT") {
    super(message);
    this.name = "RedirectConflictError";
    this.code = code;
  }
}

type Queryable = Pick<Client, "execute"> | Pick<Transaction, "execute">;
type DbLike = Pick<Client, "execute" | "transaction">;

function nowIso(): string {
  return new Date().toISOString();
}

function hasControlOrWhitespace(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Returns the canonical list of legitimate static redirects (19 PATH_REDIRECTS + 2 BLOG_SLUG_REDIRECTS = 21)
 * after validating against placeholder junk ($agencyShort, %24agencyShort, undefined, null) so junk can never
 * be seeded or backfilled into the database.
 */
export function getLegacyRedirectSeeds(): LegacyRedirectSeed[] {
  const seeds: LegacyRedirectSeed[] = [];
  for (const [source, target] of Object.entries(PATH_REDIRECTS)) {
    if (isPlaceholderRedirectPath(source) || isPlaceholderRedirectPath(target)) {
      continue;
    }
    const cleanSource = validateAndNormalizeRedirectPath(source, "source");
    const cleanTarget = validateAndNormalizeRedirectPath(target, "target");
    seeds.push({
      sourcePath: cleanSource,
      targetPath: cleanTarget,
      statusCode: 301,
      redirectType: "path",
      notes: "Migrated from permanent-redirects PATH_REDIRECTS",
    });
  }
  for (const [oldSlug, newSlug] of Object.entries(BLOG_SLUG_REDIRECTS)) {
    const rawSource = `/blog/${oldSlug}`;
    const rawTarget = `/blog/${newSlug}`;
    if (isPlaceholderRedirectPath(rawSource) || isPlaceholderRedirectPath(rawTarget)) {
      continue;
    }
    seeds.push({
      sourcePath: validateAndNormalizeRedirectPath(rawSource, "source"),
      targetPath: validateAndNormalizeRedirectPath(rawTarget, "target"),
      statusCode: 301,
      redirectType: "blog_slug",
      notes: "Migrated from permanent-redirects BLOG_SLUG_REDIRECTS",
    });
  }
  return seeds;
}

/**
 * Validates and normalizes an internal RecruitmentAlert redirect source or target path.
 * Architectural Correction B:
 * - Strictly internal paths only (starts with single '/').
 * - Rejects external URLs (http://, https://), protocol-relative URLs (//...),
 *   URI schemes, backslashes, '..', control chars, whitespace, '@', fragments,
 *   consecutive slashes, malformed percent-encoding, multi-pass decoded bypasses,
 *   and template/placeholder paths ($agencyShort, %24agencyShort, undefined, null).
 */
export function validateAndNormalizeRedirectPath(
  rawPath: unknown,
  role: "source" | "target",
): string {
  if (typeof rawPath !== "string") {
    throw new RedirectValidationError(`Redirect ${role} must be a string.`, "INVALID_PATH", 400);
  }
  const trimmed = rawPath.trim();
  if (!trimmed) {
    throw new RedirectValidationError(`Redirect ${role} cannot be empty.`, "EMPTY_PATH", 400);
  }
  if (trimmed.length > 300) {
    throw new RedirectValidationError(`Redirect ${role} exceeds 300 characters.`, "PATH_TOO_LONG", 400);
  }
  if (hasControlOrWhitespace(trimmed)) {
    throw new RedirectValidationError(
      `Redirect ${role} cannot contain whitespace or control characters.`,
      "INVALID_CHARS",
      400,
    );
  }
  if (!trimmed.startsWith("/")) {
    throw new RedirectValidationError(
      `Redirect ${role} must be an internal path starting with '/'. External URLs are forbidden.`,
      "EXTERNAL_REDIRECT_FORBIDDEN",
      400,
    );
  }
  if (trimmed.startsWith("//") || trimmed.includes("\\")) {
    throw new RedirectValidationError(
      `Redirect ${role} cannot use protocol-relative ('//') or backslash ('\\') paths.`,
      "EXTERNAL_REDIRECT_FORBIDDEN",
      400,
    );
  }
  if (trimmed.includes("#")) {
    throw new RedirectValidationError(
      `Redirect ${role} cannot contain '#' URL fragments.`,
      "FRAGMENT_FORBIDDEN",
      400,
    );
  }
  if (trimmed.includes("@")) {
    throw new RedirectValidationError(
      `Redirect ${role} cannot contain '@' authority characters.`,
      "INVALID_AUTHORITY",
      400,
    );
  }

  let rawPathPart = trimmed;
  let rawQueryPart = "";
  const qIdx = trimmed.indexOf("?");
  if (qIdx !== -1) {
    if (role === "source") {
      throw new RedirectValidationError(
        "Redirect source_path cannot contain a query string. Match by pathname only.",
        "SOURCE_QUERY_FORBIDDEN",
        400,
      );
    }
    rawPathPart = trimmed.slice(0, qIdx);
    rawQueryPart = trimmed.slice(qIdx);
    if (!rawPathPart.startsWith("/")) {
      throw new RedirectValidationError("Redirect target path is invalid.", "INVALID_PATH", 400);
    }
  }

  // Iteratively decode percent-encoding (up to 3 passes) and reject any encoded
  // traversal, slashes (%2f), backslashes (%5c), schemes, or control characters.
  let currentDecoded = rawPathPart;
  for (let pass = 0; pass < 3; pass += 1) {
    let nextDecoded: string;
    try {
      nextDecoded = decodeURIComponent(currentDecoded);
    } catch {
      throw new RedirectValidationError(
        `Redirect ${role} contains malformed percent-encoding.`,
        "MALFORMED_ENCODING",
        400,
      );
    }
    if (hasControlOrWhitespace(nextDecoded)) {
      throw new RedirectValidationError(
        `Decoded redirect ${role} contains forbidden whitespace or control characters.`,
        "INVALID_CHARS",
        400,
      );
    }
    if (nextDecoded.startsWith("//") || nextDecoded.includes("\\") || nextDecoded.includes("@")) {
      throw new RedirectValidationError(
        `Decoded redirect ${role} contains forbidden external/backslash/authority characters.`,
        "EXTERNAL_REDIRECT_FORBIDDEN",
        400,
      );
    }
    if (/(?:^|\/)\.\.(?:\/|$)/.test(nextDecoded)) {
      throw new RedirectValidationError(
        `Redirect ${role} cannot contain '..' path traversal segments.`,
        "TRAVERSAL_FORBIDDEN",
        400,
      );
    }
    if (/^\/[a-z][a-z0-9+.-]*:/i.test(nextDecoded) || /^[a-z][a-z0-9+.-]*:/i.test(nextDecoded)) {
      throw new RedirectValidationError(
        `Redirect ${role} cannot contain URI schemes.`,
        "EXTERNAL_REDIRECT_FORBIDDEN",
        400,
      );
    }
    // Check if an encoded slash (%2f) decoded to introduce an extra '/'
    if (nextDecoded.includes("//")) {
      throw new RedirectValidationError(
        `Redirect ${role} cannot contain consecutive or encoded double slashes.`,
        "EXTERNAL_REDIRECT_FORBIDDEN",
        400,
      );
    }
    if (nextDecoded === currentDecoded) break;
    currentDecoded = nextDecoded;
  }

  // Verify WHATWG URL resolution stays strictly on site origin
  let resolved: URL;
  try {
    resolved = new URL(trimmed, "https://www.recruitmentalert.com.ng");
  } catch {
    throw new RedirectValidationError(`Redirect ${role} is not a valid internal path.`, "INVALID_PATH", 400);
  }
  if (resolved.origin !== "https://www.recruitmentalert.com.ng") {
    throw new RedirectValidationError(
      `Redirect ${role} resolved outside RecruitmentAlert origin and was rejected.`,
      "EXTERNAL_REDIRECT_FORBIDDEN",
      400,
    );
  }

  const normalizedPath = currentDecoded.replace(/\/$/, "") || "/";

  if (normalizedPath !== "/" && normalizedPath.includes("//")) {
    throw new RedirectValidationError(`Redirect ${role} cannot contain '//'.`, "INVALID_PATH", 400);
  }

  if (isPlaceholderRedirectPath(rawPathPart) || isPlaceholderRedirectPath(normalizedPath)) {
    throw new RedirectValidationError(
      `Redirect ${role} cannot contain placeholder or template segments ($param, %24param, undefined, null).`,
      "PLACEHOLDER_PATH_FORBIDDEN",
      400,
    );
  }

  if (role === "source") {
    const lowerSource = normalizedPath.toLowerCase();
    if (
      PROTECTED_EXACT_SOURCES.has(lowerSource) ||
      PROTECTED_SOURCE_PREFIXES.some((p) => lowerSource.startsWith(p))
    ) {
      throw new RedirectValidationError(
        `Redirect source '${normalizedPath}' is a protected system route and cannot be redirected.`,
        "PROTECTED_SOURCE_ROUTE",
        400,
      );
    }
  }

  return `${normalizedPath}${rawQueryPart}`;
}

export function validateRedirectStatusCode(raw: unknown): number {
  if (raw === undefined || raw === null) return 301;
  const code = Number(raw);
  if (!Number.isInteger(code) || !VALID_REDIRECT_STATUS_CODES.includes(code)) {
    throw new RedirectValidationError(
      `status_code must be one of: ${VALID_REDIRECT_STATUS_CODES.join(", ")}.`,
      "INVALID_STATUS_CODE",
      400,
    );
  }
  return code;
}

export function validateRedirectType(raw: unknown): RedirectType {
  if (raw === undefined || raw === null || raw === "") return "path";
  const str = String(raw).trim();
  if (!(VALID_REDIRECT_TYPES as readonly string[]).includes(str)) {
    throw new RedirectValidationError(
      `redirect_type must be one of: ${VALID_REDIRECT_TYPES.join(", ")}.`,
      "INVALID_REDIRECT_TYPE",
      400,
    );
  }
  return str as RedirectType;
}

function normalizeLookupPath(pathname: string): { rawTrimmed: string; decodedTrimmed: string } {
  const rawTrimmed = String(pathname || "/").replace(/\/$/, "") || "/";
  let decoded = rawTrimmed;
  try {
    decoded = decodeURIComponent(rawTrimmed);
  } catch {
    decoded = rawTrimmed;
  }
  const decodedTrimmed = decoded.replace(/\/$/, "") || "/";
  return { rawTrimmed, decodedTrimmed };
}

/**
 * Resolves a runtime HTTP redirect purely from an active redirect list
 * (used by both DB-backed cache and static fallback with exact parity).
 * Zero database writes occur during public lookup.
 */
export function matchRedirectFromActiveList(
  pathname: string,
  entries: ReadonlyArray<Pick<RedirectRecord, "sourcePath" | "targetPath" | "statusCode">>,
): { targetPath: string; statusCode: number; sourcePath: string } | null {
  const { rawTrimmed, decodedTrimmed } = normalizeLookupPath(pathname);

  // Never match external or malformed double-slash paths
  if (rawTrimmed.startsWith("//") || decodedTrimmed.startsWith("//")) {
    return null;
  }

  for (const entry of entries) {
    if (entry.sourcePath === rawTrimmed || entry.sourcePath === decodedTrimmed) {
      return {
        targetPath: entry.targetPath,
        statusCode: entry.statusCode,
        sourcePath: entry.sourcePath,
      };
    }
  }
  return null;
}

function mapRedirectRow(row: Record<string, unknown>): RedirectRecord {
  return {
    id: Number(row.id),
    sourcePath: String(row.source_path || ""),
    targetPath: String(row.target_path || ""),
    statusCode: Number(row.status_code || 301),
    redirectType: (String(row.redirect_type || "path") === "blog_slug" ? "blog_slug" : "path") as RedirectType,
    isActive: Number(row.is_active) === 1,
    isLegacySeed: Number(row.is_legacy_seed) === 1,
    notes: String(row.notes || ""),
    createdBy: row.created_by ? String(row.created_by) : null,
    updatedBy: row.updated_by ? String(row.updated_by) : null,
    createdAt: String(row.created_at || ""),
    updatedAt: String(row.updated_at || ""),
  };
}

function targetPathWithoutQuery(targetPath: string): string {
  const qIdx = targetPath.indexOf("?");
  const bare = qIdx === -1 ? targetPath : targetPath.slice(0, qIdx);
  return bare.replace(/\/$/, "") || "/";
}

function assertNoConflictLoopOrChain(params: {
  sourcePath: string;
  targetPath: string;
  isActive: boolean;
  excludeId?: number;
  allRows: RedirectRecord[];
}): void {
  const decodedSource = normalizeLookupPath(params.sourcePath).decodedTrimmed;
  const decodedTargetBare = normalizeLookupPath(targetPathWithoutQuery(params.targetPath)).decodedTrimmed;

  // 1. Self-loop check
  if (params.sourcePath === targetPathWithoutQuery(params.targetPath) || decodedSource === decodedTargetBare) {
    throw new RedirectConflictError(
      `Self-redirect loop detected: '${params.sourcePath}' cannot redirect to itself.`,
      "REDIRECT_LOOP",
    );
  }

  // 2. Duplicate source conflict check across all existing rows
  for (const row of params.allRows) {
    if (params.excludeId !== undefined && row.id === params.excludeId) continue;
    const rowDecoded = normalizeLookupPath(row.sourcePath).decodedTrimmed;
    if (row.sourcePath === params.sourcePath) {
      throw new RedirectConflictError(
        `A redirect rule for '${params.sourcePath}' already exists (ID #${row.id}). Edit that rule instead.`,
        "REDIRECT_CONFLICT",
      );
    }
    if (rowDecoded === decodedSource) {
      throw new RedirectConflictError(
        `Conflicting redirect rule already exists at '${row.sourcePath}' (decodes to the same path '${decodedSource}').`,
        "REDIRECT_CONFLICT",
      );
    }
  }

  if (!params.isActive) return;

  // Build active graph (excluding rule being edited)
  const activeMap = new Map<string, string>();
  const activeRows = params.allRows.filter(
    (r) => r.isActive && (params.excludeId === undefined || r.id !== params.excludeId),
  );
  for (const r of activeRows) {
    activeMap.set(normalizeLookupPath(r.sourcePath).decodedTrimmed, normalizeLookupPath(targetPathWithoutQuery(r.targetPath)).decodedTrimmed);
  }
  activeMap.set(decodedSource, decodedTargetBare);

  // 3. Cycle / loop check starting from candidate sourcePath
  const visited: string[] = [decodedSource];
  let cursor = decodedTargetBare;
  for (let hop = 0; hop < 32; hop += 1) {
    if (cursor === decodedSource) {
      throw new RedirectConflictError(
        `Redirect cycle detected: ${[...visited, cursor].join(" -> ")}. Loops are forbidden.`,
        "REDIRECT_LOOP",
      );
    }
    visited.push(cursor);
    const next = activeMap.get(cursor);
    if (!next) break;
    if (visited.includes(next)) {
      throw new RedirectConflictError(
        `Redirect cycle detected along path: ${[...visited, next].join(" -> ")}. Loops are forbidden.`,
        "REDIRECT_LOOP",
      );
    }
    cursor = next;
  }

  // 4. Outgoing chain check: targetPath is already an active redirect source
  const outgoingHop = activeRows.find(
    (r) =>
      r.sourcePath === targetPathWithoutQuery(params.targetPath) ||
      normalizeLookupPath(r.sourcePath).decodedTrimmed === decodedTargetBare,
  );
  if (outgoingHop) {
    throw new RedirectConflictError(
      `Redirect chain conflict: target '${params.targetPath}' already redirects to '${outgoingHop.targetPath}'. Point directly to '${outgoingHop.targetPath}' instead.`,
      "REDIRECT_CHAIN",
    );
  }

  // 5. Incoming chain check: another active rule points to our new sourcePath
  const incomingHop = activeRows.find((r) => {
    const tBare = normalizeLookupPath(targetPathWithoutQuery(r.targetPath)).decodedTrimmed;
    return r.targetPath === params.sourcePath || tBare === decodedSource;
  });
  if (incomingHop) {
    throw new RedirectConflictError(
      `Redirect chain conflict: active rule '${incomingHop.sourcePath}' already targets '${params.sourcePath}'. Update '${incomingHop.sourcePath}' to target '${params.targetPath}' directly instead.`,
      "REDIRECT_CHAIN",
    );
  }
}

export class RedirectManager {
  private readonly dbClient: DbLike;
  private schemaReadyPromise: Promise<void> | null = null;
  private activeCache: {
    loadedAt: number;
    seeded: boolean;
    entries: Array<{ sourcePath: string; targetPath: string; statusCode: number; redirectType: RedirectType }>;
  } | null = null;
  private activeCacheInFlight: Promise<
    Array<{ sourcePath: string; targetPath: string; statusCode: number; redirectType: RedirectType }>
  > | null = null;
  private activeCacheEpoch = 0;
  private static readonly CACHE_TTL_MS = 300_000; // CPU batch: was 15s, 3 DB queries per warm instance per TTL; admin writes invalidate same instance, others refresh within 5 min

  constructor(dbClient: DbLike) {
    this.dbClient = dbClient;
  }

  public invalidateCache(): void {
    this.activeCacheEpoch += 1;
    this.activeCache = null;
    this.activeCacheInFlight = null;
  }

  public async ensureSchema(): Promise<void> {
    if (!this.schemaReadyPromise) {
      this.schemaReadyPromise = reconcileAdditiveSchemaColumns(this.dbClient as Pick<Client, "execute">)
        .then(() => undefined)
        .catch((err) => {
          this.schemaReadyPromise = null;
          throw err;
        });
    }
    return this.schemaReadyPromise;
  }

  /**
   * Idempotently backfills all 21 legacy static redirects inside a single write transaction
   * if `redirects_v1_seeded` has not yet been applied. Never overwrites existing customized rules.
   */
  public async ensureLegacySeeded(actor = "system:migration"): Promise<{ seeded: boolean; inserted: number; totalLegacy: number }> {
    await this.ensureSchema();
    const seeds = getLegacyRedirectSeeds();
    const tx = await this.dbClient.transaction("write");
    try {
      const existingRowsRes = await tx.execute("SELECT id, source_path, target_path FROM redirects");
      let cleanedJunk = 0;
      for (const r of existingRowsRes.rows as Array<Record<string, unknown>>) {
        const s = String(r.source_path || "");
        const t = String(r.target_path || "");
        if (isPlaceholderRedirectPath(s) || isPlaceholderRedirectPath(t)) {
          await tx.execute({ sql: "DELETE FROM redirects WHERE id = ?", args: [Number(r.id)] });
          cleanedJunk += 1;
        }
      }

      const markerRes = await tx.execute({
        sql: "SELECT name, detail FROM content_migrations WHERE name = ? LIMIT 1",
        args: [REDIRECTS_SEED_MARKER],
      });
      if (
        cleanedJunk === 0 &&
        markerRes.rows.length > 0 &&
        String(markerRes.rows[0].detail ?? "").endsWith(`/${seeds.length}`)
      ) {
        await tx.commit();
        return { seeded: false, inserted: 0, totalLegacy: seeds.length };
      }

      const now = nowIso();
      let inserted = 0;
      for (const s of seeds) {
        const res = await tx.execute({
          sql: `INSERT OR IGNORE INTO redirects (
                  source_path, target_path, status_code, redirect_type,
                  is_active, is_legacy_seed, notes, created_by, updated_by,
                  created_at, updated_at
                ) VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?, ?, ?)`,
          args: [s.sourcePath, s.targetPath, s.statusCode, s.redirectType, s.notes, actor, actor, now, now],
        });
        inserted += Number(res.rowsAffected || 0);
      }

      await tx.execute({
        sql: `INSERT INTO content_migrations (name, detail, applied_at)
              VALUES (?, ?, ?)
              ON CONFLICT(name) DO UPDATE SET detail = excluded.detail, applied_at = excluded.applied_at`,
        args: [REDIRECTS_SEED_MARKER, `seeded:${inserted}/${seeds.length}`, now],
      });
      await tx.execute({
        sql: "DELETE FROM content_migrations WHERE name = ?",
        args: [LEGACY_REDIRECTS_SEED_MARKER],
      });

      await tx.commit();
      this.invalidateCache();
      return { seeded: true, inserted, totalLegacy: seeds.length };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  /**
   * Read-only lookup used by runtime HTTP requests (`src/server.ts`) and `sitemap.ts`.
   * Performs ZERO database writes; falls back cleanly to static `PATH_REDIRECTS` / `BLOG_SLUG_REDIRECTS`
   * if the database has not been seeded yet or is temporarily unavailable.
   */
  public async getActiveRulesReadOnly(): Promise<
    Array<{ sourcePath: string; targetPath: string; statusCode: number; redirectType: RedirectType }>
  > {
    if (this.activeCache && Date.now() - this.activeCache.loadedAt < RedirectManager.CACHE_TTL_MS) {
      return this.activeCache.entries;
    }
    if (this.activeCacheInFlight) {
      return this.activeCacheInFlight;
    }

    const startEpoch = this.activeCacheEpoch;
    let loadPromise!: Promise<
      Array<{ sourcePath: string; targetPath: string; statusCode: number; redirectType: RedirectType }>
    >;
    loadPromise = (async () => {
      try {
        const tableCheck = await this.dbClient.execute(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'redirects' LIMIT 1",
        );
        if (tableCheck.rows.length === 0) {
          return getLegacyRedirectSeeds().map((s) => ({
            sourcePath: s.sourcePath,
            targetPath: s.targetPath,
            statusCode: s.statusCode,
            redirectType: s.redirectType,
          }));
        }

        const [markerRes, rowsRes] = await Promise.all([
          this.dbClient
            .execute({
              sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
              args: [REDIRECTS_SEED_MARKER],
            })
            .catch(() => ({ rows: [] as Array<Record<string, unknown>> })),
          this.dbClient.execute(
            "SELECT source_path, target_path, status_code, redirect_type FROM redirects WHERE is_active = 1 ORDER BY id ASC",
          ),
        ]);

        const seeded = markerRes.rows.length > 0;
        const dbEntries = (rowsRes.rows as Array<Record<string, unknown>>)
          .map((r) => ({
            sourcePath: String(r.source_path || ""),
            targetPath: String(r.target_path || ""),
            statusCode: Number(r.status_code || 301),
            redirectType: (String(r.redirect_type || "path") === "blog_slug" ? "blog_slug" : "path") as RedirectType,
          }))
          .filter((e) => !isPlaceholderRedirectPath(e.sourcePath) && !isPlaceholderRedirectPath(e.targetPath));

        // Merge static seeds under DB rules without writing on GET. DB wins
        // on conflict, but a newly shipped static redirect must resolve
        // immediately even when production was seeded with an older list.
        const dbSources = new Set(dbEntries.map((e) => e.sourcePath));
        const missingStatic = getLegacyRedirectSeeds()
          .filter((s) => !dbSources.has(s.sourcePath))
          .map((s) => ({
            sourcePath: s.sourcePath,
            targetPath: s.targetPath,
            statusCode: s.statusCode,
            redirectType: s.redirectType,
          }));
        const entries = [...dbEntries, ...missingStatic];

        if (this.activeCacheEpoch === startEpoch) {
          this.activeCache = {
            loadedAt: Date.now(),
            seeded,
            entries,
          };
        }
        return entries;
      } catch {
        return getLegacyRedirectSeeds().map((s) => ({
          sourcePath: s.sourcePath,
          targetPath: s.targetPath,
          statusCode: s.statusCode,
          redirectType: s.redirectType,
        }));
      } finally {
        if (this.activeCacheInFlight === loadPromise) {
          this.activeCacheInFlight = null;
        }
      }
    })();

    this.activeCacheInFlight = loadPromise;
    return loadPromise;
  }

  public async resolveHttpRedirect(
    pathname: string,
  ): Promise<{ targetPath: string; statusCode: number; sourcePath: string } | null> {
    const entries = await this.getActiveRulesReadOnly();
    return matchRedirectFromActiveList(pathname, entries);
  }

  public async getActiveBlogSlugRedirectSet(): Promise<Set<string>> {
    const entries = await this.getActiveRulesReadOnly();
    const slugs = new Set<string>();
    for (const e of entries) {
      if (e.sourcePath.startsWith("/blog/")) {
        const rest = e.sourcePath.slice("/blog/".length);
        if (rest && !rest.includes("/")) slugs.add(rest);
      }
    }
    return slugs;
  }

  public async listRedirects(filter?: {
    search?: string;
    status?: "all" | "active" | "inactive";
    type?: "all" | RedirectType;
    page?: number | null;
    pageSize?: number | null;
  }): Promise<{ results: RedirectRecord[]; count: number; page: number; pageSize: number; totalPages: number; total: number; activeCount: number; legacyCount: number }> {
    await this.ensureLegacySeeded("system:admin-list");
    const res = await this.dbClient.execute("SELECT * FROM redirects ORDER BY id ASC");
    const all = (res.rows as Array<Record<string, unknown>>).map(mapRedirectRow);

    const search = String(filter?.search || "").trim().toLowerCase();
    const statusFilter = filter?.status || "all";
    const typeFilter = filter?.type || "all";

    const filtered = all.filter((r) => {
      if (statusFilter === "active" && !r.isActive) return false;
      if (statusFilter === "inactive" && r.isActive) return false;
      if (typeFilter !== "all" && r.redirectType !== typeFilter) return false;
      if (search) {
        const hay = `${r.sourcePath} ${r.targetPath} ${r.notes} ${r.redirectType}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const count = filtered.length;
    const requestedSize = Number(filter?.pageSize);
    const pageSize = Number.isFinite(requestedSize) && requestedSize > 0 ? Math.min(200, Math.max(1, Math.floor(requestedSize))) : Math.max(1, count);
    const totalPages = Math.max(1, Math.ceil(count / pageSize));
    const page = Math.min(totalPages, Math.max(1, Math.floor(Number(filter?.page)) || 1));
    return {
      results: filtered.slice((page - 1) * pageSize, page * pageSize),
      count,
      page,
      pageSize,
      totalPages,
      total: all.length,
      activeCount: all.filter((r) => r.isActive).length,
      legacyCount: all.filter((r) => r.isLegacySeed).length,
    };
  }

  public async getById(id: number, q: Queryable = this.dbClient): Promise<RedirectRecord | null> {
    const res = await q.execute({
      sql: "SELECT * FROM redirects WHERE id = ? LIMIT 1",
      args: [id],
    });
    const row = res.rows[0] as Record<string, unknown> | undefined;
    return row ? mapRedirectRow(row) : null;
  }

  public async createRedirect(input: {
    sourcePath: unknown;
    targetPath: unknown;
    statusCode?: unknown;
    redirectType?: unknown;
    isActive?: unknown;
    notes?: unknown;
    actor: string;
  }): Promise<RedirectRecord> {
    await this.ensureLegacySeeded(input.actor);
    const sourcePath = validateAndNormalizeRedirectPath(input.sourcePath, "source");
    const targetPath = validateAndNormalizeRedirectPath(input.targetPath, "target");
    const statusCode = validateRedirectStatusCode(input.statusCode);
    const redirectType = validateRedirectType(
      input.redirectType ?? (sourcePath.startsWith("/blog/") && targetPath.startsWith("/blog/") ? "blog_slug" : "path"),
    );
    const isActive = input.isActive === undefined ? true : Boolean(input.isActive);
    const notes = String(input.notes || "").trim().slice(0, 400);
    const actor = String(input.actor || "admin").trim() || "admin";
    const now = nowIso();

    const tx = await this.dbClient.transaction("write");
    try {
      const existingRes = await tx.execute("SELECT * FROM redirects ORDER BY id ASC");
      const allRows = (existingRes.rows as Array<Record<string, unknown>>).map(mapRedirectRow);

      assertNoConflictLoopOrChain({
        sourcePath,
        targetPath,
        isActive,
        allRows,
      });

      const ins = await tx.execute({
        sql: `INSERT INTO redirects (
                source_path, target_path, status_code, redirect_type,
                is_active, is_legacy_seed, notes, created_by, updated_by,
                created_at, updated_at
              ) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?) RETURNING *`,
        args: [sourcePath, targetPath, statusCode, redirectType, isActive ? 1 : 0, notes, actor, actor, now, now],
      });

      const created = mapRedirectRow((ins.rows[0] || {}) as Record<string, unknown>);
      await tx.commit();
      this.invalidateCache();
      return created;
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  public async updateRedirect(
    id: number,
    patch: {
      sourcePath?: unknown;
      targetPath?: unknown;
      statusCode?: unknown;
      redirectType?: unknown;
      isActive?: unknown;
      notes?: unknown;
      actor: string;
    },
  ): Promise<{ redirect: RedirectRecord; previous: RedirectRecord }> {
    await this.ensureLegacySeeded(patch.actor);
    const tx = await this.dbClient.transaction("write");
    try {
      const existingRes = await tx.execute("SELECT * FROM redirects ORDER BY id ASC");
      const allRows = (existingRes.rows as Array<Record<string, unknown>>).map(mapRedirectRow);
      const previous = allRows.find((r) => r.id === id);
      if (!previous) {
        await tx.rollback();
        throw new RedirectValidationError("Redirect rule not found.", "NOT_FOUND", 404);
      }

      const sourcePath =
        patch.sourcePath !== undefined
          ? validateAndNormalizeRedirectPath(patch.sourcePath, "source")
          : previous.sourcePath;
      const targetPath =
        patch.targetPath !== undefined
          ? validateAndNormalizeRedirectPath(patch.targetPath, "target")
          : previous.targetPath;
      const statusCode =
        patch.statusCode !== undefined
          ? validateRedirectStatusCode(patch.statusCode)
          : previous.statusCode;
      const redirectType =
        patch.redirectType !== undefined
          ? validateRedirectType(patch.redirectType)
          : previous.redirectType;
      const isActive = patch.isActive !== undefined ? Boolean(patch.isActive) : previous.isActive;
      const notes =
        patch.notes !== undefined ? String(patch.notes || "").trim().slice(0, 400) : previous.notes;
      const actor = String(patch.actor || "admin").trim() || "admin";
      const now = nowIso();

      assertNoConflictLoopOrChain({
        sourcePath,
        targetPath,
        isActive,
        excludeId: id,
        allRows,
      });

      const upd = await tx.execute({
        sql: `UPDATE redirects
              SET source_path = ?, target_path = ?, status_code = ?, redirect_type = ?,
                  is_active = ?, notes = ?, updated_by = ?, updated_at = ?
              WHERE id = ?
              RETURNING *`,
        args: [sourcePath, targetPath, statusCode, redirectType, isActive ? 1 : 0, notes, actor, now, id],
      });

      const updated = mapRedirectRow((upd.rows[0] || {}) as Record<string, unknown>);
      await tx.commit();
      this.invalidateCache();
      return { redirect: updated, previous };
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  public async deleteRedirect(id: number, actor: string): Promise<RedirectRecord> {
    await this.ensureLegacySeeded(actor);
    const tx = await this.dbClient.transaction("write");
    try {
      const existing = await this.getById(id, tx);
      if (!existing) {
        await tx.rollback();
        throw new RedirectValidationError("Redirect rule not found.", "NOT_FOUND", 404);
      }
      await tx.execute({ sql: "DELETE FROM redirects WHERE id = ?", args: [id] });
      await tx.commit();
      this.invalidateCache();
      return existing;
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }
}
