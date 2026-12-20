import type { Client } from "@libsql/client";
import { client as defaultClient } from "../db/index";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";
import { BLOG_COVER_ENTRIES } from "../src/lib/blogCovers";
import { JOB_COVER_ENTRIES } from "../src/lib/jobCovers";
import { AGENCY_LOGO_SLUGS } from "../src/lib/agencyLogos";
import type { MediaKind, TursoMediaStorageAdapter } from "./media-storage";
import { RedirectManager } from "./redirects";

export interface BlogDuplicateItem {
  duplicateId: number;
  duplicateSlug: string;
  duplicateTitle: string;
  isPublished: boolean;
  canonicalId: number;
  canonicalSlug: string;
  canonicalTitle: string;
  canonicalIsPublished: boolean;
  reason: "blog_slug_redirect_alias" | "duplicate_canonical_slug" | "duplicate_title";
  redirectPath: string | null;
}

export interface BlogSkippedDuplicate {
  duplicateId: number;
  duplicateSlug: string;
  canonicalId: number;
  canonicalSlug: string;
  reason: string;
}

export interface BlogDuplicateReport {
  totalRows: number;
  canonicalCount: number;
  duplicateCount: number;
  duplicateIds: number[];
  duplicates: BlogDuplicateItem[];
}

export interface BlogDedupeResult extends BlogDuplicateReport {
  dryRun: boolean;
  removedIds: number[];
  ensuredRedirects: string[];
  skippedDuplicates: BlogSkippedDuplicate[];
}

export interface MediaDuplicateCandidate {
  id: number;
  kind: MediaKind;
  ownerKey: string;
  url: string;
  sha256: string | null;
  usageCount: number;
  canonicalId: number | null;
  canonicalOwnerKey: string | null;
  reason: "duplicate_sha256_unused" | "redundant_hashed_key_unused" | "unused_noncanonical_orphan";
  canQuarantine: boolean;
}

export interface MediaDuplicateReport {
  activeCount: number;
  canonicalExpectedCount: number;
  duplicateCount: number;
  duplicateIds: number[];
  extraOrphanIds: number[];
  inUseProtectedIds: number[];
  candidates: MediaDuplicateCandidate[];
  reconciled: boolean;
}

export interface MediaDedupeResult extends MediaDuplicateReport {
  dryRun: boolean;
  quarantinedIds: number[];
  skippedIds: number[];
}

interface RawBlogRow {
  id: number;
  title: string;
  slug: string;
  isPublished: boolean;
  hasMediaCover: boolean;
  contentLength: number;
}

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase().replace(/\s+/g, " ");
}

function canonicalBlogSlug(slug: string): string {
  const clean = slug.trim().toLowerCase();
  return BLOG_SLUG_REDIRECTS[clean] ?? clean;
}

function pickCanonicalBlogRow(rows: RawBlogRow[]): RawBlogRow {
  return [...rows].sort((a, b) => {
    // Published row always wins over unpublished draft so dedupe never unpublishes live content
    if (a.isPublished !== b.isPublished) return a.isPublished ? -1 : 1;
    const aIsAlias = Boolean(BLOG_SLUG_REDIRECTS[a.slug.toLowerCase()]);
    const bIsAlias = Boolean(BLOG_SLUG_REDIRECTS[b.slug.toLowerCase()]);
    if (aIsAlias !== bIsAlias) return aIsAlias ? 1 : -1;
    if (a.hasMediaCover !== b.hasMediaCover) return a.hasMediaCover ? -1 : 1;
    if (a.contentLength !== b.contentLength) return b.contentLength - a.contentLength;
    return a.id - b.id;
  })[0];
}

function hasPublishedDuplicateWithDraftCanonical(group: RawBlogRow[]): boolean {
  const anyPublished = group.some((r) => r.isPublished);
  if (!anyPublished) return false;
  const nonAlias = group.find((r) => !BLOG_SLUG_REDIRECTS[r.slug.toLowerCase()]);
  return Boolean(nonAlias && !nonAlias.isPublished && group.some((r) => r.id !== nonAlias.id && r.isPublished));
}

