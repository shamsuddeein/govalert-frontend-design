import { createServerFn } from "@tanstack/react-start";
import { cleanVisibleValue } from "./cleanCopy";
import { collectPagedResults } from "./pagination";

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
    if (data.previewToken) {
      const qs = `?preview_token=${encodeURIComponent(data.previewToken)}`;
      return callApi(`/api/v1/blog/${encodeURIComponent(slug)}${qs}`);
    }

    // Phase 5 cutover stage 1 (24 Dec 2026): blog content is DB-only.
    // Parity was READY_FOR_CUTOVER and the first full encrypted backup
    // was uploaded before this static-registry merge was removed.
    const [{ BLOG_SLUG_REDIRECTS }, { formatBlogDate }, { formatReadTime }, dbDetail, dbList] =
      await Promise.all([
        import("./blogSlugRedirects"),
        import("./formatDate"),
        import("./readTime"),
        callApi(`/api/v1/blog/${encodeURIComponent(slug)}`),
        callApi(`/api/v1/blog/`),
      ]);

    let resolvedPost: Record<string, any> | null = null;
    if (dbDetail && dbDetail.title) {
      const contentText = String(dbDetail.body || dbDetail.content || "");
      const category = String(dbDetail.category || "recruitment");
      resolvedPost = {
        ...dbDetail,
        slug: dbDetail.slug || slug,
        meta_description: dbDetail.metaDescription || dbDetail.meta_description || dbDetail.excerpt || "",
        date: formatBlogDate(
          dbDetail.publishedDate || dbDetail.published_date || dbDetail.createdAt || dbDetail.created_at,
          "",
        ),
        published_date:
          dbDetail.publishedDate || dbDetail.published_date || dbDetail.createdAt || dbDetail.created_at,
        readTime: dbDetail.readTime || dbDetail.read_time || formatReadTime(contentText),
        category,
        category_display:
          dbDetail.category_display || (category.toLowerCase().includes("tech") ? "Tech Guides" : "Recruitment Guides"),
        content: contentText,
      };
    }

    if (!resolvedPost) return null;

    const dbResults = Array.isArray(dbList?.results) ? dbList.results : [];
    const seen = new Set<string>();
    const pool: Array<Record<string, any>> = [];
    const addCandidate = (p: Record<string, any>, isStatic: boolean) => {
      const rawSlug = String(p.slug || "");
      const canonical = BLOG_SLUG_REDIRECTS[rawSlug] ?? rawSlug;
      if (!canonical || canonical === resolvedPost!.slug || seen.has(canonical)) return;
      seen.add(canonical);
      const cat = String(p.category || "recruitment");
      const isTech =
        cat.toLowerCase().includes("tech") ||
        canonical === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included";
      const readTime =
        p.readTime ||
        p.read_time ||
        (typeof p.readingTime === "number" ? `${p.readingTime} min read` : undefined) ||
        formatReadTime(String(p.content || p.body || ""));
      pool.push({
        id: typeof p.id === "number" ? p.id : undefined,
        slug: canonical,
        title: String(p.title || canonical),
        excerpt: String(p.excerpt || ""),
        meta_description: p.meta_description || p.metaDescription,
        date: isStatic
          ? String(p.date || "")
          : formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, ""),
        published_date: p.publishedDate || p.published_date || p.createdAt || p.created_at,
        created_at: p.createdAt || p.created_at,
        readTime,
        author: String(p.author || "Shamsuddeen Yusuf"),
        category: isTech ? "tech" : cat,
        category_display: isTech ? "Tech Guides" : "Recruitment Guides",
        content: "",
      });
    };

    for (const r of dbResults) addCandidate(r, false);

    const STOP = new Set([
      "the", "and", "for", "with", "your", "you", "how", "what", "when",
      "from", "that", "this", "are", "into", "nigeria", "nigerian", "recruitment", "jobs", "job", "guide", "guides",
    ]);
    const tokens = (str: string) =>
      new Set(
        str
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, " ")
          .split(/[\s-]+/)
          .filter((w) => w.length > 3 && !STOP.has(w)),
      );
    const isTechPost = (p: Record<string, any>) =>
      String(p.category || "").toLowerCase().includes("tech") ||
      p.slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included";
    const curTokens = tokens(`${resolvedPost.title} ${resolvedPost.excerpt || ""} ${String(resolvedPost.slug).replace(/-/g, " ")}`);

    const relatedPosts = pool
      .map((p) => {
        let score = 0;
        if (isTechPost(p) === isTechPost(resolvedPost!)) score += 2;
        if (p.category_display && resolvedPost!.category_display && p.category_display === resolvedPost!.category_display) {
          score += 4;
        }
        if ((p.category || "") === (resolvedPost!.category || "")) score += 2;
        for (const w of tokens(`${p.title} ${p.excerpt || ""} ${String(p.slug).replace(/-/g, " ")}`)) {
          if (curTokens.has(w)) score += 1;
        }
        const when = Date.parse(String(p.published_date || p.created_at || p.date || ""));
        return { p, score, when: Number.isNaN(when) ? 0 : when };
      })
      .sort((a, b) => b.score - a.score || b.when - a.when)
      .slice(0, 3)
      .map((x) => x.p);

    return cleanVisibleValue({
      ...resolvedPost,
      _related_posts: relatedPosts,
    });
  });

