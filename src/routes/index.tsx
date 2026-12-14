import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { agenciesData } from "../lib/agenciesData";
import { api, ApiJob, JobListCounts, validateAndSanitizeJob } from "../lib/api";
import { searchMatches } from "../lib/jobFilters";
import { fetchJobsListForSsr, fetchAgenciesListForSsr } from "../lib/ssr-data";
import { safeFormatDate, closingLabel, isJobClosed, daysLeftLabel } from "../lib/formatDate";
import { AgencyLogo } from "../components/AgencyLogo";
import { OfficialSourceLink } from "../components/OfficialSourceLink";
import { SeoHead } from "../components/SeoHead";
import { toast } from "sonner";
import { jobSlug } from "../lib/jobSlug";

export const Route = createFileRoute("/")({
  // Load the listings on the server so the first HTML already carries
  // the two newest job cards (title, agency, real deadline wording,
  // published date, link) instead of skeleton placeholders. A loader
  // miss returns null and the page falls back to its client fetch.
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
      agencyCount = typeof agenciesRes.value.count === "number" ? agenciesRes.value.count : agenciesRes.value.results.length;
    }
    return { initialJobs, initialCounts, agencyCount };
  },
  component: Index,
});

// One mapping from an API job row to the card shape, shared by the
// server loader and the client fetch so both render identical cards.
export function mapApiJobToJob(j: ApiJob): Job {
  return {
    id: j.ref || (j as any).id,
    agency: j.agency_name,
    agencyShort: j.agency_acronym,
    agencyLogoUrl: j.agency_logo_url || "",
    title: j.title,
    deadline: j.deadline || "Not available",
    status: j.status as Status,
    detected: safeFormatDate(j.published_at),
    category: j.category || "General",
    state: "Active",
    createdAt: j.published_at || "",
    positions: "Multiple",
    closingDate: j.closing_date || null,
    officialUrl: j.official_url || j.source_url,
    locationState: j.location_state || "",
  };
}

export type Status = "verified" | "likely" | "urgent" | "new" | "closed" | "warning" | "unknown";

export interface Job {
  id: string;
  agency: string;
  agencyShort: string;
  agencyLogoUrl?: string;
  title: string;
  deadline: string;
  status: Status;
  detected: string;
  category: string;
  state: string;
  createdAt: string;
  positions?: string;
  closingDate?: string | null;
  officialUrl?: string;
  locationState?: string;
}

// ─── UI Helper Skeletons & Components ─────────────────────────────────────────

export function JobCardSkeleton() {
  return (
    <div className="flex flex-col justify-between rounded-[8px] border border-border bg-card p-6 animate-pulse space-y-4 font-sans">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="size-8 rounded-full bg-muted" />
          <div className="h-3 w-20 bg-muted rounded" />
        </div>
        <div className="h-5 w-16 bg-muted rounded-[6px]" />
      </div>
      <div className="space-y-2">
        <div className="h-5 w-3/4 bg-muted rounded" />
        <div className="h-4 w-1/3 bg-muted rounded" />
      </div>
      <div className="border-t border-border pt-4 grid grid-cols-2 gap-4">
        <div className="h-3 w-full bg-muted rounded" />
        <div className="h-3 w-full bg-muted rounded" />
      </div>
      <div className="h-9 w-full bg-muted rounded-[6px]" />
    </div>
  );
}