/**
 * Inspects `blog_posts` read-only and reports every duplicate row with exact IDs
 * and the canonical survivor row before any production cleanup runs.
 */
export async function inspectBlogDuplicates(dbClient: Client = defaultClient): Promise<BlogDuplicateReport> {
  const res = await dbClient.execute(
    "SELECT id, title, slug, is_published, cover_image_url, content, body FROM blog_posts ORDER BY id ASC",
  );
  const rows: RawBlogRow[] = (res.rows as Array<Record<string, unknown>>).map((r) => ({
    id: Number(r.id),
    title: String(r.title || ""),
    slug: String(r.slug || "").trim(),
    isPublished: Boolean(r.is_published),
    hasMediaCover: String(r.cover_image_url || "").includes("/api/v1/media/"),
    contentLength: String(r.content || r.body || "").length,
  }));

  const duplicatesById = new Map<number, BlogDuplicateItem>();

  // 1. Group by canonical slug (catches BLOG_SLUG_REDIRECTS aliases + case/whitespace slug clones)
  const byCanonicalSlug = new Map<string, RawBlogRow[]>();
  for (const row of rows) {
    const key = canonicalBlogSlug(row.slug);
    const list = byCanonicalSlug.get(key) || [];
    list.push(row);
    byCanonicalSlug.set(key, list);
  }

  for (const [, group] of byCanonicalSlug) {
    if (group.length <= 1) continue;
    const keeper = pickCanonicalBlogRow(group);
    for (const row of group) {
      if (row.id === keeper.id) continue;
      const isAlias = Boolean(BLOG_SLUG_REDIRECTS[row.slug.toLowerCase()]);
      duplicatesById.set(row.id, {
        duplicateId: row.id,
        duplicateSlug: row.slug,
        duplicateTitle: row.title,
        isPublished: row.isPublished,
        canonicalId: keeper.id,
        canonicalSlug: keeper.slug,
        canonicalTitle: keeper.title,
        canonicalIsPublished: keeper.isPublished,
        reason: isAlias ? "blog_slug_redirect_alias" : "duplicate_canonical_slug",
        redirectPath: row.slug && keeper.slug && row.slug !== keeper.slug ? `/blog/${row.slug} -> /blog/${keeper.slug}` : null,
      });
    }
  }

  // 2. Group remaining surviving rows by normalized title (catches manual/backfill title duplicates)
  const byTitle = new Map<string, RawBlogRow[]>();
  for (const row of rows) {
    if (duplicatesById.has(row.id)) continue;
    const key = normalizeTitle(row.title);
    if (!key) continue;
    const list = byTitle.get(key) || [];
    list.push(row);
    byTitle.set(key, list);
  }

  for (const [, group] of byTitle) {
    if (group.length <= 1) continue;
    const keeper = pickCanonicalBlogRow(group);
    for (const row of group) {
      if (row.id === keeper.id) continue;
      duplicatesById.set(row.id, {
        duplicateId: row.id,
        duplicateSlug: row.slug,
        duplicateTitle: row.title,
        isPublished: row.isPublished,
        canonicalId: keeper.id,
        canonicalSlug: keeper.slug,
        canonicalTitle: keeper.title,
        canonicalIsPublished: keeper.isPublished,
        reason: "duplicate_title",
        redirectPath: row.slug && keeper.slug && row.slug !== keeper.slug ? `/blog/${row.slug} -> /blog/${keeper.slug}` : null,
      });
    }
  }

  const duplicates = Array.from(duplicatesById.values()).sort((a, b) => a.duplicateId - b.duplicateId);
  return {
    totalRows: rows.length,
    canonicalCount: rows.length - duplicates.length,
    duplicateCount: duplicates.length,
    duplicateIds: duplicates.map((d) => d.duplicateId),
    duplicates,
  };
}

