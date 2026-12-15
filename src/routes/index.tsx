import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { api, ApiJob, JobListCounts, validateAndSanitizeJob } from "../lib/api";
import { searchMatches } from "../lib/jobFilters";
import { fetchJobsListForSsr, fetchAgenciesListForSsr } from "../lib/ssr-data";
import { closingLabel, isJobClosed, daysLeftLabel } from "../lib/formatDate";
import { safeScrollBehavior } from "../lib/motion";
import { AgencyLogo } from "../components/AgencyLogo";
import { BlogCover } from "../components/BlogCover";
import { SeoHead } from "../components/SeoHead";
import { jobSlug } from "../lib/jobSlug";
import { blogPosts } from "../lib/blogData";
import { blogCoverUrl } from "../lib/blogCovers";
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

export const Route = createFileRoute("/")({
  loader: async () => {
    let initialJobs: Job[] | null = null;
    let initialCounts: JobListCounts | null = null;
    let agencyCount: number | null = null;
    const [jobsRes, agenciesRes] = await Promise.allSettled([
      fetchJobsListForSsr({ data: { pageSize: 100 } }),
      fetchAgenciesListForSsr(),
    ]);
    if (jobsRes.status === "fulfilled" && jobsRes.value && Array.isArray(jobsRes.value.results)) {
      initialJobs = jobsRes.value.results
        .map((raw: any) => validateAndSanitizeJob(raw))
        .filter((j: ApiJob | null): j is ApiJob => j !== null)
        .map(mapApiJobToJob);
      initialCounts = jobsRes.value.counts ?? null;
    }
    if (agenciesRes.status === "fulfilled" && agenciesRes.value && Array.isArray(agenciesRes.value.results)) {
      agencyCount =
        typeof agenciesRes.value.count === "number"
          ? agenciesRes.value.count
          : agenciesRes.value.results.length;
    }
    return { initialJobs, initialCounts, agencyCount };
  },
  component: Index,
});

const POPULAR_AGENCY_PORTALS: Array<{ label: string; slug: string }> = [
  { label: "NNPC", slug: "nnpc" },
  { label: "Customs", slug: "ncs" },
  { label: "EFCC", slug: "efcc" },
  { label: "Police", slug: "npf" },
  { label: "CBN", slug: "cbn" },
  { label: "NRS", slug: "nrs" },
  { label: "Immigration", slug: "nis" },
];

const FEATURED_GUIDE_SLUGS = [
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
  "how-to-spot-a-fake-nnpc-recruitment",
];

