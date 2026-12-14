import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { Nav, Footer } from "../components/layout";
import { StatusBadge, JobsEmptyState } from "./index";
import { AgencyLogo } from "../components/AgencyLogo";
import { api, ApiJob, ApiAgency, JobListCounts, JobListFacets, validateAndSanitizeJob } from "../lib/api";
import { fetchJobsListForSsr, fetchAgenciesListForSsr } from "../lib/ssr-data";

import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { jobSlug } from "../lib/jobSlug";
import { safeFormatDate, closingLabel, isJobClosed } from "../lib/formatDate";

export const Route = createFileRoute("/search")({
  // Shared/bookmarked search links (?q=UNIZIK) must server-render the
  // filtered results, not the full list (bug hunt 2026-12-12).
  validateSearch: (search: Record<string, unknown>) => ({
    q: String(search.q ?? search.query ?? search.search ?? "").slice(0, 100),
  }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  // Server-render the current listings (and the agency filter) so the
  // first HTML is a useful, indexable results page — it used to ship
  // only "Searching live database..." to crawlers and no-JS readers.
  // A loader miss returns nulls and the page falls back to its client
  // fetch; keyword/filter/sort changes fetch exactly as before.
  loader: async ({ deps }) => {
    let initialJobs: DisplayJob[] | null = null;
    let initialCount: number | null = null;
    let initialCounts: JobListCounts | null = null;
    let initialFacets: JobListFacets | null = null;
    let initialAgencies: ApiAgency[] = [];
    try {
      const [jobsData, agenciesData] = await Promise.all([
        fetchJobsListForSsr({ data: { search: deps.q, pageSize: 50 } }),
        fetchAgenciesListForSsr(),
      ]);
      if (jobsData && Array.isArray(jobsData.results)) {
        initialJobs = jobsData.results
          .map((raw: any) => validateAndSanitizeJob(raw))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
          .map(mapSearchJob);
        initialCount = typeof jobsData.count === "number" ? jobsData.count : initialJobs.length;
        initialCounts = jobsData.counts ?? null;
        initialFacets = jobsData.facets ?? null;
      }
      if (agenciesData && Array.isArray(agenciesData.results)) {
        initialAgencies = agenciesData.results as ApiAgency[];
      }
    } catch {
      // Client fetch below is the fallback; never block the page.
    }
    return { initialJobs, initialCount, initialCounts, initialFacets, initialAgencies, initialQuery: deps.q };
  },
  component: SearchPage,
});

type DisplayJob = {
  id: string;
  agency: string;
  agencyShort: string;
  title: string;
  deadline: string;
  status: string;
  closingDate: string | null;
  detected: string;
  category: string;
  state: string;
  agencyLogoUrl: string;
};

// One mapping from an API job row to the result shape, shared by the
// server loader and the client fetch so both render identical rows.
function mapSearchJob(j: ApiJob): DisplayJob {
  return {
    id: j.ref,
    agency: j.agency_name,
    agencyShort: j.agency_acronym,
    title: j.title,
    deadline: j.deadline || "Pending",
    status: isJobClosed(j.status, j.closing_date) ? "closed" : j.status === "new_opening" ? "new" : j.status,
    closingDate: j.closing_date || null,
    detected: j.published_at ? safeFormatDate(j.published_at) : "Unknown",
    category: j.category,
    state: j.location_state,
    agencyLogoUrl: j.agency_logo_url || "",
  };
}


function SearchPage() {
  const { initialJobs, initialCount, initialCounts, initialFacets, initialAgencies, initialQuery } = Route.useLoaderData();
  const [keyword, setKeyword] = useState(initialQuery);
  const [debouncedKeyword, setDebouncedKeyword] = useState(initialQuery);
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState("");
  const [agency, setAgency] = useState("");
  const [sortBy, setSortBy] = useState("recent");
  const [agenciesList, setAgenciesList] = useState<ApiAgency[]>(initialAgencies);
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [results, setResults] = useState<DisplayJob[]>(initialJobs ?? []);
  const [totalCount, setTotalCount] = useState(initialCount ?? 0);
  const [counts, setCounts] = useState<JobListCounts | null>(initialCounts);
  const [facets, setFacets] = useState<JobListFacets | null>(initialFacets);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;
  const categories = useMemo(() => facets ? Object.keys(facets.categories).sort() : [], [facets]);
  const locations = useMemo(() => facets ? Object.keys(facets.locations).sort() : [], [facets]);
  // With loader data the SSR HTML already carries the results; only a
  // loader miss starts in the loading state (never a false "Found 0").
  const [loading, setLoading] = useState(initialJobs === null);

  const hasFilteredRef = useRef(false);

  // Sync state if ?q= changes via router navigation while mounted
  useEffect(() => {
    setKeyword(initialQuery);
    setDebouncedKeyword(initialQuery);
    if (initialJobs !== null) {
      setResults(initialJobs);
      setTotalCount(initialCount ?? initialJobs.length);
      if (initialCounts) setCounts(initialCounts);
      if (initialFacets) setFacets(initialFacets);
      setLoading(false);
    }
    hasFilteredRef.current = false;
  }, [initialQuery, initialJobs, initialCount, initialCounts, initialFacets]);

  // Debounce keyword input
  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedKeyword(keyword);
      setPage(1);
    }, 400);
    return () => clearTimeout(id);
  }, [keyword]);
  const acronyms = useMemo(() => facets && Object.keys(facets.agencies).length > 0 ? Object.keys(facets.agencies).sort() : Array.from(new Set(agenciesList.map((a) => a.acronym))).sort(), [facets, agenciesList]);
  useEffect(() => { if (initialAgencies.length > 0) return; const loadAgencies = async () => { try { const res = await api.getAgencies(); if (res && res.results) setAgenciesList(res.results); } catch (e) { console.warn("Failed to load agencies", e); } }; loadAgencies(); }, [initialAgencies.length]);

  const fetchSeq = useMemo(() => ({ current: 0 }), []);
  const fetchResults = useCallback(async () => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    try {
      const res = await api.getPublicJobs({
        search: debouncedKeyword || undefined,
        category: category || undefined,
        state: location || undefined,
        status: status || undefined,
        agency: agency || undefined,
        sortBy,
        page,
        pageSize: PAGE_SIZE,
      });

      if (seq !== fetchSeq.current) return;
      if (res && res.results) {
        const mapped: DisplayJob[] = res.results.map(mapSearchJob);
        setResults(mapped);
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
  }, [debouncedKeyword, category, location, status, agency, sortBy, page, fetchSeq]);

  useEffect(() => {
    // Loader data + untouched filters = the server's results are
    // already on screen. If the user filtered and then reset back to
    // the default view, restore initialJobs instead of staying stuck.
    const isDefaultView = debouncedKeyword === initialQuery && !category && !location && !status && !agency && sortBy === "recent" && page === 1;
    if (initialJobs !== null && isDefaultView) {
      if (hasFilteredRef.current) {
        setResults(initialJobs);
        setTotalCount(initialCount ?? initialJobs.length);
        if (initialCounts) setCounts(initialCounts);
        if (initialFacets) setFacets(initialFacets);
        setLoading(false);
      }
      return;
    }
    hasFilteredRef.current = true;
    fetchResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchResults]);

  const handleReset = () => {
    setKeyword("");
    setDebouncedKeyword("");
    setCategory("");
    setLocation("");
    setStatus("");
    setAgency("");
    setSortBy("recent");
    setPage(1);
  };

  const hasActiveFilters = keyword || category || location || status || agency || sortBy !== "recent";

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://www.recruitmentalert.com.ng"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Search Jobs",
        "item": "https://www.recruitmentalert.com.ng/search"
      }
    ]
  };

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "name": "Current recruitment openings on RecruitmentAlert",
    "numberOfItems": results.length,
    "itemListElement": results.map((job, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "name": job.title,
      "url": `https://www.recruitmentalert.com.ng/jobs/${jobSlug(job.title, job.id)}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <SeoHead
        title="Search Nigerian Job Listings — Government & Private Openings | RecruitmentAlert"
        description="Search current Nigerian recruitment openings by keyword, agency, category and state. Every listing shows its official application link and real closing date."
        canonicalUrl="/search"
        noindex={Boolean(debouncedKeyword)}
        jsonLd={[breadcrumbSchema, itemListSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-7xl w-full px-6 py-12 outline-none">
        <div className="mb-4">
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="mb-8">
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Advanced Search
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">
            Search current openings across ministries, agencies, commissions and private employers — every listing links to its official application page.
          </p>
        </div>

        {/* Search Panel Card */}
        <div className="rounded-[18px] bg-muted/50 dark:bg-muted/20 p-5 sm:p-6 mb-8">
          <div className="flex flex-col gap-4">
            {/* Primary Search Row */}
            <div className="flex gap-3">
              <div className="relative flex-1 min-w-0">
                {/* Magnifying glass */}
                <svg className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="7" cy="7" r="4.5" />
                  <path d="M10.5 10.5 L14 14" />
                </svg>
                <input
                  id="search-keyword"
                  type="text"
                  aria-label="Search recruitment openings by keyword"
                  placeholder="Search by keywords (e.g., Engineer, Trainee, Customs)..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  className="w-full h-[44px] rounded-[10px] border border-border bg-background py-2 pl-10 pr-4 text-xs text-foreground outline-none transition-all placeholder:text-muted-foreground min-w-0 focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                />
                {keyword && (
                  <button
                    type="button"
                    aria-label="Clear search keyword"
                    onClick={() => setKeyword("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-1 hover:bg-muted cursor-pointer"
                  >
                    {/* X / dismiss */}
                    <svg className="size-3.5 text-muted-foreground" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                      <path d="M3 3l10 10M13 3L3 13" />
                    </svg>
                  </button>
                )}
              </div>

              <button
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="flex sm:hidden shrink-0 items-center gap-2 h-[44px] px-4 text-xs font-semibold rounded-[6px] border border-border hover:bg-muted/50 cursor-pointer"
              >
                {/* Sliders horizontal */}
                <svg className="size-4" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M2 4h12M2 8h12M2 12h12" />
                  <circle cx="5" cy="4" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="11" cy="8" r="1.5" fill="currentColor" stroke="none" />
                  <circle cx="7" cy="12" r="1.5" fill="currentColor" stroke="none" />
                </svg>
                Filters
                {hasActiveFilters && (
                  <span className="ml-1 h-2 w-2 rounded-full bg-[#0a5c38] dark:bg-[#3fb68e]" />
                )}
              </button>
            </div>

            {/* Advanced Filters Expandable Grid */}
            {(
              <div className={`${showAdvanced ? "grid" : "hidden"} sm:grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 md:grid-cols-4 border-t border-border pt-4 mt-1`}>
                <div className="flex flex-col gap-1.5"><label className="text-[10px] font-sans font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">Agency</label><select id="search-agency" value={agency} onChange={(e) => setAgency(e.target.value)} className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-xs text-foreground"><option value="" className="bg-card text-foreground">{acronyms.length === 0 ? "Loading agencies…" : "All Agencies"}</option>{acronyms.map((a) => (<option key={a} value={a} className="bg-card text-foreground">{a}{facets?.agencies[a] ? ` (${facets.agencies[a]})` : ""}</option>))}</select></div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-sans font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    {/* Briefcase */}
                    <svg className="size-3" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <rect x="1.5" y="5.5" width="13" height="9" rx="1" />
                      <path d="M5.5 5.5V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5" />
                      <path d="M1.5 10h13" />
                    </svg>
                    Job Category
                  </label>
                  <select
                    id="search-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] cursor-pointer"
                  >
                    <option value="" className="bg-card text-foreground">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat} className="bg-card text-foreground">
                        {cat}{facets?.categories[cat] ? ` (${facets.categories[cat]})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-sans font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    {/* MapPin */}
                    <svg className="size-3" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M8 1.5A4.5 4.5 0 0 1 12.5 6C12.5 9.5 8 14.5 8 14.5S3.5 9.5 3.5 6A4.5 4.5 0 0 1 8 1.5z" />
                      <circle cx="8" cy="6" r="1.5" />
                    </svg>
                    State / Territory
                  </label>
                  <select
                    id="search-location"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] cursor-pointer"
                  >
                    <option value="" className="bg-card text-foreground">All Locations</option>
                    {locations.map((st) => (
                      <option key={st} value={st} className="bg-card text-foreground">
                        {st}{facets?.locations[st] ? ` (${facets.locations[st]})` : ""}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="text-[10px] font-sans font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
                    {/* Sliders vertical */}
                    <svg className="size-3" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 2v12M8 2v12M12 2v12" />
                      <circle cx="4" cy="6" r="1.5" fill="currentColor" stroke="none" />
                      <circle cx="8" cy="10" r="1.5" fill="currentColor" stroke="none" />
                      <circle cx="12" cy="5" r="1.5" fill="currentColor" stroke="none" />
                    </svg>
                    Status
                  </label>
                  <select
                    id="search-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                    className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-xs text-foreground outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] cursor-pointer"
                  >
                    <option value="" className="bg-card text-foreground">All Statuses{counts ? ` (${counts.total})` : ""}</option>
                    <option value="open" className="bg-card text-foreground">Open{counts ? ` (${counts.open})` : ""}</option>
                    <option value="new_opening" className="bg-card text-foreground">New Opening{counts ? ` (${counts.new_opening})` : ""}</option>
                    <option value="verified" className="bg-card text-foreground">Verified Active{counts ? ` (${counts.verified})` : ""}</option>
                    <option value="likely" className="bg-card text-foreground">Likely Official{counts ? ` (${counts.likely})` : ""}</option>
                    <option value="closing_soon" className="bg-card text-foreground">Closing Soon{counts ? ` (${counts.closing_soon})` : ""}</option>
                    <option value="closed" className="bg-card text-foreground">Closed{counts ? ` (${counts.closed})` : ""}</option>
                  </select>
                </div>

                <div className="flex flex-col justify-end gap-1.5">
                  <button
                    onClick={handleReset}
                    className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    Clear Filters
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Results Header */}
        <div className="mb-6 flex justify-between items-center min-h-[24px]">
          {loading ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              {/* Loader arc */}
              <svg className="size-3.5 animate-spin" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                <path d="M8 2a6 6 0 1 1-6 6" />
              </svg>
              Searching live database...
            </span>
          ) : (
            <p className="text-xs text-muted-foreground">
              Found <span className="font-semibold text-foreground">{totalCount}</span>{" "}
              matching recruitment{totalCount !== 1 ? "s" : ""} in RecruitmentAlert database
            </p>
          )}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">Sort:<select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="border border-border rounded-md px-2 py-1 bg-background text-foreground text-sm"><option value="recent">Newest First ↓</option><option value="oldest">Oldest First</option><option value="alpha">Alphabetical (A-Z)</option><option value="deadline">Nearest Deadline</option></select></label>
        </div>

        {/* Results Grid */}
        {!loading && results.length > 0 ? (
          <div className="flex flex-col divide-y divide-border border-t border-b border-border">
            {results.map((job) => (
              <Link
                key={job.id}
                to="/jobs/$jobId"
                params={{ jobId: jobSlug(job.title, job.id) }}
                className="group py-6 cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-4">
                    <span className="flex items-center gap-2.5 min-w-0">
                      <AgencyLogo short={job.agencyShort} url={job.agencyLogoUrl} size={32} />
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">{job.agency}</span>
                    </span>
                    <StatusBadge status={job.status as any} />
                  </div>

                  <h3 className="mt-2 text-xl font-bold leading-snug text-foreground line-clamp-2">
                    {job.title}
                  </h3>

                  <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      {/* MapPin inline */}
                      <svg className="size-3.5" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M8 1.5A4.5 4.5 0 0 1 12.5 6C12.5 9.5 8 14.5 8 14.5S3.5 9.5 3.5 6A4.5 4.5 0 0 1 8 1.5z" />
                        <circle cx="8" cy="6" r="1.5" />
                      </svg>
                      {job.state}
                    </span>
                    <span className="flex items-center gap-1">
                      {/* Calendar */}
                      <svg className="size-3.5" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="1.5" y="2.5" width="13" height="12" rx="1" />
                        <path d="M1.5 6.5h13M5 1v3M11 1v3" />
                      </svg>
                      {job.closingDate ? "Closes " : ""}<span className="font-semibold text-foreground">{closingLabel(job.closingDate, job.deadline)}</span>
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-[13px] text-muted-foreground">
                  <span className="flex items-center gap-1">
                    {/* Clock */}
                    <svg className="size-3" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="8" cy="8" r="6" />
                      <path d="M8 5v3l2 2" />
                    </svg>
                    Posted {job.detected}
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#0a5c38] dark:text-[#3fb68e] group-hover:underline">
                    {job.status === "closed" ? "Applications closed" : "View & Apply"}{" "}<span aria-hidden="true">›</span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        ) : !loading ? (
          <JobsEmptyState searchQuery={debouncedKeyword} onClear={hasActiveFilters ? handleReset : undefined} />
        ) : null}
        {!loading && totalCount > PAGE_SIZE && (
          <div className="mt-8 flex items-center justify-between text-xs text-muted-foreground">
            <span>Showing {(page - 1) * PAGE_SIZE + 1}–{(page - 1) * PAGE_SIZE + results.length} of {totalCount}</span>
            <span className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-[44px] px-4 rounded-full border border-border disabled:opacity-40 cursor-pointer">← Previous</button>
              <button disabled={page * PAGE_SIZE >= totalCount} onClick={() => setPage(page + 1)} className="h-[44px] px-4 rounded-full border border-border disabled:opacity-40 cursor-pointer">Next ›</button>
            </span>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
