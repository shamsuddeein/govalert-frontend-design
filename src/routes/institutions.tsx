import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SeoHead } from "../components/SeoHead";
import { Nav, Footer } from "../components/layout";
import {
  INSTITUTION_CATEGORIES,
  normalizeInstitutionState,
  normalizeInstitutionStates,
} from "../lib/institutions";
import { trackEvent, trackSearchTerm } from "../lib/analytics";
import { fetchCmsPageForSsr, fetchInstitutionsForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsSeoHubContent,
} from "../lib/cmsTypes";
import { DEFAULT_INSTITUTIONS_HUB_PAGE } from "../lib/cms/hubsDefaults";
import { Pagination } from "../components/Pagination";

interface InstitutionsSearch { q?: string; category?: string; state?: string; page?: number }

export const Route = createFileRoute("/institutions")({
  validateSearch: (search: Record<string, unknown>): InstitutionsSearch => {
    const out: InstitutionsSearch = {};
    const q = String(search.q ?? "").slice(0, 100);
    const category = String(search.category ?? "").slice(0, 80);
    const state = String(search.state ?? "").slice(0, 80);
    const page = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    if (q) out.q = q;
    if (category) out.category = category;
    if (state) out.state = state;
    if (page > 1) out.page = page;
    return out;
  },
  loaderDeps: ({ search }) => ({
    q: search.q ?? "",
    category: search.category ?? "",
    state: search.state ?? "",
    page: search.page ?? 1,
  }),
  loader: async ({ deps }) => {
    const [rawCms, initialData] = await Promise.all([
      fetchCmsPageForSsr({ data: { pageKey: "institutions" } }).catch(() => null),
      fetchInstitutionsForSsr({ data: deps }).catch(() => null),
    ]);
    return { rawCms, initialData };
  },
  component: InstitutionsDirectoryPage,
});

interface PublicInstitution {
  id: number;
  slug: string;
  name: string;
  abbreviation?: string | null;
  category: string;
  ownership?: string | null;
  state?: string | null;
  city?: string | null;
  official_website?: string | null;
  agency_slug?: string | null;
  institution_type?: string | null;
}

interface PublicInstitutionsPayload {
  results: PublicInstitution[];
  count: number;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  counts: Record<string, number>;
  states: string[];
}

