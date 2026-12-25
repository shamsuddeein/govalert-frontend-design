import { createFileRoute } from "@tanstack/react-router";
import { SeoHubPage } from "../components/SeoHubPage";
import { validateAndSanitizeJob, type ApiAgency, type ApiJob } from "../lib/api";
import { fetchAgenciesListForSsr, fetchCmsPageForSsr, fetchAllJobsListForSsr } from "../lib/ssr-data";

export const Route = createFileRoute("/university-jobs")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => {
    const page = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    return page > 1 ? { page } : {};
  },
  loader: async () => {
    const [jobsData, agenciesData, rawCms] = await Promise.all([
      fetchAllJobsListForSsr({ data: { ordering: "deadline" } }).catch(() => null),
      fetchAgenciesListForSsr().catch(() => null),
      fetchCmsPageForSsr({ data: { pageKey: "university-jobs" } }).catch(() => null),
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
  component: UniversityJobsPage,
});

function UniversityJobsPage() {
  const { jobs, agencies, rawCms } = Route.useLoaderData();
  const { page = 1 } = Route.useSearch();
  return <SeoHubPage kind="university" jobs={jobs} agencies={agencies} rawCms={rawCms} initialPage={page} />;
}
