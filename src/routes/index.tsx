import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { api, ApiJob, validateAndSanitizeJob } from "../lib/api";
import { searchMatches } from "../lib/jobFilters";
import { fetchJobsListForSsr, fetchBlogListForSsr, fetchCmsPageForSsr, fetchAgenciesListForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsHomeContent,
} from "../lib/cmsTypes";
import { DEFAULT_HOME_PAGE } from "../lib/cms/homeDefault";
import { closingLabel, isJobClosed, daysLeftLabel , urgencyClass } from "../lib/formatDate";
import { selectClosingSoonJobs } from "../lib/closingSoon";
import { safeScrollBehavior } from "../lib/motion";
import { AgencyLogo } from "../components/AgencyLogo";
import { SeoHead } from "../components/SeoHead";
import { jobSlug } from "../lib/jobSlug";
import type { BlogPost } from "../lib/blogTypes";
import { BLOG_SLUG_REDIRECTS } from "../lib/blogSlugRedirects";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import {
  JobCardSkeleton,
  JobListRow,
  JobsEmptyState,
  JobsErrorState,
  KeywordSubscriptionForm,
  StatusBadge,
  mapApiJobToJob,
  type Job,
  type Status,
} from "../components/jobs/JobShared";

// Re-export shared job primitives for backward compatibility with existing imports.
export {
  JobCardSkeleton,
  JobListRow,
  JobsEmptyState,
  JobsErrorState,
  KeywordSubscriptionForm,
  StatusBadge,
  mapApiJobToJob,
  type Job,
  type Status,
};

function mapGuideRecords(results: Array<Record<string, unknown>>): BlogPost[] {
  const seen = new Set<string>();
  const out: BlogPost[] = [];
  for (const raw of results) {
    const rawSlug = String(raw?.slug || "");
    const slug = BLOG_SLUG_REDIRECTS[rawSlug] ?? rawSlug;
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    const isTech =
      slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included" ||
      String(raw.category  || "").toLowerCase().includes("tech");
    out.push({
      id: typeof raw.id === "number" ? raw.id : undefined,
      slug,
      title: String(raw.title  || slug),
      excerpt: String(raw.excerpt  || ""),
      meta_description: String(raw.metaDescription || raw.meta_description  || "") || undefined,
      author: String(raw.author  || "Shamsuddeen Yusuf"),
      category: String(raw.category  || (isTech ? "tech" : "recruitment")),
      category_display:
        typeof raw.category_display === "string"
          ? raw.category_display
          : isTech
            ? "Tech Guides"
            : "Recruitment Guides",
      // Homepage guide cards render title/excerpt only. Serialising full
      // article bodies into homepage HTML wasted tens of KB (24 Dec speed
      // batch); article pages fetch their own body.
      content: "",
    });
  }
  return out;
}