/**
 * Deduplicates `blog_posts` keeping canonical rows and preserving all public URLs via 301 redirects.
 * Defaults to `dryRun: true` so duplicate IDs are always reported before any production cleanup.
 */
export async function dedupeBlogPosts(params: {
  dryRun?: boolean;
  actor: string;
  dbClient?: Client;
  redirectManager?: RedirectManager;
}): Promise<BlogDedupeResult> {
  const dbClient = params.dbClient ?? defaultClient;
  const dryRun = params.dryRun !== false;
  const report = await inspectBlogDuplicates(dbClient);
  if (dryRun || report.duplicates.length === 0) {
    return {
      ...report,
      dryRun,
      removedIds: [],
      ensuredRedirects: [],
      skippedDuplicates: [],
    };
  }

  // Load current rows to enforce published-keeper invariant per group at apply time
  const liveRowsRes = await dbClient.execute("SELECT id, slug, is_published FROM blog_posts");
  const liveById = new Map<number, { id: number; slug: string; isPublished: boolean }>();
  for (const r of liveRowsRes.rows as Array<Record<string, unknown>>) {
    liveById.set(Number(r.id), {
      id: Number(r.id),
      slug: String(r.slug || "").trim(),
      isPublished: Boolean(r.is_published),
    });
  }

  const groupRowsMap = new Map<number, RawBlogRow[]>();
  for (const dup of report.duplicates) {
    const canonLive = liveById.get(dup.canonicalId);
    const dupLive = liveById.get(dup.duplicateId);
    const arr = groupRowsMap.get(dup.canonicalId) || [];
    if (canonLive && !arr.some((x) => x.id === canonLive.id)) {
      arr.push({
        id: canonLive.id,
        title: dup.canonicalTitle,
        slug: canonLive.slug,
        isPublished: canonLive.isPublished,
        hasMediaCover: false,
        contentLength: 0,
      });
    }
    if (dupLive) {
      arr.push({
        id: dupLive.id,
        title: dup.duplicateTitle,
        slug: dupLive.slug,
        isPublished: dupLive.isPublished,
        hasMediaCover: false,
        contentLength: 0,
      });
    }
    groupRowsMap.set(dup.canonicalId, arr);
  }

  const manager = params.redirectManager ?? new RedirectManager(dbClient);
  const ensuredRedirects: string[] = [];
  const skippedDuplicates: BlogSkippedDuplicate[] = [];
  const deletableDuplicates: BlogDuplicateItem[] = [];

  for (const dup of report.duplicates) {
    const canonLive = liveById.get(dup.canonicalId);
    const dupLive = liveById.get(dup.duplicateId);
    const groupRows = groupRowsMap.get(dup.canonicalId) || [];

    // Guard 1: If any row in the group is published, the keeper MUST be published,
    // and never delete a published alias while a non-alias canonical row is unpublished.
    if (!canonLive) {
      skippedDuplicates.push({
        duplicateId: dup.duplicateId,
        duplicateSlug: dup.duplicateSlug,
        canonicalId: dup.canonicalId,
        canonicalSlug: dup.canonicalSlug,
        reason: "canonical_keeper_missing",
      });
      continue;
    }
    if (
      (dupLive?.isPublished && !canonLive.isPublished) ||
      hasPublishedDuplicateWithDraftCanonical(groupRows) ||
      Boolean(BLOG_SLUG_REDIRECTS[canonLive.slug.toLowerCase()])
    ) {
      skippedDuplicates.push({
        duplicateId: dup.duplicateId,
        duplicateSlug: dup.duplicateSlug,
        canonicalId: dup.canonicalId,
        canonicalSlug: dup.canonicalSlug,
        reason: "keeper_must_be_published_non_alias",
      });
      continue;
    }

    // Guard 2: No delete if redirect cannot be confirmed active (no broken URLs / 404s)
    if (dup.duplicateSlug && dup.canonicalSlug && dup.duplicateSlug !== dup.canonicalSlug) {
      const sourcePath = `/blog/${dup.duplicateSlug}`;
      const targetPath = `/blog/${dup.canonicalSlug}`;
      let redirectConfirmed = false;
      try {
        const existing = await manager.resolveHttpRedirect(sourcePath);
        if (existing && existing.targetPath === targetPath && Number(existing.statusCode) === 301) {
          redirectConfirmed = true;
        } else {
          await manager.createRedirect({
            sourcePath,
            targetPath,
            statusCode: 301,
            redirectType: "blog_slug",
            isActive: true,
            notes: `Preserved canonical blog URL during dedupe (#${dup.duplicateId} -> #${dup.canonicalId})`,
            actor: params.actor,
          });
          const verified = await manager.resolveHttpRedirect(sourcePath);
          redirectConfirmed = Boolean(verified && verified.targetPath === targetPath);
        }
      } catch (err) {
        skippedDuplicates.push({
          duplicateId: dup.duplicateId,
          duplicateSlug: dup.duplicateSlug,
          canonicalId: dup.canonicalId,
          canonicalSlug: dup.canonicalSlug,
          reason: `redirect_creation_failed: ${err instanceof Error ? err.message : String(err)}`,
        });
        continue;
      }

      if (!redirectConfirmed) {
        skippedDuplicates.push({
          duplicateId: dup.duplicateId,
          duplicateSlug: dup.duplicateSlug,
          canonicalId: dup.canonicalId,
          canonicalSlug: dup.canonicalSlug,
          reason: "redirect_not_confirmed_after_create",
        });
        continue;
      }
      ensuredRedirects.push(`${sourcePath} -> ${targetPath}`);
    } else if (!dup.duplicateSlug || !dup.canonicalSlug) {
      skippedDuplicates.push({
        duplicateId: dup.duplicateId,
        duplicateSlug: dup.duplicateSlug,
        canonicalId: dup.canonicalId,
        canonicalSlug: dup.canonicalSlug,
        reason: "missing_slug_for_redirect",
      });
      continue;
    }

    deletableDuplicates.push(dup);
  }

  const removedIds: number[] = [];
  if (deletableDuplicates.length > 0) {
    const tx = await dbClient.transaction("write");
    try {
      for (const dup of deletableDuplicates) {
        await tx.execute({
          sql: "DELETE FROM media_usages WHERE entity_type = 'blog_post' AND entity_id = ?",
          args: [dup.duplicateId],
        });
        const delRes = await tx.execute({
          sql: "DELETE FROM blog_posts WHERE id = ?",
          args: [dup.duplicateId],
        });
        if (Number(delRes.rowsAffected || 0) > 0) {
          removedIds.push(dup.duplicateId);
        }
      }
      await tx.commit();
    } catch (err) {
      await tx.rollback().catch(() => {});
      throw err;
    }
  }

  return {
    ...report,
    dryRun: false,
    removedIds,
    ensuredRedirects,
    skippedDuplicates,
  };
}

