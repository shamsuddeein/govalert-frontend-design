import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { Breadcrumb } from "../components/Breadcrumb";
import { validateAndSanitizeJob, type ApiJob } from "../lib/api";
import { fetchJobsListForSsr } from "../lib/ssr-data";
import { getActiveStateHubs } from "../lib/stateHubs";

export const Route = createFileRoute("/jobs-by-state/")({
  loader: async () => {
    const data = await fetchJobsListForSsr({
      data: { ordering: "deadline", pageSize: 100 },
    }).catch(() => null);
    const jobs = Array.isArray(data?.results)
      ? data.results
          .map((raw: unknown) => validateAndSanitizeJob(raw))
          .filter((job: ApiJob | null): job is ApiJob => job !== null)
      : [];
    const stateHubs = getActiveStateHubs(jobs);
    return { stateHubs };
  },
  component: JobsByStateIndexPage,
});

function JobsByStateIndexPage() {
  const { stateHubs } = Route.useLoaderData();

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Jobs", item: "https://www.recruitmentalert.com.ng/jobs" },
      {
        "@type": "ListItem",
        position: 3,
        name: "Jobs by State",
        item: "https://www.recruitmentalert.com.ng/jobs-by-state",
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <SeoHead
        title="Government Jobs by State in Nigeria 2026 | RecruitmentAlert"
        description="Browse Nigerian states that currently have open verified government, university and healthcare recruitment listings."
        canonicalUrl="/jobs-by-state"
        noindexFollow={stateHubs.length === 0}
        jsonLd={breadcrumbSchema}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <section className="mx-auto w-full max-w-[1184px] px-4 py-10 sm:px-6 sm:py-12">
          <Breadcrumb
            items={[
              { label: "Home", to: "/" },
              { label: "Jobs", to: "/jobs" },
              { label: "Jobs by state" },
            ]}
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
            Active states
          </p>
          <h1 className="mt-2 max-w-3xl text-[clamp(2rem,6vw,3.5rem)] font-bold leading-[1.06] tracking-tight">
            Jobs by state
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Only states with live open adverts appear here. Federal and nationwide exercises are listed across the main{" "}
            <Link to="/jobs" className="font-semibold text-primary hover:underline underline-offset-4">
              all jobs page
            </Link>
            .
          </p>
          <div className="mt-5 flex flex-wrap gap-x-6 gap-y-1">
            <Link
              to="/jobs"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              All open jobs (including Federal) <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link
              to="/closing-soon"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Closing soon <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </section>

        <section className="mx-auto w-full max-w-[1184px] px-4 pb-14 sm:px-6" aria-labelledby="active-states-heading">
          <h2 id="active-states-heading" className="text-2xl font-bold tracking-tight">
            States with open jobs right now ({stateHubs.length})
          </h2>
          {stateHubs.length > 0 ? (
            <div className="mt-4 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3 border-b border-border">
              {stateHubs.map((hub) => (
                <Link
                  key={hub.slug}
                  to="/jobs-by-state/$state"
                  params={{ state: hub.slug }}
                  className="group flex min-h-[60px] items-center justify-between gap-4 border-t border-border py-3.5"
                >
                  <span className="min-w-0">
                    <span className="block text-[16px] font-bold text-foreground group-hover:text-primary group-hover:underline underline-offset-4">
                      {hub.name === "FCT" ? "FCT (Abuja)" : `${hub.name} State`}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {hub.openCount} open {hub.openCount === 1 ? "advert" : "adverts"}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-primary font-semibold shrink-0">›</span>
                </Link>
              ))}
            </div>
          ) : (
            <div className="mt-4 rounded-[16px] border border-border/70 bg-muted px-5 py-6 dark:bg-card">
              <p className="font-semibold text-foreground">No state-specific open adverts are active right now.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Current openings are federal or nationwide. View all open adverts on the main jobs directory.
              </p>
            </div>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
