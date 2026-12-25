import { createFileRoute, Link, notFound, redirect, useNavigate } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { Breadcrumb } from "../components/Breadcrumb";
import {
  JobListRow,
  KeywordSubscriptionForm,
  mapApiJobToJob,
  type Job,
} from "../components/jobs/JobShared";
import { validateAndSanitizeJob, type ApiJob } from "../lib/api";
import { isJobClosed } from "../lib/formatDate";
import { jobSlug } from "../lib/jobSlug";
import { fetchAllJobsListForSsr, fetchTaxonomiesForSsr } from "../lib/ssr-data";
import { useEffect, useState } from "react";
import { Pagination } from "../components/Pagination";
import { pageSlice, totalPagesFor } from "../lib/pagination";
import { jobMatchesState, stateFromSlug } from "../lib/stateHubs";

export const Route = createFileRoute("/jobs-by-state/$state")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => {
    const page = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    return page > 1 ? { page } : {};
  },
  loader: async ({ params }) => {
    if (String(params.state || "").trim().toLowerCase() === "federal") {
      throw redirect({
        to: "/jobs",
        search: { state: "Federal" } as any,
        statusCode: 301,
      });
    }
    const canonical = stateFromSlug(params.state);
    if (!canonical) throw notFound();
    if (params.state !== canonical.slug) {
      throw redirect({
        to: "/jobs-by-state/$state",
        params: { state: canonical.slug },
        statusCode: 301,
      });
    }

    const [data, stateTaxonomies] = await Promise.all([
      fetchAllJobsListForSsr({ data: { ordering: "deadline" } }).catch(() => null),
      fetchTaxonomiesForSsr({ data: { type: "state" } }).catch(() => []),
    ]);
    const jobs = Array.isArray(data?.results)
      ? data.results
          .map((raw: unknown) => validateAndSanitizeJob(raw))
          .filter((job: ApiJob | null): job is ApiJob => job !== null)
          .filter((job: ApiJob) => jobMatchesState(job, canonical.name))
      : [];

    // Do not serve empty/thin 0-job state pages.
    if (jobs.length === 0) throw notFound();

    const matchedTaxonomy = Array.isArray(stateTaxonomies)
      ? stateTaxonomies.find(
          (t: { slug?: string }) => String(t?.slug || "").toLowerCase() === canonical.slug,
        )
      : null;

    return {
      stateName: canonical.name,
      stateSlugValue: canonical.slug,
      jobs,
      taxonomySeoTitle: matchedTaxonomy?.seo_title ? String(matchedTaxonomy.seo_title) : "",
      taxonomySeoDescription: matchedTaxonomy?.seo_description ? String(matchedTaxonomy.seo_description) : "",
      taxonomyHubIntro: matchedTaxonomy?.hub_intro ? String(matchedTaxonomy.hub_intro) : "",
    };
  },
  component: JobsByStateDetailPage,
});