export const Route = createFileRoute("/")({
  loader: async () => {
    let initialJobs: Job[] | null = null;
    let initialGuides: BlogPost[] | null = null;
    let rawCms: Record<string, unknown> | null = null;
    const agencyLogos: Record<string, { url: string; darkChip: boolean; wide: boolean }> = {};
    try {
      const [jobsRes, blogRes, cmsRes, agenciesRes] = await Promise.all([
        fetchJobsListForSsr({ data: { status: "open", ordering: "deadline", pageSize: 100 } }),
        fetchBlogListForSsr(),
        fetchCmsPageForSsr({ data: { pageKey: "home" } }).catch(() => null),
        fetchAgenciesListForSsr().catch(() => null),
      ]);
      // Cutover stage 3: agency-box logos come from DB rows, trimmed
      // to slug -> logo fields so HTML stays lean.
      if (agenciesRes && Array.isArray(agenciesRes.results)) {
        // Only agency-box slugs render logos on the homepage; serialising
        // all 76 agency logos into HTML wasted bytes (24 Dec speed batch).
        const cmsBox = (cmsRes?.content as Record<string, unknown> | undefined)
          ?.agenciesBoxItems;
        const boxSlugs = new Set<string>(
          [
            ...(Array.isArray(cmsBox) ? cmsBox : []),
            ...DEFAULT_HOME_PAGE.content.agenciesBoxItems,
          ]
            .map((i: any) => String(i?.slug || "").toLowerCase())
            .filter(Boolean),
        );
        for (const a of agenciesRes.results) {
          if (a?.slug && a?.logo_url && boxSlugs.has(String(a.slug).toLowerCase())) {
            agencyLogos[String(a.slug).toLowerCase()] = {
              url: a.logo_url,
              darkChip: Boolean(a.logo_needs_dark_chip),
              wide: Boolean(a.logo_is_wide),
            };
          }
        }
      }
      rawCms = cmsRes;
      if (jobsRes && Array.isArray(jobsRes.results)) {
        initialJobs = jobsRes.results
          .map((raw: any) => validateAndSanitizeJob(raw))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
          .map(mapApiJobToJob);
      }
      if (blogRes && Array.isArray(blogRes.results) && blogRes.results.length > 0) {
        // Homepage renders only 3 featured guides; serialising all 33+
        // guide records into the HTML wastes bytes on slow connections.
        // Keep CMS/default featured slugs plus a small non-tech fallback
        // pool, preserving GuidesSection selection exactly.
        const allGuides = mapGuideRecords(blogRes.results);
        const cmsSlugs = (rawCms?.content as Record<string, unknown> | undefined)
          ?.featuredGuideSlugs;
        const slugs =
          Array.isArray(cmsSlugs) && cmsSlugs.length > 0
            ? cmsSlugs.filter((s): s is string => typeof s === "string")
            : FEATURED_GUIDE_SLUGS;
        const preferred = slugs
          .map((slug) => allGuides.find((p) => p.slug === slug))
          .filter((p): p is BlogPost => Boolean(p));
        const fallback = allGuides.filter(
          (p) =>
            !preferred.includes(p) &&
            !String(p.category || "").toLowerCase().includes("tech"),
        );
        initialGuides = [...preferred, ...fallback].slice(0, 6);
      }
    } catch {
      // Client fetch fallback
    }
    return { initialJobs, initialGuides, rawCms, agencyLogos };
  },
  component: Index,
});

const POPULAR_AGENCY_PORTALS: Array<{ label: string; slug: string }> = [
  { label: "NNPC", slug: "nnpc" },
  { label: "Customs", slug: "ncs" },
  { label: "NDA", slug: "nda" },
  { label: "EFCC", slug: "efcc" },
  { label: "Police", slug: "npf" },
  { label: "CBN", slug: "cbn" },
  { label: "NRS", slug: "nrs" },
  { label: "Immigration", slug: "nis" },
];

const FEATURED_GUIDE_SLUGS = [
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
  "how-to-spot-a-fake-nnpc-recruitment",
];

