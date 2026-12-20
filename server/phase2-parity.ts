import type { Client } from "@libsql/client";
import { AGENCY_LOGO_SLUGS, agencyLogoIsWide, agencyLogoNeedsDarkChip, agencyLogoSlug } from "../src/lib/agencyLogos";
import {
  AGENCY_PROFILE_ENTRIES,
  isTemplatedAgencyDescription,
  normalizeAgencyProfileKey,
} from "../src/lib/agencyProfiles";
import { AGENCY_STATUS_UPDATE_ENTRIES } from "../src/lib/agencyStatusUpdates";
import { BLOG_COVER_ENTRIES } from "../src/lib/blogCovers";
import { blogPosts as staticBlogPosts } from "../src/lib/blogData";
import { ALL_DEFAULT_CMS_PAGES } from "../src/lib/cmsDefaults";
import { isSafeCmsLinkUrl } from "../src/lib/cmsTypes";
import { JOB_COVER_ENTRIES } from "../src/lib/jobCovers";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "../src/lib/permanent-redirects";
import { inspectBlogDuplicates } from "./content-dedupe";
import {
  BACKFILL_V2_MARKER,
  BACKFILL_V3_AGENCY_MARKER,
  BACKFILL_V4_STATUS_HUBS_MARKER,
  BACKFILL_V5_LOGO_COVER_MARKER,
  BACKFILL_V6_CMS_PAGES_MARKER,
  MIGRATION_NAME,
  ensureContentSchema,
  runAgencyProfilesAndHintsBackfill,
  runCmsPagesBackfill,
  runCoversAndBlogsBackfill,
  runStatusHubsBackfill,
} from "./content-system";
import { parseMediaUrl, type TursoMediaStorageAdapter } from "./media-storage";
import { REDIRECTS_SEED_MARKER, type RedirectManager } from "./redirects";

export type CutoverReadinessStatus = "READY_FOR_CUTOVER" | "NEEDS_RECONCILIATION";

export interface Phase2ParityDomainReport {
  domain: "blogs" | "media" | "agencies" | "status_hubs" | "cms_pages" | "redirects";
  label: string;
  codeCount: number;
  dbCount: number;
  activeDbCount: number;
  missingFromDb: string[];
  extrasOrIssues: string[];
  parityOk: boolean;
  details: Record<string, unknown>;
}

export interface Phase2MigrationMarkerStatus {
  name: string;
  applied: boolean;
  appliedAt: string | null;
}

export interface Phase2ParityReport {
  checkedAt: string;
  readiness: CutoverReadinessStatus;
  readyForCutover: boolean;
  legacyCodePreserved: true;
  recommendedNextStep: string;
  blockers: string[];
  warnings: string[];
  markers: Phase2MigrationMarkerStatus[];
  domains: {
    blogs: Phase2ParityDomainReport;
    media: Phase2ParityDomainReport;
    agencies: Phase2ParityDomainReport;
    status_hubs: Phase2ParityDomainReport;
    cms_pages: Phase2ParityDomainReport;
    redirects: Phase2ParityDomainReport;
  };
}

export interface Phase2ReconcileResult {
  dryRun: boolean;
  reconciledAt: string;
  actionsPerformed: string[];
  before: Phase2ParityReport;
  after: Phase2ParityReport;
}

async function safeQueryRows(
  dbClient: Pick<Client, "execute">,
  sql: string,
  args: unknown[] = [],
): Promise<{ tableOk: boolean; rows: Array<Record<string, unknown>> }> {
  try {
    const res = await dbClient.execute({ sql, args: args as (string | number | null)[] });
    return { tableOk: true, rows: (res.rows as Array<Record<string, unknown>>) || [] };
  } catch {
    return { tableOk: false, rows: [] };
  }
}

/**
 * Inspects parity across every Phase 2 content surface (blogs, media, agencies,
 * status hubs, CMS pages/nav, redirects, and migration markers) WITHOUT executing
 * any database write. Safe for GET endpoints and cold-start read checks.
 */
