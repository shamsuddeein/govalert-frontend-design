import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pagination } from "./Pagination";
import { pageSlice, totalPagesFor } from "../lib/pagination";
import { Footer, Nav } from "./layout";
import { SeoHead } from "./SeoHead";
import {
  JobListRow,
  KeywordSubscriptionForm,
  mapApiJobToJob,
  type Job,
} from "./jobs/JobShared";
import type { ApiAgency, ApiJob } from "../lib/api";
import { isJobClosed } from "../lib/formatDate";
import { jobSlug } from "../lib/jobSlug";
import { matchesSeoHub, type SeoHubKind } from "../lib/seoHubs";
import {
  mergeCmsRecordWithBase,
  type CmsSeoHubContent,
} from "../lib/cmsTypes";
import {
  DEFAULT_HEALTHCARE_HUB_PAGE,
  DEFAULT_UNIVERSITY_HUB_PAGE,
} from "../lib/cms/hubsDefaults";

const HUB_COPY = {
  university: {
    path: "/university-jobs",
    eyebrow: "University recruitment in Nigeria",
    title: "University Jobs in Nigeria 2026 | RecruitmentAlert",
    description:
      "Open university, polytechnic and college recruitment in Nigeria with closing dates, requirements and how to apply. Check each advert before the deadline.",
    heading: "University jobs in Nigeria",
    intro:
      "Federal and state universities, polytechnics and colleges recruit academic and non-teaching staff at different times. This page brings the open adverts we have checked into one place, with the real closing date on every listing.",
    alertKeyword: "university recruitment",
    checks: [
      "Read the rank and department carefully. Professor, Lecturer I and Graduate Assistant do not ask for the same qualifications.",
      "Check whether the advert wants an online form, hard copies, referee reports, or more than one step.",
      "Use the closing date on the advert, not the date a blog or WhatsApp message shared it.",
    ],
    guideLabel: "Read the CV guide",
    guideSlug: "how-to-write-your-cv-for-nigerian-government-jobs",
  },
  healthcare: {
    path: "/healthcare-jobs",
    eyebrow: "Healthcare recruitment in Nigeria",
    title: "Healthcare Jobs in Nigeria 2026 | RecruitmentAlert",
    description:
      "Open hospital, nursing and primary healthcare recruitment in Nigeria with closing dates, requirements and how to apply. Check each advert before the deadline.",
    heading: "Healthcare jobs in Nigeria",
    intro:
      "Teaching hospitals, federal medical centres, state hospitals and primary healthcare agencies recruit doctors, nurses, pharmacists, laboratory staff and support workers. This page lists the open adverts we have checked, with the real closing date on every listing.",
    alertKeyword: "healthcare recruitment",
    checks: [
      "Check the professional licence or registration the advert asks for before you start.",
      "Confirm the state or local government eligibility rule. Some health adverts are only for indigenes.",
      "Never pay for a form, screening slot or shortlist.",
    ],
    guideLabel: "Check how to know a job is real",
    guideSlug: null,
  },
} as const;

