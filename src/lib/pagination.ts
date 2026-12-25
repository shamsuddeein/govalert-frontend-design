export function totalPagesFor(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  const size = Math.max(1, Math.floor(pageSize) || 1);
  return Math.max(1, Math.ceil(total / size));
}

export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = totalPagesFor(total, pageSize);
  const value = Math.floor(page) || 1;
  return Math.min(pages, Math.max(1, value));
}

export function pageSlice<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const current = clampPage(page, items.length, size);
  return items.slice((current - 1) * size, current * size);
}

export function pageRange(total: number, page: number, pageSize: number): { from: number; to: number } {
  if (!Number.isFinite(total) || total <= 0) return { from: 0, to: 0 };
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const current = clampPage(page, total, size);
  return { from: (current - 1) * size + 1, to: Math.min(total, current * size) };
}

export function windowedPages(current: number, totalPages: number): Array<number | "ellipsis"> {
  const total = Math.max(1, Math.floor(totalPages) || 1);
  const page = Math.min(total, Math.max(1, Math.floor(current) || 1));
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "ellipsis"> = [1];
  const start = page <= 3 ? 2 : page >= total - 2 ? total - 2 : page - 1;
  const end = page <= 3 ? 3 : page >= total - 2 ? total - 1 : page + 1;
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

/** Public Jobs directory page size from site.jobs_per_page (6-50, fallback 20). */
export function resolveJobsPerPage(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return 20;
  return Math.min(50, Math.max(6, Math.floor(n)));
}

/**
 * Canonical for /jobs: unfiltered pages self-canonicalise (?page=N) so
 * crawlers can discover deeper listings; any filter/search/sort variant
 * canonicalises to plain /jobs to avoid duplicate filtered indexes.
 */
export function jobsCanonicalPath(search: {
  q?: string; agency?: string; category?: string; state?: string;
  status?: string; sort?: string; page?: number;
}): string {
  const filtered = Boolean(
    search.q || search.agency || search.category || search.state ||
    search.status || (search.sort && search.sort !== "deadline"),
  );
  const page = Math.floor(search.page || 1);
  if (filtered || !Number.isFinite(page) || page <= 1) return "/jobs";
  return `/jobs?page=${page}`;
}

/** Crawlable href for an unfiltered blog listing page. */
export function blogPageHref(page: number): string {
  const value = Math.floor(page);
  return !Number.isFinite(value) || value <= 1 ? "/blog" : `/blog?page=${value}`;
}

/**
 * Canonical for /blog: unfiltered pages self-canonicalise (?page=N) so
 * crawlers can discover older guides; client search/category filters
 * canonicalise to plain /blog and never create indexable filter URLs.
 */
export function blogCanonicalPath(page: number, filtered = false): string {
  return filtered ? "/blog" : blogPageHref(page);
}

/**
 * Collect every page of a {results,count} list endpoint. Stops on an
 * empty/short page or when count is reached; maxPages is a runaway guard
 * only (default 100 pages), never a silent product cap at current scale.
 */
export async function collectPagedResults<T>(
  fetchPage: (page: number) => Promise<{ results: T[]; count?: number } | null>,
  pageSize: number,
  maxPages = 100,
): Promise<{ results: T[]; count: number } | null> {
  const first = await fetchPage(1);
  if (!first || !Array.isArray(first.results)) return null;
  const results = [...first.results];
  const count = typeof first.count === "number" ? first.count : results.length;
  let page = 2;
  while (results.length < count && page <= maxPages) {
    const next = await fetchPage(page);
    if (!next || !Array.isArray(next.results) || next.results.length === 0) break;
    results.push(...next.results);
    if (next.results.length < pageSize) break;
    page += 1;
  }
  return { results, count };
}
