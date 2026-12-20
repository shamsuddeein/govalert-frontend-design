import { createFileRoute } from "@tanstack/react-router";
import { SeoHubPage } from "../components/SeoHubPage";
import { validateAndSanitizeJob, type ApiAgency, type ApiJob } from "../lib/api";
import { fetchAgenciesListForSsr, fetchCmsPageForSsr, fetchJobsListForSsr } from "../lib/ssr-data";

export const Route = createFileRoute("/healthcare-jobs")({
  loader: async () => {
    const [jobsData, agenciesData, rawCms] = await Promise.all([
      fetchJobsListForSsr({ data: { ordering: "deadline", pageSize: 100 } }).catch(() => null),
      fetchAgenciesListForSsr().catch(() => null),
      fetchCmsPageForSsr({ data: { pageKey: "healthcare-jobs" } }).catch(() => null),
    ]);
    const jobs = Array.isArray(jobsData?.results)
      ? jobsData.results
          .map((raw: unknown) => validateAndSanitizeJob(raw))
          .filter((job: ApiJob | null): job is ApiJob => job !== null)
      : [];
    const agencies = Array.isArray(agenciesData?.results)
      ? (agenciesData.results as ApiAgency[])
      : [];
    return { jobs, agencies, rawCms };
  },
  component: HealthcareJobsPage,
});

function HealthcareJobsPage() {
  const { jobs, agencies, rawCms } = Route.useLoaderData();
  return <SeoHubPage kind="healthcare" jobs={jobs} agencies={agencies} rawCms={rawCms} />;
}
