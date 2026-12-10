import { createServerFn } from "@tanstack/react-start";

// Server-side data loading for public detail pages.
//
// Detail pages used to fetch everything in useEffect, so the HTML the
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