export function KeywordSubscriptionForm({ queryText }: { queryText: string }) {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedMessage, setConfirmedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim()) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      await api.subscribeKeyword(email.trim(), queryText.trim() || "all openings");
      setConfirmedMessage("You are subscribed. When a matching opening is published, we will email you the closing date and official source.");
      toast.success("Subscribed to email alerts.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create subscription. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedMessage) {
    return (
      <div className="w-full max-w-md p-4 bg-[#0a5c38]/10 border border-[#0a5c38]/30 dark:bg-[#3fb68e]/15 dark:border-[#3fb68e]/30 rounded-[8px] text-center space-y-1 font-sans">
        <div className="flex items-center justify-center gap-2 text-[#0a5c38] dark:text-[#3fb68e] font-bold text-xs sm:text-sm">
          <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z" />
          </svg>
          Email saved
        </div>
        <p className="text-xs text-foreground font-medium leading-relaxed">
          {confirmedMessage}
        </p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md space-y-2.5 font-sans text-left bg-muted/30 border border-border p-4 rounded-[8px]">
      <p className="text-xs font-semibold text-foreground text-center sm:text-left">
        Get an email when a matching opening is published.
      </p>
      <p className="text-xs text-muted-foreground text-center sm:text-left">One email per matching opening, with the real closing date. To stop, reply to any alert email or contact us.</p>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="enter.your.email@example.com"
          required
          className="flex-1 px-3.5 py-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] font-sans min-w-0"
        />
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] text-xs font-semibold rounded-[6px] transition-all cursor-pointer disabled:opacity-50 shrink-0 font-sans shadow-sm flex items-center justify-center gap-1.5"
        >
          {submitting ? (
            <span>Subscribing...</span>
          ) : (
            <>
              <span>Notify Me</span>
              <svg className="size-3.5 fill-none stroke-current shrink-0" strokeWidth="2.5" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 5.25l7.5 7.5-7.5 7.5M21 12H3" />
              </svg>
            </>
          )}
        </button>
      </form>

      {errorMsg && (
        <p className="text-[11px] font-semibold text-destructive font-sans text-center sm:text-left">
          ⚠️ {errorMsg}
        </p>
      )}
    </div>
  );
}

export function JobsEmptyState({
  searchQuery,
  onClear,
}: {
  searchQuery?: string;
  onClear?: () => void;
}) {
  const queryText = searchQuery && searchQuery.trim() ? searchQuery.trim() : "";

  return (
    <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-card border border-border rounded-[8px] space-y-5 my-6 font-sans">
      <div className="p-3.5 bg-[#0a5c38]/8 text-[#0a5c38] dark:bg-[#3fb68e]/10 dark:text-[#3fb68e] rounded-[8px]">
        <svg className="size-8 stroke-current fill-none" strokeWidth="1.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
        </svg>
      </div>

      <div className="max-w-md space-y-1.5">
        <h3 className="text-base sm:text-lg font-bold text-foreground font-sans leading-snug">
          {queryText ? `No matches for '${queryText}' right now.` : "No verified recruitment alerts found."}
        </h3>
        
        <p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed">No open recruitment is verified right now. When a real one is confirmed, it will appear here first.</p>
      </div>

      <KeywordSubscriptionForm queryText={queryText} />

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1 border-t border-border/50 w-full max-w-md">
        
        {onClear && (
          <button
            onClick={onClear}
            className="inline-flex items-center px-4 py-2 bg-card border border-border text-foreground hover:bg-muted text-xs font-semibold rounded-[6px] transition-colors cursor-pointer font-sans"
          >
            Reset Search & Filters
          </button>
        )}
      </div>
    </div>
  );
}

export function JobsErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center p-10 text-center bg-destructive/5 border border-destructive/20 rounded-[8px] space-y-4 my-6 font-sans">
      <div className="p-3 bg-destructive/8 rounded-[8px] text-destructive">
        <svg className="size-8 stroke-current fill-none" strokeWidth="1.5" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-base font-semibold text-foreground font-sans">Unable to Load Recruitment Data</h3>
        <p className="text-xs text-muted-foreground font-sans">{message}</p>
      </div>
      <button
        onClick={onRetry}
        className="mt-2 inline-flex items-center gap-2 px-4 py-2 bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] text-xs font-semibold rounded-[6px] hover:opacity-90 transition-opacity cursor-pointer font-sans shadow-sm"
      >
        <svg className="size-3.5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
        <span>Retry Connection</span>
      </button>
    </div>
  );
}