export function SeoHubPage({
  kind,
  jobs,
  agencies,
  rawCms,
  initialPage = 1,
}: {
  kind: SeoHubKind;
  jobs: ApiJob[];
  agencies: ApiAgency[];
  rawCms?: Record<string, unknown> | null;
  initialPage?: number;
}) {
  const defaultCopy = HUB_COPY[kind];
  const pageKey = kind === "university" ? "university-jobs" : "healthcare-jobs";
  const defaultRecord = kind === "university" ? DEFAULT_UNIVERSITY_HUB_PAGE : DEFAULT_HEALTHCARE_HUB_PAGE;
  const cmsPage =
    mergeCmsRecordWithBase<CmsSeoHubContent>(defaultRecord, pageKey, rawCms) ?? defaultRecord;
  const copy = {
    path: defaultCopy.path,
    eyebrow: cmsPage.eyebrow || defaultCopy.eyebrow,
    title: cmsPage.seoTitle || defaultCopy.title,
    description: cmsPage.seoDescription || defaultCopy.description,
    heading: cmsPage.headline || defaultCopy.heading,
    intro: cmsPage.subtitle || defaultCopy.intro,
    alertKeyword: cmsPage.content.alertKeyword || defaultCopy.alertKeyword,
    checksHeading: cmsPage.content.checksHeading || "Before you apply",
    checks:
      Array.isArray(cmsPage.content.checks) && cmsPage.content.checks.length > 0
        ? cmsPage.content.checks
        : [...defaultCopy.checks],
    guideLabel: cmsPage.content.guideLabel || defaultCopy.guideLabel,
    guideSlug:
      cmsPage.content.guideSlug !== undefined
        ? cmsPage.content.guideSlug || null
        : defaultCopy.guideSlug,
  };
  const navigate = useNavigate();
  const [page, setPage] = useState(initialPage);
  useEffect(() => {
    setPage(initialPage);
  }, [initialPage]);
  const matchingJobs = jobs.filter((job) => matchesSeoHub(kind, job));
  const openJobs = matchingJobs.filter((job) => !isJobClosed(job.status, job.closing_date));
  const closedJobs = matchingJobs.filter((job) => isJobClosed(job.status, job.closing_date));
  const totalPages = totalPagesFor(openJobs.length, 20);
  const pageHref = (targetPage: number) =>
    targetPage <= 1 ? copy.path : `${copy.path}?page=${targetPage}`;
  const matchingAgencies = agencies
    .filter((agency) => matchesSeoHub(kind, agency))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 24);

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: copy.heading,
    url: `https://www.recruitmentalert.com.ng${copy.path}`,
    numberOfItems: openJobs.length,
    itemListElement: openJobs.map((job, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: job.title,
      url: `https://www.recruitmentalert.com.ng/jobs/${jobSlug(job.title, job.ref)}`,
    })),
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Jobs", item: "https://www.recruitmentalert.com.ng/jobs" },
      {
        "@type": "ListItem",
        position: 3,
        name: copy.heading,
        item: `https://www.recruitmentalert.com.ng${copy.path}`,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <SeoHead
        title={page > 1 ? `${copy.title.replace(/\s*\|\s*RecruitmentAlert$/i, "")} (Page ${page}) | RecruitmentAlert` : copy.title}
        description={copy.description}
        canonicalUrl={pageHref(page)}
        prevUrl={page > 1 ? pageHref(page - 1) : undefined}
        nextUrl={page < totalPages ? pageHref(page + 1) : undefined}
        jsonLd={[itemListSchema, breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6 sm:py-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            {copy.eyebrow}
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2.25rem,7vw,4rem)] font-bold leading-[1.02] tracking-tight">
            {copy.heading}
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            {copy.intro}
          </p>
          <p className="mt-4 text-sm font-semibold text-foreground">
            {openJobs.length} open {openJobs.length === 1 ? "advert" : "adverts"} on this page now.
          </p>
          <div className="mt-6 flex flex-wrap gap-x-6 gap-y-2">
            <Link to="/jobs" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4">
              See all open jobs <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/agencies" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4">
              Agency recruitment status <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            {copy.guideSlug ? (
              <Link
                to="/blog/$slug"
                params={{ slug: copy.guideSlug }}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
              >
                {copy.guideLabel} <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            ) : (
              <Link to="/verification" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4">
                {copy.guideLabel} <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            )}
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1184px] px-4 pb-10 sm:px-6" aria-labelledby="open-adverts">
          <h2 id="open-adverts" className="text-2xl font-bold tracking-tight">Open adverts</h2>
          {openJobs.length > 0 ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {pageSlice(openJobs, page, 20).map((job) => (
                <JobListRow key={job.ref} job={mapApiJobToJob(job) as Job} headingLevel="h3" showLocation />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] bg-muted px-5 py-6 dark:bg-card">
              <p className="font-semibold">No open advert in this category right now.</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Save an alert below or join the Telegram channel. We add a listing only after checking the employer advert and closing date.
              </p>
            </div>
          )}
                  <Pagination
                    label="Hub jobs pagination"
                    itemLabel="jobs"
                    page={page}
                    total={openJobs.length}
                    pageSize={20}
                    hrefForPage={pageHref}
                    onPageChange={(next) => {
                      setPage(next);
                      void navigate({ to: copy.path as "/university-jobs", search: (next > 1 ? { page: next } : {}) as any });
                      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
        </section>

        <section className="mx-auto grid w-full max-w-[1184px] gap-10 px-4 pb-12 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-bold tracking-tight">{copy.checksHeading}</h2>
            <ul className="mt-4 space-y-3 text-[15px] leading-relaxed text-muted-foreground">
              {copy.checks.map((check) => (
                <li key={check} className="border-t border-border pt-3">{check}</li>
              ))}
            </ul>
          </div>
          <div className="rounded-[18px] border border-border/70 bg-muted px-5 py-6 dark:bg-card sm:px-7">
            <h2 className="text-xl font-bold tracking-tight">Get the next advert early</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Join Telegram for alerts now. Save a keyword alert here for when a matching advert opens.
            </p>
            <div className="mt-5">
              <KeywordSubscriptionForm queryText={copy.alertKeyword} headline="" description="" />
            </div>
          </div>
        </section>

        {matchingAgencies.length > 0 ? (
          <section className="mx-auto w-full max-w-[1184px] px-4 pb-12 sm:px-6" aria-labelledby="institutions">
            <h2 id="institutions" className="text-2xl font-bold tracking-tight">Institutions to watch</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Open an institution page to see its recruitment status. When no job is open, the page explains where official adverts normally appear.
            </p>
            <div className="mt-4 grid gap-x-10 sm:grid-cols-2">
              {matchingAgencies.map((agency) => (
                <Link
                  key={agency.slug}
                  to="/agencies/$agencyShort"
                  params={{ agencyShort: agency.slug }}
                  className="flex min-h-[52px] items-center justify-between gap-4 border-t border-border py-3 text-sm font-semibold hover:text-primary hover:underline underline-offset-4"
                >
                  <span>{agency.name}</span>
                  <span aria-hidden="true" className="text-primary">›</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}

        {closedJobs.length > 0 ? (
          <section className="mx-auto w-full max-w-[1184px] px-4 pb-14 sm:px-6" aria-labelledby="recently-closed">
            <h2 id="recently-closed" className="text-2xl font-bold tracking-tight">Recently closed</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              These adverts are closed. They stay here so applicants can still check the original requirements and dates.
            </p>
            <div className="mt-4 divide-y divide-border border-y border-border">
              {closedJobs.slice(0, 6).map((job) => (
                <JobListRow key={job.ref} job={mapApiJobToJob(job) as Job} headingLevel="h3" showLocation />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
