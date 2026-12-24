import { createFileRoute, Link } from "@tanstack/react-router";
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
import { fetchJobsListForSsr } from "../lib/ssr-data";
import { useState } from "react";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";

export const Route = createFileRoute("/closing-soon")({
  // Never show the previous page (e.g. Closed-filtered /jobs) under the
  // /closing-soon URL while the loader runs.
  staleTime: 0,
  pendingMs: 0,
  pendingComponent: () => (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <Nav />
      <main className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6">
        <p className="text-sm text-muted-foreground">Loading jobs closing soon…</p>
      </main>
      <Footer />
    </div>
  ),
  loader: async () => {
    const data = await fetchJobsListForSsr({
      data: { status: "closing_soon", ordering: "deadline", pageSize: 100 },
    }).catch(() => null);
    const jobs = Array.isArray(data?.results)
      ? data.results
          .map((raw: unknown) => validateAndSanitizeJob(raw))
          .filter((job: ApiJob | null): job is ApiJob => job !== null)
          .filter((job: ApiJob) => !isJobClosed(job.status, job.closing_date))
      : [];
    return { jobs };
  },
  component: ClosingSoonPage,
});

function ClosingSoonPage() {
  const { jobs } = Route.useLoaderData();
  const mappedJobs = jobs.map((j) => mapApiJobToJob(j) as Job);
  const [page, setPage] = useState(1);

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Government Jobs Closing Soon in Nigeria",
    url: "https://www.recruitmentalert.com.ng/closing-soon",
    numberOfItems: jobs.length,
    itemListElement: jobs.map((job, index) => ({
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
        name: "Closing Soon",
        item: "https://www.recruitmentalert.com.ng/closing-soon",
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <SeoHead
        title="Jobs Closing Soon in Nigeria 2026 | RecruitmentAlert"
        description="Open Nigerian government, university and healthcare jobs with upcoming closing dates, sorted by earliest deadline first in Nigeria time (Africa/Lagos)."
        canonicalUrl="/closing-soon"
        jsonLd={[itemListSchema, breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6 sm:py-12">
          <Breadcrumb
            items={[
              { label: "Home", to: "/" },
              { label: "Jobs", to: "/jobs" },
              { label: "Closing soon" },
            ]}
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Deadlines
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2rem,6vw,3.5rem)] font-bold leading-[1.06] tracking-tight">
            Jobs closing soon
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Open recruitment adverts with upcoming closing dates in Nigerian time (Africa/Lagos). The exercise closing earliest is always listed first.
          </p>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {mappedJobs.length} open {mappedJobs.length === 1 ? "advert" : "adverts"} closing within the active window.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            <Link
              to="/jobs"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Browse all open jobs <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/jobs-by-state"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Jobs by state <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/telegram"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
            >
              Telegram alerts <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1184px] px-4 pb-12 sm:px-6" aria-labelledby="closing-soon-list">
          <h2 id="closing-soon-list" className="text-2xl font-bold tracking-tight">
            Sorted by earliest closing date
          </h2>
          {mappedJobs.length > 0 ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {pageSlice(mappedJobs, page, 20).map((job) => (
                <JobListRow key={job.id} job={job} headingLevel="h3" showLocation />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] border border-border/70 bg-muted px-5 py-6 dark:bg-card">
              <p className="font-semibold text-foreground">No verified jobs are within the immediate closing window right now.</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                You can still browse all open adverts, or save a keyword alert below so you do not miss a new closing date.
              </p>
              <div className="mt-4">
                <KeywordSubscriptionForm queryText="all openings" headline="" description="" />
              </div>
            </div>
          )}
                  <Pagination label="Closing soon pagination" itemLabel="jobs" page={page} total={mappedJobs.length} pageSize={20} onPageChange={setPage} />
        </section>
      </main>
      <Footer />
    </div>
  );
}