function Hero({
  searchQuery,
  setSearchQuery,
}: {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}) {
  const [inputValue, setInputValue] = useState(searchQuery);

  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(inputValue);
    document.getElementById("recruitments")?.scrollIntoView({ behavior: safeScrollBehavior() });
  };

  const handleBrowseJobs = () => {
    document.getElementById("recruitments")?.scrollIntoView({ behavior: safeScrollBehavior() });
  };

  return (
    <section className="py-12 sm:py-16 bg-background w-full max-w-full overflow-hidden">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 w-full min-w-0 grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
        <div className="min-w-0 w-full max-w-3xl space-y-5 text-left">
          <p className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-primary shrink-0" />
            <span>Independent recruitment alerts — not affiliated with any government agency</span>
          </p>

          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-foreground leading-[1.08] break-words">
            Nigerian government &amp; public-sector job openings
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-muted-foreground max-w-2xl font-sans">
            Verified federal, state, university, and selected employer recruitment openings — each with its official application link and real closing date.
          </p>

          <div className="flex flex-col items-start gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
            <button
              type="button"
              onClick={handleBrowseJobs}
              className="min-h-[46px] rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-7 text-[15px] font-semibold transition-colors cursor-pointer"
            >
              Browse Openings
            </button>
            <Link
              to="/telegram"
              className="inline-flex min-h-[44px] items-center gap-1 py-2 text-[15px] font-semibold text-primary hover:underline underline-offset-4 cursor-pointer"
            >
              Get Telegram alerts <span aria-hidden="true">›</span>
            </Link>
          </div>

          {/* Search bar */}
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
                  placeholder="Search University, Health, Teaching, State..."
                  className="w-full border-none bg-transparent py-2.5 pl-10 pr-3 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none font-sans min-w-0"
                />
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold cursor-pointer transition-colors shrink-0 flex items-center justify-center font-sans"
              >
                Search
              </button>
            </form>
          </div>

          {/* Quick links straight to official agency status & portal pages (zero dead ends) */}
          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              Check official agency portals
            </p>
            <div className="flex flex-row items-center gap-2 overflow-x-auto pb-1 w-full max-w-full min-w-0 no-scrollbar">
              {POPULAR_AGENCY_PORTALS.map((agency) => (
                <Link
                  key={agency.slug}
                  to="/agencies/$agencyShort"
                  params={{ agencyShort: agency.slug }}
                  className="shrink-0 min-h-[36px] bg-card text-foreground hover:bg-muted hover:text-primary text-[13px] font-medium rounded-full px-3.5 py-1.5 inline-flex items-center justify-center transition-colors border border-border font-sans"
                >
                  {agency.label}
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Real agency crests, self-hosted — the directory at a glance. */}
        <div className="rounded-[18px] bg-muted dark:bg-card border border-border/70 p-6">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Government agencies
          </h2>
          <div className="mt-5 grid grid-cols-4 gap-x-3 gap-y-4">
            {[
              ["NNPC", "NNPC", "nnpc"],
              ["NCS", "Customs", "ncs"],
              ["EFCC", "EFCC", "efcc"],
              ["NPF", "Police", "npf"],
              ["CBN", "CBN", "cbn"],
              ["NIS", "Immigration", "nis"],
              ["INEC", "INEC", "inec"],
              ["JAMB", "JAMB", "jamb"],
              ["FRSC", "FRSC", "frsc"],
              ["NSCDC", "NSCDC", "nscdc"],
              ["Army", "Army", "army"],
              ["Navy", "Navy", "navy"],
            ].map(([short, label, slug]) => (
              <Link
                key={short}
                to="/agencies/$agencyShort"
                params={{ agencyShort: slug }}
                className="flex flex-col items-center gap-1.5 text-center group"
                aria-label={`${label} agency status and official portal`}
              >
                <AgencyLogo short={short} name={label} size={52} uniform priority />
                <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">
                  {label}
                </span>
              </Link>
            ))}
          </div>
          <Link
            to="/agencies"
            className="mt-5 inline-flex min-h-[36px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4"
          >
            Browse the agency directory <span aria-hidden="true" className="ml-1">›</span>
          </Link>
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
}) {
  const hasFilters = searchQuery !== "" || selectedCategory !== null;

  const handleClearFilters = () => {
    setSearchQuery("");
    setSelectedCategory(null);
  };

  // Unfiltered homepage shows up to 6 active openings, avoiding direct
  // duplication of rows already highlighted right above in "Closing soon".
  const visibleJobs = hasFilters
    ? jobs
    : (() => {
        const openJobs = jobs.filter((j) => !isJobClosed(j.status, j.closingDate));
        const deduplicated = openJobs.filter((j) => !closingSoonIds.has(j.id));
        const pool = deduplicated.length >= 4 ? deduplicated : openJobs.length > 0 ? openJobs : jobs;
        return pool.slice(0, 6);
      })();

  return (
    <section id="recruitments" className="py-8 sm:py-12 bg-background font-sans scroll-mt-20 min-h-[320px]">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-3 md:flex-row md:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Latest</p>
            <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">Job Openings</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {hasFilters ? (
                <span>
                  Showing {jobs.length} {jobs.length === 1 ? "result" : "results"} for{" "}
                  {selectedCategory && <span className="font-semibold text-primary">{selectedCategory}</span>}
                  {selectedCategory && searchQuery && " and "}
                  {searchQuery && <span className="font-semibold text-primary">&ldquo;{searchQuery}&rdquo;</span>}
                </span>
              ) : (
                "Official application links and real closing dates across open listings."
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            {hasFilters && jobs.length > 0 && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[36px] items-center py-1 text-xs font-semibold text-muted-foreground underline decoration-1 underline-offset-4 hover:text-primary cursor-pointer font-sans"
              >
                Clear filters
              </button>
            )}

            <Link
              to="/jobs"
              className="inline-flex min-h-[36px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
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
              className={`shrink-0 min-h-[38px] rounded-full px-4 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer ${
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
                className={`shrink-0 min-h-[38px] rounded-full px-4 py-1.5 text-[13px] font-medium border transition-colors cursor-pointer ${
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

function LiveStats({
  jobs,
  counts,
  agencyCount,
  loading,
}: {
  jobs: Job[];
  counts: JobListCounts | null;
  agencyCount: number | null;
  loading: boolean;
}) {
  if (loading || jobs.length === 0) return null;
  const open = counts ? counts.open : jobs.filter((j) => !isJobClosed(j.status, j.closingDate)).length;
  const total = counts ? counts.total : jobs.length;
  const stats: Array<[string, string]> = [
    [String(open), open === 1 ? "Open listing" : "Open listings"],
    ...(agencyCount !== null ? [[String(agencyCount), "Agencies in directory"] as [string, string]] : []),
    [String(total), total === 1 ? "Alert published" : "Alerts published"],
  ];
  return (
    <section aria-label="RecruitmentAlert live counts" className="bg-background">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 pb-2">
        <dl className="grid grid-cols-1 xs:grid-cols-3 gap-5 border-t border-border pt-6">
          {stats.map(([value, label]) => (
            <div key={label} className="min-w-0 flex flex-col-reverse">
              <dt className="mt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground break-words">
                {label}
              </dt>
              <dd className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function ClosingSoon({ soon, loading }: { soon: Job[]; loading: boolean }) {
  if (loading || soon.length === 0) return null;
  return (
    <section className="py-8 sm:py-10 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Deadlines</p>
        <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">Closing soon</h2>
        <p className="mt-1 text-sm text-muted-foreground">Open listings ordered by confirmed closing date.</p>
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
                    <span className="ml-2 text-[13px] font-bold text-primary">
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

function GuidesSection() {
  const preferred = FEATURED_GUIDE_SLUGS.map((slug) => blogPosts.find((p) => p.slug === slug)).filter(
    (p): p is (typeof blogPosts)[number] => Boolean(p),
  );
  // Backfill from other static guides so the 3-column grid never shows an empty slot.
  const featured = [
    ...preferred,
    ...blogPosts.filter((p) => !preferred.includes(p) && p.category !== "tech"),
  ].slice(0, 3);
  if (featured.length === 0) return null;

  return (
    <section className="py-8 sm:py-12 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              Guides &amp; Safety
            </p>
            <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">
              Stay safe from recruitment scams
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Verified official portals, scam warning signs, and practical application guides.
            </p>
          </div>
          <Link
            to="/blog"
            className="inline-flex min-h-[36px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4 shrink-0"
          >
            Read all guides <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {featured.map((post) => (
            <Link
              key={post.slug}
              to="/blog/$slug"
              params={{ slug: post.slug }}
              className="group flex flex-col rounded-[16px] border border-border bg-card p-4 transition-colors hover:border-primary/40"
            >
              <BlogCover
                categoryDisplay={post.category_display || post.category || "Guide"}
                coverImage={blogCoverUrl(post.slug)}
                slug={post.slug}
                variant="index"
                title={post.title}
                decorative
              />
              <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
                {post.category_display || post.category || "Guide"}
              </p>
              <h3 className="mt-1.5 text-base font-bold leading-snug text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                {post.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground line-clamp-2 flex-1">
                {post.excerpt}
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-primary">
                Read guide <span aria-hidden="true" className="ml-1">›</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

function EmailCapture() {
  return (
    <section className="py-8 sm:py-12 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="rounded-[18px] bg-muted dark:bg-card border border-border/70 px-5 py-7 sm:px-8 sm:py-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Alerts</p>
              <h2 className="mt-1 text-[24px] sm:text-[28px] font-bold tracking-tight text-foreground">
                Never miss a closing date
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Get new verified recruitment openings by email or Telegram — always with the closing date and official source link. Free to join, unsubscribe anytime.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
              <KeywordSubscriptionForm
                queryText="all openings"
                headline="Get new openings emailed to you"
                description="One email per confirmed opening. One-click unsubscribe included."
              />
              <a
                href="https://t.me/RecruitmentAlertch"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-primary px-6 text-[14px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 whitespace-nowrap shrink-0"
              >
                Join Telegram channel <span aria-hidden="true" className="ml-1">›</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FreeNotice() {
  return (
    <section className="bg-background pb-8">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 px-5 py-5 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-sm sm:text-[15px] leading-relaxed text-foreground font-sans">
            <span className="font-bold">Official Nigerian government recruitment is 100% free.</span>{" "}
            <span className="text-muted-foreground">
              Never pay for an application form, shortlist slot, or medical screening.
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-4 shrink-0">
            <Link
              to="/blog/$slug"
              params={{
                slug: "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone",
              }}
              className="inline-flex min-h-[36px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Agencies not recruiting <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/contact"
              className="inline-flex min-h-[36px] items-center py-1 text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
            >
              Report a fake portal <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Index() {
  const { initialJobs, initialCounts, agencyCount } = Route.useLoaderData();
  const [counts, setCounts] = useState<JobListCounts | null>(initialCounts);
  const [jobs, setJobs] = useState<Job[]>(initialJobs ?? []);
  const [loading, setLoading] = useState(initialJobs === null);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const jobsRes = await api.getJobs({ page_size: 100 });
      if (jobsRes && jobsRes.results) {
        setJobs(jobsRes.results.map(mapApiJobToJob));
        if (jobsRes.counts) setCounts(jobsRes.counts);
      } else {
        setError("Failed to connect to RecruitmentAlert servers. Please check your connection.");
      }
    } catch {
      setError("Failed to connect to RecruitmentAlert servers. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialJobs !== null) return;
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closingSoonJobs = jobs
    .filter((j) => !isJobClosed(j.status, j.closingDate) && j.closingDate)
    .sort((a, b) => String(a.closingDate).localeCompare(String(b.closingDate)))
    .slice(0, 3);
  const closingSoonIds = new Set(closingSoonJobs.map((j) => j.id));

  const filteredJobs = jobs.filter((j) => {
    const matchesSearch = searchMatches(searchQuery, [j.title, j.agency, j.agencyShort, j.category, j.locationState]);
    const matchesCategory = !selectedCategory || j.category.toLowerCase() === selectedCategory.toLowerCase();
    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
      <SeoHead
        title="RecruitmentAlert — Verified Nigerian Government & Public-Sector Job Alerts"
        description="Independent Nigerian recruitment alerts traced to official portals, with real closing dates, agency directories, and scam-awareness guides."
        canonicalUrl="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: "RecruitmentAlert",
            url: "https://www.recruitmentalert.com.ng",
            logo: "https://www.recruitmentalert.com.ng/icon-512.png",
            description:
              "Independent Nigerian recruitment alerts — every opening links to its official source with its real closing date.",
            sameAs: ["https://t.me/RecruitmentAlertch"],
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "RecruitmentAlert",
            url: "https://www.recruitmentalert.com.ng",
            potentialAction: {
              "@type": "SearchAction",
              target: "https://www.recruitmentalert.com.ng/search?q={search_term_string}",
              "query-input": "required name=search_term_string",
            },
          },
        ]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <Hero searchQuery={searchQuery} setSearchQuery={setSearchQuery} />
        <LiveStats jobs={jobs} counts={counts} agencyCount={agencyCount} loading={loading} />
        {!searchQuery && !selectedCategory && <ClosingSoon soon={closingSoonJobs} loading={loading} />}
        <LatestJobs
          jobs={filteredJobs}
          closingSoonIds={closingSoonIds}
          allCategories={Array.from(new Set(jobs.map((j) => j.category).filter(Boolean))).sort()}
          loading={loading}
          error={error}
          onRetry={loadData}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
        />
        <GuidesSection />
        <EmailCapture />
        <FreeNotice />
      </main>
      <Footer />
    </div>
  );
}
