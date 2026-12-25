import { describe, expect, it } from "vitest";
import { blogCanonicalPath, blogPageHref, clampPage, collectPagedResults, jobsCanonicalPath, pageRange, pageSlice, resolveJobsPerPage, totalPagesFor, windowedPages } from "./pagination";

describe("pagination helpers", () => {
  it("calculates pages for large admin lists", () => {
    expect(totalPagesFor(774, 50)).toBe(16);
    expect(totalPagesFor(4361, 50)).toBe(88);
    expect(totalPagesFor(0, 25)).toBe(1);
  });

  it("clamps page when filters shrink results", () => {
    expect(clampPage(99, 33, 20)).toBe(2);
    expect(clampPage(0, 33, 20)).toBe(1);
    expect(clampPage(3, 0, 20)).toBe(1);
  });

  it("slices only the current page", () => {
    const items = Array.from({ length: 774 }, (_, i) => i + 1);
    expect(pageSlice(items, 1, 50)).toHaveLength(50);
    expect(pageSlice(items, 16, 50)).toEqual(Array.from({ length: 24 }, (_, i) => 751 + i));
    expect(pageSlice(items, 99, 50)).toHaveLength(24);
  });

  it("reports visible range", () => {
    expect(pageRange(774, 16, 50)).toEqual({ from: 751, to: 774 });
    expect(pageRange(0, 1, 50)).toEqual({ from: 0, to: 0 });
  });

  it("windows page numbers", () => {
    expect(windowedPages(1, 3)).toEqual([1, 2, 3]);
    expect(windowedPages(10, 88)).toEqual([1, "ellipsis", 9, 10, 11, "ellipsis", 88]);
    expect(windowedPages(88, 88)).toEqual([1, "ellipsis", 86, 87, 88]);
  });

  it("resolves jobs_per_page with bounds and fallback", () => {
    expect(resolveJobsPerPage(20)).toBe(20);
    expect(resolveJobsPerPage(6)).toBe(6);
    expect(resolveJobsPerPage(50)).toBe(50);
    expect(resolveJobsPerPage(500)).toBe(50);
    expect(resolveJobsPerPage(1)).toBe(6);
    expect(resolveJobsPerPage("30")).toBe(30);
    expect(resolveJobsPerPage(undefined)).toBe(20);
    expect(resolveJobsPerPage("nope")).toBe(20);
  });

  it("self-canonicalises unfiltered jobs pages, filters canonicalise to /jobs", () => {
    expect(jobsCanonicalPath({})).toBe("/jobs");
    expect(jobsCanonicalPath({ page: 1 })).toBe("/jobs");
    expect(jobsCanonicalPath({ page: 2 })).toBe("/jobs?page=2");
    expect(jobsCanonicalPath({ page: 3, state: "Kaduna" })).toBe("/jobs");
    expect(jobsCanonicalPath({ page: 3, q: "nurse" })).toBe("/jobs");
    expect(jobsCanonicalPath({ page: 3, sort: "recent" })).toBe("/jobs");
    expect(jobsCanonicalPath({ page: 3, sort: "deadline" })).toBe("/jobs?page=3");
  });

  it("self-canonicalises unfiltered blog pages, filters canonicalise to /blog", () => {
    expect(blogPageHref(1)).toBe("/blog");
    expect(blogPageHref(2)).toBe("/blog?page=2");
    expect(blogPageHref(4)).toBe("/blog?page=4");
    expect(blogCanonicalPath(1)).toBe("/blog");
    expect(blogCanonicalPath(2)).toBe("/blog?page=2");
    expect(blogCanonicalPath(2, true)).toBe("/blog");
  });

  it("collects every page past the first 100 with accurate count", async () => {
    const total = 237;
    const fetchPage = async (page: number) => ({
      results: Array.from(
        { length: Math.max(0, Math.min(100, total - (page - 1) * 100)) },
        (_, i) => (page - 1) * 100 + i + 1,
      ),
      count: total,
    });
    const collected = await collectPagedResults(fetchPage, 100);
    expect(collected?.count).toBe(237);
    expect(collected?.results).toHaveLength(237);
    expect(collected?.results[236]).toBe(237);
  });

  it("collectPagedResults stops on empty page and null first page", async () => {
    expect(await collectPagedResults(async () => null, 100)).toBeNull();
    const collected = await collectPagedResults(
      async (page: number) =>
        page === 1 ? { results: [1, 2], count: 10 } : { results: [], count: 10 },
      2,
    );
    expect(collected?.results).toEqual([1, 2]);
  });
});
