import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { AgencyLogo } from "../components/AgencyLogo";
import { api, ApiAgency, validateAndSanitizeAgency } from "../lib/api";
import { agencyDescription } from "../lib/agencyDescription";
import { fetchAgenciesListForSsr } from "../lib/ssr-data";
import { JobsErrorState } from "../components/jobs/JobShared";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/agencies/")({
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
      // Client fetch fallback
    }
    return { initialAgencies };
  },
  component: AgenciesIndexPage,
});

function AgenciesIndexPage() {
  const { initialAgencies } = Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");
  const [hiringOnly, setHiringOnly] = useState(false);
  // Render every agency link server-side. The old 24-card cap hid the
  // rest behind a click, and Search Console showed agency pages stuck
  // in "Discovered - currently not indexed" (24 Dec 2026).
  const [visibleCount, setVisibleCount] = useState(1000);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 180);
    return () => clearTimeout(id);
  }, [search]);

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
    } catch {
      setError("The agency directory is currently unavailable.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialAgencies !== null) return;
    fetchAgencies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => {
    return Array.from(new Set(agencies.map((a) => a.category))).sort();
  }, [agencies]);

  const hiringNowCount = useMemo(
    () => agencies.filter((a) => (a.jobs_available || 0) > 0).length,
    [agencies],
  );

  const filteredAgencies = useMemo(() => {
    let result = [...agencies];
    if (hiringOnly) {
      result = result.filter((a) => (a.jobs_available || 0) > 0);
    }
    if (debouncedSearch.trim()) {
      const q = debouncedSearch.toLowerCase();
      result = result.filter((a) => {
        const desc = agencyDescription({
          slug: a.slug,
          acronym: a.acronym,
          name: a.name,
          category: a.category,
          description: a.description,
        });
        return (
          (a.name ? a.name.toLowerCase().includes(q) : false) ||
          (a.acronym ? a.acronym.toLowerCase().includes(q) : false) ||
          desc.toLowerCase().includes(q)
        );
      });
    }
    if (category) {
      result = result.filter((a) => a.category === category);
    }
    // Active / hiring-now agencies always rise to the top so open opportunities
    // are never buried among quiet reference pages.
    result.sort((a, b) => {
      const aOpen = a.jobs_available || 0;
      const bOpen = b.jobs_available || 0;
      if ((bOpen > 0 ? 1 : 0) !== (aOpen > 0 ? 1 : 0)) {
        return (bOpen > 0 ? 1 : 0) - (aOpen > 0 ? 1 : 0);
      }
      if (bOpen !== aOpen) return bOpen - aOpen;
      return (a.name || "").localeCompare(b.name || "");
    });
    return result;
  }, [debouncedSearch, category, hiringOnly, agencies]);

  const handleClearFilters = () => {
    setSearch("");
    setDebouncedSearch("");
    setCategory("");
    setHiringOnly(false);
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Agencies", item: "https://www.recruitmentalert.com.ng/agencies" },
    ],
  };

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Nigerian agencies and employers on RecruitmentAlert",
    numberOfItems: agencies.filter((a) => a.slug).length,
    itemListElement: agencies
      .filter((a) => a.slug && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug))
      .map((a, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: a.name,
        url: `https://www.recruitmentalert.com.ng/agencies/${a.slug}`,
      })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Nigerian Government Recruitment Portals | RecruitmentAlert"
        description="Official portal addresses for Nigerian agencies and employers. Always apply on the employer's official site and never pay anybody."
        canonicalUrl="/agencies"
        jsonLd={[breadcrumbSchema, itemListSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1184px] px-4 sm:px-6 py-8 sm:py-12 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div className="mb-8 text-left space-y-2">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="pulsing-dot absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
            </span>
            <span>{loading ? "Government Agencies" : agencies.length === 1 ? "1 Agency & Employer" : `${agencies.length} Agencies & Employers`}</span>
          </div>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Agencies and Official Portals
          </h1>
          <p className="text-[15px] text-muted-foreground max-w-3xl leading-relaxed">
            {loading
              ? "Ministries, agencies, universities and employers."
              : agencies.length === 1
                ? "1 ministry, agency, university or employer."
                : `${agencies.length} ministries, agencies, universities and employers.`}{" "}
            For each one we show any opening we have checked. Open a job page to see requirements and how to apply. Logos only help you recognise the organisation.
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mb-8 rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter agencies by recruitment activity">
            <button
              type="button"
              aria-pressed={!hiringOnly}
              onClick={() => setHiringOnly(false)}
              className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                !hiringOnly
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              All agencies{!loading ? ` (${agencies.length})` : ""}
            </button>
            <button
              type="button"
              aria-pressed={hiringOnly}
              onClick={() => setHiringOnly(true)}
              className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors cursor-pointer ${
                hiringOnly
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-background text-foreground hover:bg-muted"
              }`}
            >
              Hiring now{!loading ? ` (${hiringNowCount})` : ""}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="agencies-search" className="sr-only">
                Search by agency name or acronym
              </label>
              <input
                id="agencies-search"
                name="search"
                type="search"
                placeholder="Search by agency name or acronym..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-[44px] w-full rounded-full border border-border bg-background px-5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              />
            </div>

            <div>
              <label htmlFor="agencies-category" className="sr-only">
                Filter agencies by category
              </label>
              <select
                id="agencies-category"
                name="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[44px] w-full rounded-full border border-border bg-background px-5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary cursor-pointer"
              >
                <option value="" className="bg-card text-foreground">
                  All Categories
                </option>
                {categories.map((c) => (
                  <option key={c} value={c} className="bg-card text-foreground">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {(search || category || hiringOnly) && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-muted-foreground uppercase font-bold font-sans">Active filters:</span>
                {hiringOnly && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-primary/10 text-primary px-2.5 py-1 text-xs font-semibold">
                    Hiring now
                  </span>
                )}
                {search && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-primary/10 text-primary px-2.5 py-1 text-xs font-semibold">
                    Search: {search}
                  </span>
                )}
                {category && (
                  <span className="inline-flex items-center gap-1 rounded-[6px] bg-primary/10 text-primary px-2.5 py-1 text-xs font-semibold">
                    Category: {category}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleClearFilters}
                className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-muted-foreground hover:text-primary cursor-pointer"
              >
                Reset all filters
              </button>
            </div>
          )}
        </div>

        {/* Loading Skeleton matching 3-column loaded layout */}
        {loading && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 my-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-[16px] border border-border bg-card p-5 space-y-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="size-12 bg-muted rounded-[8px]" />
                  <div className="h-4 bg-muted rounded w-20" />
                </div>
                <div className="h-5 bg-muted rounded w-3/4" />
                <div className="h-4 bg-muted rounded w-full" />
                <div className="h-4 bg-muted rounded w-1/2" />
              </div>
            ))}
          </div>
        )}

        {error && <JobsErrorState message={error} onRetry={fetchAgencies} />}

        {!loading && !error && (
          <>
            <div className="mb-6 border-b border-border/60 pb-3 font-sans">
              <p className="text-[13px] text-muted-foreground">
                <span className="font-semibold text-foreground">{filteredAgencies.length}</span>{" "}
                {filteredAgencies.length === 1
                  ? "agency or employer in the directory"
                  : "agencies and employers in the directory"}
              </p>
            </div>

            {filteredAgencies.length > 0 ? (<>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAgencies.slice(0, visibleCount).map((agency) => {
                  const slug = (agency.slug || agency.acronym).toLowerCase();
                  const profileDesc = agencyDescription({
                    slug,
                    acronym: agency.acronym,
                    name: agency.name,
                    category: agency.category,
                    description: agency.description,
                  });
                  return (
                    <Link
                      key={agency.id || slug}
                      to="/agencies/$agencyShort"
                      params={{ agencyShort: slug }}
                      aria-label={`${agency.name}${agency.acronym && !agency.name.toUpperCase().includes(`(${agency.acronym.toUpperCase()})`) ? ` (${agency.acronym})` : ""}, view recruitment status and open jobs`}
                      className="group flex min-w-0 flex-col rounded-[16px] border border-border bg-card p-5 transition-colors hover:border-primary/40 hover:bg-muted/30"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <AgencyLogo
                            short={agency.acronym}
                            name={agency.name}
                            url={agency.logo_url}
                            logoNeedsDarkChip={agency.logo_needs_dark_chip}
                            logoIsWide={agency.logo_is_wide}
                            size={48}
                            compact
                          />
                          <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground truncate min-w-0">
                            {agency.acronym}
                          </span>
                        </div>

                        <div>
                          <h2 className="text-lg font-bold text-foreground font-sans leading-snug group-hover:text-primary transition-colors">
                            {agency.name}
                          </h2>
                          <p className="mt-1.5 text-xs text-muted-foreground line-clamp-2 leading-relaxed font-sans">
                            {profileDesc && profileDesc.toLowerCase() !== agency.name.toLowerCase() ? profileDesc : `${agency.category || "Employer"} in the RecruitmentAlert directory. Open jobs and closing dates are posted here when announced.`}
                          </p>
                        </div>

                        <p className="text-[13px] font-sans">
                          <span className="text-muted-foreground">{agency.category}</span>
                          {" · "}
                          {(agency.jobs_available || 0) > 0 ? (
                            <span className="font-semibold text-primary">
                              {agency.jobs_available} {agency.jobs_available === 1 ? "open listing" : "open listings"}
                            </span>
                          ) : (
                            <span className="text-muted-foreground">No open recruitment</span>
                          )}
                        </p>
                      </div>

                      <div className="mt-auto pt-4 text-[13px] font-sans">
                        <span className="inline-flex items-center font-semibold text-primary group-hover:underline underline-offset-4">
                          View profile <span aria-hidden="true" className="ml-1">›</span>
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
              {visibleCount < filteredAgencies.length && (<div className="mt-6 text-center"><button type="button" onClick={() => setVisibleCount((c) => c + 24)} className="min-h-[44px] rounded-full border border-border px-6 text-sm font-semibold">Show more agencies</button></div>)}</>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-muted/60 dark:bg-card border border-border rounded-[16px] space-y-4 my-6 font-sans">
                <p className="text-sm text-muted-foreground leading-relaxed max-w-md">
                  {search || category || hiringOnly
                    ? "No agency matches your current filter. Try switching to All agencies or clearing your search."
                    : "The directory is being prepared. Agency addresses will appear here soon."}
                </p>
                {(search || category || hiringOnly) && (
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="min-h-[44px] px-4 rounded-full border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                  >
                    Clear search
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
