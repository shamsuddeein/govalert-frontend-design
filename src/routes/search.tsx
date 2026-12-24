import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Nav, Footer } from "../components/layout";
import {
  JobCardSkeleton,
  JobListRow,
  JobsEmptyState,
  mapApiJobToJob,
  type Job,
} from "../components/jobs/JobShared";
import { api, ApiJob, ApiAgency, JobListCounts, JobListFacets, validateAndSanitizeJob } from "../lib/api";
import { isJobClosed } from "../lib/formatDate";
import { fetchJobsListForSsr, fetchAgenciesListForSsr, fetchBlogListForSsr } from "../lib/ssr-data";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { jobSlug } from "../lib/jobSlug";
import type { BlogPost } from "../lib/blogTypes";
import { BLOG_SLUG_REDIRECTS } from "../lib/blogSlugRedirects";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { searchAgencyHubs, searchGuides } from "../lib/siteSearch";
import { trackSearchTerm } from "../lib/analytics";
import { Pagination } from "../components/Pagination";

function mapSearchGuides(results: Array<Record<string, unknown>>): BlogPost[] {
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
      content: String(raw.body || raw.content  || ""),
    });
  }
  return out;
}

type SortKey = "deadline" | "recent" | "oldest" | "alpha";
const ALLOWED_SORTS = new Set<SortKey>(["deadline", "recent", "oldest", "alpha"]);

function sortToOrdering(sort: SortKey): string | undefined {
  if (sort === "recent") return "-published_at";
  if (sort === "oldest") return "published_at";
  if (sort === "alpha") return "title";
  return "deadline";
}

interface SearchQuery {
  q?: string;
  agency?: string;
  category?: string;
  location?: string;
  status?: string;
  sort?: SortKey;
  page?: number;
}

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): SearchQuery => {
    const out: SearchQuery = {};
    const q = String(search.q ?? search.query ?? search.search ?? "").slice(0, 100);
    const agency = String(search.agency ?? "").slice(0, 80);
    const category = String(search.category ?? "").slice(0, 80);
    const location = String(search.location ?? "").slice(0, 80);
    const status = String(search.status ?? "").slice(0, 40);
    const sortRaw = String(search.sort ?? "deadline");
    if (q) out.q = q;
    if (agency) out.agency = agency;
    if (category) out.category = category;
    if (location) out.location = location;
    if (status) out.status = status;
    if (ALLOWED_SORTS.has(sortRaw as SortKey) && sortRaw !== "deadline") out.sort = sortRaw as SortKey;
    const page = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    if (page > 1) out.page = page;
    return out;
  },
  loaderDeps: ({ search }) => ({
    q: search.q ?? "",
    agency: search.agency ?? "",
    category: search.category ?? "",
    location: search.location ?? "",
    status: search.status ?? "",
    sort: (search.sort ?? "deadline") as SortKey,
    page: search.page ?? 1,
  }),
  loader: async ({ deps }) => {
    let initialJobs: Job[] | null = null;
    let initialCount: number | null = null;
    let initialCounts: JobListCounts | null = null;
    let initialFacets: JobListFacets | null = null;
    let initialAgencies: ApiAgency[] = [];
    let initialGuides: BlogPost[] | null = null;
    try {
      const [jobsData, agenciesData, blogData] = await Promise.all([
        fetchJobsListForSsr({
          data: {
            search: deps.q,
            agency: deps.agency,
            category: deps.category,
            location: deps.location,
            status: deps.status === "all" ? "" : deps.status || "open",
            ordering: sortToOrdering(deps.sort),
            page: deps.page,
            pageSize: 20,
          },
        }),
        fetchAgenciesListForSsr(),
        fetchBlogListForSsr(),
      ]);
      if (jobsData && Array.isArray(jobsData.results)) {
        initialJobs = jobsData.results
          .map((raw: any) => validateAndSanitizeJob(raw))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
          .map(mapApiJobToJob);
        initialCount = typeof jobsData.count === "number" ? jobsData.count : initialJobs.length;
        initialCounts = jobsData.counts ?? null;
        initialFacets = jobsData.facets ?? null;
      }
      if (agenciesData && Array.isArray(agenciesData.results)) {
        initialAgencies = agenciesData.results as ApiAgency[];
      }
      if (blogData && Array.isArray(blogData.results) && blogData.results.length > 0) {
        initialGuides = mapSearchGuides(blogData.results);
      }
    } catch {
      // Client fetch fallback
    }
    return {
      initialJobs,
      initialCount,
      initialCounts,
      initialFacets,
      initialAgencies,
      initialGuides,
      initialDeps: deps,
    };
  },
  component: SearchPage,
});