function getCanonicalLogoKeySet(): Set<string> {
  return new Set(AGENCY_LOGO_SLUGS);
}

function getCanonicalJobCoverKeySet(): Set<string> {
  return new Set(Object.keys(JOB_COVER_ENTRIES));
}

function getCanonicalBlogCoverKeySet(): Set<string> {
  const keys = new Set<string>();
  for (const slug of Object.keys(BLOG_COVER_ENTRIES)) {
    if (!BLOG_SLUG_REDIRECTS[slug]) keys.add(slug);
  }
  return keys;
}

function stripUploadHashSuffix(ownerKey: string): string {
  return ownerKey
    .replace(/-[a-f0-9]{16}$/i, "")
    .replace(/-[a-f0-9]{12}-[a-f0-9]{8}$/i, "");
}

/**
 * Inspects active `media_assets` read-only and reports duplicate / extra active rows
 * by exact ID without changing any URL or touching any in-use asset.
 */
export async function inspectMediaDuplicates(params: {
  mediaStorage: TursoMediaStorageAdapter;
  dbClient?: Client;
}): Promise<MediaDuplicateReport> {
  const dbClient = params.dbClient ?? defaultClient;
  await params.mediaStorage.ensureSchema();
  const reconciled = await params.mediaStorage.isReconciled();

  const rowsRes = await dbClient.execute(
    `SELECT m.id, m.kind, m.owner_key, m.sha256,
            (SELECT COUNT(*) FROM media_usages u WHERE u.media_kind = m.kind AND u.media_key = m.owner_key) AS usage_count
     FROM media_assets m
     WHERE m.deleted_at IS NULL
     ORDER BY m.id ASC`,
  );

  const canonicalLogos = getCanonicalLogoKeySet();
  const canonicalJobs = getCanonicalJobCoverKeySet();
  const canonicalBlogs = getCanonicalBlogCoverKeySet();
  const canonicalExpectedCount = canonicalLogos.size + canonicalJobs.size + canonicalBlogs.size;

  const isCanonicalKey = (kind: MediaKind, ownerKey: string): boolean => {
    if (kind === "logo") return canonicalLogos.has(ownerKey.toLowerCase());
    if (kind === "job-cover") return canonicalJobs.has(ownerKey);
    if (kind === "blog-cover") return canonicalBlogs.has(ownerKey);
    return false;
  };

  interface ActiveRow {
    id: number;
    kind: MediaKind;
    ownerKey: string;
    sha256: string | null;
    usageCount: number;
    isCanonical: boolean;
  }

  const activeRows: ActiveRow[] = (rowsRes.rows as Array<Record<string, unknown>>).map((r) => {
    const kind = String(r.kind) as MediaKind;
    const ownerKey = String(r.owner_key || "");
    return {
      id: Number(r.id),
      kind,
      ownerKey,
      sha256: r.sha256 ? String(r.sha256) : null,
      usageCount: Number(r.usage_count || 0),
      isCanonical: isCanonicalKey(kind, ownerKey),
    };
  });

  const activeByKindAndKey = new Map<string, ActiveRow>();
  for (const row of activeRows) {
    activeByKindAndKey.set(`${row.kind}:${row.ownerKey}`, row);
  }

  const candidatesById = new Map<number, MediaDuplicateCandidate>();
  const inUseProtectedIds: number[] = [];

  const pickMediaSurvivor = (group: ActiveRow[]): ActiveRow =>
    [...group].sort((a, b) => {
      if ((a.usageCount > 0) !== (b.usageCount > 0)) return a.usageCount > 0 ? -1 : 1;
      if (a.isCanonical !== b.isCanonical) return a.isCanonical ? -1 : 1;
      if (a.usageCount !== b.usageCount) return b.usageCount - a.usageCount;
      return a.id - b.id;
    })[0];

  // 1. Exact (kind, sha256) duplicates
  const bySha = new Map<string, ActiveRow[]>();
  for (const row of activeRows) {
    if (!row.sha256) continue;
    const key = `${row.kind}:${row.sha256}`;
    const list = bySha.get(key) || [];
    list.push(row);
    bySha.set(key, list);
  }
  for (const [, group] of bySha) {
    if (group.length <= 1) continue;
    const survivor = pickMediaSurvivor(group);
    for (const row of group) {
      if (row.id === survivor.id) continue;
      if (row.usageCount > 0) {
        inUseProtectedIds.push(row.id);
        continue; // No URL change: never quarantine an in-use asset
      }
      candidatesById.set(row.id, {
        id: row.id,
        kind: row.kind,
        ownerKey: row.ownerKey,
        url: `/api/v1/media/${row.kind}/${encodeURIComponent(row.ownerKey)}`,
        sha256: row.sha256,
        usageCount: row.usageCount,
        canonicalId: survivor.id,
        canonicalOwnerKey: survivor.ownerKey,
        reason: "duplicate_sha256_unused",
        canQuarantine: reconciled && row.usageCount === 0,
      });
    }
  }

  // 2. Hashed / legacy stem duplicates (e.g. stem-<sha16> unused when canonical stem is active)
  for (const row of activeRows) {
    if (candidatesById.has(row.id) || row.isCanonical) continue;
    const stem = stripUploadHashSuffix(row.ownerKey);
    if (stem !== row.ownerKey) {
      const canonicalMatch = activeByKindAndKey.get(`${row.kind}:${stem}`);
      if (canonicalMatch && canonicalMatch.id !== row.id) {
        if (row.usageCount > 0) {
          inUseProtectedIds.push(row.id);
          continue;
        }
        candidatesById.set(row.id, {
          id: row.id,
          kind: row.kind,
          ownerKey: row.ownerKey,
          url: `/api/v1/media/${row.kind}/${encodeURIComponent(row.ownerKey)}`,
          sha256: row.sha256,
          usageCount: row.usageCount,
          canonicalId: canonicalMatch.id,
          canonicalOwnerKey: canonicalMatch.ownerKey,
          reason: "redundant_hashed_key_unused",
          canQuarantine: reconciled && row.usageCount === 0,
        });
        continue;
      }
    }
    if (row.usageCount === 0) {
      candidatesById.set(row.id, {
        id: row.id,
        kind: row.kind,
        ownerKey: row.ownerKey,
        url: `/api/v1/media/${row.kind}/${encodeURIComponent(row.ownerKey)}`,
        sha256: row.sha256,
        usageCount: 0,
        canonicalId: null,
        canonicalOwnerKey: null,
        reason: "unused_noncanonical_orphan",
        canQuarantine: reconciled,
      });
    } else {
      inUseProtectedIds.push(row.id);
    }
  }

  const candidates = Array.from(candidatesById.values()).sort((a, b) => a.id - b.id);
  const duplicateIds = candidates
    .filter((c) => c.reason !== "unused_noncanonical_orphan")
    .map((c) => c.id);
  const extraOrphanIds = candidates
    .filter((c) => c.reason === "unused_noncanonical_orphan")
    .map((c) => c.id);

  return {
    activeCount: activeRows.length,
    canonicalExpectedCount,
    duplicateCount: duplicateIds.length,
    duplicateIds,
    extraOrphanIds,
    inUseProtectedIds: Array.from(new Set(inUseProtectedIds)).sort((a, b) => a - b),
    candidates,
    reconciled,
  };
}

