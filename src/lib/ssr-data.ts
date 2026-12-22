import { createServerFn } from "@tanstack/react-start";
import { cleanVisibleValue } from "./cleanCopy";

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

export function redactPreviewTokenFromLog(input: unknown): string {
  const text =
    input instanceof Error
      ? input.stack || input.message
      : typeof input === "string"
        ? input
        : String(input ?? "");
  return text
    .replace(/([?&]preview_token=)[^&\s"'`]+/gi, "$1[REDACTED]")
    .replace(/(%3Fpreview_token%3D|%26preview_token%3D)[^%\s"'`&]+/gi, "$1[REDACTED]");
}

async function callApi(path: string): Promise<Record<string, any> | null> {
  try {
    const { handleApiRequest } = await import("../../server/api");
    const response = await handleApiRequest(
      new Request(`https://www.recruitmentalert.com.ng${path}`, { method: "GET" }),
    );
    if (!response || response.status !== 200) return null;
    const data = (await response.json()) as Record<string, any>;
    return data && typeof data === "object" ? cleanVisibleValue(data) : null;
  } catch (error) {
    console.warn(`SSR data load failed for ${redactPreviewTokenFromLog(path)}:`, redactPreviewTokenFromLog(error));
    return null;
  }
}

export const fetchJobDetailForSsr = createServerFn({ method: "GET" })
  .validator((data: { ref: string; previewToken?: string }) => ({
    ref: String(data?.ref ?? ""),
    previewToken: data?.previewToken ? String(data.previewToken) : "",
  }))
  .handler(async ({ data }) => {
    const ref = data.ref;
    if (!ref) return null;
    const qs = data.previewToken ? `?preview_token=${encodeURIComponent(data.previewToken)}` : "";
    return callApi(`/api/v1/jobs/${encodeURIComponent(ref)}${qs}`);
  });

export const fetchJobVerificationForSsr = createServerFn({ method: "GET" })
  .validator((data: { ref: string }) => ({ ref: String(data?.ref ?? "") }))
  .handler(async ({ data }) => {
    const ref = data.ref;
    if (!ref) return null;
    return callApi(`/api/v1/jobs/${encodeURIComponent(ref)}/verification`);
  });

export const fetchBlogPostForSsr = createServerFn({ method: "GET" })
  .validator((data: { slug: string; previewToken?: string }) => ({
    slug: String(data?.slug ?? ""),
    previewToken: data?.previewToken ? String(data.previewToken) : "",
  }))
  .handler(async ({ data }) => {
    const slug = data.slug;
    if (!slug) return null;
    const qs = data.previewToken ? `?preview_token=${encodeURIComponent(data.previewToken)}` : "";
    return callApi(`/api/v1/blog/${encodeURIComponent(slug)}${qs}`);
  });

export const fetchAgencyDetailForSsr = createServerFn({ method: "GET" })
  .validator((data: { key: string }) => ({ key: String(data?.key ?? "") }))
  .handler(async ({ data }) => {
    const key = data.key;
    if (!key) return null;
    return callApi(`/api/v1/agencies/${encodeURIComponent(key)}`);
  });

export const fetchAgencyJobsForSsr = createServerFn({ method: "GET" })
  .validator((data: { agency: string }) => ({ agency: String(data?.agency ?? "") }))
  .handler(async ({ data }) => {
    const agency = data.agency;
    if (!agency) return null;
    return callApi(`/api/v1/jobs?agency=${encodeURIComponent(agency)}&page_size=100`);
  });

// List pages get the same treatment: the homepage, /jobs and /agencies
// used to ship empty shells (zero job/agency links, and /agencies even
// rendered "0 Federal Agencies") until the client fetch landed. These
// return the exact { results, count } shape the client list fetches
// receive; a null return means the loader hands over nothing and the
// page falls back to its existing client fetch.
export const fetchJobsListForSsr = createServerFn({ method: "GET" })
  .validator(
    (data?: {
      search?: string;
      agency?: string;
      category?: string;
      location?: string;
      status?: string;
      ordering?: string;
      page?: number;
      pageSize?: number;
    }) => ({
      search: String(data?.search ?? "").trim().slice(0, 100),
      agency: String(data?.agency ?? "").trim().slice(0, 80),
      category: String(data?.category ?? "").trim().slice(0, 80),
      location: String(data?.location ?? "").trim().slice(0, 80),
      status: String(data?.status ?? "").trim().slice(0, 40),
      ordering: String(data?.ordering ?? "").trim().slice(0, 40),
      page: Math.max(1, Number(data?.page) || 1),
      pageSize: Math.min(100, Math.max(1, Number(data?.pageSize) || 100)),
    }),
  )
  .handler(async ({ data }) => {
    const qs = new URLSearchParams({
      page_size: String(data.pageSize),
      page: String(data.page),
    });
    if (data.search) qs.set("search", data.search);
    if (data.agency) qs.set("agency", data.agency);
    if (data.category) qs.set("category", data.category);
    if (data.location) qs.set("location", data.location);
    if (data.status) qs.set("status", data.status);
    if (data.ordering) qs.set("ordering", data.ordering);
    return callApi(`/api/v1/jobs?${qs.toString()}`);
  });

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

export const fetchCmsPageForSsr = createServerFn({ method: "GET" })
  .validator((data: { pageKey: string }) => ({ pageKey: String(data?.pageKey ?? "").trim() }))
  .handler(async ({ data }) => {
    const key = data.pageKey;
    if (!key) return null;
    return callApi(`/api/v1/cms/${encodeURIComponent(key)}`);
  });

export const fetchSiteChromeForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    return callApi(`/api/v1/cms/site_chrome`);
  },
);

export const fetchInstitutionsForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    return callApi(`/api/v1/institutions?page=1&page_size=50`);
  },
);

export const fetchPublicSeoVerificationForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    try {
      const [{ client }, { getPublicSeoVerification }] = await Promise.all([
        import("../../db/index"),
        import("../../server/seo-cover-service"),
      ]);
      return await getPublicSeoVerification(client);
    } catch {
      return {
        google: "kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk",
        bing: String(process.env.VITE_BING_SITE_VERIFICATION || "").trim(),
      };
    }
  },
);

export const fetchTaxonomiesForSsr = createServerFn({ method: "GET" })
  .validator((data?: { type?: string }) => ({
    type: String(data?.type ?? "").trim(),
  }))
  .handler(async ({ data }) => {
    try {
      const [{ client }, { getPublicTaxonomiesReadOnly }] = await Promise.all([
        import("../../db/index"),
        import("../../server/institutions-taxonomies-service"),
      ]);
      return await getPublicTaxonomiesReadOnly(client, { type: data.type || null });
    } catch {
      return [];
    }
  });
