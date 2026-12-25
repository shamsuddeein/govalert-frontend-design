import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useMemo, useEffect, useRef } from "react";
import { Nav, Footer } from "../components/layout";
import {
  JobCardSkeleton,
  JobListRow,
  JobsEmptyState,
  JobsErrorState,
  mapApiJobToJob,
  type Job,
} from "../components/jobs/JobShared";
import { api, ApiAgency, ApiJob, JobListCounts, JobListFacets, isAuthenticated, validateAndSanitizeJob } from "../lib/api";
import { isJobClosed } from "../lib/formatDate";
import { fetchJobsListForSsr, fetchSiteChromeForSsr } from "../lib/ssr-data";
import { jobsCanonicalPath, resolveJobsPerPage } from "../lib/pagination";
import { safeScrollBehavior } from "../lib/motion";
import { toast } from "sonner";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { jobSlug } from "../lib/jobSlug";
import { trackSearchTerm } from "../lib/analytics";

type SortKey = "deadline" | "recent" | "oldest" | "alpha";

const ALLOWED_SORTS = new Set<SortKey>(["deadline", "recent", "oldest", "alpha"]);

function sortToOrdering(sort: SortKey): string | undefined {
  if (sort === "recent") return "-published_at";
  if (sort === "oldest") return "published_at";
  if (sort === "alpha") return "title";
  return "deadline";
}