export const fetchAgencyDetailForSsr = createServerFn({ method: "GET" })
  .validator((data: { key: string }) => ({ key: String(data?.key ?? "") }))
  .handler(async ({ data }) => {
    const key = data.key;
    if (!key) return null;
    const raw = await callApi(`/api/v1/agencies/${encodeURIComponent(key)}`);
    if (raw) {
      if (!raw.status_hub_disabled) {
        // DB-only status hub (cutover stage 1). The static registry
        // below remains only for NASIMS, which has no DB agency row yet.
        return {
          ...raw,
          status_hub: raw.status_hub ?? null,
          related_status_links: raw.related_status_links ?? [],
        };
      }
      return raw;
    }

    return null;
  });

export const fetchAgencyJobsForSsr = createServerFn({ method: "GET" })
  .validator((data: { agency: string }) => ({ agency: String(data?.agency ?? "") }))
  .handler(async ({ data }) => {
    const agency = data.agency;
    if (!agency) return null;
    // Every page, not just the first 100: an agency with more than 100
    // listings must not silently lose the rest (UI paginates at 20 with
    // the accurate total from count).
    const collected = await collectPagedResults(
      (page) =>
        callApi(
          `/api/v1/jobs?agency=${encodeURIComponent(agency)}&page_size=100&page=${page}`,
        ) as Promise<{ results: Record<string, any>[]; count?: number } | null>,
      100,
    );
    return collected;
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

/**
 * All matching jobs across every API page (server-side filters applied
 * before slicing in /api/v1/jobs). Hub pages that filter further in
 * memory (healthcare/university/state) and latest/closing-soon must use
 * this so listings past the first 100 are never silently dropped and
 * counts stay accurate. In-process callApi hits the cached jobs base,
 * so extra pages do not re-query Turso.
 */
export const fetchAllJobsListForSsr = createServerFn({ method: "GET" })
  .validator(
    (data?: {
      search?: string;
      agency?: string;
      category?: string;
      location?: string;
      status?: string;
      ordering?: string;
    }) => ({
      search: String(data?.search ?? "").trim().slice(0, 100),
      agency: String(data?.agency ?? "").trim().slice(0, 80),
      category: String(data?.category ?? "").trim().slice(0, 80),
      location: String(data?.location ?? "").trim().slice(0, 80),
      status: String(data?.status ?? "").trim().slice(0, 40),
      ordering: String(data?.ordering ?? "").trim().slice(0, 40),
    }),
  )
  .handler(async ({ data }) => {
    const collected = await collectPagedResults(
      (page) => {
        const qs = new URLSearchParams({ page_size: "100", page: String(page) });
        if (data.search) qs.set("search", data.search);
        if (data.agency) qs.set("agency", data.agency);
        if (data.category) qs.set("category", data.category);
        if (data.location) qs.set("location", data.location);
        if (data.status) qs.set("status", data.status);
        if (data.ordering) qs.set("ordering", data.ordering);
        return callApi(`/api/v1/jobs?${qs.toString()}`) as Promise<{
          results: Record<string, any>[];
          count?: number;
        } | null>;
      },
      100,
    );
    return collected;
  });

export const fetchAgenciesListForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    return callApi(`/api/v1/agencies`);
  },
);