/**
 * Soft-quarantines unused duplicate `media_assets` (never touches any `usageCount > 0` asset / URL).
 * Defaults to `dryRun: true` so duplicate IDs are always reported before cleanup.
 */
export async function quarantineDuplicateMedia(params: {
  dryRun?: boolean;
  includeOrphans?: boolean;
  actor: string;
  mediaStorage: TursoMediaStorageAdapter;
  dbClient?: Client;
}): Promise<MediaDedupeResult> {
  const dryRun = params.dryRun !== false;
  const includeOrphans = Boolean(params.includeOrphans);
  const report = await inspectMediaDuplicates({
    mediaStorage: params.mediaStorage,
    dbClient: params.dbClient,
  });

  if (dryRun) {
    return {
      ...report,
      dryRun: true,
      quarantinedIds: [],
      skippedIds: [],
    };
  }

  if (!report.reconciled) {
    await params.mediaStorage.reconcileUsages();
  }

  const quarantinedIds: number[] = [];
  const skippedIds: number[] = [];
  for (const candidate of report.candidates) {
    if (candidate.reason === "unused_noncanonical_orphan" && !includeOrphans) {
      skippedIds.push(candidate.id);
      continue;
    }
    const res = await params.mediaStorage.quarantineByExactKey(
      candidate.kind,
      candidate.ownerKey,
      params.actor,
      `Duplicate media cleanup (${candidate.reason})`,
    );
    if (res.ok) {
      quarantinedIds.push(candidate.id);
    } else {
      skippedIds.push(candidate.id);
    }
  }

  return {
    ...report,
    dryRun: false,
    quarantinedIds,
    skippedIds,
  };
}
