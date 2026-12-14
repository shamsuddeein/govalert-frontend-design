import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo, useEffect, useRef } from "react";
import { Nav, Footer } from "../components/layout";
import { AgencyLogo } from "../components/AgencyLogo";
import { StatusBadge, JobCardSkeleton, JobsEmptyState, JobsErrorState, type Job, type Status } from "./index";
import { api, ApiAgency, ApiJob, JobListCounts, JobListFacets, isAuthenticated, validateAndSanitizeJob } from "../lib/api";
import { fetchJobsListForSsr } from "../lib/ssr-data";
import { safeFormatDate, closingLabel, isJobClosed } from "../lib/formatDate";

import { toast } from "sonner";
import { OfficialSourceLink } from "../components/OfficialSourceLink";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { jobSlug } from "../lib/jobSlug";

// One mapping from an API job row to the listing shape, shared by the
// server loader and the client fetch so both render identical rows.
function mapListJob(item: ApiJob): Job {
  return {
    id: item.ref,
    title: item.title,
    agency: item.agency_name,
    agencyShort: item.agency_acronym,
    agencyLogoUrl: item.agency_logo_url || "",
    category: item.category,
    detected: safeFormatDate(item.published_at),
    status: (item.status === "new_opening" ? "new" : item.status) as Status,
    deadline: item.deadline,
    positions: item.positions,
    state: item.location_state,
    locationState: item.location_state,
    createdAt: item.published_at || "",
    closingDate: item.closing_date || null,
    officialUrl: item.official_url,
  };
}

export const Route = createFileRoute("/jobs/")({
  // Load the full listings on the server (newest first, as the API
  // returns them) so the first HTML already carries every alert card
  // instead of skeletons. A loader miss returns nulls and the page
  // falls back to its existing client fetch; filters, search and sort
  // keep working on the client exactly as before.
  loader: async () => {
    let initialJobs: Job[] | null = null;
    let initialCount: number | null = null;
    let initialCounts: JobListCounts | null = null;
    let initialFacets: JobListFacets | null = null;
    try {
      const data = await fetchJobsListForSsr({ data: { pageSize: 12 } });
      if (data && Array.isArray(data.results)) {
        initialJobs = data.results
          .map((raw: any) => validateAndSanitizeJob(raw))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
          .map(mapListJob);
        initialCount = typeof data.count === "number" ? data.count : initialJobs.length;
        initialCounts = data.counts ?? null;
        initialFacets = data.facets ?? null;
      }
    } catch {
      // The client fetch below is the fallback; never block the page.
    }
    return { initialJobs, initialCount, initialCounts, initialFacets };
  },
  component: JobsPage,
});

