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

const PAGE_URL = "https://www.recruitmentalert.com.ng/latest-recruitment-in-nigeria";

export const Route = createFileRoute("/latest-recruitment-in-nigeria")({
  staleTime: 0,
  pendingMs: 0,
  pendingComponent: () => (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <Nav />
      <main className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6">
        <p className="text-sm text-muted-foreground">Loading latest recruitment in Nigeria…</p>
      </main>
      <Footer />
    </div>
  ),
  loader: async () => {
    const data = await fetchJobsListForSsr({
      data: { status: "open", ordering: "deadline", pageSize: 100 },
    }).catch(() => null);
    const jobs = Array.isArray(data?.results)
      ? data.results
          .map((raw: unknown) => validateAndSanitizeJob(raw))
          .filter((job: ApiJob | null): job is ApiJob => job !== null)
          .filter((job: ApiJob) => !isJobClosed(job.status, job.closing_date))
      : [];
    return { jobs };
  },
  component: LatestRecruitmentPage,
});

function LatestRecruitmentPage() {
  const { jobs } = Route.useLoaderData();
  const mappedJobs = jobs.map((j) => mapApiJobToJob(j) as Job);
  const [page, setPage] = useState(1);
  const count = mappedJobs.length;

  const itemListSchema = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Latest Recruitment in Nigeria",
    url: PAGE_URL,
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
      { "@type": "ListItem", position: 3, name: "Latest Recruitment in Nigeria", item: PAGE_URL },
    ],
  };

  const faqs = [
    {
      q: "Which recruitment is open now in Nigeria?",
      a: `There are ${count} verified open recruitment adverts on this page right now, each with its real closing date. The advert closing earliest is listed first.`,
    },
    {
      q: "Is government recruitment free in Nigeria?",
      a: "Yes. Applying for Nigerian government recruitment is free. Never pay anyone who promises you a job, a slot, or help to pass screening.",
    },
    {
      q: "How do I apply for the latest recruitment?",
      a: "Open the advert you want, read who can apply and what to submit, then use the official application link at the end of that page. Apply only on the official portal named in the advert.",
    },
    {
      q: "How will I know when a new recruitment opens?",
      a: "Save a keyword alert on this page or join the RecruitmentAlert Telegram channel. You get told when a new verified advert is published.",
    },
  ];

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <SeoHead
        title="Latest Recruitment in Nigeria 2026: Open Jobs and Closing Dates | RecruitmentAlert"
        description={`Latest recruitment in Nigeria: ${count} verified open government, university and healthcare jobs with real closing dates and official application links. Updated as new adverts open.`}
        canonicalUrl="/latest-recruitment-in-nigeria"
        jsonLd={[itemListSchema, breadcrumbSchema, faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6 sm:py-12">
          <Breadcrumb
            items={[
              { label: "Home", to: "/" },
              { label: "Jobs", to: "/jobs" },
              { label: "Latest recruitment in Nigeria" },
            ]}
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Open now
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2rem,6vw,3.5rem)] font-bold leading-[1.06] tracking-tight">
            Latest recruitment in Nigeria
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Every verified recruitment advert that is open right now, from federal and state
            government, universities and healthcare. Each listing shows the real closing date
            from the official advert, and the advert closing earliest comes first.
          </p>
          <p className="mt-3 text-sm font-semibold text-foreground">
            {count} open {count === 1 ? "advert" : "adverts"} right now. Government recruitment
            is free. Never pay anyone for a job.
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            <Link
              to="/closing-soon"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Jobs closing soon <span aria-hidden="true" className="ml-1">›</span>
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

        <section
          className="mx-auto w-full max-w-[1184px] px-4 pb-12 sm:px-6"
          aria-labelledby="latest-recruitment-list"
        >
          <h2 id="latest-recruitment-list" className="text-2xl font-bold tracking-tight">
            Open recruitment, earliest closing date first
          </h2>
          {mappedJobs.length > 0 ? (
            <div className="mt-4 divide-y divide-border border-y border-border">
              {pageSlice(mappedJobs, page, 20).map((job) => (
                <JobListRow key={job.id} job={job} headingLevel="h3" showLocation />
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] border border-border/70 bg-muted px-5 py-6 dark:bg-card">
              <p className="font-semibold text-foreground">
                No verified recruitment is open right now.
              </p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                Save a keyword alert below so you hear first when a new advert opens.
              </p>
              <div className="mt-4">
                <KeywordSubscriptionForm queryText="all openings" headline="" description="" />
              </div>
            </div>
          )}
                  <Pagination label="Latest recruitment pagination" itemLabel="jobs" page={page} total={mappedJobs.length} pageSize={20} onPageChange={setPage} />
        </section>

        <section
          className="mx-auto w-full max-w-[1184px] px-4 pb-14 sm:px-6"
          aria-labelledby="latest-recruitment-faq"
        >
          <h2 id="latest-recruitment-faq" className="text-2xl font-bold tracking-tight">
            Questions people ask
          </h2>
          <div className="mt-4 divide-y divide-border border-y border-border">
            {faqs.map((f) => (
              <div key={f.q} className="py-4">
                <h3 className="text-base font-semibold text-foreground">{f.q}</h3>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                  {f.a}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-6 max-w-2xl">
            <KeywordSubscriptionForm
              queryText="all openings"
              headline="Get told when new recruitment opens"
              description="Save a free keyword alert. We tell you when a new verified advert matches."
            />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