function JobsByStateDetailPage() {
  const {
    stateName,
    stateSlugValue,
    jobs,
    taxonomySeoTitle,
    taxonomySeoDescription,
    taxonomyHubIntro,
  } = Route.useLoaderData();
  const urlSearch = Route.useSearch();
  const navigate = useNavigate({ from: "/jobs-by-state/$state" });
  const displayState = stateName === "FCT" ? "FCT (Abuja)" : `${stateName} State`;
  const openJobs = jobs
    .filter((job) => !isJobClosed(job.status, job.closing_date))
    .map((job) => mapApiJobToJob(job) as Job);
  const [page, setPage] = useState(urlSearch.page ?? 1);
  useEffect(() => {
    setPage(urlSearch.page ?? 1);
  }, [urlSearch.page]);
  const closedJobs = jobs
    .filter((job) => isJobClosed(job.status, job.closing_date))
    .map((job) => mapApiJobToJob(job) as Job);

  const canonicalPath = `/jobs-by-state/${stateSlugValue}`;
  const totalPages = totalPagesFor(openJobs.length, 20);
  const pageHref = (targetPage: number) =>
    targetPage <= 1 ? canonicalPath : `${canonicalPath}?page=${targetPage}`;
  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Jobs in ${displayState}`,
    url: `https://www.recruitmentalert.com.ng${canonicalPath}`,
    numberOfItems: openJobs.length,
    itemListElement: openJobs.map((job, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: job.title,
      url: `https://www.recruitmentalert.com.ng/jobs/${jobSlug(job.title, job.id)}`,
    })),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Jobs by State", item: "https://www.recruitmentalert.com.ng/jobs-by-state" },
      {
        "@type": "ListItem",
        position: 3,
        name: displayState,
        item: `https://www.recruitmentalert.com.ng${canonicalPath}`,
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <SeoHead
        title={
          page > 1
            ? `${(taxonomySeoTitle || `Jobs in ${displayState} 2026 | RecruitmentAlert`).replace(/\s*\|\s*RecruitmentAlert$/i, "")} (Page ${page}) | RecruitmentAlert`
            : taxonomySeoTitle || `Jobs in ${displayState} 2026 | RecruitmentAlert`
        }
        description={
          taxonomySeoDescription ||
          `Open verified government, university and healthcare jobs in ${displayState} with official closing dates and application instructions.`
        }
        canonicalUrl={pageHref(page)}
        prevUrl={page > 1 ? pageHref(page - 1) : undefined}
        nextUrl={page < totalPages ? pageHref(page + 1) : undefined}
        noindex={openJobs.length === 0}
        jsonLd={openJobs.length > 0 ? [itemListSchema, breadcrumbSchema] : [breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6 sm:py-12">
          <Breadcrumb
            items={[
              { label: "Home", to: "/" },
              { label: "Jobs by state", to: "/jobs-by-state" },
              { label: displayState },
            ]}
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            State recruitment hub
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2rem,6vw,3.5rem)] font-bold leading-[1.06] tracking-tight">
            Jobs in {displayState}
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            {taxonomyHubIntro ||
              `Verified recruitment notices located in ${displayState}, with confirmed closing dates and direct official links at the end of each listing.`}
          </p>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {openJobs.length} open {openJobs.length === 1 ? "advert" : "adverts"} right now
            {closedJobs.length > 0 ? ` (${closedJobs.length} recently closed archived below)` : ""}.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            <Link
              to="/jobs-by-state"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Other active states <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/jobs"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              All jobs (including Federal) <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/closing-soon"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
            >
              Closing soon <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1184px] px-4 pb-10 sm:px-6" aria-labelledby="state-open-jobs">
          <h2 id="state-open-jobs" className="text-2xl font-bold tracking-tight">Open adverts in {displayState}</h2>
          {openJobs.length > 0 ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {pageSlice(openJobs, page, 20).map((job) => (
                <JobListRow key={job.id} job={job} headingLevel="h3" showLocation />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] border border-border/70 bg-muted px-5 py-6 dark:bg-card">
              <p className="font-semibold text-foreground">No open adverts in {displayState} right now.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Save an alert for {stateName} below or browse federal and nationwide jobs open now.
              </p>
              <div className="mt-4">
                <KeywordSubscriptionForm queryText={stateName} headline="" description="" />
              </div>
            </div>
          )}
                  <Pagination
                    label="State jobs pagination"
                    itemLabel="jobs"
                    page={page}
                    total={openJobs.length}
                    pageSize={20}
                    hrefForPage={pageHref}
                    onPageChange={(next) => {
                      setPage(next);
                      void navigate({ params: { state: stateSlugValue }, search: next > 1 ? { page: next } : {} });
                      if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
        </section>

        {closedJobs.length > 0 ? (
          <section className="mx-auto w-full max-w-[1184px] px-4 pb-14 sm:px-6" aria-labelledby="state-closed-jobs">
            <h2 id="state-closed-jobs" className="text-2xl font-bold tracking-tight">Recently closed in {displayState}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Closed listings stay visible for applicant reference and shortlist checks.
            </p>
            <div className="mt-4 divide-y divide-border border-y border-border">
              {closedJobs.slice(0, 6).map((job) => (
                <JobListRow key={job.id} job={job} headingLevel="h3" showLocation />
              ))}
            </div>
          </section>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
