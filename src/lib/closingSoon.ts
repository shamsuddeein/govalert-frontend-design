import { isJobClosed } from "./formatDate";

export interface ClosingSoonCandidate {
  status?: string | null;
  closingDate?: string | null;
}

/**
 * Homepage "Closing soon" selection: open jobs with a real ISO closing
 * date, soonest first. A job closing today (Africa/Lagos) is still open
 * and must appear; only dates before today drop out. Regression guard
 * for 2026-12-18, when the section was suspected of skipping the jobs
 * closing that day and on 20 Dec.
 */
export function selectClosingSoonJobs<T extends ClosingSoonCandidate>(
  jobs: T[],
  limit = 3,
): T[] {
  return jobs
    .filter(
      (j) =>
        !isJobClosed(j.status, j.closingDate) &&
        j.closingDate &&
        /^\d{4}-\d{2}-\d{2}/.test(j.closingDate),
    )
    .sort((a, b) => (a.closingDate || "").localeCompare(b.closingDate || ""))
    .slice(0, limit);
}