export const fetchBlogListForSsr = createServerFn({ method: "GET" }).handler(
  async () => {
    const [dbRes, { BLOG_SLUG_REDIRECTS }, { formatReadTime }, { formatBlogDate }] =
      await Promise.all([
        callApi(`/api/v1/blog/`),
        import("./blogSlugRedirects"),
        import("./readTime"),
        import("./formatDate"),
      ]);

    const dbResults = Array.isArray(dbRes?.results) ? dbRes.results : [];
    const bySlug = new Map<string, Record<string, any>>();

    for (const p of dbResults) {
      const rawSlug = String(p?.slug || "");
      const slug = BLOG_SLUG_REDIRECTS[rawSlug] ?? rawSlug;
      if (!slug) continue;
      const isCanonical = rawSlug === slug;
      const existing = bySlug.get(slug);
      if (existing && existing._isCanonical && !isCanonical) continue;

      const catRaw = String(p.category || "");
      const isTech =
        slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included" ||
        catRaw.toLowerCase().includes("tech");
      const readTime =
        p.readTime ||
        p.read_time ||
        (typeof p.readingTime === "number" ? `${p.readingTime} min read` : undefined) ||
        formatReadTime(String(p.body || p.content || ""));

      bySlug.set(slug, {
        id: p.id,
        slug,
        title: p.title || slug,
        excerpt: p.excerpt || "",
        metaDescription: p.metaDescription || p.meta_description,
        publishedDate: p.publishedDate || p.published_date || p.createdAt || p.created_at,
        date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, ""),
        readTime,
        author: p.author || "Shamsuddeen Yusuf",
        category: isTech ? "tech" : "recruitment",
        category_display: isTech ? "Tech Guides" : "Recruitment Guides",
        coverImageUrl: p.coverImageUrl || p.cover_image_url || p.coverImage || p.cover_image || undefined,
        _isCanonical: isCanonical,
      });
    }

    const merged = Array.from(bySlug.values())
      .map(({ _isCanonical, ...rest }) => rest)
      .sort((a, b) => {
        const ta = Date.parse(String(a.publishedDate || a.date || ""));
        const tb = Date.parse(String(b.publishedDate || b.date || ""));
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
      });

    return { results: merged, count: merged.length };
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
    return callApi(`/api/v1/site-config`);
  },
);

export const fetchInstitutionsForSsr = createServerFn({ method: "GET" })
  .validator((data?: { q?: string; category?: string; state?: string; page?: number }) => ({
    q: String(data?.q ?? "").slice(0, 100),
    category: String(data?.category ?? "").slice(0, 80),
    state: String(data?.state ?? "").slice(0, 80),
    page: Math.max(1, Math.floor(Number(data?.page ?? 1)) || 1),
  }))
  .handler(async ({ data }) => {
    const params = new URLSearchParams({ page: String(data.page), page_size: "50" });
    if (data.q) params.set("search", data.q);
    if (data.category) params.set("category", data.category);
    if (data.state) params.set("state", data.state);
    return callApi(`/api/v1/institutions?${params.toString()}`);
  });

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
