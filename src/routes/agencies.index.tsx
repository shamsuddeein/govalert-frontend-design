import { createFileRoute, Link } from '@tanstack/react-router';
import { useState, useMemo, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { AgencyLogo } from "../components/AgencyLogo";
import { api, ApiAgency } from "../lib/api";
import { JobsErrorState } from "./index";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/agencies/")({
  component: AgenciesIndexPage,
});

function VettedArc({ score }: { score: number }) {
  const radius = 10;
  const stroke = 2.5;
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (score / 100) * circumference;

  return (
    <div className="relative flex items-center gap-1.5">
      <svg className="size-5 transform -rotate-90">
        <circle
          className="text-border"
          strokeWidth={stroke}
          fill="transparent"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          className="text-[#0a5c38] dark:text-[#3fb68e]"
          strokeWidth={stroke}
          strokeDasharray={circumference + " " + circumference}
          style={{ strokeDashoffset }}
          strokeLinecap="round"
          stroke="currentColor"
          fill="transparent"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
      </svg>
      <span className="text-[12px] font-semibold text-muted-foreground uppercase tracking-wider">
        Vetted {score}%
      </span>
    </div>
  );
}

function AgenciesIndexPage() {
  const [search, setSearch] = useState("");
  const [status, setSearchStatus] = useState("");
  const [category, setCategory] = useState("");

  const [agencies, setAgencies] = useState<ApiAgency[]>([]);
  const [loading, setLoading] = useState(true);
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
    fetchAgencies();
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

    if (status) {
      result = result.filter((a) => a.status === status);
    }

    if (category) {
      result = result.filter((a) => a.category === category);
    }

    return result;
  }, [search, status, category, agencies]);

  const handleClearFilters = () => {
    setSearch("");
    setSearchStatus("");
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
        title="Nigerian Federal MDA Portal Directory — RecruitmentAlert"
        description="Official portal addresses for federal agencies. Always apply on the agency's official site — government recruitment is free."
        canonicalUrl="/agencies"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main className="mx-auto max-w-[1184px] px-6 py-12">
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
            <span>{agencies.length} Federal Agencies</span>
          </div>
          <h1 className="text-[32px] sm:text-4xl font-bold tracking-tight text-foreground leading-[1.1]">
            Federal MDAs & Portal Directories
          </h1>
          <p className="text-[15px] text-muted-foreground">
            Official recruitment portal addresses for Nigerian ministries, departments and agencies. Always apply on the official site — never through a link that asks for payment.
          </p>
        </div>

        {/* Search & Filter Toolbar */}
        <div className="mb-8 rounded-[18px] bg-muted/50 dark:bg-muted/20 p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Search input */}
            <div className="relative">
              <input
                type="text"
                placeholder="Search by MDA name or acronym..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-[14px] text-foreground outline-none placeholder:text-muted-foreground focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
              />
            </div>

            {/* Category Filter */}
            <div>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-[14px] text-foreground outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] cursor-pointer"
              >
                <option value="" className="bg-card text-foreground">All Categories ▾</option>
                {categories.map((c) => (
                  <option key={c} value={c} className="bg-card text-foreground">
                    {c}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <select
                value={status}
                onChange={(e) => setSearchStatus(e.target.value)}
                className="h-[44px] w-full rounded-[10px] border border-border bg-background px-3 text-[14px] text-foreground outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e] cursor-pointer"
              >
                <option value="" className="bg-card text-foreground">All Portal Statuses ▾</option>
                <option value="online" className="bg-card text-foreground">Online</option>
                <option value="maintenance" className="bg-card text-foreground">Maintenance</option>
                <option value="offline" className="bg-card text-foreground">Offline</option>
              </select>
            </div>
          </div>

          {/* Active Filters Clear Button */}
          {(search || status || category) && (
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
                {status && (
                  <span className="inline-flex items-center gap-1 rounded-[4px] bg-[#0a5c38]/10 text-[#0a5c38] dark:bg-[#3fb68e]/10 dark:text-[#3fb68e] px-2 py-0.5 text-xs font-semibold">
                    Portal: {status}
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
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4 my-8">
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
                <span className="font-semibold text-foreground font-sans">{filteredAgencies.length}</span> registered Federal MDAs
              </p>
              <p className="mt-1 text-xs text-muted-foreground font-sans">
                Portal status shows whether the agency's official portal was reachable at the last check: Online, Maintenance, or Offline.
              </p>
            </div>

            {/* Grid Layout of Agencies */}
            {filteredAgencies.length > 0 ? (
              <div className="flex flex-col divide-y divide-border border-t border-b border-border">
                {filteredAgencies.map((agency) => {
                  const normStatus = (agency.status || "").toLowerCase();
                  const isOnline = normStatus === "online";
                  const isMaintenance = normStatus === "maintenance" || normStatus === "captcha";

                  return (
                    <div
                      key={agency.acronym}
                      className="group py-6"
                    >
                      <div className="space-y-3 sm:space-y-4">
                        {/* Top Row: Acronym + Status Badge */}
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <AgencyLogo short={agency.acronym} url={agency.portal_url} size={40} className="shrink-0" />
                            <span className="font-sans text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground truncate min-w-0">
                              {agency.acronym}
                            </span>
                          </div>
                          
                          <div className="flex items-center gap-1.5 text-[12px] font-medium font-sans shrink-0 min-w-0" title={isOnline ? "Online" : isMaintenance ? "Maintenance" : "Offline"}>
                            <span style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: isOnline ? '#0a5c38' : isMaintenance ? '#b45309' : '#b91c1c',
                              flexShrink: 0,
                              display: 'inline-block',
                            }} />
                            <span className="text-foreground font-semibold truncate max-w-[100px] xs:max-w-none">
                              {isOnline ? "Online" : isMaintenance ? "Maintenance" : "Offline"}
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
                        <p className="text-[13px] text-muted-foreground font-sans">                          {agency.jobs_available} active openings · Vetted score {agency.vetted_score}                        </p>
                      </div>

                      {/* Footer */}
                      <div className="mt-3 flex items-center justify-end text-[13px] font-sans">
                        <Link
                          to="/agencies/$agencyShort"
                          params={{ agencyShort: agency.slug || agency.acronym }}
                          className="font-medium text-[#0a5c38] dark:text-[#3fb68e] hover:underline underline-offset-4 font-sans shrink-0 flex items-center"
                        >
                          View profile <span aria-hidden="true">›</span>
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-muted/50 dark:bg-muted/20 rounded-[18px] space-y-5 my-6 font-sans"><p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed max-w-md">The directory is being prepared. Agency addresses will appear here soon.</p></div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