export async function inspectPhase2Parity(
  dbClient: Pick<Client, "execute">,
  mediaStorage: Pick<TursoMediaStorageAdapter, "isReconciled">,
): Promise<Phase2ParityReport> {
  const checkedAt = new Date().toISOString();
  const blockers: string[] = [];
  const warnings: string[] = [];

  // 1. Blogs parity (Gate 1)
  const canonicalBlogSlugs = Array.from(
    new Set(
      staticBlogPosts
        .map((p) => (BLOG_SLUG_REDIRECTS[p.slug] ?? p.slug).trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  const blogQuery = await safeQueryRows(
    dbClient,
    "SELECT id, slug, title, is_published, cover_image_url FROM blog_posts",
  );
  const dbBlogBySlug = new Map<string, Record<string, unknown>>();
  let publishedBlogsCount = 0;
  for (const row of blogQuery.rows) {
    const slug = String(row.slug || "").trim().toLowerCase();
    if (slug) dbBlogBySlug.set(slug, row);
    if (Number(row.is_published ?? 0) === 1) publishedBlogsCount++;
  }
  const missingBlogSlugs = canonicalBlogSlugs.filter((s) => !dbBlogBySlug.has(s));
  const blogDups = blogQuery.tableOk
    ? await inspectBlogDuplicates(dbClient as Client).catch(() => ({
        totalRows: blogQuery.rows.length,
        canonicalCount: blogQuery.rows.length,
        duplicateCount: 0,
        duplicateIds: [],
        duplicates: [],
      }))
    : {
        totalRows: 0,
        canonicalCount: 0,
        duplicateCount: 0,
        duplicateIds: [],
        duplicates: [],
      };
  const customDbOnlyBlogs = Array.from(dbBlogBySlug.keys()).filter(
    (s) => !canonicalBlogSlugs.includes(s) && !BLOG_SLUG_REDIRECTS[s],
  );
  const blogsParityOk = blogQuery.tableOk && missingBlogSlugs.length === 0 && blogDups.duplicateCount === 0;
  if (!blogQuery.tableOk) blockers.push("blog_posts table is missing.");
  if (missingBlogSlugs.length > 0) {
    blockers.push(`${missingBlogSlugs.length} canonical blog post(s) missing from DB: ${missingBlogSlugs.slice(0, 5).join(", ")}`);
  }
  if (blogDups.duplicateCount > 0) {
    warnings.push(`${blogDups.duplicateCount} duplicate/alias blog row(s) detected in blog_posts.`);
  }

  // 2. Media parity (Gate 1)
  const canonicalBlogCoverKeys = Object.keys(BLOG_COVER_ENTRIES).filter((s) => !BLOG_SLUG_REDIRECTS[s]);
  const jobCoverKeys = Object.keys(JOB_COVER_ENTRIES);
  const logoKeys = Array.from(AGENCY_LOGO_SLUGS);
  const canonicalMediaSet = new Set<string>([
    ...logoKeys.map((k) => `logo:${k.toLowerCase()}`),
    ...jobCoverKeys.map((k) => `job-cover:${k.toLowerCase()}`),
    ...canonicalBlogCoverKeys.map((k) => `blog-cover:${k.toLowerCase()}`),
  ]);
  const mediaQuery = await safeQueryRows(
    dbClient,
    "SELECT id, kind, owner_key, deleted_at, reconciled_at FROM media_assets",
  );
  const usagesQuery = await safeQueryRows(dbClient, "SELECT media_kind, media_key FROM media_usages");
  const usedMediaKeySet = new Set<string>(
    usagesQuery.rows.map((u) => `${String(u.media_kind || "")}:${String(u.media_key || "").toLowerCase()}`),
  );
  const activeMediaKeys = new Set<string>();
  let activeMediaCount = 0;
  let quarantinedMediaCount = 0;
  let unusedExtraMediaCount = 0;
  for (const row of mediaQuery.rows) {
    if (row.deleted_at) {
      quarantinedMediaCount++;
      continue;
    }
    activeMediaCount++;
    const composite = `${String(row.kind)}:${String(row.owner_key).toLowerCase()}`;
    activeMediaKeys.add(composite);
    if (!canonicalMediaSet.has(composite) && !usedMediaKeySet.has(composite)) {
      unusedExtraMediaCount++;
    }
  }
  const agenciesQuery = await safeQueryRows(
    dbClient,
    "SELECT id, slug, acronym, description, logo_url, logo_needs_dark_chip, logo_is_wide, is_active FROM agencies",
  );
  const agencyByKey = new Map<string, Record<string, unknown>>();
  for (const row of agenciesQuery.rows) {
    const rawSlug = String(row.slug || "").trim().toLowerCase();
    const rawAcronym = String(row.acronym || "").trim().toLowerCase();
    const sKey = normalizeAgencyProfileKey(rawSlug);
    const aKey = normalizeAgencyProfileKey(rawAcronym);
    const mappedSlug = agencyLogoSlug(String(row.acronym || ""));
    if (rawSlug) agencyByKey.set(rawSlug, row);
    if (rawAcronym) agencyByKey.set(rawAcronym, row);
    if (sKey) agencyByKey.set(sKey, row);
    if (aKey) agencyByKey.set(aKey, row);
    if (mappedSlug) agencyByKey.set(mappedSlug.toLowerCase(), row);
  }
  const alertsCoverQuery = await safeQueryRows(
    dbClient,
    "SELECT id, cover_image_url FROM alerts WHERE cover_image_url IS NOT NULL AND cover_image_url != ''",
  );
  const alertCoverByRef = new Map<string, string>();
  for (const row of alertsCoverQuery.rows) {
    const idNum = Number(row.id);
    if (!Number.isFinite(idNum) || idNum <= 0) continue;
    const ref = `${String(idNum).padStart(4, "0")}-ga`;
    alertCoverByRef.set(ref, String(row.cover_image_url || ""));
  }

  const missingLogos = logoKeys.filter((k) => {
    const lowerKey = k.toLowerCase();
    if (activeMediaKeys.has(`logo:${lowerKey}`)) return false;
    const agencyRow = agencyByKey.get(lowerKey) || agencyByKey.get(normalizeAgencyProfileKey(k));
    const parsed = parseMediaUrl(agencyRow ? String(agencyRow.logo_url || "") : "");
    return !(parsed && parsed.kind === "logo" && activeMediaKeys.has(`logo:${parsed.ownerKey.toLowerCase()}`));
  });
  const missingJobCovers = jobCoverKeys.filter((ref) => {
    const lowerRef = ref.toLowerCase();
    if (activeMediaKeys.has(`job-cover:${lowerRef}`)) return false;
    const parsed = parseMediaUrl(alertCoverByRef.get(lowerRef) || "");
    return !(parsed && parsed.kind === "job-cover" && activeMediaKeys.has(`job-cover:${parsed.ownerKey.toLowerCase()}`));
  });
  // Accept canonical blog cover OR active custom blog-cover URL on blog_posts
  const missingBlogCovers = canonicalBlogCoverKeys.filter((slug) => {
    if (activeMediaKeys.has(`blog-cover:${slug.toLowerCase()}`)) return false;
    const postRow = dbBlogBySlug.get(slug.toLowerCase());
    const parsed = parseMediaUrl(postRow ? String(postRow.cover_image_url || "") : "");
    return !(parsed && parsed.kind === "blog-cover" && activeMediaKeys.has(`blog-cover:${parsed.ownerKey.toLowerCase()}`));
  });
  const mediaReconciled = mediaQuery.tableOk ? await mediaStorage.isReconciled().catch(() => false) : false;
  const mediaDups = { duplicateCount: unusedExtraMediaCount };
  const missingMediaList = [
    ...missingLogos.map((k) => `logo:${k}`),
    ...missingJobCovers.map((k) => `job-cover:${k}`),
    ...missingBlogCovers.map((k) => `blog-cover:${k}`),
  ];
  const mediaParityOk = mediaQuery.tableOk && missingMediaList.length === 0 && mediaReconciled;
  if (!mediaQuery.tableOk) blockers.push("media_assets table is missing.");
  if (missingMediaList.length > 0) {
    blockers.push(`${missingMediaList.length} canonical media asset(s) missing from media_assets (${missingMediaList.slice(0, 5).join(", ")}).`);
  }
  if (mediaQuery.tableOk && !mediaReconciled) {
    blockers.push("media_usages tracking has unreconciled assets.");
  }
  if (mediaDups.duplicateCount > 0) {
    warnings.push(`${mediaDups.duplicateCount} redundant/unused duplicate media asset(s) reported.`);
  }

  // 3. Agencies & Logo Hints parity (Gate 2)
  const profileKeys = Object.keys(AGENCY_PROFILE_ENTRIES);
  let activeAgencyCount = 0;
  let customDescriptionCount = 0;
  for (const row of agenciesQuery.rows) {
    if (Number(row.is_active ?? 1) === 1) activeAgencyCount++;
    if (String(row.description || "").trim() && !isTemplatedAgencyDescription(String(row.description || ""))) {
      customDescriptionCount++;
    }
  }
  const agenciesNeedingProfileBackfill: string[] = [];
  const agenciesMissingHintBackfill: string[] = [];
  for (const row of agenciesQuery.rows) {
    const sKey = normalizeAgencyProfileKey(String(row.slug || ""));
    const aKey = normalizeAgencyProfileKey(String(row.acronym || ""));
    const matchedProfile = AGENCY_PROFILE_ENTRIES[aKey] || AGENCY_PROFILE_ENTRIES[sKey];
    if (matchedProfile && isTemplatedAgencyDescription(String(row.description || ""))) {
      agenciesNeedingProfileBackfill.push(String(row.slug || row.acronym || row.id));
    }
    const acronymOrSlug = String(row.acronym || row.slug || "");
    if (
      (agencyLogoNeedsDarkChip(acronymOrSlug) && Number(row.logo_needs_dark_chip ?? 0) !== 1) ||
      (agencyLogoIsWide(acronymOrSlug) && Number(row.logo_is_wide ?? 0) !== 1)
    ) {
      // Report as non-blocking hint note only (Admin may override per logo)
      agenciesMissingHintBackfill.push(String(row.slug || row.acronym || row.id));
    }
  }
  const agenciesParityOk = agenciesQuery.tableOk && agenciesNeedingProfileBackfill.length === 0;
  if (!agenciesQuery.tableOk) blockers.push("agencies table is missing.");
  if (agenciesNeedingProfileBackfill.length > 0) {
    blockers.push(`${agenciesNeedingProfileBackfill.length} agency row(s) still have empty/templated descriptions (${agenciesNeedingProfileBackfill.slice(0, 5).join(", ")}).`);
  }
  if (agenciesMissingHintBackfill.length > 0) {
    warnings.push(`${agenciesMissingHintBackfill.length} agency row(s) differ from default logo dark/wide hints (may reflect Admin override or pending hint backfill).`);
  }

  // 4. Status Hubs parity (Gate 3)
  const statusHubSlugs = Object.keys(AGENCY_STATUS_UPDATE_ENTRIES);
  const hubsQuery = await safeQueryRows(
    dbClient,
    "SELECT id, agency_id, agency_slug, is_active FROM agency_status_hubs",
  );
  const dbHubBySlug = new Map<string, Record<string, unknown>>();
  let activeHubCount = 0;
  let unlinkedHubCount = 0;
  for (const row of hubsQuery.rows) {
    const s = String(row.agency_slug || "").trim().toLowerCase();
    if (s) dbHubBySlug.set(s, row);
    if (Number(row.is_active ?? 1) === 1) activeHubCount++;
    if (row.agency_id == null && agenciesQuery.rows.some((a) => String(a.slug || "").toLowerCase() === s)) {
      unlinkedHubCount++;
    }
  }
  const missingHubSlugs = statusHubSlugs.filter((s) => !dbHubBySlug.has(s.toLowerCase()));
  const hubsParityOk = hubsQuery.tableOk && missingHubSlugs.length === 0 && unlinkedHubCount === 0;
  if (!hubsQuery.tableOk) blockers.push("agency_status_hubs table is missing.");
  if (missingHubSlugs.length > 0) {
    blockers.push(`${missingHubSlugs.length} status hub(s) missing from agency_status_hubs (${missingHubSlugs.slice(0, 5).join(", ")}).`);
  }
  if (unlinkedHubCount > 0) {
    blockers.push(`${unlinkedHubCount} status hub(s) match an agency slug but have agency_id IS NULL.`);
  }

  // 5. CMS Pages, FAQ, Homepage, SEO Hubs & Navigation parity (Gate 4)
  const defaultCmsKeys = ALL_DEFAULT_CMS_PAGES.map((p) => p.pageKey.toLowerCase());
  const cmsQuery = await safeQueryRows(
    dbClient,
    "SELECT id, page_key, page_type, route_path, content_json, is_active FROM cms_pages",
  );
  const dbCmsByKey = new Map<string, Record<string, unknown>>();
  let activeCmsCount = 0;
  const invalidJsonCmsKeys: string[] = [];
  const unsafeCmsKeys: string[] = [];
  for (const row of cmsQuery.rows) {
    const k = String(row.page_key || "").trim().toLowerCase();
    if (k) dbCmsByKey.set(k, row);
    if (Number(row.is_active ?? 1) === 1) activeCmsCount++;
    const rp = String(row.route_path || "");
    if (!isSafeCmsLinkUrl(rp, false)) {
      unsafeCmsKeys.push(`${k}:route_path`);
    }
    try {
      const parsed = JSON.parse(String(row.content_json || "{}"));
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        invalidJsonCmsKeys.push(k);
      } else if (k === "site_chrome") {
        const pLinks = Array.isArray((parsed as Record<string, unknown>).primaryLinks)
          ? ((parsed as Record<string, unknown>).primaryLinks as Array<Record<string, unknown>>)
          : [];
        for (const l of pLinks) {
          if (!isSafeCmsLinkUrl(String(l?.to || ""), true)) {
            unsafeCmsKeys.push(`${k}:primaryLinks:${String(l?.to || "")}`);
          }
        }
      }
    } catch {
      invalidJsonCmsKeys.push(k);
    }
  }
  const missingCmsKeys = defaultCmsKeys.filter((k) => !dbCmsByKey.has(k));
  const cmsParityOk =
    cmsQuery.tableOk &&
    missingCmsKeys.length === 0 &&
    invalidJsonCmsKeys.length === 0 &&
    unsafeCmsKeys.length === 0;
  if (!cmsQuery.tableOk) blockers.push("cms_pages table is missing.");
  if (missingCmsKeys.length > 0) {
    blockers.push(`${missingCmsKeys.length} CMS entry(s) missing from cms_pages (${missingCmsKeys.slice(0, 5).join(", ")}).`);
  }
  if (invalidJsonCmsKeys.length > 0) {
    blockers.push(`Malformed content_json in cms_pages: ${invalidJsonCmsKeys.join(", ")}.`);
  }
  if (unsafeCmsKeys.length > 0) {
    blockers.push(`Unsafe route/link detected in cms_pages: ${unsafeCmsKeys.join(", ")}.`);
  }

  // 6. Redirects & Migration Markers parity
  const normalizeSource = (p: string) => {
    const clean = (String(p || "").trim().startsWith("/") ? String(p || "").trim() : `/${String(p || "").trim()}`)
      .split("?")[0]
      .replace(/\/+$/, "");
    return clean || "/";
  };
  const expectedRedirectSources = [
    ...Object.keys(PATH_REDIRECTS).map((s) => normalizeSource(s)),
    ...Object.keys(BLOG_SLUG_REDIRECTS).map((s) => `/blog/${s.replace(/^\/+/, "")}`),
  ];
  const redirectsQuery = await safeQueryRows(
    dbClient,
    "SELECT id, source_path, target_path, is_active FROM redirects",
  );
  const dbRedirectSources = new Set<string>();
  let activeRedirectCount = 0;
  const placeholderJunk: string[] = [];
  for (const row of redirectsQuery.rows) {
    const src = String(row.source_path || "");
    const tgt = String(row.target_path || "");
    dbRedirectSources.add(src);
    if (Number(row.is_active ?? 1) === 1) activeRedirectCount++;
    if (
      src.includes("$") ||
      src.toLowerCase().includes("%24") ||
      /(?:^|\/)(?:undefined|null)(?:\/|$)/i.test(src) ||
      tgt.includes("$") ||
      tgt.toLowerCase().includes("%24") ||
      /(?:^|\/)(?:undefined|null)(?:\/|$)/i.test(tgt)
    ) {
      placeholderJunk.push(src);
    }
  }
  const missingRedirects = expectedRedirectSources.filter((s) => !dbRedirectSources.has(s));
  const redirectsParityOk =
    redirectsQuery.tableOk && missingRedirects.length === 0 && placeholderJunk.length === 0;
  if (!redirectsQuery.tableOk) blockers.push("redirects table is missing.");
  if (missingRedirects.length > 0) {
    blockers.push(`${missingRedirects.length} legacy redirect(s) missing from redirects table.`);
  }
  if (placeholderJunk.length > 0) {
    blockers.push(`Placeholder redirect junk found: ${placeholderJunk.join(", ")}.`);
  }

  const requiredMarkers = [
    MIGRATION_NAME,
    BACKFILL_V2_MARKER,
    BACKFILL_V3_AGENCY_MARKER,
    BACKFILL_V4_STATUS_HUBS_MARKER,
    BACKFILL_V5_LOGO_COVER_MARKER,
    BACKFILL_V6_CMS_PAGES_MARKER,
    REDIRECTS_SEED_MARKER,
  ];
  const markersQuery = await safeQueryRows(
    dbClient,
    "SELECT name, applied_at FROM content_migrations",
  );
  const markerMap = new Map<string, string>(
    markersQuery.rows.map((r) => [String(r.name || ""), String(r.applied_at || "")]),
  );
  const markers: Phase2MigrationMarkerStatus[] = requiredMarkers.map((name) => ({
    name,
    applied: markerMap.has(name),
    appliedAt: markerMap.get(name) ?? null,
  }));
  const missingMarkers = markers.filter((m) => !m.applied).map((m) => m.name);
  if (missingMarkers.length > 0) {
    warnings.push(`Pending content_migrations markers: ${missingMarkers.join(", ")}.`);
  }

  const allDomainsOk =
    blogsParityOk &&
    mediaParityOk &&
    agenciesParityOk &&
    hubsParityOk &&
    cmsParityOk &&
    redirectsParityOk;
  const readyForCutover = allDomainsOk && blockers.length === 0;

  return {
    checkedAt,
    readiness: readyForCutover ? "READY_FOR_CUTOVER" : "NEEDS_RECONCILIATION",
    readyForCutover,
    legacyCodePreserved: true,
    recommendedNextStep: readyForCutover
      ? "Database and CMS parity verified across all Phase 2 domains. Legacy fallback code remains safely preserved until Phase 5 cutover approval."
      : "Run idempotent Gate 5 parity reconciliation (never overwrites Admin edits) to backfill remaining missing records, then re-verify.",
    blockers,
    warnings,
    markers,
    domains: {
      blogs: {
        domain: "blogs",
        label: "Blog Articles & Guides",
        codeCount: canonicalBlogSlugs.length,
        dbCount: blogQuery.rows.length,
        activeDbCount: publishedBlogsCount,
        missingFromDb: missingBlogSlugs,
        extrasOrIssues: blogDups.duplicates.map((d) => `${d.duplicateSlug} -> ${d.canonicalSlug}`),
        parityOk: blogsParityOk,
        details: {
          customDbOnlyCount: customDbOnlyBlogs.length,
          duplicateCount: blogDups.duplicateCount,
        },
      },
      media: {
        domain: "media",
        label: "Media Library & Covers/Logos",
        codeCount: logoKeys.length + jobCoverKeys.length + canonicalBlogCoverKeys.length,
        dbCount: mediaQuery.rows.length,
        activeDbCount: activeMediaCount,
        missingFromDb: missingMediaList,
        extrasOrIssues: mediaDups.duplicateCount > 0 ? [`${mediaDups.duplicateCount} redundant/unused duplicate assets`] : [],
        parityOk: mediaParityOk,
        details: {
          quarantinedCount: quarantinedMediaCount,
          usageCount: usagesQuery.rows.length,
          reconciled: mediaReconciled,
          duplicateCount: mediaDups.duplicateCount,
        },
      },
      agencies: {
        domain: "agencies",
        label: "Agency Profiles & Logo Hints",
        codeCount: profileKeys.length,
        dbCount: agenciesQuery.rows.length,
        activeDbCount: activeAgencyCount,
        missingFromDb: agenciesNeedingProfileBackfill,
        extrasOrIssues: agenciesMissingHintBackfill,
        parityOk: agenciesParityOk,
        details: {
          curatedProfileEntries: profileKeys.length,
          customDescriptionCount,
          hintDifferences: agenciesMissingHintBackfill.length,
        },
      },
      status_hubs: {
        domain: "status_hubs",
        label: "Agency & Candidate Status Hubs",
        codeCount: statusHubSlugs.length,
        dbCount: hubsQuery.rows.length,
        activeDbCount: activeHubCount,
        missingFromDb: missingHubSlugs,
        extrasOrIssues: unlinkedHubCount > 0 ? [`${unlinkedHubCount} hub(s) missing agency_id link`] : [],
        parityOk: hubsParityOk,
        details: {
          inactiveCount: hubsQuery.rows.length - activeHubCount,
          unlinkedAgencyCount: unlinkedHubCount,
        },
      },
      cms_pages: {
        domain: "cms_pages",
        label: "CMS Pages, FAQ, Home, Hubs & Nav",
        codeCount: defaultCmsKeys.length,
        dbCount: cmsQuery.rows.length,
        activeDbCount: activeCmsCount,
        missingFromDb: missingCmsKeys,
        extrasOrIssues: [...invalidJsonCmsKeys, ...unsafeCmsKeys],
        parityOk: cmsParityOk,
        details: {
          inactiveCount: cmsQuery.rows.length - activeCmsCount,
          invalidJsonCount: invalidJsonCmsKeys.length,
          unsafeUrlCount: unsafeCmsKeys.length,
        },
      },
      redirects: {
        domain: "redirects",
        label: "301 Redirects & Junk Guard",
        codeCount: expectedRedirectSources.length,
        dbCount: redirectsQuery.rows.length,
        activeDbCount: activeRedirectCount,
        missingFromDb: missingRedirects,
        extrasOrIssues: placeholderJunk,
        parityOk: redirectsParityOk,
        details: {
          placeholderJunkCount: placeholderJunk.length,
        },
      },
    },
  };
}

/**
 * Safely reconciles missing Phase 2 DB records from canonical code registries WITHOUT
 * deleting legacy code or overwriting existing Admin edits (`ON CONFLICT DO NOTHING` / empty-only fills).
 */
export async function reconcilePhase2Parity(
  dbClient: Client,
  mediaStorage: TursoMediaStorageAdapter,
  redirectManager: RedirectManager,
  options: { dryRun?: boolean; actor?: string } = {},
): Promise<Phase2ReconcileResult> {
  const dryRun = Boolean(options.dryRun);
  const actor = String(options.actor || "admin");
  const before = await inspectPhase2Parity(dbClient, mediaStorage);
  const actionsPerformed: string[] = [];

  if (dryRun) {
    if (before.domains.blogs.missingFromDb.length > 0 || before.domains.media.missingFromDb.length > 0) {
      actionsPerformed.push("DRY_RUN: would backfill missing covers, logos, and blog articles");
    }
    if (before.domains.agencies.missingFromDb.length > 0 || before.domains.agencies.extrasOrIssues.length > 0) {
      actionsPerformed.push("DRY_RUN: would backfill empty/templated agency profiles and missing logo appearance hints");
    }
    if (before.domains.status_hubs.missingFromDb.length > 0 || Number(before.domains.status_hubs.details.unlinkedAgencyCount || 0) > 0) {
      actionsPerformed.push("DRY_RUN: would backfill missing status hubs and link agency_id");
    }
    if (before.domains.cms_pages.missingFromDb.length > 0) {
      actionsPerformed.push("DRY_RUN: would backfill missing CMS pages, FAQ, homepage, SEO hubs, and navigation");
    }
    if (before.domains.redirects.missingFromDb.length > 0 || before.domains.redirects.extrasOrIssues.length > 0) {
      actionsPerformed.push("DRY_RUN: would seed missing legacy redirects and purge placeholder junk");
    }
    if (before.domains.media.details.reconciled === false) {
      actionsPerformed.push("DRY_RUN: would reconcile media_usages tracking");
    }
    if (before.markers.some((m) => !m.applied)) {
      actionsPerformed.push("DRY_RUN: would record missing Phase 2 migration markers");
    }
    return {
      dryRun: true,
      reconciledAt: new Date().toISOString(),
      actionsPerformed,
      before,
      after: before,
    };
  }

  await ensureContentSchema();
  const nowStamp = new Date().toISOString();

  // 1. Covers, logos, blogs & core content_migrations marker
  const coverBlogCounts = await runCoversAndBlogsBackfill();
  actionsPerformed.push(
    `backfill_covers_blogs: logos=${coverBlogCounts.logos} jobCovers=${coverBlogCounts.jobCovers} blogCovers=${coverBlogCounts.blogCovers} blogs=${coverBlogCounts.blogInserted}`,
  );
  await dbClient
    .execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
      args: [MIGRATION_NAME, "reconciled-v5-parity", nowStamp],
    })
    .catch(() => {});
  await dbClient
    .execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
      args: [BACKFILL_V2_MARKER, JSON.stringify(coverBlogCounts), nowStamp],
    })
    .catch(() => {});

  // 2. Agency profiles & hints (empty/templated only, preserves Admin overrides)
  const agencyCounts = await runAgencyProfilesAndHintsBackfill(dbClient);
  actionsPerformed.push(
    `backfill_agencies: descriptions=${agencyCounts.descriptionsUpdated} dark=${agencyCounts.darkChipUpdated} wide=${agencyCounts.wideUpdated}`,
  );
  await dbClient
    .execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
      args: [BACKFILL_V3_AGENCY_MARKER, JSON.stringify(agencyCounts), nowStamp],
    })
    .catch(() => {});

  // 3. Status hubs (ON CONFLICT DO NOTHING, links agency_id when null)
  const hubCounts = await runStatusHubsBackfill(dbClient);
  actionsPerformed.push(
    `backfill_status_hubs: inserted=${hubCounts.hubsInserted} seededAgencies=${hubCounts.agenciesSeeded} linked=${hubCounts.agenciesLinked}`,
  );
  for (const m of [BACKFILL_V4_STATUS_HUBS_MARKER, BACKFILL_V5_LOGO_COVER_MARKER]) {
    await dbClient
      .execute({
        sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
        args: [m, JSON.stringify(hubCounts), nowStamp],
      })
      .catch(() => {});
  }

  // 4. CMS pages, FAQ, Homepage, SEO Hubs & Navigation (ON CONFLICT DO NOTHING)
  const cmsCounts = await runCmsPagesBackfill(dbClient);
  actionsPerformed.push(`backfill_cms_pages: inserted=${cmsCounts.inserted} total=${cmsCounts.total}`);
  await dbClient
    .execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?) ON CONFLICT(name) DO NOTHING",
      args: [BACKFILL_V6_CMS_PAGES_MARKER, JSON.stringify(cmsCounts), nowStamp],
    })
    .catch(() => {});

  // 5. Legacy redirects + junk purge
  const redirSeeded = await redirectManager.ensureLegacySeeded(actor);
  if (redirSeeded.inserted > 0) {
    actionsPerformed.push(`redirects_seeded: inserted=${redirSeeded.inserted}`);
  }
  await dbClient
    .execute(
      `DELETE FROM redirects
       WHERE source_path LIKE '%$%'
          OR LOWER(source_path) LIKE '%\\%24%' ESCAPE '\\'
          OR LOWER(source_path) LIKE '%/undefined'
          OR LOWER(source_path) LIKE '%/undefined/%'
          OR LOWER(source_path) LIKE '%/null'
          OR LOWER(source_path) LIKE '%/null/%'
          OR target_path LIKE '%$%'
          OR LOWER(target_path) LIKE '%\\%24%' ESCAPE '\\'
          OR LOWER(target_path) LIKE '%/undefined'
          OR LOWER(target_path) LIKE '%/undefined/%'
          OR LOWER(target_path) LIKE '%/null'
          OR LOWER(target_path) LIKE '%/null/%'`,
    )
    .catch(() => {});

  // 6. Media usages reconciliation
  await mediaStorage.reconcileUsages();
  actionsPerformed.push("media_usages_reconciled: true");

  const after = await inspectPhase2Parity(dbClient, mediaStorage);
  return {
    dryRun: false,
    reconciledAt: new Date().toISOString(),
    actionsPerformed,
    before,
    after,
  };
}