function SearchPage() {
  const { initialJobs, initialCount, initialCounts, initialFacets, initialAgencies, initialGuides, initialDeps } =
    Route.useLoaderData();
  const rawSearch = Route.useSearch();
  const searchParams = useMemo(
    () => ({
      q: rawSearch.q ?? "",
      agency: rawSearch.agency ?? "",
      category: rawSearch.category ?? "",
      location: rawSearch.location ?? "",
      status: rawSearch.status ?? "",
      sort: (rawSearch.sort ?? "deadline") as SortKey,
      page: rawSearch.page ?? 1,
    }),
    [rawSearch.q, rawSearch.agency, rawSearch.category, rawSearch.location, rawSearch.status, rawSearch.sort, rawSearch.page],
  );
  const navigate = useNavigate({ from: "/search" });

  const [keyword, setKeyword] = useState(searchParams.q);
  const [debouncedKeyword, setDebouncedKeyword] = useState(searchParams.q);
  const [category, setCategory] = useState(searchParams.category);
  const [location, setLocation] = useState(searchParams.location);
  const [status, setStatus] = useState(searchParams.status);
  const [agency, setAgency] = useState(searchParams.agency);
  const [sortBy, setSortBy] = useState<SortKey>(searchParams.sort);
  const [agenciesList, setAgenciesList] = useState<ApiAgency[]>(initialAgencies);
  const [guidesList, setGuidesList] = useState<BlogPost[]>(initialGuides ?? []);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [results, setResults] = useState<Job[]>(initialJobs ?? []);
  const [totalCount, setTotalCount] = useState(initialCount ?? 0);
  const [counts, setCounts] = useState<JobListCounts | null>(initialCounts);
  const [facets, setFacets] = useState<JobListFacets | null>(initialFacets);
  const [loading, setLoading] = useState(initialJobs === null);

  const PAGE_SIZE = 20;
  const [page, setPage] = useState(searchParams.page);
  const prevFiltersRef = useRef<string | null>(null);
  const fetchSeq = useRef(0);
  const hasInteractedRef = useRef(false);

  const categories = useMemo(() => (facets ? Object.keys(facets.categories).sort() : []), [facets]);
  const locations = useMemo(() => (facets ? Object.keys(facets.locations).sort() : []), [facets]);
  const acronyms = useMemo(
    () =>
      facets && Object.keys(facets.agencies).length > 0
        ? Object.keys(facets.agencies).sort()
        : Array.from(new Set(agenciesList.map((a) => a.acronym))).sort(),
    [facets, agenciesList],
  );

  // Sync external URL query changes (e.g. from SearchAction or Back/Forward)
  useEffect(() => {
    setKeyword(searchParams.q);
    setDebouncedKeyword(searchParams.q);
    setAgency(searchParams.agency);
    setCategory(searchParams.category);
    setLocation(searchParams.location);
    setStatus(searchParams.status);
    setSortBy(searchParams.sort);
  }, [
    searchParams.q,
    searchParams.agency,
    searchParams.category,
    searchParams.location,
    searchParams.status,
    searchParams.sort,
  ]);

  // Debounce keyword input & track sanitized first-party search terms
  useEffect(() => {
    const id = setTimeout(() => {
      const next = keyword.trim();
      setDebouncedKeyword(next);
      if (next.length >= 2) {
        trackSearchTerm(next, "job_search", category || undefined);
      }
    }, 300);
    return () => clearTimeout(id);
  }, [keyword, category]);

  useEffect(() => {
    if (initialAgencies.length === 0) {
      api
        .getAgencies()
        .then((res) => {
          if (res && res.results) setAgenciesList(res.results);
        })
        .catch(() => {});
    }
    if (initialGuides === null) {
      api
        .getBlogPosts()
        .then((res) => {
          if (res?.results && res.results.length > 0) {
            setGuidesList(mapSearchGuides(res.results));
          }
        })
        .catch(() => {});
    }
  }, [initialAgencies.length, initialGuides]);

  const fetchResults = useCallback(
    async (override?: {
      q: string;
      category: string;
      location: string;
      status: string;
      agency: string;
      sort: SortKey;
      page?: number;
    }) => {
      const params = override ?? {
        q: debouncedKeyword,
        category,
        location,
        status,
        agency,
        sort: sortBy,
      };
      const seq = ++fetchSeq.current;
      setLoading(true);
      try {
        const res = await api.getPublicJobs({
          search: params.q || undefined,
          category: params.category || undefined,
          state: params.location || undefined,
          status: params.status === "all" ? undefined : params.status || "open",
          agency: params.agency || undefined,
          sortBy: params.sort,
          page: params.page ?? page,
          pageSize: PAGE_SIZE,
        });

        if (seq !== fetchSeq.current) return;
        if (res && res.results) {
          setResults(res.results.map(mapApiJobToJob));
          setTotalCount(res.count);
          if (res.counts) setCounts(res.counts);
          if (res.facets) setFacets(res.facets);
        } else {
          setResults([]);
          setTotalCount(0);
        }
      } catch {
        if (seq !== fetchSeq.current) return;
        setResults([]);
        setTotalCount(0);
      } finally {
        if (seq === fetchSeq.current) setLoading(false);
      }
    },
    [debouncedKeyword, category, location, status, agency, sortBy, page],
  );

  // Sync filters to URL and run search; always increment fetchSeq when restoring
  // initialJobs so an in-flight filtered request can NEVER overwrite a reset.
  useEffect(() => {
    const filterKey = [debouncedKeyword, category, location, status, agency, sortBy].join("|");
    if (prevFiltersRef.current !== null && prevFiltersRef.current !== filterKey && page !== 1) {
      prevFiltersRef.current = filterKey;
      setPage(1);
      return;
    }
    prevFiltersRef.current = filterKey;
    const isInitialMatch =
      initialJobs !== null &&
      debouncedKeyword === initialDeps.q &&
      category === initialDeps.category &&
      location === initialDeps.location &&
      status === initialDeps.status &&
      agency === initialDeps.agency &&
      sortBy === initialDeps.sort &&
      page === initialDeps.page;

    if (isInitialMatch && !hasInteractedRef.current) {
      setResults(initialJobs);
      setTotalCount(initialCount ?? initialJobs.length);
      if (initialCounts) setCounts(initialCounts);
      if (initialFacets) setFacets(initialFacets);
      setLoading(false);
      return;
    }

    hasInteractedRef.current = true;
    const clean: SearchQuery = {};
    if (debouncedKeyword) clean.q = debouncedKeyword;
    if (agency) clean.agency = agency;
    if (category) clean.category = category;
    if (location) clean.location = location;
    if (status) clean.status = status;
    if (sortBy !== "deadline") clean.sort = sortBy;
    if (page > 1) clean.page = page;
    navigate({
      search: clean,
      replace: true,
    });

    if (isInitialMatch && initialJobs !== null) {
      // Invalidate any in-flight search request before restoring SSR data!
      fetchSeq.current++;
      setResults(initialJobs);
      setTotalCount(initialCount ?? initialJobs.length);
      if (initialCounts) setCounts(initialCounts);
      if (initialFacets) setFacets(initialFacets);
      setLoading(false);
      return;
    }

    fetchResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedKeyword, category, location, status, agency, sortBy, page]);

  // Explicit reset: invalidates any in-flight request AND always restores or refetches
  // even when React inputs are already empty (eliminating the CRIT-03 stale-lock bug).
  const handleReset = () => {
    fetchSeq.current++;
    hasInteractedRef.current = true;
    setKeyword("");
    setDebouncedKeyword("");
    setCategory("");
    setLocation("");
    setStatus("");
    setAgency("");
    setSortBy("deadline");
    setPage(1);
    prevFiltersRef.current = null;

    navigate({
      search: {},
      replace: true,
    });

    const initialWasUnfiltered =
      initialJobs !== null &&
      !initialDeps.q &&
      !initialDeps.agency &&
      !initialDeps.category &&
      !initialDeps.location &&
      !initialDeps.status &&
      initialDeps.sort === "deadline";

    if (initialWasUnfiltered && initialJobs !== null) {
      setResults(initialJobs);
      setTotalCount(initialCount ?? initialJobs.length);
      if (initialCounts) setCounts(initialCounts);
      if (initialFacets) setFacets(initialFacets);
      setLoading(false);
    } else {
      fetchResults({ q: "", category: "", location: "", status: "", agency: "", sort: "deadline", page: 1 });
    }
  };

  const hasActiveFilters = Boolean(keyword || category || location || status || agency || sortBy !== "deadline");

  // Unified search (RA-002): the keyword also covers agency portal
  // hubs and guides, so "JAMB" surfaces /agencies/jamb and the JAMB
  // guides even when no job is open.
  const agencyResults = useMemo(
    () => searchAgencyHubs(debouncedKeyword, agenciesList),
    [debouncedKeyword, agenciesList],
  );
  const guideResults = useMemo(() => searchGuides(debouncedKeyword, guidesList), [debouncedKeyword, guidesList]);
  const hasOtherResults = agencyResults.length > 0 || guideResults.length > 0;

  const { openResults, closedResults } = useMemo(() => {
    const seen = new Set<string>();
    const unique = results.filter((j) => {
      if (seen.has(j.id)) return false;
      seen.add(j.id);
      return true;
    });
    return {
      openResults: unique.filter((j) => !isJobClosed(j.status, j.closingDate)),
      closedResults: unique.filter((j) => isJobClosed(j.status, j.closingDate)),
    };
  }, [results]);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Search Jobs", item: "https://www.recruitmentalert.com.ng/search" },
    ],
  };

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Current recruitment openings on RecruitmentAlert",
    numberOfItems: results.length,
    itemListElement: results.map((job, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: job.title,
      url: `https://www.recruitmentalert.com.ng/jobs/${jobSlug(job.title, job.id)}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <SeoHead
        title="Search Jobs | RecruitmentAlert"
        description={SITE_SELF_DESCRIPTION}
        canonicalUrl="/jobs"
        // /search duplicates /jobs: canonical there, never indexed itself,
        // but links still followed so job pages keep their internal links.
        noindexFollow
        jsonLd={[breadcrumbSchema, itemListSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1184px] w-full px-4 sm:px-6 py-8 sm:py-12 outline-none">
        <div className="mb-4">
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="mb-8">
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Search
          </h1>
          <p className="mt-2 text-sm text-muted-foreground max-w-2xl">
            Jobs, agency portals and guides in one search. {SITE_SELF_DESCRIPTION}
          </p>
        </div>

        {/* Search Panel Card */}
        <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-4 sm:p-6 mb-8">
          <div className="flex flex-col gap-4">
            {/* Primary Search Row */}
            <div className="flex gap-2.5">
              <div className="relative flex-1 min-w-0">
                <label htmlFor="search-keyword" className="sr-only">
                  Search recruitment openings by keyword
                </label>
                <svg
                  className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  fill="none"
                  viewBox="0 0 16 16"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5 L14 14" />
                </svg>
                <input
                  id="search-keyword"
                  name="q"
                  type="text"
                  placeholder="Search jobs, guides"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2 pl-10 pr-11 text-base sm:text-sm text-foreground transition-shadow placeholder:text-muted-foreground min-w-0 focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                />
                {keyword && (
                  <button
                    type="button"
                    aria-label="Clear search keyword"
                    onClick={() => {
                      setKeyword("");
                      setDebouncedKeyword("");
                    }}
                    className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex size-11 items-center justify-center rounded-[8px] text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <svg className="size-4" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                      <path d="M3 3l10 10M13 3L3 13" />
                    </svg>
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-expanded={showAdvanced}
                aria-controls="search-advanced-filters"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex sm:hidden shrink-0 items-center gap-2 min-h-[44px] px-4 text-xs font-semibold rounded-[10px] border border-border bg-background hover:bg-muted cursor-pointer"
              >
                <svg className="size-4" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M2 4h12M2 8h12M2 12h12" />
                  <circle cx="5" cy="4" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="11" cy="8" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="7" cy="12" r="1.5" fill="currentColor" stroke="none" />
                </svg>
                <span>Filters</span>
                {hasActiveFilters && <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />}
              </button>
            </div>

            {/* Advanced Filters Grid */}
            <div
              id="search-advanced-filters"
              className={`${showAdvanced ? "grid" : "hidden"} sm:grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-border pt-4 mt-1`}
            >
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="search-agency"
                  className="text-[11px] font-sans font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Agency
                </label>
                <select
                  id="search-agency"
                  name="agency"
                  value={agency}
                  onChange={(e) => setAgency(e.target.value)}
                  className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                >
                  <option value="" className="bg-card text-foreground">
                    {acronyms.length === 0 ? "Loading agencies…" : "All Agencies"}
                  </option>
                  {acronyms.map((a) => (
                    <option key={a} value={a} className="bg-card text-foreground">
                      {a}
                      {facets?.agencies[a] ? ` (${facets.agencies[a]})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="search-category"
                  className="text-[11px] font-sans font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Job Category
                </label>
                <select
                  id="search-category"
                  name="category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                >
                  <option value="" className="bg-card text-foreground">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat} className="bg-card text-foreground">
                      {cat}
                      {facets?.categories[cat] ? ` (${facets.categories[cat]})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="search-location"
                  className="text-[11px] font-sans font-bold uppercase tracking-wider text-muted-foreground"
                >
                  State / Territory
                </label>
                <select
                  id="search-location"
                  name="location"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                >
                  <option value="" className="bg-card text-foreground">All Locations</option>
                  {locations.map((st) => (
                    <option key={st} value={st} className="bg-card text-foreground">
                      {st}
                      {facets?.locations[st] ? ` (${facets.locations[st]})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="search-status"
                  className="text-[11px] font-sans font-bold uppercase tracking-wider text-muted-foreground"
                >
                  Status
                </label>
                <select
                  id="search-status"
                  name="status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                >
                  <option value="" className="bg-card text-foreground">
                    Open jobs only{counts ? ` (${counts.open})` : ""}
                  </option>
                  <option value="all" className="bg-card text-foreground">
                    All jobs, including closed{counts ? ` (${counts.total})` : ""}
                  </option>
                  <option value="closing_soon" className="bg-card text-foreground">
                    Closing Soon{counts ? ` (${counts.closing_soon})` : ""}
                  </option>
                  <option value="new_opening" className="bg-card text-foreground">
                    New Opening{counts ? ` (${counts.new_opening})` : ""}
                  </option>
                  <option value="verified" className="bg-card text-foreground">
                    Verified source{counts ? ` (${counts.verified})` : ""}
                  </option>
                  <option value="likely" className="bg-card text-foreground">
                    Source Unconfirmed{counts ? ` (${counts.likely})` : ""}
                  </option>
                  <option value="closed" className="bg-card text-foreground">
                    Closed{counts ? ` (${counts.closed})` : ""}
                  </option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] px-4 rounded-full border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-colors"
                >
                  Clear Filters
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Results Header (clean vertical stack on 320px) */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4 min-h-[28px]">
          {loading ? (
            <span role="status" aria-live="polite" className="flex items-center gap-2 text-xs text-muted-foreground">
              <svg className="size-3.5 animate-spin" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                <path d="M8 2a6 6 0 1 1-6 6" />
              </svg>
              Searching live database...
            </span>
          ) : (
            <p className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">{totalCount}</strong>{" "}
              {status === "all"
                ? totalCount === 1
                  ? "job found"
                  : "jobs found"
                : status === "closed"
                  ? totalCount === 1
                    ? "closed job found"
                    : "closed jobs found"
                  : totalCount === 1
                    ? "open job found"
                    : "open jobs found"}
              {status === "" && counts && counts.closed > 0 && (
                <>
                  {" · "}
                  <button
                    type="button"
                    onClick={() => setStatus("all")}
                    className="inline-flex min-h-[44px] items-center text-primary font-semibold hover:underline underline-offset-2 cursor-pointer"
                  >
                    Include closed jobs ({counts.closed})
                  </button>
                </>
              )}
              {agencyResults.length > 0 && (
                <>
                  {" · "}
                  <strong className="text-foreground">{agencyResults.length}</strong>{" "}
                  {agencyResults.length === 1 ? "agency portal" : "agency portals"}
                </>
              )}
              {guideResults.length > 0 && (
                <>
                  {" · "}
                  <strong className="text-foreground">{guideResults.length}</strong>{" "}
                  {guideResults.length === 1 ? "guide" : "guides"}
                </>
              )}
              {" · "}
              <Link to="/jobs" className="inline-flex min-h-[44px] items-center text-primary font-semibold hover:underline underline-offset-2">
                See all latest jobs
              </Link>
            </p>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="search-sort" className="text-xs text-muted-foreground">
              Sort:
            </label>
            <select
              id="search-sort"
              name="sort"
              aria-label="Sort search results"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="min-h-[44px] bg-card border border-border rounded-[8px] px-3 py-1.5 text-base sm:text-xs font-semibold text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
            >
              <option value="deadline">Closing Soonest</option>
              <option value="recent">Newest Added</option>
              <option value="oldest">Oldest Added</option>
              <option value="alpha">Alphabetical (A–Z)</option>
            </select>
          </div>
        </div>


        {/* Agency portal hubs and guides matching the keyword (RA-002).
            Shown even when zero jobs match, each row labelled by type. */}
        {debouncedKeyword && agencyResults.length > 0 && (
          <section aria-label="Agency portals" className="mb-10">
            <h2 className="text-lg font-bold tracking-tight text-foreground mb-3">
              Agency portals ({agencyResults.length})
            </h2>
            <div className="flex flex-col divide-y divide-border border-t border-b border-border">
              {agencyResults.map((agencyResult) => (
                <Link
                  key={agencyResult.slug}
                  to="/agencies/$agencyShort"
                  params={{ agencyShort: agencyResult.slug }}
                  className="group grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4"
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                      Agency portal{agencyResult.category ? ` · ${agencyResult.category}` : ""}
                    </span>
                    <span className="mt-1 block text-[17px] font-bold leading-snug text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                      {agencyResult.name} ({agencyResult.acronym})
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground line-clamp-2">
                      {agencyResult.description}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-primary text-lg font-semibold shrink-0">›</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {debouncedKeyword && guideResults.length > 0 && (
          <section aria-label="Guides" className="mb-10">
            <h2 className="text-lg font-bold tracking-tight text-foreground mb-3">
              Guides ({guideResults.length})
            </h2>
            <div className="flex flex-col divide-y divide-border border-t border-b border-border">
              {guideResults.map((guide) => (
                <Link
                  key={guide.slug}
                  to="/blog/$slug"
                  params={{ slug: guide.slug }}
                  className="group grid min-h-[44px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 py-4"
                >
                  <span className="min-w-0">
                    <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                      Guide · {guide.categoryDisplay}
                    </span>
                    <span className="mt-1 block text-[17px] font-bold leading-snug text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                      {guide.title}
                    </span>
                    <span className="mt-1 block text-sm text-muted-foreground line-clamp-2">{guide.excerpt}</span>
                  </span>
                  <span aria-hidden="true" className="text-primary text-lg font-semibold shrink-0">›</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {debouncedKeyword && !loading && (
          <h2 className="text-lg font-bold tracking-tight text-foreground mb-3">
            Jobs ({totalCount})
          </h2>
        )}

        {/* Results List — open matches first, closed matches separated cleanly */}
        {loading ? (
          <div className="border-t border-border">
            {Array.from({ length: 4 }).map((_, i) => (
              <JobCardSkeleton key={i} />
            ))}
          </div>
        ) : results.length > 0 ? (
          status === "closed" ? (
            <div className="space-y-10">
              <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                {results.map((job) => (
                  <JobListRow key={job.id} job={job} headingLevel="h2" showLocation />
                ))}
              </div>
              <Pagination label="Search results pagination" itemLabel="jobs" page={page} total={totalCount} pageSize={PAGE_SIZE} onPageChange={(next) => { setPage(next); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); }} disabled={loading} />
            </div>
          ) : (
            <div className="space-y-10">
              {openResults.length > 0 ? (
                <section aria-label="Open jobs">
                  <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                    {openResults.map((job) => (
                      <JobListRow key={job.id} job={job} headingLevel="h2" showLocation />
                    ))}
                  </div>
                </section>
              ) : (
                <JobsEmptyState
                  searchQuery={debouncedKeyword}
                  onClear={hasActiveFilters ? handleReset : undefined}
                  showResetButton={hasActiveFilters}
                  hasOtherResults={hasOtherResults}
                />
              )}

              <Pagination label="Search results pagination" itemLabel="jobs" page={page} total={totalCount} pageSize={PAGE_SIZE} onPageChange={(next) => { setPage(next); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); }} disabled={loading} />

              {closedResults.length > 0 && (
                <section aria-label="Closed jobs" className="pt-2">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-lg font-bold tracking-tight text-foreground">
                      Closed jobs ({closedResults.length})
                    </h2>
                    <span className="text-xs text-muted-foreground">
                      We leave these up so you can still see them. You cannot apply.
                    </span>
                  </div>
                  <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                    {closedResults.map((job) => (
                      <JobListRow key={job.id} job={job} headingLevel="h3" showLocation />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )
        ) : (
          <JobsEmptyState
            searchQuery={keyword}
            onClear={hasActiveFilters ? handleReset : undefined}
            showResetButton={hasActiveFilters}
            hasOtherResults={hasOtherResults}
            scope={debouncedKeyword ? "all" : "jobs"}
          />
        )}
      </main>
      <Footer />
    </div>
  );
}