function InstitutionsDirectoryPage() {
  const { rawCms, initialData } = Route.useLoaderData();
  const urlSearch = Route.useSearch();
  const navigate = useNavigate({ from: "/institutions" });
  const cmsPage =
    mergeCmsRecordWithBase<CmsSeoHubContent>(DEFAULT_INSTITUTIONS_HUB_PAGE, "institutions", rawCms) ??
    DEFAULT_INSTITUTIONS_HUB_PAGE;
  const nextSteps =
    Array.isArray(cmsPage.content.nextSteps) && cmsPage.content.nextSteps.length > 0
      ? cmsPage.content.nextSteps
      : DEFAULT_INSTITUTIONS_HUB_PAGE.content.nextSteps || [];
  const [data, setData] = useState<PublicInstitutionsPayload | null>(initialData as PublicInstitutionsPayload | null);
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [q, setQ] = useState(urlSearch.q ?? "");
  const [debouncedQ, setDebouncedQ] = useState(urlSearch.q ?? "");
  const [cat, setCat] = useState(urlSearch.category ?? "");
  const [state, setState] = useState(urlSearch.state ?? "");
  const [page, setPage] = useState(urlSearch.page ?? 1);
  const skipInitialMountFetchRef = useRef(Boolean(initialData));

  const firstQRef = useRef(true);
  useEffect(() => {
    if (firstQRef.current) {
      firstQRef.current = false;
      return;
    }
    const t = setTimeout(() => {
      setDebouncedQ(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const clean: InstitutionsSearch = {};
    if (debouncedQ) clean.q = debouncedQ;
    if (cat) clean.category = cat;
    if (state) clean.state = state;
    if (page > 1) clean.page = page;
    void navigate({ search: clean, replace: true });
  }, [debouncedQ, cat, state, page, navigate]);

  useEffect(() => {
    if (skipInitialMountFetchRef.current && retryKey === 0) {
      skipInitialMountFetchRef.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    params.set("page", String(page));
    params.set("page_size", "50");
    if (debouncedQ) params.set("search", debouncedQ);
    if (cat) params.set("category", cat);
    if (state) params.set("state", state);

    fetch(`/api/v1/institutions?${params.toString()}`)
      .then((r) => { if (!r.ok) throw new Error("load failed"); return r.json(); })
      .then((d: PublicInstitutionsPayload) => {
        if (!cancelled) setData(d);
      })
      .catch(() => { if (!cancelled) setError("We could not load institutions. Check your connection and try again."); })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedQ, cat, state, page, retryKey]);

  useEffect(() => {
    if (debouncedQ.length < 3 || !data) return;
    trackSearchTerm(debouncedQ, "institution_search", cat || undefined);
    trackEvent("institution_search", { result_count: data.count });
  }, [debouncedQ, data?.count, cat]);

  const rows = data?.results || [];
  // Normalise defensively so dirty values (Ibadan, Plataeu, FCT variants)
  // never show as separate states even against an older API response.
  const states = normalizeInstitutionStates(data?.states || []);
  const counts = data?.counts || {};
  const totalCount = data?.total;
  const matchedCount = data?.count;
  const totalPages = data?.total_pages ?? 1;
  const isFilteredInstitutions = Boolean(debouncedQ || cat || state);
  const institutionsPageHref = (targetPage: number) =>
    targetPage <= 1 ? "/institutions" : `/institutions?page=${targetPage}`;
  const institutionsCanonical =
    !isFilteredInstitutions && page > 1 ? `/institutions?page=${page}` : "/institutions";
  const institutionsTitle =
    !isFilteredInstitutions && page > 1
      ? `${cmsPage.seoTitle || "Nigerian Institutions Directory | RecruitmentAlert"} (Page ${page})`
      : cmsPage.seoTitle || "Nigerian Institutions Directory | RecruitmentAlert";

  const institutionsBreadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Institutions", item: "https://www.recruitmentalert.com.ng/institutions" },
    ],
  };
  const institutionsCollectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: cmsPage.headline || "Nigerian institutions",
    url: `https://www.recruitmentalert.com.ng${institutionsCanonical}`,
    ...(rows.length > 0
      ? {
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: rows.length,
            itemListElement: rows.map((row, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              name: row.name,
              url: row.agency_slug
                ? `https://www.recruitmentalert.com.ng/agencies/${row.agency_slug}`
                : row.official_website && /^https?:\/\//i.test(row.official_website)
                  ? row.official_website
                  : "https://www.recruitmentalert.com.ng/institutions",
            })),
          },
        }
      : {}),
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25">
      <SeoHead
        title={institutionsTitle}
        description={
          cmsPage.seoDescription ||
          "Search Nigerian universities, polytechnics, colleges, hospitals, MDAs and other institutions in one directory."
        }
        canonicalUrl={institutionsCanonical}
        noindexFollow={isFilteredInstitutions}
        prevUrl={!isFilteredInstitutions && page > 1 ? institutionsPageHref(page - 1) : undefined}
        nextUrl={!isFilteredInstitutions && page < totalPages ? institutionsPageHref(page + 1) : undefined}
        jsonLd={[institutionsCollectionSchema, institutionsBreadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-6xl px-5 py-12 outline-none">
      <p className="text-sm font-semibold uppercase tracking-widest text-primary">
        {cmsPage.eyebrow || "Institution database"}
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">
        {cmsPage.headline || "Nigerian institutions"}
      </h1>
      <p className="mt-4 max-w-2xl text-muted-foreground">
        {cmsPage.subtitle}
      </p>
      <nav aria-label="Next steps" className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
        {nextSteps.map((step) => {
          const safeTo = isSafeCmsLinkUrl(step.to, true) ? step.to : "/jobs";
          if (step.external || /^https?:\/\//i.test(safeTo)) {
            return (
              <a
                key={`${safeTo}:${step.label}`}
                href={safeTo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4"
              >
                {step.label} <span aria-hidden="true">&nbsp;&rsaquo;</span>
              </a>
            );
          }
          return (
            <Link
              key={`${safeTo}:${step.label}`}
              to={safeTo as "/jobs"}
              className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4"
            >
              {step.label} <span aria-hidden="true">&nbsp;&rsaquo;</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-8 grid gap-3 md:grid-cols-3">
        <input
          id="institutions-search"
          name="q"
          type="search"
          aria-label="Search institutions"
          className="min-h-[44px] rounded-full border border-border bg-muted px-5 py-2.5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
          placeholder="Search name, abbr., or city"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          id="institutions-category"
          name="category"
          aria-label="Category"
          className="min-h-[44px] rounded-full border border-border bg-muted px-5 py-2.5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary cursor-pointer"
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setPage(1);
            trackEvent("institution_filter", {
              filter_type: "category",
              filter_value: e.target.value || "all",
            });
          }}
        >
          <option value="">
            All categories{totalCount === undefined ? "" : ` (${totalCount.toLocaleString()})`}
          </option>
          {INSTITUTION_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.order}. {c.label}
              {data ? ` (${(counts[c.key] || 0).toLocaleString()})` : ""}
            </option>
          ))}
        </select>
        <select
          id="institutions-state"
          name="state"
          aria-label="State"
          className="min-h-[44px] rounded-full border border-border bg-muted px-5 py-2.5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary cursor-pointer"
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            setPage(1);
            trackEvent("institution_filter", {
              filter_type: "state",
              filter_value: e.target.value || "all",
            });
          }}
        >
          <option value="">All states</option>
          {states.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <p className="mt-6 text-sm text-muted-foreground" aria-live="polite">
        {matchedCount === undefined
          ? loading
            ? "Loading institutions…"
            : "Institutions are not loaded yet."
          : `${matchedCount.toLocaleString()} matching ${matchedCount === 1 ? "institution" : "institutions"} (page ${page} of ${totalPages})${loading ? " · updating…" : ""}`}
      </p>

      {error && !loading ? (<div role="alert" className="mt-4 rounded-[16px] border border-border bg-muted/60 p-5"><p className="font-semibold">Institutions did not load</p><p className="mt-1 text-sm text-muted-foreground">{error}</p><button type="button" onClick={() => setRetryKey((k) => k + 1)} className="mt-4 min-h-[44px] rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">Try again</button></div>) : null}
      {!loading && !error && rows.length === 0 ? (<p className="mt-4 rounded-[16px] border border-border bg-muted/60 p-5 text-sm text-muted-foreground">No institutions match your search. Clear the filters and try again.</p>) : null}
      {loading && rows.length === 0 ? (<div aria-label="Loading institutions" className="mt-4 space-y-4">{Array.from({length:5}).map((_,i)=>(<div key={i} className="animate-pulse border-b border-border py-5"><div className="h-5 w-2/3 rounded bg-muted"/><div className="mt-2 h-4 w-1/3 rounded bg-muted"/></div>))}</div>) : null}
      <div className="mt-4 divide-y">
        {rows.map((r) => (
          <article key={r.slug} className="py-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {r.agency_slug ? (
                  <Link
                    className="hover:underline"
                    to="/agencies/$agencyShort"
                    params={{ agencyShort: r.agency_slug }}
                  >
                    {r.name}
                  </Link>
                ) : (
                  r.name
                )}
              </h2>
              <span className="text-xs uppercase tracking-wide text-muted-foreground">
                {INSTITUTION_CATEGORIES.find((c) => c.key === r.category)?.label || r.category || "Institution"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {[r.abbreviation, r.institution_type, r.ownership, [r.city, normalizeInstitutionState(r.state)].filter(Boolean).join(", ")]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <p className="mt-2 text-sm">
              Recruitment status: not confirmed open.{" "}
              {r.official_website && (
                <a
                  className="text-primary hover:underline"
                  href={/^https?:\/\//i.test(r.official_website) ? r.official_website : `https://${r.official_website}`}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Official website
                </a>
              )}
            </p>
          </article>
        ))}
      </div>

      <div className="mt-8 border-t border-border pt-6">
        <Pagination
          label="Institutions pagination"
          itemLabel="institutions"
          page={page}
          total={matchedCount ?? 0}
          pageSize={50}
          onPageChange={(next) => {
            setPage(next);
            if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          hrefForPage={isFilteredInstitutions ? undefined : institutionsPageHref}
          disabled={loading}
        />
      </div>
      </main>
      <Footer />
    </div>
  );
}
