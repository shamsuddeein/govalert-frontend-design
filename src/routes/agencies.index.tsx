import { createFileRoute, Link } from '@tanstack/react-router';
import { useState, useMemo, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { AgencyLogo } from "../components/AgencyLogo";
import { api, ApiAgency, validateAndSanitizeAgency } from "../lib/api";
import { fetchAgenciesListForSsr } from "../lib/ssr-data";
import { JobsErrorState } from "./index";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/agencies/")({
  // Load the directory on the server so the first HTML already carries
  // every agency row and the real agency count — before this the page
  // shipped an empty shell that literally rendered "0 Federal
  // Agencies" until the client fetch landed. A loader miss returns
  // null and the page falls back to its existing client fetch.
  loader: async () => {
    let initialAgencies: ApiAgency[] | null = null;
    try {
      const data = await fetchAgenciesListForSsr();
      if (data && Array.isArray(data.results)) {
        initialAgencies = data.results
          .map((raw: any) => validateAndSanitizeAgency(raw))
          .filter((a: ApiAgency | null): a is ApiAgency => a !== null);
      }
    } catch {
      // The client fetch below is the fallback; never block the page.
    }
    return { initialAgencies };
  },
  component: AgenciesIndexPage,
});

function AgenciesIndexPage() {
  const { initialAgencies } = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");

  const [agencies, setAgencies] = useState<ApiAgency[]>(initialAgencies ?? []);
  const [loading, setLoading] = useState(initialAgencies === null);
  const [error, setError] = useState<string | null>(null);

  const fetchAgencies = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAgencies();
      if (res) {
        setAgencies(res.results);
      } else {
        setError("The agency directory is currently unavailable.");
      }
    } catch (err: any) {
      console.warn("Error fetching agencies:", err);
      setError("The agency directory is currently unavailable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // The loader already supplied the directory; the client fetch only
    // runs as a fallback (and for Retry after an error).
    if (initialAgencies !== null) return;
    fetchAgencies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => {
    return Array.from(new Set(agencies.map((a) => a.category))).sort();
  }, [agencies]);

  const filteredAgencies = useMemo(() => {
    let result = [...agencies];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (a) =>
          (a.name ? a.name.toLowerCase().includes(q) : false) ||
          (a.acronym ? a.acronym.toLowerCase().includes(q) : false) ||
          (a.description ? a.description.toLowerCase().includes(q) : false)
      );
    }

    if (category) {
      result = result.filter((a) => a.category === category);
    }

    return result;
  }, [search, category, agencies]);

  const handleClearFilters = () => {
    setSearch("");
    setCategory("");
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
        "name": "Agencies",
        "item": "https://www.recruitmentalert.com.ng/agencies"
      }
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Nigerian Government Agency Portal Directory — RecruitmentAlert"
        description="Official portal addresses for Nigerian federal and state agencies. Always apply on the agency's official site — government recruitment is free."
        canonicalUrl="/agencies"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1184px] px-4 sm:px-6 py-12 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>
        {/* Header */}
        <div className="mb-10 text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            <span className="relative flex h-2 w-2">
              <span className="pulsing-dot absolute inline-flex h-full w-full rounded-full bg-[#0a5c38] dark:bg-[#3fb68e] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#0a5c38] dark:bg-[#3fb68e]"></span>
            </span>
            <span>{loading ? "Government Agencies" : `${agencies.length} Agencies & Employers`}</span>
          </div>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Agencies, Employers & Portal Directories
          </h1>
          <p className="text-[15px] text-muted-foreground">
            Official recruitment portal addresses for Nigerian federal and state ministries, departments and agencies. Always apply on the official site — never through a link that asks for payment.
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mb-8 rounded-[18px] bg-muted/50 dark:bg-muted/20 p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Search input */}
            <div className="relative">
              <input
                type="text"
                aria-label="Search by agency name or acronym"
                placeholder="Search by agency name or acronym..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-[44px] w-full rounded-full border border-transparent bg-[#f5f5f7] dark:bg-white/[0.08] px-5 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-[#0a5c38] dark:focus:ring-[#3fb68e]"
              />
            </div>

            {/* Category Filter */}
            <div>
              <select
                aria-label="Filter agencies by category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-[44px] w-full rounded-full border border-border bg-white dark:bg-transparent px-5 text-[14px] text-foreground outline-none focus:ring-2 focus:ring-[#0a5c38] dark:focus:ring-[#3fb68e] cursor-pointer"
              >
                <option value="" className="bg-card text-foreground">All Categories ▾</option>
                {categories.map((c) => (
                  <option key={c} value={c} className="bg-card text-foreground">
                    {c}
                  </option>
                ))}
              </select>
            </div>

          </div>

          {/* Active Filters Clear Button */}
          {(search || category) && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <div className="flex flex-wrap gap-2">
                <span className="text-[10px] text-muted-foreground self-center uppercase font-bold font-sans">Active filters:</span>
                {search && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#0a5c38]/10 text-[#0a5c38] dark:bg-[#3fb68e]/10 dark:text-[#3fb68e] px-2 py-0.5 text-xs font-semibold">
                    Search: {search}
                  </span>
                )}
                {category && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#0a5c38]/10 text-[#0a5c38] dark:bg-[#3fb68e]/10 dark:text-[#3fb68e] px-2 py-0.5 text-xs font-semibold">
                    Category: {category}
                  </span>
                )}
              </div>
              <button
                onClick={handleClearFilters}
                className="text-xs font-semibold text-muted-foreground hover:text-primary cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>

        {/* Loading and Error States */}
        {loading && (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 lg:grid-cols-4 my-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-[8px] border border-border bg-card p-6 space-y-4 animate-pulse">
                <div className="flex justify-between items-center">
                  <div className="h-6 bg-muted rounded w-1/3" />
                  <div className="h-4 bg-muted rounded w-1/4" />
                </div>
                <div className="h-6 bg-muted rounded w-3/4" />
                <div className="h-4 bg-muted rounded w-full" />
                <div className="border-t border-border/40 pt-4 grid grid-cols-2 gap-4">
                  <div className="h-4 bg-muted rounded w-full" />
                  <div className="h-4 bg-muted rounded w-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {error && (
          <JobsErrorState message={error} onRetry={fetchAgencies} />
        )}

        {!loading && !error && (
          <>
            {/* Results count */}
            <div className="mb-6 border-b border-border/40 pb-3 font-sans">
              <p className="text-[13px] text-muted-foreground">
                <span className="font-semibold text-foreground font-sans">{filteredAgencies.length}</span> registered agencies and employers
              </p>
            </div>

            {/* Grid Layout of Agencies */}
            {filteredAgencies.length > 0 ? (
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAgencies.map((agency) => {
                  return (
                    <div
                      key={agency.id || agency.slug || agency.acronym}
                      className="group flex min-w-0 flex-col rounded-[18px] border border-border bg-card p-5"
                    >
                      <div className="space-y-3 sm:space-y-4">
                        {/* Top Row: Acronym */}
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <AgencyLogo short={agency.acronym} url={agency.logo_url} size={56} className="shrink-0" />
                            <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground truncate min-w-0">
                              {agency.acronym}
                            </span>
                          </div>
                        </div>

                        {/* Agency Info */}
                        <div>
                          <h3 className="text-lg sm:text-xl font-bold text-foreground font-sans leading-snug">
                            {agency.name}
                          </h3>
                          {agency.description && agency.description.trim().length > 0 && (
                            <p className="mt-1.5 text-[12px] text-muted-foreground line-clamp-2 leading-relaxed font-sans">
                              {agency.description}
                            </p>
                          )}
                        </div>

                        {/* Metrics details */}
                        <p className="text-[13px] text-muted-foreground font-sans">{agency.category} · {agency.jobs_available}{" "}{agency.jobs_available === 1 ? "active opening" : "active openings"}</p>
                      </div>

                      {/* Footer */}
                      <div className="mt-auto flex items-center justify-start pt-4 text-[13px] font-sans">
                        <Link
                          to="/agencies/$agencyShort"
                          params={{ agencyShort: (agency.slug || agency.acronym).toLowerCase() }}
                          className="font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4 font-sans shrink-0 flex items-center"
                        >
                          View profile{" "}<span aria-hidden="true">›</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-muted/50 dark:bg-muted/20 rounded-[18px] space-y-5 my-6 font-sans"><p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed max-w-md">{search || category ? "No agency matches your search. Try a different name, acronym or category." : "The directory is being prepared. Agency addresses will appear here soon."}</p></div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