export function StatusBadge({ status, warningNote }: { status: Status; warningNote?: string }) {
  const map: Record<Status, { label: string; cls: string; icon: React.ReactNode }> = {
    verified: {
      label: "Open",
      cls: "text-[#137333] dark:text-[#3fb68e]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#137333] dark:bg-[#3fb68e] shrink-0" />
      ),
    },
    likely: {
      label: "Likely official",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#92400E] dark:bg-[#fcd34d] shrink-0" />
      ),
    },
    urgent: {
      label: "Closing Soon",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#92400E] dark:bg-[#fcd34d] shrink-0" />
      ),
    },
    new: {
      label: "New",
      cls: "text-[#1A73E8] dark:text-[#8ab4f8]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#1A73E8] shrink-0" />
      ),
    },
    warning: {
      label: "Notice",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#92400E] shrink-0" />
      ),
    },
    closed: {
      label: "Closed",
      cls: "text-muted-foreground",
      icon: (
        <span className="size-1.5 rounded-full bg-muted-foreground/60 shrink-0" />
      ),
    },
    unknown: {
      label: "Checking",
      cls: "text-[#137333] dark:text-[#3fb68e]",
      icon: (
        <span className="size-1.5 rounded-full bg-[#137333] dark:bg-[#3fb68e] shrink-0" />
      ),
    },
  };

  // Honest labels: "updating"/"no-change" means still being checked, never
  // silently upgraded to verified. Unknown statuses render as unknown.
  let effectiveStatus = (status as string) === "updating" || (status as string) === "no-change" ? "unknown" : status;
  if (effectiveStatus === "warning" && !warningNote) {
    effectiveStatus = "unknown";
  }
  const s = map[effectiveStatus] || map.unknown;

  return (
    <div className="inline-flex flex-col gap-1">
      <span
        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold font-sans uppercase tracking-[0.08em] shrink-0 ${s.cls}`}
        title={s.label}
      >
        <span className="shrink-0">{s.icon}</span>
        <span className="truncate">{s.label}</span>
      </span>
      {effectiveStatus === "warning" && warningNote && (
        <p className="text-[11px] text-amber-700 dark:text-amber-400 font-normal leading-tight">
          {warningNote}
        </p>
      )}
    </div>
  );
}

function Hero({
  searchQuery,
  setSearchQuery,
  onTagClick,
}: {
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onTagClick: (tag: string) => void;
}) {
  const [inputValue, setInputValue] = useState(searchQuery);

  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchQuery(inputValue);
    document.getElementById("recruitments")?.scrollIntoView({ behavior: "smooth" });
  };

  const handleBrowseJobs = () => {
    document.getElementById("recruitments")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="py-14 sm:py-20 bg-background w-full max-w-full overflow-hidden">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 w-full min-w-0 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center">
        <div className="min-w-0 w-full max-w-3xl space-y-5 sm:space-y-6 text-left">
                    
         <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight text-foreground leading-[1.08] break-words">
            Nigerian government job openings
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-muted-foreground max-w-2xl font-sans">
            Current recruitment from federal and state agencies, with the official application link and the real closing date for every opening.
          </p>         
          <div className="flex flex-col items-start gap-4 pt-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5">
            <button
              onClick={handleBrowseJobs}
              className="h-[46px] rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] px-7 text-[15px] font-medium transition-transform active:scale-[0.98] cursor-pointer"
            >
              Browse Openings
            </button>
            <a
              href="https://t.me/RecruitmentAlertch"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[15px] font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4 cursor-pointer"
            >
              Get Telegram alerts{" "}<span aria-hidden="true">›</span>
            </a>
          </div>

          {/* Search bar */}
          <div className="pt-2 w-full min-w-0 max-w-xl">
            <form
              className="flex items-center gap-2 rounded-full bg-[#f5f5f7] dark:bg-white/[0.08] p-1.5 focus-within:ring-2 focus-within:ring-[#0a5c38] dark:focus-within:ring-[#3fb68e] transition-shadow w-full min-w-0"
              onSubmit={handleSubmit}
            >
              <div className="relative flex-1 min-w-0">
                <svg
                  className="pointer-events-none absolute left-[12px] top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={1.5}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z" />
                </svg>
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Search NNPC, Customs, EFCC, Police, Immigration..."
                  className="w-full border-none bg-transparent py-3 pl-10 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none font-sans min-w-0"
                />
              </div>
              <button
                type="submit"
                className="h-[38px] px-5 rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] text-xs font-semibold cursor-pointer transition-colors shrink-0 flex items-center justify-center font-sans"
              >
                Search
              </button>
            </form>
          </div>

          <div className="flex flex-row items-center gap-[8px] overflow-x-auto pt-1 pb-1 w-full max-w-full min-w-0 no-scrollbar">
            
            {["NNPC", "Customs", "EFCC", "Police", "CBN", "NRS", "Immigration"].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onTagClick(tag)}
                className="shrink-0 bg-white dark:bg-transparent text-foreground hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08] text-[13px] rounded-full px-3.5 py-2 inline-flex items-center justify-center transition-colors cursor-pointer border border-border font-sans"
              >
                {tag}
              </button>
            ))}
          </div>

        </div>

        {/* Real agency crests, self-hosted — the directory at a glance.
            Quiet grey panel; every crest is the agency's own logo. */}
        <div className="rounded-[18px] bg-[#f5f5f7] dark:bg-white/[0.04] p-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Government agencies</p>
          <div className="mt-5 grid grid-cols-4 gap-x-3 gap-y-5">
            {[
              ["NNPC", "NNPC", "nnpc"], ["NCS", "Customs", "ncs"], ["EFCC", "EFCC", "efcc"], ["NPF", "Police", "npf"],
              ["CBN", "CBN", "cbn"], ["NIS", "Immigration", "nis"], ["INEC", "INEC", "inec"], ["JAMB", "JAMB", "jamb"],
              ["FRSC", "FRSC", "frsc"], ["NSCDC", "NSCDC", "nscdc"], ["Army", "Army", "army"], ["Navy", "Navy", "navy"],
            ].map(([short, label, slug]) => (
              <Link key={short} to="/agencies/$agencyShort" params={{ agencyShort: slug }} className="flex flex-col items-center gap-1.5 text-center group" aria-label={`${label} agency page`}>
                <AgencyLogo short={short} size={52} uniform />
                <span className="text-[11px] font-medium text-muted-foreground group-hover:text-foreground transition-colors">{label}</span>
              </Link>
            ))}
          </div>
          <Link to="/agencies" className="mt-6 inline-block text-sm font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4">
            Browse the agency directory{" "}<span aria-hidden="true">›</span>
          </Link>
        </div>
      </div>
    </section>
  );
}

function LatestJobs({
  jobs,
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

  // The unfiltered homepage shows only the two newest openings — the
  // full list lives on /jobs ("View all listings"). Search/filter
  // results keep showing every match.
  const visibleJobs = hasFilters ? jobs : jobs.slice(0, 2);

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
                  Showing {jobs.length} results for{" "}
                  {selectedCategory && (
                    <span className="font-semibold text-primary">{selectedCategory}</span>
                  )}
                  {selectedCategory && searchQuery && " and "}
                  {searchQuery && (
                    <span className="font-semibold text-primary">"{searchQuery}"</span>
                  )}
                </span>
              ) : (
                "Official application links and real closing dates."
              )}
            </p>
          </div>
          
          <div className="flex flex-wrap items-center gap-3">
            {hasFilters && jobs.length > 0 && (
              <button
                onClick={handleClearFilters}
                className="text-xs font-medium text-muted-foreground underline decoration-1 underline-offset-4 hover:text-primary cursor-pointer font-sans"
              >
                Clear filters
              </button>
            )}
            

            <Link
              to="/jobs"
              className="text-xs font-medium text-primary underline decoration-1 underline-offset-4 cursor-pointer font-sans"
            >
              View all listings{" "}<span aria-hidden="true">›</span>
            </Link>
          </div>
        </div>

        {(() => {
          // Chips come from the UNfiltered list: deriving them from the
          // filtered jobs left one category after a tap, and the row
          // hid itself (categories.length < 2), trapping the user.
          const categories = allCategories;
          if (categories.length < 2) return null;
          return (
            <div className="mb-6 flex flex-row items-center gap-[8px] overflow-x-auto pb-2 [mask-image:linear-gradient(to_right,black_92%,transparent)]" aria-label="Filter by category">
              <button type="button" aria-pressed={selectedCategory === null} onClick={() => setSelectedCategory(null)} className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] border transition-colors cursor-pointer ${selectedCategory === null ? "bg-[#0a5c38] text-white border-[#0a5c38] dark:bg-[#3fb68e] dark:text-[#0c1015]" : "bg-white dark:bg-transparent text-foreground border-border hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08]"}`}>All categories</button>
              {categories.map((category) => (
                <button key={category} type="button" aria-pressed={selectedCategory === category} onClick={() => setSelectedCategory(selectedCategory === category ? null : category)} className={`shrink-0 rounded-full px-3.5 py-2 text-[13px] border transition-colors cursor-pointer ${selectedCategory === category ? "bg-[#0a5c38] text-white border-[#0a5c38] dark:bg-[#3fb68e] dark:text-[#0c1015]" : "bg-white dark:bg-transparent text-foreground border-border hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08]"}`}>{category}</button>
              ))}
            </div>
          );
        })()}

        {loading ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2 lg:grid-cols-3 items-start">
            {Array.from({ length: hasFilters ? 6 : 2 }).map((_, i) => (
              <JobCardSkeleton key={i} />
            ))}
          </div>
        ) : error ? (
          <JobsErrorState message={error} onRetry={onRetry} />
        ) : visibleJobs.length > 0 ? (
            <div className="flex flex-col divide-y divide-border border-t border-b border-border">
              {visibleJobs.map((job) => {
                const agencyDataObj = agenciesData.find((a) => a.short === job.agencyShort || a.name === job.agency);
                const portalUrl = job.officialUrl || (agencyDataObj ? agencyDataObj.recruitmentPortal : undefined);
                const isClosed = isJobClosed(job.status, job.closingDate);

                return (
                  <div
                    key={job.id}
                    className={`group py-6 ${
                      isClosed ? "opacity-65" : ""
                    }`}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10">
                      <div className="min-w-0">
                        <div className="flex items-center gap-3 min-w-0">
                          <AgencyLogo short={job.agencyShort || job.agency} url={job.agencyLogoUrl} size={48} />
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
                          {!isClosed && daysLeftLabel(job.closingDate) ? <span className="ml-2 text-[13px] font-bold text-[#0a5c38] dark:text-[#3fb68e]">· {daysLeftLabel(job.closingDate)}</span> : null}
                        </p>
                        <p className="mt-1.5">
                          <OfficialSourceLink url={portalUrl} agencyShort={job.agencyShort || job.agency} label="Official source" />
                        </p>
                      </div>
                    </div>
                    <div className="mt-3">
                      <Link
                        to="/jobs/$jobId"
                        params={{ jobId: jobSlug(job.title, job.id) }}
                        className="text-sm font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4"
                      >
                        View details{" "}<span aria-hidden="true">›</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
        ) : (
          <JobsEmptyState searchQuery={searchQuery} onClear={hasFilters ? handleClearFilters : undefined} />
        )}
      </div>
    </section>
  );
}

// Live counts derived from the same records the page lists — never
// hardcoded. A stat that cannot be derived is omitted, not estimated.
function LiveStats({ jobs, counts, agencyCount, loading }: { jobs: Job[]; counts: JobListCounts | null; agencyCount: number | null; loading: boolean }) {
  if (loading || jobs.length === 0) return null;
  // API counts cover every approved listing; the page array is one
  // page, so deriving totals from it undercounts once listings grow.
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
        <dl className="grid grid-cols-3 gap-4 border-t border-border pt-6">
          {stats.map(([value, label]) => (
            <div key={label} className="min-w-0">
              <dd className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">{value}</dd>
              <dt className="mt-1 text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground break-words">{label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

// Open listings ordered by confirmed closing date. Listings without a
// confirmed closing date are not given fake urgency — they stay in
// Latest and on /jobs with their honest deadline wording.
function ClosingSoon({ jobs, loading }: { jobs: Job[]; loading: boolean }) {
  const soon = jobs
    .filter((j) => !isJobClosed(j.status, j.closingDate) && j.closingDate)
    .sort((a, b) => String(a.closingDate).localeCompare(String(b.closingDate)))
    .slice(0, 3);
  if (loading || soon.length === 0) return null;
  return (
    <section className="py-8 sm:py-12 bg-background font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Deadlines</p>
        <h2 className="mt-1 text-[28px] sm:text-[32px] font-bold tracking-tight text-foreground">Closing soon</h2>
        <p className="mt-1 text-sm text-muted-foreground">Open listings in order of confirmed closing date.</p>
        <div className="mt-6 flex flex-col divide-y divide-border border-t border-b border-border">
          {soon.map((job) => (
            <Link key={job.id} to="/jobs/$jobId" params={{ jobId: jobSlug(job.title, job.id) }} className="group grid grid-cols-[minmax(0,1fr)] gap-2 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10">
              <span className="min-w-0">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground truncate">{job.agency}</span>
                <span className="mt-1 block text-[17px] font-bold leading-snug text-foreground group-hover:underline underline-offset-4">{job.title}</span>
              </span>
              <span className="shrink-0 sm:text-right">
                <span className="block text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Closing date</span>
                <span className="mt-1 block text-[17px] font-bold tracking-tight text-foreground">{closingLabel(job.closingDate, job.deadline)}{daysLeftLabel(job.closingDate) ? <span className="ml-2 text-[13px] font-bold text-[#0a5c38] dark:text-[#3fb68e]">· {daysLeftLabel(job.closingDate)}</span> : null}</span>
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
        <div className="rounded-[18px] bg-[#f5f5f7] dark:bg-white/[0.04] px-5 py-6 sm:px-8 max-w-3xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Alerts</p>
          <h2 className="mt-1 text-[24px] sm:text-[28px] font-bold tracking-tight text-foreground">Never miss a closing date</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">Get every new opening by email and Telegram, with the real closing date and official source. No payment, ever.</p>
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-start">
            <KeywordSubscriptionForm queryText="all openings" />
            <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] items-center justify-center rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a]">Get Telegram alerts ›</a>
          </div>
        </div>
      </div>
    </section>
  );
}

function FreeNotice() {
  return (
    <section className="bg-background">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 pb-2">
        <div className="rounded-[18px] bg-muted/50 dark:bg-muted/20 px-5 py-5 sm:px-6">
          <p className="text-sm sm:text-[15px] leading-relaxed text-foreground font-sans">
            <span className="font-bold">Government recruitment is 100% free.</span>{" "}
            <span className="text-muted-foreground">Never pay for a job form, a shortlist, or an application.</span>
          </p>
          <Link to="/blog/$slug" params={{ slug: "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone" }} className="mt-2 inline-block text-sm font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4">
            Agencies that say they are not recruiting{" "}<span aria-hidden="true">›</span>
          </Link>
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
    }
      catch (err: any) {
      setError("Failed to connect to RecruitmentAlert servers. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // The loader already supplied the listings; the client fetch only
    // runs as a fallback (and for Retry after an error).
    if (initialJobs !== null) return;
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTagClick = (tag: string) => {
    setSearchQuery(tag);
    document.getElementById("recruitments")?.scrollIntoView({ behavior: "smooth" });
  };

  const filteredJobs = jobs.filter((j) => {
    const matchesSearch = searchMatches(searchQuery, [j.title, j.agency, j.agencyShort, j.category, j.locationState]);

    const matchesCategory = !selectedCategory || j.category.toLowerCase() === selectedCategory.toLowerCase();

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
      <SeoHead
        title="RecruitmentAlert — Verified Nigerian Government Recruitment Alerts"
        description="Verified Nigerian government recruitment alerts. Stop scams and find official job openings."
        canonicalUrl="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            "name": "RecruitmentAlert",
            "url": "https://www.recruitmentalert.com.ng",
            "logo": "https://www.recruitmentalert.com.ng/icon-512.png",
            "description": "Verified Nigerian government recruitment alerts — every listing traced to its official source, with its real closing date.",
            "sameAs": ["https://t.me/RecruitmentAlertch"],
          },
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            "name": "RecruitmentAlert",
            "url": "https://www.recruitmentalert.com.ng",
          },
        ]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 w-full outline-none">
        <Hero searchQuery={searchQuery} setSearchQuery={setSearchQuery} onTagClick={handleTagClick} />
        <LiveStats jobs={jobs} counts={counts} agencyCount={agencyCount} loading={loading} />
        <FreeNotice />
        {!searchQuery && !selectedCategory && <ClosingSoon jobs={jobs} loading={loading} />}
        <LatestJobs
          jobs={filteredJobs}
          loading={loading}
          error={error}
          onRetry={loadData}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          allCategories={Array.from(new Set(jobs.map((j) => j.category).filter(Boolean))).sort()}
        />
        <EmailCapture />
      </main>
      <Footer />
    </div>
  );
}
