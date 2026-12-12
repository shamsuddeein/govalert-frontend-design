import { createFileRoute, Link, notFound, redirect } from '@tanstack/react-router'
import { useState, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { StatusBadge, JobsEmptyState, type Status } from "./index";
import { api, ApiAgency, validateAndSanitizeAgency } from "../lib/api";
import { fetchAgencyDetailForSsr, fetchAgencyJobsForSsr } from "../lib/ssr-data";
import { safeFormatDate, closingLabel, daysLeftLabel, isJobClosed } from "../lib/formatDate";

import { OfficialSourceLink } from "../components/OfficialSourceLink";
import { AgencyCrest } from "../components/AgencyCrest";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { jobSlug } from "../lib/jobSlug";
import { ShareButtons } from "../components/ShareButtons";

// Jobs arrive as API rows; the agency page shows a small mapped shape.
function mapAgencyJob(j: any) {
  return {
    id: j.ref || (j as any).id,
    agencyShort: j.agency_acronym,
    title: j.title,
    deadline: j.deadline || "Pending",
    status: (j.status === "new_opening" ? "new" : j.status) as Status,
    detected: safeFormatDate(j.published_at),
    category: j.category,
    state: j.location_state,
    createdAt: j.published_at,
    positions: j.positions || "Multiple Positions",
    closingDate: j.closing_date || null,
  };
}

export const Route = createFileRoute("/agencies/$agencyShort")({
  // Same SSR treatment as the job and blog detail pages: hand the agency
  // its data before first render so the served HTML carries the content
  // and SeoHead tags. Before this the agency page shipped an empty shell
  // (no title, no content) while all 56 agencies sat in the sitemap.
  // A loader miss is a real 404, and any key that is not the canonical
  // lowercase slug (e.g. an uppercase acronym) redirects to it, so
  // crawlers only ever see one URL per agency.
  loader: async ({ params }) => {
    const raw = await fetchAgencyDetailForSsr({ data: { key: params.agencyShort } });
    const agency = raw ? validateAndSanitizeAgency(raw) : null;
    if (!agency) throw notFound();
    if (params.agencyShort !== agency.slug) {
      throw redirect({
        to: "/agencies/$agencyShort",
        params: { agencyShort: agency.slug },
        statusCode: 301,
      });
    }
    let initialJobs: any[] = [];
    try {
      const jobsData = await fetchAgencyJobsForSsr({ data: { agency: agency.acronym } });
      if (jobsData && Array.isArray(jobsData.results)) {
        initialJobs = jobsData.results.map(mapAgencyJob);
      }
    } catch {
      // Jobs retry on the client; a miss here must not block the page.
    }
    return { initialAgency: agency, initialJobs };
  },
  component: AgencyProfilePage,
});

function Divider() {
  return <div className="my-8 h-px w-full bg-border" />;
}

function AgencyProfilePage() {
  const { agencyShort } = Route.useParams();
  const { initialAgency, initialJobs } = Route.useLoaderData();

  const [agency, setAgency] = useState<ApiAgency | null>(initialAgency);
  const [activeJobs, setActiveJobs] = useState<any[]>(initialJobs);
  const [loading, setLoading] = useState(!initialAgency);
  const [error, setError] = useState<string | null>(null);

  const fetchAgencyData = async () => {
    setLoading(true);
    setError(null);
    const targetKey = agencyShort;
    if (!targetKey || targetKey === "undefined") {
      setError("This agency profile is unavailable.");
      setLoading(false);
      return;
    }
    try {
      const agencyData = await api.getAgency(targetKey);
      if (agencyData) {
        setAgency(agencyData);
        const jobsData = await api.getJobs({ agency: agencyData.acronym });
        if (jobsData && jobsData.results) {
          setActiveJobs(jobsData.results.map(mapAgencyJob));
        } else {
          setActiveJobs([]);
        }
      } else {
        setError("This agency profile could not be retrieved. Please try again.");
      }
    } catch (err: any) {
      console.warn("Error fetching agency profile:", err);
      setError("This agency profile could not be retrieved. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // When the loader already supplied the agency, there is nothing to
    // fetch — the client fetch only runs as a fallback (and for Retry).
    if (initialAgency) return;
    fetchAgencyData();
  }, [agencyShort]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main className="mx-auto max-w-[720px] w-full px-4 sm:px-6 py-12 space-y-6">
          <div className="h-6 bg-muted rounded w-1/4 animate-pulse" />
          <div className="h-8 bg-muted rounded w-1/2 animate-pulse" />
          <div className="h-16 bg-muted rounded w-full animate-pulse" />
          <div className="grid grid-cols-2 gap-4">
            <div className="h-10 bg-muted rounded w-full animate-pulse" />
            <div className="h-10 bg-muted rounded w-full animate-pulse" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !agency) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main className="flex-1 flex flex-col items-center justify-center py-20 px-6 max-w-md mx-auto text-center space-y-6">
          <div className="rounded-[8px] bg-red-100 dark:bg-red-950/50 p-4 text-red-600 dark:text-red-400">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-bold text-primary">Agency Profile Unavailable</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || `The agency profile for "${agencyShort}" could not be found.`}
            </p>
          </div>
          <div className="flex gap-4 w-full">
            <button
              onClick={fetchAgencyData}
              className="flex-1 px-4 py-2 text-sm font-semibold text-white bg-[#0a5c38] dark:bg-[#3fb68e] rounded-full hover:opacity-90 cursor-pointer"
            >
              Retry
            </button>
            <Link
              to="/agencies"
              className="flex-1 inline-flex items-center justify-center border border-border rounded-full px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              Back to Directory
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const portalUrlDisplay = agency.portal_url ? (() => { try { return `${new URL(agency.portal_url).hostname.replace(/^www\./, "")} ›`; } catch { return "Official Portal ›"; } })() : "";

  

  const fallbackDescription = `The ${agency.name} (${agency.acronym}) is a Nigerian ${agency.category || 'government'} institution. This page carries its official portal address so job seekers can avoid fraudulent look-alike recruitment sites.`;
  const agencyDescription = agency.description && agency.description.trim().length > 20 ? agency.description.trim() : fallbackDescription;

  const openJobs = activeJobs.filter((job) => !isJobClosed(job.status === "new" ? "verified" : job.status, job.closingDate));
  const isRecruiting = openJobs.length > 0;
  const statusAnswer = isRecruiting
    ? `Yes — ${openJobs.length} verified ${agency.acronym} opening${openJobs.length === 1 ? " is" : "s are"} currently listed on RecruitmentAlert, with the official application link and real closing date below.`
    : `No verified ${agency.acronym} opening is currently listed on RecruitmentAlert. That is not a promise the agency will never recruit — check the official portal linked below, and never pay anyone claiming a hidden form or shortlist.`;
  const isPrivate = /private/i.test(agency.category || "");
  const freeAnswer = isPrivate
    ? `Yes. Application is free on the official ${agency.name} careers page. This is a private company programme, not a government job. Never pay anyone for a form, shortlist or application slot.`
    : "Yes. Government recruitment is free. Never pay for a form, shortlist or application slot.";
  const pageTitle = `Is ${agency.acronym} Recruiting Now? ${agency.acronym} Recruitment & Official Portal | RecruitmentAlert`;
  const pageMetaDescription = `${statusAnswer} Official ${agency.name} portal address and verified recruitment status. ${isPrivate ? "Application is free on the official company careers page." : "Government recruitment is free."}`;
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      { "@type": "Question", "name": `Is ${agency.acronym} recruiting now?`, "acceptedAnswer": { "@type": "Answer", "text": statusAnswer } },
      { "@type": "Question", "name": `Is ${agency.acronym} recruitment free?`, "acceptedAnswer": { "@type": "Answer", "text": freeAnswer } },
      { "@type": "Question", "name": `Where is the official ${agency.acronym} recruitment portal?`, "acceptedAnswer": { "@type": "Answer", "text": agency.portal_url ? `The official portal linked on this page is ${agency.portal_url}. Always confirm you are on the official site before entering your details.` : `Use the official ${agency.name} website linked from this page and confirm the address before entering your details.` } },
    ],
  };

  const govtOrgSchema = {
    "@context": "https://schema.org",
    "@type": isPrivate ? "Organization" : "GovernmentOrganization",
    "name": agency.name,
    "alternateName": agency.acronym,
    "url": agency.portal_url || `https://www.recruitmentalert.com.ng/agencies/${agency.acronym.toLowerCase()}`,
    "description": agencyDescription,
    "sameAs": agency.portal_url || undefined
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
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": agency.acronym,
        "item": `https://www.recruitmentalert.com.ng/agencies/${agency.slug || agency.acronym.toLowerCase()}`
      }
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={pageTitle}
        description={pageMetaDescription}
        canonicalUrl={`/agencies/${agency.slug || agency.acronym.toLowerCase()}`}
        jsonLd={[govtOrgSchema, breadcrumbSchema, faqSchema]}
      />
      <Nav />
      <main className="mx-auto w-full max-w-[720px] px-4 sm:px-6 py-12">
        <div className="mb-4">
          <BackButton to="/agencies" label="Back to Agency Directory" />
        </div>
        {/* Breadcrumb */}
        <div className="mb-6 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
          <Link to="/" className="hover:text-primary">Home</Link> › <Link to="/agencies" className="hover:text-primary">Agencies</Link> › {agency.acronym}
        </div>

        {/* Agency Header */}
        <div className="flex items-center gap-4">
          <AgencyCrest name={agency.name} acronym={agency.acronym} logoUrl={agency.logo_url} size={64} />
        </div>

        <h1 className="mt-4 text-[clamp(1.75rem,6vw,2.5rem)] font-bold leading-[1.08] tracking-tight text-foreground break-words">
          {agency.name}
        </h1>
        <p className="mt-2 text-[14px] sm:text-[15px] leading-relaxed text-muted-foreground max-w-[600px]">
          {agencyDescription}
        </p>

        {/* Official Portal Link */}
        <div className="mt-6">
          <OfficialSourceLink
            url={agency.portal_url}
            label={agency.portal_url ? portalUrlDisplay : "Official Portal"}
            className="text-[14px]"
          />
        </div>

        <div className="mt-6">
          <ShareButtons title={`Is ${agency.acronym} recruiting now?`} path={`/agencies/${agency.slug || agency.acronym.toLowerCase()}`} />
        </div>

        <section aria-label="Recruitment status" className="mt-8 rounded-[18px] bg-muted/50 dark:bg-muted/20 px-5 py-5 sm:px-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Recruitment status</p>
          <h2 className="mt-1 text-[20px] font-bold tracking-tight text-foreground">Is {agency.acronym} recruiting now?</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{statusAnswer}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{isPrivate ? <><span className="font-bold text-foreground">Application is free</span> on the official company careers page. This is a private company programme, not a government job. Never pay anyone for this application.</> : <><span className="font-bold text-foreground">Government recruitment is free.</span> Never pay for a form, a shortlist, or an application.</>}</p>
        </section>

        <Divider />

        {/* ACTIVE RECRUITMENTS */}
        <section>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">Active Recruitments</h2>
          {activeJobs.length > 0 ? (
            <div className="mt-2 flex flex-col divide-y divide-border border-t border-b border-border">
              {activeJobs.map((job) => (
                <Link
                  key={job.id}
                  to="/jobs/$jobId"
                  params={{ jobId: jobSlug(job.title, job.id) }}
                  className="group flex flex-col justify-between py-6 cursor-pointer md:flex-row md:items-center"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between mb-4 md:mb-2 md:justify-start md:gap-4 min-w-0">
                      <div className="font-sans text-[11px] text-muted-foreground uppercase truncate">REF: {job.id}</div>
                      <StatusBadge status={job.status} />
                    </div>
                    <h3 className="text-[17px] font-semibold text-foreground leading-snug">
                      {job.title}
                    </h3>
                  </div>
                  <div className="mt-3 shrink-0 md:mt-0 md:pl-6 md:text-right">
                    <div className="font-sans text-[11px] uppercase tracking-wide text-muted-foreground">Deadline</div>
                    <div className="mt-1 text-[15px] font-bold tracking-tight text-foreground">{closingLabel(job.closingDate, job.deadline)}{daysLeftLabel(job.closingDate) && !isJobClosed(job.status, job.closingDate) ? <span className="ml-2 text-[12px] font-bold text-[#0a5c38] dark:text-[#3fb68e]">· {daysLeftLabel(job.closingDate)}</span> : null}</div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-6 flex flex-col items-center justify-center rounded-[18px] bg-muted/50 dark:bg-muted/20 p-12 text-center">
              <svg className="size-[48px] text-muted-foreground mb-4" fill="none" stroke="currentColor" strokeWidth="1" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
              </svg>
              <h3 className="text-[17px] font-semibold text-foreground">No open recruitment posted for this agency right now</h3>
              <p className="mt-4 text-[14px] text-muted-foreground">No active recruitment is currently available from this source.</p>
              <a
                href="https://t.me/RecruitmentAlertch"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-6 inline-flex h-[44px] w-full sm:w-auto items-center justify-center rounded-full border border-[#0a5c38] dark:border-[#3fb68e] bg-transparent px-[20px] text-[14px] font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:bg-[#0a5c38]/5 dark:hover:bg-[#3fb68e]/10 cursor-pointer"
              >
                Get alerts on Telegram
              </a>
            </div>
          )}
        </section>

        <Divider />

      </main>
      <Footer />
    </div>
  );
}
