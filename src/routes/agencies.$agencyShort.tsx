import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Nav, Footer, Divider } from "../components/layout";
import { StatusBadge, KeywordSubscriptionForm, type Status } from "../components/jobs/JobShared";
import { api, ApiAgency, ApiJob, safeExternalUrl, validateAndSanitizeAgency } from "../lib/api";
import { advertStatesApplicationFree, classifyInstitution } from "../lib/jobTruth";
import { clampMetaDescription } from "../lib/jobSeoMeta";
import { agencyDescription } from "../lib/agencyDescription";
import type { AgencyStatusUpdate } from "../lib/agencyStatusTypes";
import { fetchAgencyDetailForSsr, fetchAgencyJobsForSsr } from "../lib/ssr-data";
import { safeFormatDate, closingLabel, daysLeftLabel, isJobClosed , urgencyClass } from "../lib/formatDate";
import { OfficialSourceLink } from "../components/OfficialSourceLink";
import { AgencyCrest } from "../components/AgencyCrest";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Breadcrumb } from "../components/Breadcrumb";
import { jobSlug } from "../lib/jobSlug";
import { ShareButtons } from "../components/ShareButtons";
import { isRegistrationPaused } from "../lib/pausedRegistration";
import { mediaSrc } from "../lib/mediaSrc";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";
import { withAgencyP0GuideLink } from "../lib/agencyGuideLinks";

function mapAgencyJob(j: Partial<ApiJob> & { id?: string | number; registration_paused?: boolean }) {
  return {
    id: String(j.ref || j.id || ""),
    agencyShort: j.agency_acronym || "",
    title: j.title || "",
    deadline: j.deadline || "Pending",
    status: (j.status === "new_opening" ? "new" : j.status || "likely") as Status,
    detected: safeFormatDate(j.published_at),
    category: j.category || "",
    state: j.location_state || "",
    createdAt: j.published_at || "",
    positions: j.positions || "Multiple Positions",
    closingDate: j.closing_date || null,
    description: j.description || "",
    registrationPaused: Boolean(j.registration_paused),
  };
}

type AgencyMappedJob = ReturnType<typeof mapAgencyJob>;

export const Route = createFileRoute("/agencies/$agencyShort")({
  loader: async ({ params }) => {
    const [raw, jobsBySlug] = await Promise.all([
      fetchAgencyDetailForSsr({ data: { key: params.agencyShort } }),
      fetchAgencyJobsForSsr({ data: { agency: params.agencyShort } }).catch(() => null),
    ]);
    const agency = raw ? validateAndSanitizeAgency(raw) : null;
    if (!agency) {
      throw notFound();
    }
    if (params.agencyShort !== agency.slug) {
      throw redirect({
        to: "/agencies/$agencyShort",
        params: { agencyShort: agency.slug },
        statusCode: 301,
      });
    }
    let initialJobs: AgencyMappedJob[] = [];
    if (jobsBySlug && Array.isArray(jobsBySlug.results) && jobsBySlug.results.length > 0) {
      initialJobs = jobsBySlug.results.map(mapAgencyJob);
    } else if (
      agency.acronym &&
      agency.acronym.toLowerCase() !== params.agencyShort.toLowerCase()
    ) {
      try {
        const jobsData = await fetchAgencyJobsForSsr({ data: { agency: agency.acronym } });
        if (jobsData && Array.isArray(jobsData.results)) {
          initialJobs = jobsData.results.map(mapAgencyJob);
        }
      } catch {
        // Jobs retry on client
      }
    }
    return { initialAgency: agency, initialJobs };
  },
  component: AgencyProfilePage,
});