function JobsPage() {
  const { initialJobs, initialCount, initialCounts, initialFacets } = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  useEffect(() => { const id = setTimeout(() => setDebouncedSearch(search.trim()), 300); return () => clearTimeout(id); }, [search]);
  const [agency, setAgency] = useState("");
  const [category, setCategory] = useState("");
  const [state, setState] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "oldest" | "alpha" | "deadline">("recent");
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // One page size everywhere: SSR, desktop and mobile must agree or
  // the count/pagination lie (9 listings showed a phantom page 2).
  const PAGE_SIZE = 12;

  const [jobs, setJobs] = useState<Job[]>(initialJobs ?? []);
  const [totalCount, setTotalCount] = useState(initialCount ?? 0);
  const [counts, setCounts] = useState<JobListCounts | null>(initialCounts);
  const [facets, setFacets] = useState<JobListFacets | null>(initialFacets);
  const [savedRefMap, setSavedRefMap] = useState<Record<string, boolean>>({});
  const [agenciesList, setAgenciesList] = useState<ApiAgency[]>([]);
  const [loading, setLoading] = useState(initialJobs === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadAgenciesAndSaved = async () => {
      try {
        if (!initialFacets || Object.keys(initialFacets.agencies).length === 0) {
          const res = await api.getAgencies();
          if (res && res.results) {
            setAgenciesList(res.results);
          }
        }
        if (isAuthenticated()) {
          const saved = await api.getSavedJobs();
          const map: Record<string, boolean> = {};
          saved.forEach((j) => {
            map[j.ref] = true;
          });
          setSavedRefMap(map);
        }
      } catch (e) {}
    };
    loadAgenciesAndSaved();
  }, [initialFacets]);

  const handleToggleBookmark = async (ref: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated()) {
      toast.error("Please sign in to save jobs!");
      return;
    }

    const isCurrentlySaved = !!savedRefMap[ref];
    // Optimistic update
    setSavedRefMap((prev) => ({ ...prev, [ref]: !isCurrentlySaved }));

    if (isCurrentlySaved) {
      const success = await api.removeSavedJob(ref);
      if (success) {
        toast.success("Job removed from saved listings.");
      } else {
        setSavedRefMap((prev) => ({ ...prev, [ref]: true }));
        toast.error("Failed to remove saved job.");
      }
    } else {
      const success = await api.saveJob(ref);
      if (success) {
        toast.success("Job saved to your dashboard!");
      } else {
        setSavedRefMap((prev) => ({ ...prev, [ref]: false }));
        toast.error("Failed to save job.");
      }
    }
  };

  const fetchSeq = useMemo(() => ({ current: 0 }), []);
  const fetchJobs = async () => {
    const seq = ++fetchSeq.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPublicJobs({
        search: debouncedSearch,
        agency,
        category,
        state,
        status,
        sortBy,
        page: currentPage,
        pageSize: PAGE_SIZE,
      });

      if (seq !== fetchSeq.current) return; // stale response
      if (res && res.results) {
        setJobs(res.results.map(mapListJob));
        setTotalCount(res.count);
        if (res.counts) setCounts(res.counts);
        if (res.facets) setFacets(res.facets);
      } else {
        setError("Failed to fetch recruitment listings.");
      }
    } catch (err: any) {
      if (seq !== fetchSeq.current) return;
      console.warn("Error loading jobs:", err);
      setError("Network connection issue while loading jobs.");
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  };

  const hasFilteredRef = useRef(false);

  useEffect(() => {
    // With loader data in hand and untouched filters on initial mount,
    // the listings on screen are already the server's. Once the user
    // has filtered and later resets back to the default view, restore
    // initialJobs immediately instead of leaving stale filtered rows.
    const isDefaultView =
      !debouncedSearch && !agency && !category && !state && !status && sortBy === "recent" && currentPage === 1;
    if (initialJobs !== null && isDefaultView) {
      if (hasFilteredRef.current) {
        setJobs(initialJobs);
        setTotalCount(initialCount ?? initialJobs.length);
        if (initialCounts) setCounts(initialCounts);
        if (initialFacets) setFacets(initialFacets);
        setError(null);
        setLoading(false);
      }
      return;
    }
    hasFilteredRef.current = true;
    fetchJobs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch, agency, category, state, status, sortBy, currentPage]);

  const agencies = useMemo(() => {
    if (facets && Object.keys(facets.agencies).length > 0) return Object.keys(facets.agencies).sort();
    if (agenciesList.length > 0) return Array.from(new Set(agenciesList.map((a) => a.acronym))).sort();
    return Array.from(new Set(jobs.map((j) => j.agencyShort))).sort();
  }, [facets, agenciesList, jobs]);

  const states = useMemo(() => {
    if (facets && Object.keys(facets.locations).length > 0) return Object.keys(facets.locations).sort();
    return Array.from(new Set(jobs.map((j) => j.locationState))).filter((s): s is string => Boolean(s)).sort();
  }, [facets, jobs]);

  const categoriesList = useMemo(() => {
    if (facets && Object.keys(facets.categories).length > 0) return Object.keys(facets.categories).sort();
    return Array.from(new Set(jobs.map((j) => j.category))).filter((c): c is string => Boolean(c)).sort();
  }, [facets, jobs]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  useEffect(() => { if (currentPage > totalPages) setCurrentPage(totalPages); }, [currentPage, totalPages]);

  const handlePageChange = (newPage: number) => {
    setCurrentPage(newPage);
    if (typeof window !== "undefined") {
      const gridEl = document.getElementById("jobs-feed-grid");
      if (gridEl) {
        gridEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        window.scrollTo({ top: 250, behavior: "smooth" });
      }
    }
  };

  const handleClearFilters = () => {
    setSearch("");
    setAgency("");
    setCategory("");
    setState("");
    setStatus("");
    setSortBy("recent");
    setCurrentPage(1);
  };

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
        "name": "Verified Government Job Openings",
        "item": "https://www.recruitmentalert.com.ng/jobs"
      }
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Government Job Openings Nigeria 2026 — RecruitmentAlert"
        description="Browse Nigerian federal and state government recruitment openings. Every opening shows its official application link and its real closing date."
        canonicalUrl="/jobs"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1184px] px-4 sm:px-6 py-8 sm:py-12 outline-none">
        
        {/* Mobile Full Width & Desktop Back Link */}
        <div className="mb-4 w-full sm:w-auto flex justify-start">
          <BackButton to="/" label="Back to Home" />
        </div>

        {/* Header */}
        <div className="mb-8 text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground font-mono">
            <span className="relative flex h-2 w-2">
              <span className="pulsing-dot absolute inline-flex h-full w-full rounded-full bg-[#0a5c38] dark:bg-[#3fb68e] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0a5c38] dark:bg-[#3fb68e]"></span>
            </span>
            <span>Government Recruitments</span>
          </div>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] break-words">
            Government Recruitments Feed
          </h1>
          <p className="text-[15px] text-muted-foreground max-w-2xl font-sans leading-relaxed">
            Every opening shows its official application link and its real closing date. Filter by agency, sector category, or application status.
          </p>
        </div>

        {/* Search & Filter Controls Panel */}
        <div className="mb-8 rounded-[18px] bg-muted/50 dark:bg-muted/20 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 min-w-0">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <input
                type="text"
                aria-label="Search job title, keywords, or agency"
                placeholder="Search job title, keywords, or agency..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
                className="w-full h-[44px] rounded-full border border-transparent bg-[#f5f5f7] dark:bg-white/[0.08] pl-10 pr-4 text-sm text-foreground outline-none placeholder:text-muted-foreground min-w-0 focus:ring-2 focus:ring-[#0a5c38] dark:focus:ring-[#3fb68e] transition-shadow"
              />
            </div>
          </div>

          {/* Filter Dropdowns Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-sans text-xs">
            <select
              aria-label="Filter by agency"
              value={agency}
              onChange={(e) => { setAgency(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 rounded-[6px] border border-border bg-background p-2 text-foreground outline-none cursor-pointer focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
            >
              <option value="">All Agencies</option>
              {agencies.map((acronym) => (
                <option key={acronym} value={acronym}>{acronym}{facets?.agencies[acronym] ? ` (${facets.agencies[acronym]})` : ""}</option>
              ))}
            </select>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => { setCategory(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 rounded-[6px] border border-border bg-background p-2 text-foreground outline-none cursor-pointer focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
            >
              <option value="">All Categories</option>
              {categoriesList.map((cat) => (
                <option key={cat} value={cat}>{cat}{facets?.categories[cat] ? ` (${facets.categories[cat]})` : ""}</option>
              ))}
            </select>

            <select
              aria-label="Filter by location"
              value={state}
              onChange={(e) => { setState(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 rounded-[6px] border border-border bg-background p-2 text-foreground outline-none cursor-pointer focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
            >
              <option value="">All Locations</option>
              {states.map((st) => (
                <option key={st} value={st}>{st}{facets?.locations[st] ? ` (${facets.locations[st]})` : ""}</option>
              ))}
            </select>

            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => { setStatus(e.target.value); setCurrentPage(1); }}
              className="w-full min-w-0 rounded-[6px] border border-border bg-background p-2 text-foreground outline-none cursor-pointer focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
            >
              <option value="">All Statuses{counts ? ` (${counts.total})` : ""}</option>
              <option value="open">Open{counts ? ` (${counts.open})` : ""}</option>
              <option value="new_opening">New Opening{counts ? ` (${counts.new_opening})` : ""}</option>
              <option value="verified">Verified Active{counts ? ` (${counts.verified})` : ""}</option>
              <option value="likely">Likely Official{counts ? ` (${counts.likely})` : ""}</option>
              <option value="closing_soon">Closing Soon{counts ? ` (${counts.closing_soon})` : ""}</option>
              <option value="closed">Closed{counts ? ` (${counts.closed})` : ""}</option>
            </select>
          </div>
        </div>

        {/* Listings Section Anchor */}
        <div id="jobs-feed-grid">
          {loading ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <JobCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <JobsErrorState message={error} onRetry={fetchJobs} />
          ) : (
            <div className="space-y-6">
              {/* Header & Sort Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between border-b border-border pb-4 font-sans text-xs">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-muted-foreground">
                    Showing <strong className="text-foreground">{jobs.length ? `${(currentPage - 1) * PAGE_SIZE + 1}–${(currentPage - 1) * PAGE_SIZE + jobs.length}` : 0}</strong> of <strong className="text-foreground">{totalCount}</strong> listings
                  </span>
                  {(search || agency || category || state || status || sortBy !== "recent") && (
                    <button
                      onClick={handleClearFilters}
                      className="text-xs font-semibold text-destructive hover:underline cursor-pointer font-mono"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono text-xs">Sort:</span>
                  <select
                    aria-label="Sort job listings"
                    value={sortBy}
                    onChange={(e) => { setSortBy(e.target.value as any); setCurrentPage(1); }}
                    className="bg-card border border-border rounded-[6px] px-2 py-1 text-xs font-semibold text-foreground outline-none cursor-pointer font-sans"
                  >
                    <option value="recent" className="bg-card text-foreground">Newest First &darr;</option>
                    <option value="oldest" className="bg-card text-foreground">Oldest First</option>
                    <option value="alpha" className="bg-card text-foreground">Alphabetical (A-Z)</option>
                    <option value="deadline" className="bg-card text-foreground">Nearest Deadline</option>
                  </select>
                </div>
              </div>

              {/* Job Listings Grid */}
              {jobs.length > 0 ? (
                <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                  {jobs.map((job) => {
                    const portalUrl = job.officialUrl || "";
                    const isClosed = isJobClosed(job.status, job.closingDate);

                    return (
                      <div
                        key={job.id}
                        className={`group py-6 ${isClosed ? "opacity-65" : ""}`}
                      >
                        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10">
                          <div className="min-w-0">
                            <div className="flex items-center gap-3 min-w-0">
                              <AgencyLogo short={job.agencyShort || job.agency} url={job.agencyLogoUrl} size={52} />
                              <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground truncate min-w-0">
                                {job.agency}
                              </span>
                              <StatusBadge status={isClosed ? "closed" : job.status} />
                            </div>

                            <h3 className="mt-3 text-xl sm:text-[22px] font-bold leading-snug text-foreground">
                              {job.title}
                            </h3>

                            <p className="mt-2 text-[13px] text-muted-foreground font-sans">
                              Published {job.detected}
                            </p>
                          </div>

                          <div className="shrink-0 sm:text-right">
                            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
                              {isClosed ? "Closed" : "Closing date"}
                            </p>
                            <p className="mt-1 text-[17px] font-bold tracking-tight text-foreground">
                              {closingLabel(job.closingDate, job.deadline)}
                            </p>
                            <p className="mt-1.5">
                              <OfficialSourceLink url={portalUrl} agencyShort={job.agencyShort || job.agency} label="Official source" />
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between gap-3">
                          <button
                            onClick={(e) => handleToggleBookmark(job.id, e)}
                            aria-label={`${savedRefMap[job.id] ? "Unsave" : "Save"} ${job.title}`}
                            className={`inline-flex items-center gap-1.5 h-[44px] px-3 rounded-full text-[13px] font-semibold transition-colors cursor-pointer font-sans shrink-0 ${
                              savedRefMap[job.id]
                                ? "bg-[#0a5c38]/10 text-[#0a5c38] dark:bg-[#3fb68e]/15 dark:text-[#3fb68e]"
                                : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                            }`}
                          >
                            {savedRefMap[job.id] ? (
                              <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                                <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                                <path d="M5.5 7.5l1.5 1.5 3-3" stroke="white" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                              </svg>
                            ) : (
                              <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                              </svg>
                            )}
                            <span>{savedRefMap[job.id] ? "Saved" : "Save"}</span>
                          </button>

                          <Link
                            to="/jobs/$jobId"
                            params={{ jobId: jobSlug(job.title, job.id) }}
                            aria-label={`View details for ${job.title} (${job.agencyShort})`}
                            className="inline-flex items-center justify-center h-[44px] px-4 rounded-full border border-[#0a5c38] text-[#0a5c38] dark:border-[#3fb68e] dark:text-[#3fb68e] hover:bg-[#0a5c38] hover:text-white dark:hover:bg-[#3fb68e] dark:hover:text-[#0c1015] text-[13px] font-semibold transition-colors font-sans"
                          >
                            View details{" "}<span aria-hidden="true">›</span>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <JobsEmptyState searchQuery={search} onClear={handleClearFilters} />
              )}

              {/* Task 4: Responsive Mobile & Desktop Pagination Controls */}
              {totalPages > 1 && (
                <div className="mt-12 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border pt-8 font-sans">
                  
                  {/* Previous Button */}
                  <button
                    disabled={currentPage === 1}
                    onClick={() => handlePageChange(Math.max(currentPage - 1, 1))}
                    className="inline-flex h-[42px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors shadow-2xs"
                  >
                    ← Previous
                  </button>

                  {/* Desktop Page Numbers Enumeration vs Mobile Simple Indicator */}
                  {isMobile ? (
                    <span className="text-xs text-muted-foreground font-mono font-semibold">
                      Page {currentPage} of {totalPages}
                    </span>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          onClick={() => handlePageChange(pageNum)}
                          className={`size-9 rounded-[6px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                            currentPage === pageNum
                              ? "bg-[#0a5c38] text-white dark:bg-[#3fb68e] dark:text-[#0c1015] shadow-xs"
                              : "bg-card border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Next Button */}
                  <button
                    disabled={currentPage === totalPages}
                    onClick={() => handlePageChange(Math.min(currentPage + 1, totalPages))}
                    className="inline-flex h-[42px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:pointer-events-none cursor-pointer transition-colors shadow-2xs"
                  >
                    Next{" "}<span aria-hidden="true">›</span>
                  </button>

                </div>
              )}
            </div>
          )}
        </div>

      </main>
      <Footer />
    </div>
  );
}
