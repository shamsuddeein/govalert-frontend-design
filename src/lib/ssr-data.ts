import { createServerFn } from "@tanstack/react-start";

// Server-side data loading for public pages.
//
// Pages used to fetch everything in useEffect, so the HTML the
// server sent contained no <title>, no meta description, no JSON-LD and
// none of the page content — crawlers and link previews that do not run
// JavaScript saw an empty shell. These server functions run the site's
// own API handler in-process during SSR (the same handler src/server.ts
// routes /api/ traffic to), so route loaders can hand each page its data
// before first render: no extra network hop, no duplicated query logic,
// and the exact same response shape the client fetch receives.

async function callApi(path: string): Promise<Record<string, any> | null> {
  try {
    const { handleApiRequest } = await import("../../server/api");
    const response = await handleApiRequest(
      new Request(`https://www.recruitmentalert.com.ng${path}`, { method: "GET" }),
    );
    if (!response || response.status !== 200) return null;
    const data = (await response.json()) as Record<string, any>;
    return data && typeof data === "object" ? data : null;
  } catch (error) {
    console.warn(`SSR data load failed for ${path}:`, error);
    return null;
  }
}

export const fetchJobDetailForSsr = createServerFn({ method: "GET" }).handler(
  async ({ data }) => {
    const ref = String((data as { ref?: string } | undefined)?.ref ?? "");
    if (!ref) return null;
    return callApi(`/api/v1/jobs/${encodeURIComponent(ref)}`);
  },
);

export const fetchBlogPostForSsr = createServerFn({ method: "GET" }).handler(
  async ({ data }) => {
    const slug = String((data as { slug?: string } | undefined)?.slug ?? "");
    if (!slug) return null;
    return callApi(`/api/v1/blog/${encodeURIComponent(slug)}`);
  },
);

export const fetchAgencyDetailForSsr = createServerFn({ method: "GET" }).handler(
  async ({ data }) => {
    const key = String((data as { key?: string } | undefined)?.key ?? "");
    if (!key) return null;
    return callApi(`/api/v1/agencies/${encodeURIComponent(key)}`);
  },
);

export const fetchAgencyJobsForSsr = createServerFn({ method: "GET" }).handler(
  async ({ data }) => {
    const agency = String((data as { agency?: string } | undefined)?.agency ?? "");
    if (!agency) return null;
    return callApi(`/api/v1/jobs?agency=${encodeURIComponent(agency)}&page_size=100`);
  },
);

// List pages get the same treatment: the homepage, /jobs and /agencies
// used to ship empty shells (zero job/agency links, and /agencies even
// rendered "0 Federal Agencies") until the client fetch landed. These
// return the exact { results, count } shape the client list fetches
// receive; a null return means the loader hands over nothing and the
// page falls back to its existing client fetch.
export const fetchJobsListForSsr = createServerFn({ method: "GET" }).handler(
  async ({ data }) => {
    const search = String((data as { search?: string } | undefined)?.search ?? "").trim().slice(0, 100);
    const pageSize = Math.min(100, Math.max(1, Number((data as { pageSize?: number } | undefined)?.pageSize) || 100));
    const qs = new URLSearchParams({ page_size: String(pageSize) });
    if (search) qs.set("search", search);
    return callApi(`/api/v1/jobs?${qs.toString()}`);
  },
);

export const fetchAgenciesListForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    return callApi(`/api/v1/agencies`);
  },
);

export const fetchBlogListForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    return callApi(`/api/v1/blog/`);
  },
);