function AgencyProfilePage() {
  const { agencyShort } = Route.useParams();
  const { initialAgency, initialJobs } = Route.useLoaderData();

  const [agency, setAgency] = useState<ApiAgency | null>(initialAgency);
  const [allJobs, setAllJobs] = useState<AgencyMappedJob[]>(initialJobs);
  const [fallbackHub] = useState<{
    statusHub: AgencyStatusUpdate | null;
    relatedLinks: Array<{ slug: string; label: string }>;
  }>({ statusHub: null, relatedLinks: [] });
  const [loading, setLoading] = useState(!initialAgency);
  const [error, setError] = useState<string | null>(null);
  const [openPage, setOpenPage] = useState(1);
  const [unconfirmedPage, setUnconfirmedPage] = useState(1);
  const [closedPage, setClosedPage] = useState(1);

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
        const jobsData = await api.getAllJobs({ agency: agencyData.acronym });
        if (jobsData && jobsData.results) {
          setAllJobs(jobsData.results.map(mapAgencyJob));
        } else {
          setAllJobs([]);
        }
      } else {
        setError("This agency profile could not be retrieved. Please try again.");
      }
    } catch {
      setError("This agency profile could not be retrieved. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setAgency(initialAgency);
    setAllJobs(initialJobs);
    setError(null);
    setLoading(!initialAgency);
    if (initialAgency) return;
    fetchAgencyData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agencyShort, initialAgency, initialJobs]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="mx-auto max-w-[760px] w-full px-4 sm:px-6 py-12 space-y-6 outline-none">
          <div className="h-6 bg-muted rounded w-1/4 animate-pulse" />
          <div className="h-8 bg-muted rounded w-1/2 animate-pulse" />
          <div className="h-16 bg-muted rounded w-full animate-pulse" />
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !agency) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center py-20 px-6 max-w-md mx-auto text-center space-y-6 outline-none">
          <div className="rounded-full bg-destructive/10 p-4 text-destructive">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Agency Profile Unavailable</h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || `The agency profile for "${agencyShort}" could not be found.`}
            </p>
          </div>
          <div className="flex gap-3 w-full">
            <button
              type="button"
              onClick={fetchAgencyData}
              className="flex-1 min-h-[44px] px-4 py-2 text-sm font-semibold text-primary-foreground bg-primary rounded-full hover:bg-primary/90 cursor-pointer"
            >
              Retry
            </button>
            <Link
              to="/agencies"
              className="flex-1 min-h-[44px] inline-flex items-center justify-center border border-border rounded-full px-4 py-2 text-sm font-semibold hover:bg-muted"
            >
              Back to Directory
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const safePortalUrl = safeExternalUrl(agency.portal_url);
  const portalHostname = safePortalUrl
    ? (() => {
        try {
          return new URL(safePortalUrl).hostname.replace(/^www\./, "");
        } catch {
          return "Official Portal";
        }
      })()
    : "";

  const institution = classifyInstitution({
    name: agency.name,
    acronym: agency.acronym,
    slug: agency.slug,
    category: agency.category,
    description: agency.description,
  });

  const openJobs = allJobs.filter(
    (job) => (job.status === "verified" || job.status === "new") && !isJobClosed(job.status, job.closingDate),
  );
  const unconfirmedJobs = allJobs.filter(
    (job) => job.status !== "verified" && job.status !== "new" && !isJobClosed(job.status, job.closingDate),
  );
  const closedJobs = allJobs.filter((job) => isJobClosed(job.status === "new" ? "verified" : job.status, job.closingDate));

  const isRecruiting = openJobs.length > 0;
  const pausedJobs = openJobs.filter((job) => job.registrationPaused || isRegistrationPaused(job.description));
  const registrationPaused = isRecruiting && pausedJobs.length === openJobs.length;

  // When a job is open, visitors must enter the job page first: no official
  // portal link/domain near the top of the agency page. Keep it when no job
  // is open, where the portal is the page's value.
  const agencyDescriptionText = agencyDescription({
    acronym: agency.acronym,
    name: agency.name,
    category: agency.category,
    description: agency.description,
  });
  const soonestOpen = openJobs[0];
  const soonestClosing = soonestOpen ? closingLabel(soonestOpen.closingDate, soonestOpen.deadline) : "";
  const closingDates = [...new Set(openJobs.map((j) => closingLabel(j.closingDate, j.deadline)).filter(Boolean))];
  const closingRange = closingDates.length > 1 ? `Next closing ${closingDates[0]}, others close ${closingDates[closingDates.length - 1]}.` : soonestClosing ? `Closes ${soonestClosing}.` : "";
  const isNbPrivateFree =
    (agency.slug || "").toLowerCase() === "nigerian-breweries" ||
    advertStatesApplicationFree(agency.description);

  const resolvedStatusHub =
    agency.status_hub !== undefined && agency.status_hub !== null
      ? agency.status_hub
      : agency.status_hub_disabled
        ? null
        : fallbackHub.statusHub;
  const statusUpdateBase = !isRecruiting ? resolvedStatusHub : null;
  // SEO P0: prepend the checked guide link for CDCFIB/NDA/INEC into the
  // existing status-hub guideLinks list (deduped by slug). No title, H1,
  // intro or status copy changes.
  const statusUpdate = statusUpdateBase
    ? {
        ...statusUpdateBase,
        guideLinks: withAgencyP0GuideLink(agency.slug, statusUpdateBase.guideLinks),
      }
    : null;

  // A checked status update carries the portal we verified; it wins
  // over the database portal_url in every generic template line, so
  // the page never names two different official portals (Customs:
  // checked customs.gov.ng vs stored updates.customs.gov.ng).
  const effectivePortalUrl = statusUpdate?.officialPortalUrl || safePortalUrl;
  const effectivePortalHostname = statusUpdate?.officialPortalLabel || portalHostname;
  const applicationsOpen = Boolean(statusUpdate?.applicationsOpen);
  const relatedStatusLinks =
    agency.related_status_links !== undefined
      ? agency.related_status_links
      : fallbackHub.relatedLinks;

  const statusAnswer = statusUpdate
    ? statusUpdate.summary
    : registrationPaused
      ? `${agency.acronym} has listed roles, but registration is not yet open.${soonestClosing ? ` The roles are listed with a deadline of ${soonestClosing}.` : ""} Prepare your documents now and get an alert below. Do not pay anybody to register for you.`
    : isRecruiting
    ? institution.kind === "private-university"
      ? `${agency.name} is a private university, not a government job.${soonestClosing ? ` Closes ${soonestClosing}.` : ""} Follow the application steps on the job page below.`
      : institution.kind === "private-company"
        ? `${agency.name} is a private company, not a government job. ${closingRange} Apply on their official careers page.`
        : institution.kind === "international"
          ? `${agency.name} is an international organisation, not a Nigerian government agency. ${closingRange} Apply only through the official link on the job page below.`
        : `Yes, ${agency.acronym} is recruiting. ${closingRange} Apply only through the official link on the job page, not through anybody's WhatsApp number.`
    : institution.kind === "private-university"
      ? `Not on RecruitmentAlert. ${agency.name} is a private university, not a government job. No open job is listed here right now.`
      : institution.kind === "private-company"
        ? `Not on RecruitmentAlert. ${agency.name} is a private company, not a government job. No open job is listed here right now.`
        : `Not on RecruitmentAlert. We have no opening to show you today. That is not the same as saying they will never recruit, nothing official has reached us yet.`;

  const whatToDoNow = registrationPaused
    ? `Join Telegram for alerts now, and sign up below to save this agency keyword.`
    : applicationsOpen || isRecruiting
      ? ""
      : effectivePortalUrl
        ? `Join Telegram for alerts now, and sign up below to save this agency keyword. Check ${effectivePortalHostname} yourself from time to time.`
        : `Join Telegram for alerts now, and sign up below to save this agency keyword.`;

  const freeAnswer = statusUpdate?.feeAnswer
    ? statusUpdate.feeAnswer
    : institution.kind === "private-university"
      ? `${agency.name} is a private university, not a government job. Check the employer's advert before you apply, and never pay any third party or agent for a form, a slot or a shortlist.`
      : institution.kind === "private-company"
        ? isNbPrivateFree
          ? `${agency.name} is a private company, not a government job. Application is free on the official careers page. Never pay anybody for this application.`
          : `${agency.name} is a private company, not a government job. Apply only on the official careers page and do not pay any third party.`
        : institution.kind === "international"
          ? `${agency.name} is an international organisation, not a Nigerian government agency. Applying through its official careers page is free. Never pay anybody for a form, a slot or a shortlist.`
          : "Do not pay anybody. Government recruitment is free. If somebody asks for money for a form, a slot or a shortlist, it is a scam. Walk away.";

  const isTertiaryInstitution = /\b(university|polytechnic|college of education)\b/i.test(
    `${agency.name} ${agency.category || ""}`,
  );
  const employmentAnswer = registrationPaused
    ? `Looking for ${agency.acronym} careers or the latest vacancy? The employment roles we have checked are listed below, but registration is not yet open. Open the job page for requirements, and use the official job portal link at the end of that page when registration opens.${isTertiaryInstitution ? " University employment can include academic and non-academic roles, depending on the advert." : ""}`
    : isRecruiting
      ? `Looking for ${agency.acronym} careers or the latest vacancy? The employment opening we have checked is listed below${soonestClosing ? ` and closes ${soonestClosing}` : ""}. Open the job page for who can apply and what to submit, then use the official job portal link at the end of that page.${isTertiaryInstitution ? " University employment can include academic and non-academic roles, depending on the advert." : ""}`
      : `Looking for ${agency.acronym} careers or the latest vacancy? We have no checked employment opening to show today. When a vacancy is announced, the job page here will carry the requirements, closing date and the official job portal link at the end.${isTertiaryInstitution ? " University employment can include academic and non-academic roles, depending on the advert." : ""}`;

  const candidateHub = Boolean(statusUpdate?.candidateHub);
  const pageTitle = statusUpdate?.seoTitle
    ? statusUpdate.seoTitle
    : statusUpdate
      ? `${agency.acronym} Recruitment Status, Shortlist & Official Portal | RecruitmentAlert`
      : `Is ${agency.acronym} Recruiting Now? ${agency.acronym} Recruitment & Official Portal | RecruitmentAlert`;
  const pageMetaDescription = clampMetaDescription(
    statusUpdate?.seoDescription ||
      `${agency.name} (${agency.acronym}): ${statusAnswer} Check official portal, requirements & status.`,
    158,
  );
  const canonicalAgencySlug = agency.slug || agency.acronym.toLowerCase();

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: [
      ...(statusUpdate
        ? statusUpdate.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          }))
        : [
            { "@type": "Question", name: `Is ${agency.acronym} recruiting now?`, acceptedAnswer: { "@type": "Answer", text: statusAnswer } },
          ]),
      ...(candidateHub
        ? []
        : [
            { "@type": "Question", name: `Where can I find ${agency.acronym} careers and vacancy updates?`, acceptedAnswer: { "@type": "Answer", text: employmentAnswer } },
            { "@type": "Question", name: `Is ${agency.acronym} recruitment free?`, acceptedAnswer: { "@type": "Answer", text: freeAnswer } },
          ]),
      ...(!candidateHub && effectivePortalHostname
        ? [{ "@type": "Question", name: `What is the official ${agency.acronym} portal?`, acceptedAnswer: { "@type": "Answer", text: registrationPaused ? `Open the ${agency.acronym} job on this page first. Registration is not yet open, so prepare your documents and get an alert. When it opens, apply only through the official link at the end of the job page, never through a WhatsApp number or anybody asking for money.` : isRecruiting ? `Open the ${agency.acronym} job on this page first and read the full advert. The employer link is at the end of the job page, apply only there, never through a WhatsApp number or anybody asking for money.` : `The official portal linked from this page is ${effectivePortalHostname}. Apply only there or through the employer link on a job page, never through a WhatsApp number or anybody asking for money.` } }]
        : []),
    ],
  };

  const govtOrgSchema = {
    "@context": "https://schema.org",
    "@type": institution.isPrivate ? "Organization" : "GovernmentOrganization",
    name: agency.name,
    alternateName: agency.acronym,
    url: effectivePortalUrl || `https://www.recruitmentalert.com.ng/agencies/${canonicalAgencySlug}`,
    description: agencyDescriptionText,
    sameAs: effectivePortalUrl || undefined,
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Agencies", item: "https://www.recruitmentalert.com.ng/agencies" },
      { "@type": "ListItem", position: 3, name: agency.acronym, item: `https://www.recruitmentalert.com.ng/agencies/${canonicalAgencySlug}` },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={pageTitle}
        description={pageMetaDescription}
        canonicalUrl={`/agencies/${canonicalAgencySlug}`}
        {...(statusUpdate?.coverImage
          ? { ogImage: statusUpdate.coverImage, preloadImage: statusUpdate.coverImage }
          : {})}
        jsonLd={[govtOrgSchema, breadcrumbSchema, faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 py-8 sm:py-12 outline-none font-sans">
        <div className="mb-3">
          <BackButton to="/agencies" label="Back to Agency Directory" />
        </div>

        <Breadcrumb
          items={[
            { label: "Home", to: "/" },
            { label: "Agencies", to: "/agencies" },
            { label: agency.acronym },
          ]}
        />

        {/* Agency Header */}
        <div className="flex items-center gap-4">
          <AgencyCrest
            name={agency.name}
            acronym={agency.acronym}
            logoUrl={agency.logo_url}
            logoNeedsDarkChip={agency.logo_needs_dark_chip}
            logoIsWide={agency.logo_is_wide}
            size={64}
          />
        </div>

        <h1 className="mt-4 text-[clamp(1.75rem,5.5vw,2.5rem)] font-bold leading-[1.08] tracking-tight text-foreground break-words">
          {agency.name}
        </h1>
        <p className="mt-2 text-[14px] sm:text-[15px] leading-relaxed text-muted-foreground max-w-[640px]">
          {agencyDescriptionText}
        </p>
        {statusUpdate?.coverImage && (
          <img
            src={mediaSrc(statusUpdate.coverImage)}
            alt={statusUpdate.coverAlt || `${agency.acronym} portal guide`}
            width={1200}
            height={600}
            sizes="(max-width: 640px) 100vw, 760px"
            className="mt-6 aspect-[2/1] w-full rounded-[16px] border border-border/70 bg-muted/60 object-cover"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        )}

        {/* Official Portal Link — only when a verified portal URL exists AND
            no job is open; with an open job, the job page comes first */}
        {effectivePortalUrl && !isRecruiting && !applicationsOpen && (
          <div className="mt-5">
            <OfficialSourceLink
              url={effectivePortalUrl}
              agencyShort={agency.acronym}
              label={effectivePortalHostname || "Official Portal"}
              className="text-[14px]"
            />
          </div>
        )}

        <div className="mt-5">
          <ShareButtons title={candidateHub ? pageTitle.replace(" | RecruitmentAlert", "") : `Is ${agency.acronym} recruiting now?`} path={`/agencies/${canonicalAgencySlug}`} />
        </div>

        <section aria-label={candidateHub ? `${agency.acronym} candidate status` : "Recruitment status"} className="mt-7">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">{statusUpdate?.statusHeading ? "Portal status" : "Recruitment status"}</p>
          <h2 className="mt-1 text-[24px] font-bold tracking-tight text-foreground">{statusUpdate?.statusHeading || `Is ${agency.acronym} recruiting now?`}</h2>
          {statusUpdate?.keyDates ? (
            <div className="mt-4 space-y-7">
              <div className="rounded-[16px] bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900 px-5 py-4">
                <p className="text-[17px] font-bold leading-snug text-foreground">{statusUpdate.headline}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{statusAnswer}</p>
                <span className="mt-3 inline-flex rounded-full bg-background px-3 py-1 text-[12px] font-bold text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900">{statusUpdate.checkedLabel}</span>
              </div>

              {statusUpdate.keyDates && statusUpdate.keyDates.length > 0 && (
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">Key dates</h3>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    {statusUpdate.keyDates.map((d) => (
                      <div key={d.label} className="rounded-[14px] bg-muted/60 dark:bg-card border border-border/70 px-4 py-3">
                        <p className="text-[12px] font-semibold leading-snug text-muted-foreground">{d.label}</p>
                        <p className="mt-1 text-[16px] font-bold leading-snug text-foreground">{d.value}</p>
                        {d.note && <p className="mt-1 text-[12px] leading-snug text-muted-foreground">{d.note}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {statusUpdate.fees && statusUpdate.fees.length > 0 && (
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">Fees</h3>
                  <dl className="mt-2 divide-y divide-border border-y border-border">
                    {statusUpdate.fees.map((f) => (
                      <div key={f.label} className="flex items-center justify-between gap-4 py-3">
                        <dt className="text-[15px] text-muted-foreground">{f.label}</dt>
                        <dd className="text-[15px] font-bold text-foreground">{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {statusUpdate.officialLinks && statusUpdate.officialLinks.length > 0 && (
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">Official links</h3>
                  <div className="mt-2 divide-y divide-border border-y border-border">
                    {statusUpdate.officialLinks.map((l) => (
                      <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer" className="flex min-h-[52px] items-center justify-between gap-4 py-3">
                        <span><span className="block text-[15px] font-bold text-primary">{l.label}</span><span className="block text-[13px] text-muted-foreground">{l.note}</span></span>
                        <span aria-hidden="true" className="text-[20px] text-muted-foreground">›</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {statusUpdate.steps && statusUpdate.steps.length > 0 && (
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">What to do now</h3>
                  <ol className="mt-3 list-none space-y-3">
                    {statusUpdate.steps.map((step, i) => (
                      <li key={step} className="flex gap-3 text-[15px] leading-relaxed text-muted-foreground">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[12px] font-bold text-primary-foreground">{i + 1}</span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <p className="rounded-[14px] bg-muted/70 dark:bg-card border border-border/70 px-4 py-3 text-[14px] leading-relaxed text-muted-foreground">
                <span className="font-bold text-foreground">Warning:</span> {statusUpdate.warning}
              </p>

              {statusUpdate.guideLinks && statusUpdate.guideLinks.length > 0 && (
                <div>
                  <h3 className="text-[18px] font-bold tracking-tight">Guides</h3>
                  <div className="mt-2 divide-y divide-border border-y border-border">
                    {statusUpdate.guideLinks.map((guide) => (
                      <Link key={guide.slug} to="/blog/$slug" params={{ slug: guide.slug }} className="flex min-h-[52px] items-center justify-between gap-4 py-3 text-[15px] font-semibold text-foreground">
                        <span>{guide.label}</span><span aria-hidden="true" className="text-[20px] text-muted-foreground">›</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 px-5 py-5 sm:px-6">
              {statusUpdate && <p className="text-[16px] font-bold leading-snug text-foreground">{statusUpdate.headline}</p>}
              <p className={`${statusUpdate ? "mt-2 " : ""}text-[15px] leading-relaxed text-muted-foreground`}>{statusAnswer}</p>
              {!candidateHub && (
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{employmentAnswer}</p>
              )}
              {(statusUpdate || effectivePortalHostname) && (
                <p className="mt-2 text-[13px] text-muted-foreground">
                  {statusUpdate ? statusUpdate.checkedLabel : null}
                  {statusUpdate && effectivePortalHostname ? " · " : null}
                  {effectivePortalHostname ? <>Official portal: <span className="font-semibold text-foreground">{effectivePortalHostname}</span></> : null}
                </p>
              )}
              {statusUpdate && (
                <div className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
                  <p>{statusUpdate.lastExercise}</p>
                  {applicationsOpen && (
                    <p>Official portal: <a href={statusUpdate.officialPortalUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline underline-offset-4">{statusUpdate.officialPortalLabel}</a></p>
                  )}
                  <p>{statusUpdate.howToCheck}</p>
                  <p>{statusUpdate.nextStep}</p>
                  <p className="rounded-[12px] bg-background/70 border border-border/70 px-4 py-3"><span className="font-bold text-foreground">Warning:</span> {statusUpdate.warning}</p>
                  {statusUpdate.guideLinks && statusUpdate.guideLinks.length > 0 && (
                    <div><h3 className="font-bold text-foreground">Guides and next steps</h3><div className="mt-2 flex flex-col gap-2 font-semibold">{statusUpdate.guideLinks.map((guide) => (<Link key={guide.slug} to="/blog/$slug" params={{ slug: guide.slug }} className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">{guide.label} <span aria-hidden="true" className="ml-1">›</span></Link>))}</div></div>
                  )}
                </div>
              )}
              {!statusUpdate && whatToDoNow && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{whatToDoNow}</p>}
              {(!statusUpdate || statusUpdate.feeAnswer) && <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{freeAnswer}</p>}
            </div>
          )}
        </section>

        <Divider />

        {/* ACTIVE RECRUITMENTS — strictly openJobs only */}
        <section>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">
            {candidateHub ? `${agency.acronym} candidate alerts` : registrationPaused ? "Listed roles, registration not yet open" : openJobs.length > 0 ? "Active Recruitments" : `Get ${agency.acronym} alerts`}{openJobs.length > 0 ? ` (${openJobs.length})` : ""}
          </h2>
          {openJobs.length > 0 ? (
            <>
            <div className="mt-3 flex flex-col divide-y divide-border border-t border-b border-border">
              {pageSlice(openJobs, openPage, 20).map((job) => (
                <Link
                  key={job.id}
                  to="/jobs/$jobId"
                  params={{ jobId: jobSlug(job.title, job.id) }}
                  className="group flex flex-col justify-between py-5 cursor-pointer md:flex-row md:items-center gap-3"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-3 mb-2 min-w-0">
                      <div className="font-mono text-[11px] text-muted-foreground uppercase">REF: {job.id}</div>
                      <StatusBadge status={job.status} />
                    </div>
                    <h3 className="text-[17px] font-semibold text-foreground leading-snug group-hover:text-primary group-hover:underline underline-offset-4">
                      View job: {job.title}
                    </h3>
                  </div>
                  <div className="shrink-0 md:pl-6 md:text-right">
                    <div className="font-sans text-[11px] uppercase tracking-wide text-muted-foreground">Closing date</div>
                    <div className="mt-1 text-[15px] font-bold tracking-tight text-foreground">
                      {closingLabel(job.closingDate, job.deadline)}
                      {daysLeftLabel(job.closingDate) ? (
                        <span className={`ml-2 text-[12px] font-bold ${urgencyClass(job.closingDate)}`}>
                          · {daysLeftLabel(job.closingDate)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <Pagination label="Agency open jobs pagination" itemLabel="open jobs" page={openPage} total={openJobs.length} pageSize={20} onPageChange={setOpenPage} />
            </>
          ) : (
            <div className="mt-5 flex flex-col items-center justify-center rounded-[16px] bg-muted/60 dark:bg-card border border-border/70 p-6 sm:p-10 text-center space-y-5">
              <div className="space-y-1.5 max-w-md">
                <h3 className="text-[17px] font-semibold text-foreground">
                  {candidateHub
                    ? statusUpdate?.candidateAlertHeading || `${agency.acronym} candidate updates`
                    : applicationsOpen
                      ? `${agency.acronym} applications are open`
                      : `Sign up for ${agency.acronym} alerts`}
                </h3>
                <p className="text-[14px] text-muted-foreground">
                  {candidateHub
                    ? statusUpdate?.candidateAlertText || `Join Telegram for ${agency.acronym} candidate updates, and save ${agency.acronym} below.`
                    : applicationsOpen
                      ? `${statusUpdate?.headline} Apply only on the official portal in the status above. You can also save this agency for future alerts.`
                      : "Join Telegram for alerts now. Create a free account to save this agency keyword."}
                </p>
              </div>
              <KeywordSubscriptionForm queryText={agency.acronym} headline="" description="" />
            </div>
          )}
        </section>

        {registrationPaused && (
          <div className="mt-6 rounded-[16px] bg-muted/60 dark:bg-card border border-border/70 p-5 sm:p-6">
            <h3 className="text-[17px] font-semibold text-foreground">Get an alert when {agency.acronym} registration opens</h3>
            <p className="mt-1 mb-4 text-[14px] leading-relaxed text-muted-foreground">
              Prepare your documents now. Sign up free to save this keyword, and follow Telegram alerts.
              Join Telegram for alerts now.
            </p>
            <KeywordSubscriptionForm queryText={agency.acronym} headline="" description="" />
          </div>
        )}

        <Divider />

        {/* HOW TO CHECK THIS EMPLOYER SAFELY — unique to this agency:
            its own portal host, category and current status, with
            internal links so quiet agency pages are not dead ends. */}
        <section aria-label={candidateHub ? `How to use the ${agency.acronym} portal safely` : `How to check ${agency.acronym} recruitment safely`}>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">
            {candidateHub ? `How to use the ${agency.acronym} portal safely` : `How to check ${agency.acronym} recruitment safely`}
          </h2>
          <ol className="mt-4 list-decimal space-y-3 pl-5 text-[14px] leading-relaxed text-muted-foreground">
            <li>
              {effectivePortalHostname && !isRecruiting ? (
                <>
                  Start from the official portal:{" "}
                  <span className="font-semibold text-foreground">{effectivePortalHostname}</span>.{" "}
                  {candidateHub
                    ? statusUpdate?.portalSafetyText || `Ignore any other ${agency.acronym} link shared on WhatsApp.`
                    : `A real ${agency.acronym} advert is announced there or on the employer link shown on the job page above.`}
                </>
              ) : registrationPaused ? (
                <>
                  Open the job above first and prepare your documents. Registration is not yet open.
                  When it opens, use only the employer link at the end of the job page, never a WhatsApp number.
                </>
              ) : isRecruiting ? (
                <>
                  Open the job above first and read the full advert. The employer link is at the end
                  of the job page, apply only there, never through a WhatsApp number.
                </>
              ) : (
                <>
                  We do not have a verified official portal address for {agency.acronym} yet, so treat
                  any portal link shared on WhatsApp or social media with care until it is checked.
                </>
              )}
            </li>
            <li>
              Check the closing date before you start.{" "}
              {registrationPaused
                ? `The listed ${agency.acronym} roles show a deadline of ${soonestClosing}, but registration is not yet open. Prepare now and get an alert.`
                : isRecruiting
                ? `The open ${agency.acronym} job above closes ${soonestClosing}.`
                : candidateHub
                  ? statusUpdate?.closingSafetyText || statusUpdate?.nextStep || `Check the official ${agency.acronym} portal for the current closing date.`
                  : applicationsOpen
                    ? `${agency.acronym} applications are open now. ${statusUpdate?.headline} Apply only on ${effectivePortalHostname}.`
                  : `No ${agency.acronym} job is open on RecruitmentAlert right now, so any advert claiming applications are open today needs checking on the official source first.`}
            </li>
            <li>{freeAnswer}</li>
          </ol>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px] font-semibold">
            {!candidateHub && (
              <>
                <Link to="/jobs" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                  See all open jobs <span aria-hidden="true" className="ml-1">›</span>
                </Link>
                <Link to="/verification" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                  How to check a job is real <span aria-hidden="true" className="ml-1">›</span>
                </Link>
              </>
            )}
            <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Telegram alerts <span aria-hidden="true" className="ml-1">›</span>
            </a>
            <Link to="/agencies" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
              Other agencies and portals <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            {!candidateHub && (
              <Link
                to="/blog/$slug"
                params={{ slug: "documents-to-prepare-before-government-recruitment" }}
                className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4"
              >
                Documents to prepare <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            )}
          </div>
          {relatedStatusLinks.length > 0 && (
            <div className="mt-6">
              <h3 className="text-[15px] font-bold tracking-tight text-foreground">
                {candidateHub ? "Related portals" : "Related recruitment status"}
              </h3>
              <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-[14px] font-semibold">
                {relatedStatusLinks.map((related) => (
                  <Link
                    key={related.slug}
                    to="/agencies/$agencyShort"
                    params={{ agencyShort: related.slug }}
                    className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4"
                  >
                    {candidateHub ? related.label.replace(" recruitment status", " portal") : related.label} <span aria-hidden="true" className="ml-1">›</span>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Visible FAQ — the same questions carried in FAQ schema above;
            schema without visible content earns no rich result. */}
        <Divider />
        <section aria-label={candidateHub ? `${agency.acronym} candidate questions` : `${agency.acronym} recruitment questions`}>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">
            {candidateHub ? `${agency.acronym} candidate questions` : `${agency.acronym} recruitment questions`}
          </h2>
          <dl className="mt-2 divide-y divide-border border-y border-border">
            {faqSchema.mainEntity.map((item) => (
              <div key={item.name} className="py-4">
                <dt className="text-[15px] font-semibold text-foreground">{item.name}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-muted-foreground">
                  {item.acceptedAnswer.text}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        {unconfirmedJobs.length > 0 && (
          <>
            <Divider />
            <section>
              <h2 className="text-[20px] font-bold tracking-tight text-foreground">Check the source first ({unconfirmedJobs.length})</h2>
              <p className="mt-1 text-sm text-muted-foreground">We have not confirmed these from the official source yet, so they are not counted as open. Confirm on the official portal before you apply, and never pay anybody.</p>
              <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
                {pageSlice(unconfirmedJobs, unconfirmedPage, 20).map((job) => (
                  <Link key={job.id} to="/jobs/$jobId" params={{ jobId: jobSlug(job.title, job.id) }} className="group flex flex-col justify-between py-5 cursor-pointer md:flex-row md:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-3 mb-2"><div className="font-mono text-[11px] text-muted-foreground uppercase">REF: {job.id}</div><StatusBadge status={job.status} /></div>
                      <h3 className="text-[17px] font-semibold leading-snug group-hover:text-primary group-hover:underline underline-offset-4">{job.title}</h3>
                    </div>
                    <div className="shrink-0 md:text-right"><div className="text-[11px] uppercase tracking-wide text-muted-foreground">Closing date</div><div className="mt-1 text-[15px] font-bold">{closingLabel(job.closingDate, job.deadline)}</div></div>
                  </Link>
                ))}
              </div>
                          <Pagination label="Agency unconfirmed jobs pagination" itemLabel="unconfirmed jobs" page={unconfirmedPage} total={unconfirmedJobs.length} pageSize={20} onPageChange={setUnconfirmedPage} />
            </section>
          </>
        )}

        {/* PAST / CLOSED RECRUITMENTS — separated cleanly from active openings */}
        {closedJobs.length > 0 && (
          <>
            <Divider />
            <section>
              <h2 className="text-[20px] font-bold tracking-tight text-foreground">
                Past / Closed Recruitments ({closedJobs.length})
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                We leave these up so you can still see them. You cannot apply.
              </p>
              <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
                {pageSlice(closedJobs, closedPage, 20).map((job) => (
                  <Link
                    key={job.id}
                    to="/jobs/$jobId"
                    params={{ jobId: jobSlug(job.title, job.id) }}
                    className="group flex flex-col justify-between py-5 px-4 -mx-4 rounded-[12px] bg-muted/40 dark:bg-muted/40 cursor-pointer md:flex-row md:items-center gap-3"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-3 mb-2 min-w-0">
                        <div className="font-mono text-[11px] text-muted-foreground uppercase">REF: {job.id}</div>
                        <StatusBadge status="closed" />
                      </div>
                      <h3 className="text-[17px] font-semibold text-foreground leading-snug group-hover:text-primary group-hover:underline underline-offset-4">
                        {job.title}
                      </h3>
                    </div>
                    <div className="shrink-0 md:pl-6 md:text-right">
                      <div className="font-sans text-[11px] uppercase tracking-wide text-muted-foreground">Closed</div>
                      <div className="mt-1 text-[15px] font-bold tracking-tight text-foreground">
                        {closingLabel(job.closingDate, job.deadline)}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
                          <Pagination label="Agency closed jobs pagination" itemLabel="closed jobs" page={closedPage} total={closedJobs.length} pageSize={20} onPageChange={setClosedPage} />
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