function Hero({
  searchQuery,
  cms,
  agencyLogos,
}: {
  searchQuery: string;
  cms: CmsHomeContent;
  agencyLogos: Record<string, { url: string; darkChip: boolean; wide: boolean }>;
}) {
  const [inputValue, setInputValue] = useState(searchQuery);
  const navigate = useNavigate();

  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = inputValue.trim();
    if (!q) {
      document.getElementById("recruitments")?.scrollIntoView({ behavior: safeScrollBehavior() });
      return;
    }
    // Unified search (RA-002): jobs, agency portals and guides, so a
    // keyword with no open job (e.g. JAMB) still finds its portal page.
    void navigate({ to: "/search", search: { q } });
  };

  const primaryCtaTo = isSafeCmsLinkUrl(cms.primaryCtaTo, false) ? cms.primaryCtaTo : "/jobs";
  const secondaryLinks =
    Array.isArray(cms.secondaryLinks) && cms.secondaryLinks.length > 0
      ? cms.secondaryLinks.filter((l) => l.label && isSafeCmsLinkUrl(l.to, false))
      : DEFAULT_HOME_PAGE.content.secondaryLinks;
  const cmsPortals =
    Array.isArray(cms.popularAgencyPortals) && cms.popularAgencyPortals.length > 0
      ? cms.popularAgencyPortals.filter((p) => p.label && p.slug)
      : DEFAULT_HOME_PAGE.content.popularAgencyPortals;
  // Almost pages from Search Console must stay linked from the
  // homepage even when CMS portal settings are older.
  const requiredPortals = [
    { label: "Police", slug: "npf" },
    { label: "NASIMS", slug: "nasims" },
    { label: "EFCC", slug: "efcc" },
    { label: "NNPC", slug: "nnpc" },
    { label: "FCSC", slug: "fcsc" },
  ];
  const popularPortals = [
    ...cmsPortals,
    ...requiredPortals.filter((r) => !cmsPortals.some((p) => p.slug === r.slug)),
  ];
  const agencyBoxItems =
    Array.isArray(cms.agenciesBoxItems) && cms.agenciesBoxItems.length > 0
      ? cms.agenciesBoxItems.filter((a) => a.short && a.label && a.slug)
      : DEFAULT_HOME_PAGE.content.agenciesBoxItems;

  return (
    <section className="py-12 sm:py-16 bg-background w-full max-w-full overflow-hidden">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 w-full min-w-0 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
        <div className="min-w-0 w-full max-w-3xl space-y-5 text-left">
          <p className="text-xs font-medium text-muted-foreground">
            {cms.heroEyebrow || SITE_SELF_DESCRIPTION}
          </p>

          <h1 className="text-4xl sm:text-5xl md:text-[56px] font-bold tracking-tight text-foreground leading-[1.06] break-words">
            {cms.heroTitle}
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-muted-foreground max-w-2xl font-sans">
            {cms.heroSubtitle}
          </p>

          {/* One pill primary button; chevron text links for the rest (Apple-style) */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-1">
            <Link
              to={primaryCtaTo as "/jobs"}
              className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-7 text-[15px] font-semibold transition-colors"
            >
              {cms.primaryCtaLabel || "Browse open jobs"}
            </Link>
            {secondaryLinks.map((item) => (
              <Link
                key={`${item.to}:${item.label}`}
                to={item.to as "/"}
                className="inline-flex min-h-[44px] items-center gap-1 py-2 text-[15px] font-semibold text-primary hover:underline underline-offset-4"
              >
                {item.label} <span aria-hidden="true">›</span>
              </Link>
            ))}
          </div>

          {/* Soft grey search field */}
          <div className="pt-1 w-full min-w-0 max-w-xl">
            <form
              className="flex items-center gap-2 rounded-full bg-muted dark:bg-card border border-border p-1.5 focus-within:ring-2 focus-within:ring-primary transition-shadow w-full min-w-0"
              onSubmit={handleSubmit}
            >
              <div className="relative flex-1 min-w-0">
                <label htmlFor="hero-job-search" className="sr-only">
                  Search open recruitment listings by keyword, role, or institution
                </label>
                <svg
                  className="pointer-events-none absolute left-[12px] top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z" />
                </svg>
                <input
                  id="hero-job-search"
                  name="q"
                  type="search"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={cms.searchPlaceholder || "Search jobs, agency"}
                  className="block w-full min-w-0 flex-1 border-none bg-transparent py-2.5 pl-10 pr-2 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none font-sans"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-full bg-background border border-border hover:bg-muted text-foreground text-xs font-semibold cursor-pointer transition-colors shrink-0 flex items-center justify-center font-sans"
              >
                Search
              </button>
            </form>
          </div>

          {/* Direct agency links — bookmark and return */}
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              {cms.portalsLabel || "Official agency portals"}
            </p>
            <div className="flex flex-row sm:flex-wrap snap-x snap-mandatory items-center gap-2 overflow-x-auto sm:overflow-visible pb-1 pr-10 sm:pr-0 w-full max-w-full min-w-0 no-scrollbar [mask-image:linear-gradient(to_right,black_calc(100%-2.5rem),transparent)] sm:[mask-image:none]" aria-label="Official agency portals, scroll for more">
              {popularPortals.map((agency) => (
                <Link
                  key={agency.slug}
                  to="/agencies/$agencyShort"
                  params={{ agencyShort: agency.slug }}
                  className="shrink-0 snap-start min-h-[44px] bg-card text-foreground hover:bg-muted hover:text-primary text-[13px] font-medium rounded-full px-3.5 py-1.5 inline-flex items-center justify-center transition-colors border border-border font-sans"
                >
                  {agency.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Real agency crests — directory at a glance */}
        <div className="rounded-[18px] bg-muted dark:bg-card border border-border/70 p-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {cms.agenciesBoxTitle || "Government agencies"}
          </h2>
          <div className="mt-5 grid grid-cols-3 sm:grid-cols-4 gap-x-3 gap-y-4">
            {agencyBoxItems.map((item) => (
              <Link
                key={item.slug}
                to="/agencies/$agencyShort"
                params={{ agencyShort: item.slug }}
                className="flex flex-col items-center gap-1.5 text-center group"
                aria-label={`${item.label} agency status and official portal`}
              >
                <AgencyLogo
                    short={item.short}
                    name={item.label}
                    url={agencyLogos[item.slug.toLowerCase()]?.url}
                    logoNeedsDarkChip={agencyLogos[item.slug.toLowerCase()]?.darkChip}
                    logoIsWide={agencyLogos[item.slug.toLowerCase()]?.wide}
                    size={52}
                    uniform
                    priority
                  />
                <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
          <Link
            to="/agencies"
            className="mt-5 inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4"
          >
            {cms.agenciesBoxFooterLabel || "Browse all agencies"} <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

function ClosingSoon({
  soon,
  loading,
  cms,
}: {
  soon: Job[];
  loading: boolean;
  cms: CmsHomeContent;
}) {
  if (loading || soon.length === 0) return null;
  return (
    <section className="py-8 sm:py-10 bg-background font-sans border-t border-border">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {cms.closingSoonEyebrow || "Deadlines"}
            </p>
            <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">
              {cms.closingSoonTitle || "Closing soon"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {cms.closingSoonSubtitle || "Sorted by closing date. The one closing first is on top."}
            </p>
          </div>
          <Link
            to="/closing-soon"
            className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4 shrink-0"
          >
            All closing soon <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
        <div className="mt-6 flex flex-col divide-y divide-border border-t border-b border-border">
          {soon.map((job) => (
            <Link
              key={job.id}
              to="/jobs/$jobId"
              params={{ jobId: jobSlug(job.title, job.id) }}
              className="group grid grid-cols-[minmax(0,1fr)] gap-2 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-10"
            >
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground line-clamp-2">
                  {job.agency}
                </span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-[17px] font-bold leading-snug text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                  <span>{job.title}</span>
                  <span aria-hidden="true" className="text-primary shrink-0">›</span>
                </span>
              </span>
              <span className="shrink-0 sm:text-right">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                  Closing date
                </span>
                <span className="mt-1 block text-[17px] font-bold tracking-tight text-foreground">
                  {closingLabel(job.closingDate, job.deadline)}
                  {daysLeftLabel(job.closingDate) ? (
                    <span className={`ml-2 text-[13px] font-bold ${urgencyClass(job.closingDate)}`}>
                      · {daysLeftLabel(job.closingDate)}
                    </span>
                  ) : null}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function LatestJobs({
  jobs,
  closingSoonIds,
  loading,
  error,
  onRetry,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  allCategories,
  cms,
}: {
  jobs: Job[];
  closingSoonIds: Set<string>;
  allCategories: string[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: string | null;
  setSelectedCategory: (c: string | null) => void;
  cms: CmsHomeContent;
}) {
  const hasFilters = searchQuery !== "" || selectedCategory !== null;

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory(null);
  };

  // Unfiltered homepage shows open listings ordered by urgency (skipping items
  // already shown directly above in Closing Soon when enough remain).
  const visibleJobs = hasFilters
    ? jobs
    : (() => {
        const openJobs = jobs.filter((j) => !isJobClosed(j.status, j.closingDate));
        const deduplicated = openJobs.filter((j) => !closingSoonIds.has(j.id));
        const pool = deduplicated.length >= 4 ? deduplicated : openJobs.length > 0 ? openJobs : jobs;
        return pool.slice(0, 8);
      })();

  return (
    <section id="recruitments" className="py-8 sm:py-12 bg-background font-sans scroll-mt-20 min-h-[320px]">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {cms.latestJobsEyebrow || "Open now"}
            </p>
            <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">
              {cms.latestJobsTitle || "More open jobs"}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {cms.latestJobsSubtitle || "Jobs closing soonest are shown above."}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {hasFilters ? (
                <span>
                  Showing {jobs.length} {jobs.length === 1 ? "result" : "results"} for{" "}
                  {selectedCategory && <span className="font-semibold text-primary">{selectedCategory}</span>}
                  {selectedCategory && searchQuery && " and "}
                  {searchQuery && <span className="font-semibold text-primary">&ldquo;{searchQuery}&rdquo;</span>}
                </span>
              ) : (
                cms.latestJobsSortHint || "Sorted by closing date. The one closing first is on top."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {hasFilters && jobs.length > 0 && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[44px] items-center py-1 text-xs font-semibold text-muted-foreground underline decoration-1 underline-offset-4 hover:text-primary cursor-pointer font-sans"
              >
                Clear filters
              </button>
            )}

            <Link
              to="/jobs"
              className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
            >
              View all listings <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </div>

        {allCategories.length >= 2 && (
          <div
            className="mb-6 flex flex-row items-center gap-2 overflow-x-auto pb-2 no-scrollbar"
            role="group"
            aria-label="Filter openings by category"
          >
            <button
              type="button"
              aria-pressed={selectedCategory === null}
              onClick={() => setSelectedCategory(null)}
              className={`shrink-0 min-h-[44px] rounded-full px-4 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer ${
                selectedCategory === null
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:bg-muted"
              }`}
            >
              All categories
            </button>
            {allCategories.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={selectedCategory === category}
                onClick={() => setSelectedCategory(selectedCategory === category ? null : category)}
                className={`shrink-0 min-h-[44px] rounded-full px-4 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer ${
                  selectedCategory === category
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card text-foreground border-border hover:bg-muted"
                }`}
              >
                {category}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="border-t border-border">
            {Array.from({ length: hasFilters ? 6 : 4 }).map((_, i) => (
              <JobCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <JobsErrorState message={error} onRetry={onRetry} />
        ) : visibleJobs.length > 0 ? (
          <div className="flex flex-col divide-y divide-border border-t border-b border-border">
            {visibleJobs.map((job) => (
              <JobListRow key={job.id} job={job} headingLevel="h3" />
            ))}
          </div>
        ) : (
          <JobsEmptyState searchQuery={searchQuery} onClear={hasFilters ? handleClearFilters : undefined} />
        )}
      </div>
    </section>
  );
}

/** Clean Apple-style hairline guide rows (no 3-card AI feature row). */
function GuidesSection({
  guides = [],
  cms,
}: {
  guides?: BlogPost[];
  cms: CmsHomeContent;
}) {
  const pool = guides;
  const slugs =
    Array.isArray(cms.featuredGuideSlugs) && cms.featuredGuideSlugs.length > 0
      ? cms.featuredGuideSlugs
      : FEATURED_GUIDE_SLUGS;
  const preferred = slugs.map((slug) => pool.find((p) => p.slug === slug)).filter(
    (p): p is BlogPost => Boolean(p),
  );
  const featured = [
    ...preferred,
    ...pool.filter((p) => !preferred.includes(p) && !String(p.category || "").toLowerCase().includes("tech")),
  ].slice(0, 3);
  if (featured.length === 0) return null;

  return (
    <section className="py-8 sm:py-12 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {cms.guidesEyebrow || "Guides"}
            </p>
            <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">
              {cms.guidesTitle || "Portals and scam checks"}
            </h2>
          </div>
          <Link
            to="/blog"
            className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4 shrink-0"
          >
            {cms.guidesAllLabel || "All guides"} <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>

        <div className="flex flex-col divide-y divide-border border-t border-b border-border">
          {featured.map((post) => (
            <Link
              key={post.slug}
              to="/blog/$slug"
              params={{ slug: post.slug }}
              className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-6 py-5"
            >
              <span className="min-w-0">
                <span className="block text-[17px] font-bold leading-snug text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                  {post.title}
                </span>
                <span className="mt-1 block text-sm text-muted-foreground line-clamp-2">
                  {post.excerpt}
                </span>
              </span>
              <span aria-hidden="true" className="text-primary text-lg font-semibold shrink-0">
                ›
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function EmailCapture({ cms }: { cms: CmsHomeContent }) {
  return (
    <section className="py-8 sm:py-12 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="rounded-[18px] bg-muted dark:bg-card border border-border/70 px-5 py-7 sm:px-8 sm:py-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                {cms.emailCaptureEyebrow || "Alerts"}
              </p>
              <h2 className="mt-1 text-[24px] sm:text-[28px] font-bold tracking-tight text-foreground">
                {cms.emailCaptureTitle || "Sign up for job alerts"}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {cms.emailCaptureSubtitle}
              </p>
            </div>
            <div>
              <KeywordSubscriptionForm queryText="all openings" headline="" description="" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function HomeIntroAndFaq({
  cms,
  faqs,
}: {
  cms: CmsHomeContent;
  faqs: Array<{ q: string; a: string }>;
}) {
  const introTitle =
    cms.introTitle ||
    DEFAULT_HOME_PAGE.content.introTitle ||
    "How RecruitmentAlert checks every advert";
  const introBody =
    cms.introBody ||
    DEFAULT_HOME_PAGE.content.introBody ||
    "";
  return (
    <section
      aria-labelledby="home-intro-heading"
      className="py-8 sm:py-10 bg-background font-sans border-t border-border"
    >
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            About this directory
          </p>
          <h2
            id="home-intro-heading"
            className="mt-1 text-[22px] sm:text-[26px] font-bold tracking-tight text-foreground"
          >
            {introTitle}
          </h2>
          <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-muted-foreground">
            {introBody}
          </p>
          <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1">
            <Link
              to="/latest-recruitment-in-nigeria"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Latest recruitment in Nigeria <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/closing-soon"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Jobs closing soon <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/jobs-by-state"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Jobs by state <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/faq"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
            >
              Full FAQ <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </div>
        <div className="divide-y divide-border border-t border-b border-border">
          {faqs.map((item) => (
            <div key={item.q} className="py-4">
              <h3 className="text-[15px] font-bold text-foreground">{item.q}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FreeNotice({ cms }: { cms: CmsHomeContent }) {
  const guideSlug =
    cms.freeNoticeGuideSlug || "why-legitimate-nigerian-government-jobs-never-ask-for-payment";
  return (
    <section className="bg-background pb-8">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 px-5 py-5 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-sm sm:text-[15px] leading-relaxed text-foreground font-sans">
            <span className="font-bold">{cms.freeNoticeStrong}</span>{" "}
            <span className="text-muted-foreground">{cms.freeNoticeDetail}</span>
          </p>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <Link
              to="/blog/$slug"
              params={{ slug: guideSlug }}
              className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              {cms.freeNoticeGuideLabel || "Why government jobs are free"} <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/contact"
              className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
            >
              {cms.freeNoticeReportLabel || "Report a fake portal"} <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Index() {
  const { initialJobs, initialGuides, rawCms, agencyLogos } = Route.useLoaderData();
  const cmsPage = mergeCmsRecordWithBase<CmsHomeContent>(DEFAULT_HOME_PAGE, "home", rawCms) ?? DEFAULT_HOME_PAGE;
  const homeCms = cmsPage.content;
  const [jobs, setJobs] = useState<Job[]>(initialJobs ?? []);
  const [guides, setGuides] = useState<BlogPost[]>(initialGuides ?? []);
  const [loading, setLoading] = useState(initialJobs === null);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const jobsRes = await api.getJobs({ status: "open", ordering: "deadline", page_size: 100 });
      if (jobsRes && jobsRes.results) {
        setJobs(jobsRes.results.map(mapApiJobToJob));
      } else {
        setError("Could not reach recruitment alerts directory.");
      }
    } catch {
      setError("Network connection issue while fetching alerts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialJobs === null) {
      loadData();
    }
    if (initialGuides === null) {
      api
        .getBlogPosts()
        .then((res) => {
          if (res?.results && res.results.length > 0) {
            setGuides(mapGuideRecords(res.results));
          }
        })
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allCategories = useMemo(
    () =>
      Array.from(
        new Set(jobs.map((j) => j.category).filter((c): c is string => Boolean(c && c !== "General"))),
      ).sort(),
    [jobs],
  );

  const filteredJobs = useMemo(
    () =>
      jobs.filter((job) => {
        const matchesSearch = searchMatches(searchQuery, [
          job.title,
          job.agency,
          job.agencyShort,
          job.category,
          job.locationState,
          job.positions,
        ]);
        const matchesCategory = !selectedCategory || job.category === selectedCategory;
        return matchesSearch && matchesCategory;
      }),
    [jobs, searchQuery, selectedCategory],
  );

  const closingSoonJobs = useMemo(() => selectClosingSoonJobs(jobs, 3), [jobs]);

  const closingSoonIds = useMemo(
    () => new Set(closingSoonJobs.map((j) => j.id)),
    [closingSoonJobs],
  );

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "RecruitmentAlert",
    url: "https://www.recruitmentalert.com.ng",
    logo: "https://www.recruitmentalert.com.ng/icon-512.png",
    description: SITE_SELF_DESCRIPTION,
    sameAs: ["https://t.me/RecruitmentAlertch"],
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "RecruitmentAlert",
    url: "https://www.recruitmentalert.com.ng",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: "https://www.recruitmentalert.com.ng/search?q={search_term_string}",
      },
      "query-input": "required name=search_term_string",
    },
  };

  const homeFaqs =
    Array.isArray(homeCms.homeFaqs) && homeCms.homeFaqs.length > 0
      ? homeCms.homeFaqs
      : (DEFAULT_HOME_PAGE.content.homeFaqs ?? []);

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: homeFaqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.a,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25">
      <SeoHead
        title={cmsPage.seoTitle || "Government Jobs in Nigeria 2026 | RecruitmentAlert"}
        description={
          cmsPage.seoDescription ||
          "Latest Nigerian government, university and healthcare recruitment with real closing dates. Read each advert, then apply only on the employer official page."
        }
        canonicalUrl="/"
        jsonLd={[organizationSchema, websiteSchema, faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <Hero searchQuery={searchQuery} cms={homeCms} agencyLogos={agencyLogos ?? {}} />
        <ClosingSoon soon={closingSoonJobs} loading={loading} cms={homeCms} />
        <LatestJobs
          jobs={filteredJobs}
          closingSoonIds={closingSoonIds}
          allCategories={allCategories}
          loading={loading}
          error={error}
          onRetry={loadData}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          cms={homeCms}
        />
        <GuidesSection guides={guides} cms={homeCms} />
        <EmailCapture cms={homeCms} />
        <HomeIntroAndFaq cms={homeCms} faqs={homeFaqs} />
        <FreeNotice cms={homeCms} />
      </main>
      <Footer />
    </div>
  );
}