function getWindowedPages(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

interface JobsSearch {
  q?: string;
  agency?: string;
  category?: string;
  state?: string;
  status?: string;
  sort?: SortKey;
  page?: number;
}

export const Route = createFileRoute("/jobs/")({
  validateSearch: (search: Record<string, unknown>): JobsSearch => {
    const out: JobsSearch = {};
    const q = String(search.q ?? "").slice(0, 100);
    const agency = String(search.agency ?? "").slice(0, 80);
    const category = String(search.category ?? "").slice(0, 80);
    const state = String(search.state ?? search.location ?? "").slice(0, 80);
    const status = String(search.status ?? "").slice(0, 40);
    const sortRaw = String(search.sort ?? "deadline");
    const pageNum = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    if (q) out.q = q;
    if (agency) out.agency = agency;
    if (category) out.category = category;
    if (state) out.state = state;
    if (status) out.status = status;
    if (ALLOWED_SORTS.has(sortRaw as SortKey) && sortRaw !== "deadline") out.sort = sortRaw as SortKey;
    if (pageNum > 1) out.page = pageNum;
    return out;
  },
  loaderDeps: ({ search }) => ({
    q: search.q ?? "",
    agency: search.agency ?? "",
    category: search.category ?? "",
    state: search.state ?? "",
    status: search.status ?? "",
    sort: (search.sort ?? "deadline") as SortKey,
    page: search.page ?? 1,
  }),
  loader: async ({ deps }) => {
    let initialJobs: Job[] | null = null;
    let initialCount: number | null = null;
    let initialCounts: JobListCounts | null = null;
    let initialFacets: JobListFacets | null = null;
    let initialPageSize = 20;
    try {
      const siteConfig = await fetchSiteChromeForSsr().catch(() => null);
      initialPageSize = resolveJobsPerPage(
        (siteConfig as { settings?: Record<string, unknown> } | null)?.settings?.[
          "site.jobs_per_page"
        ],
      );
      const data = await fetchJobsListForSsr({
        data: {
          search: deps.q,
          agency: deps.agency,
          category: deps.category,
          location: deps.state,
          status: deps.status,
          ordering: sortToOrdering(deps.sort),
          page: deps.page,
          pageSize: initialPageSize,
        },
      });
      if (data && Array.isArray(data.results)) {
        initialJobs = data.results
          .map((raw: any) => validateAndSanitizeJob(raw))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
          .map(mapApiJobToJob);
        initialCount = typeof data.count === "number" ? data.count : initialJobs.length;
        initialCounts = data.counts ?? null;
        initialFacets = data.facets ?? null;
      }
    } catch {
      // Client fetch below is fallback.
    }
    return { initialJobs, initialCount, initialCounts, initialFacets, initialDeps: deps, initialPageSize };
  },
  component: JobsPage,
});

function JobsPage() {
  const { initialJobs, initialCount, initialCounts, initialFacets, initialDeps, initialPageSize } = Route.useLoaderData();
  const rawSearch = Route.useSearch();
  const searchParams = useMemo(
    () => ({
      q: rawSearch.q ?? "",
      agency: rawSearch.agency ?? "",
      category: rawSearch.category ?? "",
      state: rawSearch.state ?? "",
      status: rawSearch.status ?? "",
      sort: (rawSearch.sort ?? "deadline") as SortKey,
      page: rawSearch.page ?? 1,
    }),
    [rawSearch.q, rawSearch.agency, rawSearch.category, rawSearch.state, rawSearch.status, rawSearch.sort, rawSearch.page],
  );
  const navigate = useNavigate({ from: "/jobs/" });

  const [searchInput, setSearchInput] = useState(searchParams.q);
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.q);
  const [isMobile, setIsMobile] = useState(false);

  const PAGE_SIZE = resolveJobsPerPage(initialPageSize);

  const [jobs, setJobs] = useState<Job[]>(initialJobs ?? []);
  const [totalCount, setTotalCount] = useState(initialCount ?? 0);
  const [counts, setCounts] = useState<JobListCounts | null>(initialCounts);
  const [facets, setFacets] = useState<JobListFacets | null>(initialFacets);
  const [savedRefMap, setSavedRefMap] = useState<Record<string, boolean>>({});
  const [agenciesList, setAgenciesList] = useState<ApiAgency[]>([]);
  const [loading, setLoading] = useState(initialJobs === null);
  const [error, setError] = useState<string | null>(null);

  const fetchSeq = useRef(0);
  const hasInteractedRef = useRef(false);

  const updateUrlParams = (patch: Partial<typeof searchParams>) => {
    const next = { ...searchParams, ...patch };
    const clean: JobsSearch = {};
    if (next.q) clean.q = next.q;
    if (next.agency) clean.agency = next.agency;
    if (next.category) clean.category = next.category;
    if (next.state) clean.state = next.state;
    if (next.status) clean.status = next.status;
    if (next.sort && next.sort !== "deadline") clean.sort = next.sort;
    if (next.page && next.page > 1) clean.page = next.page;
    navigate({
      search: clean,
      replace: true,
    });
  };

  // Keep input synced if user hits Browser Back/Forward
  useEffect(() => {
    setSearchInput(searchParams.q);
    setDebouncedSearch(searchParams.q);
  }, [searchParams.q]);

  // Debounce keyword typing into URL search param
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchParams.q) return;
    const id = setTimeout(() => {
      setDebouncedSearch(trimmed);
      if (trimmed.length >= 2) {
        trackSearchTerm(trimmed, "job_search", searchParams.category || undefined);
      }
      // Update URL params so the searchParams effect triggers one canonical fetch.
      hasInteractedRef.current = true;
      updateUrlParams({ q: trimmed, page: 1 });
    }, 300);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 640);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const loadAgenciesAndSaved = async () => {
      try {
        if (!initialFacets || Object.keys(initialFacets.agencies).length === 0) {
          const res = await api.getAgencies();
          if (res && res.results) setAgenciesList(res.results);
        }
        if (isAuthenticated()) {
          const saved = await api.getSavedJobs();
          const map: Record<string, boolean> = {};
          saved.forEach((j) => {
            map[j.ref] = true;
          });
          setSavedRefMap(map);
        }
      } catch {
        // non-fatal
      }
    };
    loadAgenciesAndSaved();
  }, [initialFacets]);

  const handleToggleBookmark = async (ref: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isAuthenticated()) {
      const currentPath =
        typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/jobs";
      toast("Sign in to save jobs to your dashboard.", {
        action: {
          label: "Sign In",
          onClick: () => {
            navigate({ to: "/sign-in", search: { redirect: currentPath } as any });
          },
        },
      });
      return;
    }

    const isCurrentlySaved = !!savedRefMap[ref];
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
        toast.success("Job saved to your dashboard.");
      } else {
        setSavedRefMap((prev) => ({ ...prev, [ref]: false }));
        toast.error("Failed to save job.");
      }
    }
  };

  const fetchJobs = async (overrideParams?: typeof searchParams) => {
    const active = overrideParams ?? searchParams;
    const seq = ++fetchSeq.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPublicJobs({
        search: overrideParams ? active.q : active.q || debouncedSearch,
        agency: active.agency,
        category: active.category,
        state: active.state,
        status: active.status,
        sortBy: active.sort,
        page: active.page,
        pageSize: PAGE_SIZE,
      });

      if (seq !== fetchSeq.current) return;
      if (res && res.results) {
        setJobs(res.results.map(mapApiJobToJob));
        setTotalCount(res.count);
        if (res.counts) setCounts(res.counts);
        if (res.facets) setFacets(res.facets);
      } else {
        setError("Failed to fetch recruitment listings.");
      }
    } catch {
      if (seq !== fetchSeq.current) return;
      setError("Network connection issue while loading jobs.");
    } finally {
      if (seq === fetchSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const matchesInitial =
      initialJobs !== null &&
      searchParams.q === initialDeps.q &&
      searchParams.agency === initialDeps.agency &&
      searchParams.category === initialDeps.category &&
      searchParams.state === initialDeps.state &&
      searchParams.status === initialDeps.status &&
      searchParams.sort === initialDeps.sort &&
      searchParams.page === initialDeps.page;

    if (matchesInitial) {
      setJobs(initialJobs);
      setTotalCount(initialCount ?? initialJobs.length);
      if (initialCounts) setCounts(initialCounts);
      if (initialFacets) setFacets(initialFacets);
      setLoading(false);
      return;
    }

    hasInteractedRef.current = true;
    fetchJobs(searchParams);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    searchParams.q,
    searchParams.agency,
    searchParams.category,
    searchParams.state,
    searchParams.status,
    searchParams.sort,
    searchParams.page,
  ]);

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
  const currentPage = Math.min(searchParams.page, totalPages);

  const hasActiveFilters = Boolean(
    searchInput ||
      searchParams.q ||
      searchParams.agency ||
      searchParams.category ||
      searchParams.state ||
      searchParams.status ||
      searchParams.sort !== "deadline",
  );

  const { openJobs, unconfirmedJobs, closedJobs } = useMemo(() => {
    const seen = new Set<string>();
    const unique = jobs.filter((j) => {
      if (seen.has(j.id)) return false;
      seen.add(j.id);
      return true;
    });
    return {
      openJobs: unique.filter(
        (j) => (j.status === "verified" || j.status === "new") && !isJobClosed(j.status, j.closingDate),
      ),
      unconfirmedJobs: unique.filter(
        (j) => j.status !== "verified" && j.status !== "new" && !isJobClosed(j.status, j.closingDate),
      ),
      closedJobs: unique.filter((j) => isJobClosed(j.status, j.closingDate)),
    };
  }, [jobs]);

  const handlePageChange = (newPage: number) => {
    updateUrlParams({ page: newPage });
    if (typeof window !== "undefined") {
      const gridEl = document.getElementById("jobs-feed-grid");
      if (gridEl) {
        gridEl.scrollIntoView({ behavior: safeScrollBehavior(), block: "start" });
      } else {
        window.scrollTo({ top: 250, behavior: safeScrollBehavior() });
      }
    }
  };

  const jobsPageHref = (targetPage: number) => {
    const qs = new URLSearchParams();
    if (searchParams.q) qs.set("q", searchParams.q);
    if (searchParams.agency) qs.set("agency", searchParams.agency);
    if (searchParams.category) qs.set("category", searchParams.category);
    if (searchParams.state) qs.set("state", searchParams.state);
    if (searchParams.status) qs.set("status", searchParams.status);
    if (searchParams.sort !== "deadline") qs.set("sort", searchParams.sort);
    if (targetPage > 1) qs.set("page", String(targetPage));
    const query = qs.toString();
    return query ? `/jobs?${query}` : "/jobs";
  };

  const handleClearFilters = () => {
    fetchSeq.current++;
    hasInteractedRef.current = true;
    setSearchInput("");
    setDebouncedSearch("");
    const empty = { q: "", agency: "", category: "", state: "", status: "", sort: "deadline" as SortKey, page: 1 };
    updateUrlParams(empty);
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Job Openings", item: "https://www.recruitmentalert.com.ng/jobs" },
    ],
  };

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Open recruitment jobs on RecruitmentAlert",
    numberOfItems: openJobs.length,
    itemListElement: openJobs.map((job, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: job.title,
      url: `https://www.recruitmentalert.com.ng/jobs/${jobSlug(job.title, job.id)}`,
    })),
  };

  const jobsPageTitle =
    !hasActiveFilters && currentPage > 1
      ? `Latest Government Jobs in Nigeria 2026 (Page ${currentPage}) | RecruitmentAlert`
      : "Latest Government Jobs in Nigeria 2026 | RecruitmentAlert";

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title={jobsPageTitle}
        description="Open Nigerian government, university and healthcare vacancies with real closing dates, eligibility and verified official links. Updated daily."
        canonicalUrl={jobsCanonicalPath(searchParams)}
        noindexFollow={hasActiveFilters}
        prevUrl={!hasActiveFilters && currentPage > 1 ? jobsPageHref(currentPage - 1) : undefined}
        nextUrl={!hasActiveFilters && currentPage < totalPages ? jobsPageHref(currentPage + 1) : undefined}
        jsonLd={[breadcrumbSchema, itemListSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1184px] px-4 sm:px-6 py-8 sm:py-12 outline-none">
        <div className="mb-4 flex justify-start">
          <BackButton to="/" label="Back to Home" />
        </div>

        {/* Header */}
        <div className="mb-8 text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground font-mono">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="pulsing-dot absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            <span>Latest jobs</span>
          </div>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] break-words">
            Latest jobs
          </h1>
          <p className="text-[15px] text-muted-foreground max-w-2xl font-sans leading-relaxed">
            {SITE_SELF_DESCRIPTION}
          </p>
          <p className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-sm font-semibold">
            <Link to="/latest-recruitment-in-nigeria" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Latest recruitment in Nigeria <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/closing-soon" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Closing soon <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/jobs-by-state" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Jobs by state <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/university-jobs" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              University jobs <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/healthcare-jobs" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Healthcare jobs <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </p>
          <p className="text-xs text-muted-foreground pt-1">
            Government recruitment is free.{" "}
            <Link to="/verification" className="text-primary font-semibold hover:underline underline-offset-2">
              How to know a job here is real
            </Link>{" "}
            ·{" "}
            <Link to="/contact" className="text-primary font-semibold hover:underline underline-offset-2">
              Report a fake site
            </Link>
          </p>
        </div>

        {/* Search & Filter Controls Panel */}
        <div className="mb-8 rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1 min-w-0">
              <label htmlFor="jobs-search" className="mb-1.5 block whitespace-normal break-words text-[11px] font-sans font-bold uppercase leading-snug tracking-wider text-muted-foreground">
                Search job title, keywords, or agency
              </label>
              <svg
                className="pointer-events-none absolute left-3.5 bottom-[14px] size-4 text-muted-foreground"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
              </svg>
              <input
                id="jobs-search"
                name="q"
                type="search"
                placeholder="Search jobs or agency" aria-describedby="jobs-search-hint"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full min-h-[44px] rounded-full border border-border bg-background pl-10 pr-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground min-w-0 focus-visible:ring-2 focus-visible:ring-primary focus:border-primary transition-shadow"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => { setDebouncedSearch(searchInput.trim()); updateUrlParams({ q: searchInput.trim(), page: 1 }); }} className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer">Search</button>
            <p id="jobs-search-hint" className="text-xs text-muted-foreground">Results update as you type.</p>
          </div>
          {/* Filter Dropdowns Grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 font-sans">
            <div className="min-w-0">
              <label htmlFor="jobs-filter-agency" className="mb-1.5 block whitespace-normal break-words text-[11px] font-sans font-bold uppercase leading-snug tracking-wider text-muted-foreground">
                Filter by agency
              </label>
              <select
                id="jobs-filter-agency"
                name="agency"
                value={searchParams.agency}
                onChange={(e) => updateUrlParams({ agency: e.target.value, page: 1 })}
                className="w-full min-h-[44px] min-w-0 rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              >
                <option value="">All Agencies</option>
                {agencies.map((acronym) => (
                  <option key={acronym} value={acronym}>
                    {acronym}
                    {facets?.agencies[acronym] ? ` (${facets.agencies[acronym]})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="jobs-filter-category" className="mb-1.5 block whitespace-normal break-words text-[11px] font-sans font-bold uppercase leading-snug tracking-wider text-muted-foreground">
                Filter by category
              </label>
              <select
                id="jobs-filter-category"
                name="category"
                value={searchParams.category}
                onChange={(e) => updateUrlParams({ category: e.target.value, page: 1 })}
                className="w-full min-h-[44px] min-w-0 rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              >
                <option value="">All Categories</option>
                {categoriesList.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                    {facets?.categories[cat] ? ` (${facets.categories[cat]})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="jobs-filter-location" className="mb-1.5 block whitespace-normal break-words text-[11px] font-sans font-bold uppercase leading-snug tracking-wider text-muted-foreground">
                Filter by location
              </label>
              <select
                id="jobs-filter-location"
                name="state"
                value={searchParams.state}
                onChange={(e) => updateUrlParams({ state: e.target.value, page: 1 })}
                className="w-full min-h-[44px] min-w-0 rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              >
                <option value="">All Locations</option>
                {states.map((st) => (
                  <option key={st} value={st}>
                    {st}
                    {facets?.locations[st] ? ` (${facets.locations[st]})` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="jobs-filter-status" className="mb-1.5 block whitespace-normal break-words text-[11px] font-sans font-bold uppercase leading-snug tracking-wider text-muted-foreground">
                Filter by status
              </label>
              <select
                id="jobs-filter-status"
                name="status"
                value={searchParams.status}
                onChange={(e) => updateUrlParams({ status: e.target.value, page: 1 })}
                className="w-full min-h-[44px] min-w-0 rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-xs text-foreground cursor-pointer focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              >
                <option value="">All Statuses{counts ? ` (${counts.total})` : ""}</option>
                <option value="open">Open{counts ? ` (${counts.open})` : ""}</option>
                <option value="new_opening">Newly added{counts ? ` (${counts.new_opening})` : ""}</option>
                <option value="verified">Verified source{counts ? ` (${counts.verified})` : ""}</option>
                <option value="closing_soon">Closing Soon{counts ? ` (${counts.closing_soon})` : ""}</option>
                <option value="closed">Closed{counts ? ` (${counts.closed})` : ""}</option>
              </select>
            </div>
          </div>
        </div>

        {/* Listings Section Anchor */}
        <div id="jobs-feed-grid">
          {loading ? (
            <div className="border-t border-border">
              {Array.from({ length: 6 }).map((_, idx) => (
                <JobCardSkeleton key={idx} />
              ))}
            </div>
          ) : error ? (
            <JobsErrorState message={error} onRetry={() => fetchJobs()} />
          ) : (
            <div className="space-y-6">
              {/* Header & Sort Bar */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center justify-between border-b border-border pb-4 font-sans text-xs">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-muted-foreground">
                    {searchParams.status === "closed" ? (
                      <>
                        <strong className="text-foreground">{totalCount}</strong> closed{" "}
                        {totalCount === 1 ? "job" : "jobs"}
                      </>
                    ) : counts && !hasActiveFilters ? (
                      <>
                        <strong className="text-foreground">{counts.open}</strong> open{" "}
                        {counts.open === 1 ? "job" : "jobs"}
                        {counts.closed > 0 ? ` · ${counts.closed} closed below (${counts.total} total)` : ""}
                      </>
                    ) : (
                      <>
                        Showing{" "}
                        <strong className="text-foreground">
                          {jobs.length ? `${(currentPage - 1) * PAGE_SIZE + 1}–${(currentPage - 1) * PAGE_SIZE + jobs.length}` : 0}
                        </strong>{" "}
                        of <strong className="text-foreground">{jobs.length ? totalCount : 0}</strong>{" "}
                        {totalCount === 1 ? "job" : "jobs"}
                      </>
                    )}
                  </span>
                  {hasActiveFilters && jobs.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className="inline-flex min-h-[44px] items-center px-1 text-xs font-semibold text-destructive hover:underline cursor-pointer font-mono"
                    >
                      Reset Filters
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="jobs-sort" className="font-mono text-xs text-muted-foreground">
                    Sort:
                  </label>
                  <select
                    id="jobs-sort"
                    name="sort"
                    value={searchParams.sort}
                    onChange={(e) => updateUrlParams({ sort: e.target.value as SortKey, page: 1 })}
                    className="min-h-[44px] bg-card border border-border rounded-[8px] px-3 py-1.5 text-base sm:text-xs font-semibold text-foreground cursor-pointer font-sans focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                  >
                    <option value="deadline" className="bg-card text-foreground">Closing Soonest</option>
                    <option value="recent" className="bg-card text-foreground">Newest Added</option>
                    <option value="oldest" className="bg-card text-foreground">Oldest Added</option>
                    <option value="alpha" className="bg-card text-foreground">Alphabetical (A–Z)</option>
                  </select>
                </div>
              </div>

              {/* Job Listings List — open jobs first, closed clearly separated below */}
              {jobs.length > 0 ? (
                searchParams.status === "closed" ? (
                  <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                    {jobs.map((job) => (
                      <JobListRow
                        key={job.id}
                        job={job}
                        headingLevel="h2"
                        showSave
                        isSaved={Boolean(savedRefMap[job.id])}
                        onToggleSave={handleToggleBookmark}
                        showLocation
                      />
                    ))}
                  </div>
                ) : (
                  <div className="space-y-10">
                    {openJobs.length > 0 && (
                      <section aria-label="Open recruitments">
                        <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                          {openJobs.map((job) => (
                            <JobListRow
                              key={job.id}
                              job={job}
                              headingLevel="h2"
                              showSave
                              isSaved={Boolean(savedRefMap[job.id])}
                              onToggleSave={handleToggleBookmark}
                              showLocation
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {unconfirmedJobs.length > 0 && (
                      <section aria-label="Unconfirmed listings" className={openJobs.length > 0 ? "pt-2" : undefined}>
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                          <h2 className="text-lg font-bold tracking-tight text-foreground">
                            Source unconfirmed ({unconfirmedJobs.length})
                          </h2>
                          <span className="text-xs text-muted-foreground">
                            Reported openings awaiting direct official portal confirmation.
                          </span>
                        </div>
                        <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                          {unconfirmedJobs.map((job) => (
                            <JobListRow
                              key={job.id}
                              job={job}
                              headingLevel={openJobs.length > 0 ? "h3" : "h2"}
                              showSave
                              isSaved={Boolean(savedRefMap[job.id])}
                              onToggleSave={handleToggleBookmark}
                              showLocation
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {closedJobs.length > 0 && (
                      <section aria-label="Closed recruitments" className="pt-2">
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                          <h2 className="text-lg font-bold tracking-tight text-foreground">
                            Closed jobs ({closedJobs.length})
                          </h2>
                          <span className="text-xs text-muted-foreground">
                            We leave these up so you can still see them. You cannot apply.
                          </span>
                        </div>
                        <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                          {closedJobs.map((job) => (
                            <JobListRow
                              key={job.id}
                              job={job}
                              headingLevel="h3"
                              showSave
                              isSaved={Boolean(savedRefMap[job.id])}
                              onToggleSave={handleToggleBookmark}
                              showLocation
                            />
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )
              ) : (
                <JobsEmptyState searchQuery={searchInput || searchParams.q} onClear={handleClearFilters} showResetButton />
              )}

              {/* Crawlable pagination: real hrefs preserve filters for
                  crawlers/no-JS; click still SPA-navigates with scroll. */}
              {totalPages > 1 && (
                <nav aria-label="Pagination" className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border pt-8 font-sans">
                  {currentPage === 1 ? (
                    <span aria-disabled="true" className="inline-flex min-h-[44px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground opacity-40">
                      <span aria-hidden="true" className="mr-1">‹</span> Previous
                    </span>
                  ) : (
                    <a
                      href={jobsPageHref(currentPage - 1)}
                      rel="prev"
                      onClick={(e) => { e.preventDefault(); handlePageChange(currentPage - 1); }}
                      className="inline-flex min-h-[44px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-colors"
                    >
                      <span aria-hidden="true" className="mr-1">‹</span> Previous
                    </a>
                  )}

                  <div className="flex items-center gap-1.5">
                    {isMobile ? (
                      <span className="text-xs text-muted-foreground font-mono font-semibold">
                        Page {currentPage} of {totalPages}
                      </span>
                    ) : (
                      getWindowedPages(currentPage, totalPages).map((item, idx) =>
                        item === "ellipsis" ? (
                          <span key={`e-${idx}`} className="px-2 text-xs text-muted-foreground" aria-hidden="true">
                            …
                          </span>
                        ) : (
                          <a
                            key={item}
                            href={jobsPageHref(item)}
                            aria-current={currentPage === item ? "page" : undefined}
                            aria-label={`Page ${item}`}
                            onClick={(e) => { e.preventDefault(); handlePageChange(item); }}
                            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[8px] text-xs font-mono font-bold transition-colors cursor-pointer ${
                              currentPage === item
                                ? "bg-primary text-primary-foreground"
                                : "bg-card border border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                            }`}
                          >
                            {item}
                          </a>
                        ),
                      )
                    )}
                  </div>

                  {currentPage === totalPages ? (
                    <span aria-disabled="true" className="inline-flex min-h-[44px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground opacity-40">
                      Next <span aria-hidden="true" className="ml-1">›</span>
                    </span>
                  ) : (
                    <a
                      href={jobsPageHref(currentPage + 1)}
                      rel="next"
                      onClick={(e) => { e.preventDefault(); handlePageChange(currentPage + 1); }}
                      className="inline-flex min-h-[44px] w-full sm:w-auto px-5 items-center justify-center rounded-full border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted cursor-pointer transition-colors"
                    >
                      Next <span aria-hidden="true" className="ml-1">›</span>
                    </a>
                  )}
                </nav>
              )}
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
