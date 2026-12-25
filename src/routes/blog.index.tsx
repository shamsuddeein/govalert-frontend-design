import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import type { BlogPost } from "../lib/blogTypes";
import { api } from "../lib/api";
import { formatBlogDate } from "../lib/formatDate";
import { formatReadTime } from "../lib/readTime";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { BlogCover } from "../components/BlogCover";
import { fetchBlogListForSsr } from "../lib/ssr-data";
import { BLOG_SLUG_REDIRECTS } from "../lib/blogSlugRedirects";
import { Pagination } from "../components/Pagination";
import { blogCanonicalPath, blogPageHref, pageSlice, totalPagesFor } from "../lib/pagination";

const TECH_SLUG_OVERRIDES = new Set([
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included",
]);

export const Route = createFileRoute("/blog/")({
  validateSearch: (search: Record<string, unknown>): { page?: number } => {
    const page = Math.max(1, parseInt(String(search.page ?? "1"), 10) || 1);
    return page > 1 ? { page } : {};
  },
  loader: async () => {
    let initialPosts: BlogPost[] | null = null;
    try {
      const data = await fetchBlogListForSsr();
      if (data && Array.isArray(data.results) && data.results.length > 0) {
        initialPosts = mergePosts(mapApiPosts(data.results));
      }
    } catch {
      // Client fetch fallback
    }
    return { initialPosts };
  },
  component: BlogIndexPage,
});

type CategoryFilter = "all" | "recruitment" | "tech";

export function getExcerpt(text: string, fallbackExcerpt: string): string {
  if (fallbackExcerpt && fallbackExcerpt.trim()) return fallbackExcerpt;
  if (!text) return "";
  const clean = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^#+\s+/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\n+/g, " ")
    .trim();

  const sentences = clean.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length >= 2) {
    return (sentences[0] + " " + sentences[1]).trim();
  }
  return clean.slice(0, 160) + "...";
}

function classifyBlogCategory(rawCategory: string | undefined, slug: string): "tech" | "recruitment" {
  if (TECH_SLUG_OVERRIDES.has(slug)) return "tech";
  return (rawCategory || "").toLowerCase().includes("tech") ? "tech" : "recruitment";
}

function mapApiPosts(results: any[]): Array<BlogPost & { _isCanonicalRow?: boolean }> {
  return results.map((p: any) => {
    const rawSlug = String(p.slug || "");
    const slug = BLOG_SLUG_REDIRECTS[rawSlug] ?? rawSlug;
    const bodyText = p.body || p.content || "";
    const cat = classifyBlogCategory(p.category, slug);
    const readTime =
      p.readTime ||
      p.read_time ||
      (typeof p.readingTime === "number"
        ? `${p.readingTime} min read`
        : typeof p.reading_time === "number"
          ? `${p.reading_time} min read`
          : formatReadTime(bodyText));
    return {
      id: p.id,
      slug,
      title: p.title || slug,
      excerpt: p.excerpt || getExcerpt(bodyText, ""),
      date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, p.date ?? ""),
      published_date: p.publishedDate ?? p.published_date ?? p.createdAt ?? p.created_at,
      readTime,
      author: p.author || "Shamsuddeen Yusuf",
      category: cat,
      category_display: cat === "tech" ? "Tech Guides" : "Recruitment Guides",
      content: bodyText,
      meta_description: p.meta_description || p.metaDescription,
      cover_image: p.coverImageUrl || p.cover_image_url || p.coverImage || p.cover_image || undefined,
      _isCanonicalRow: rawSlug === slug,
    };
  });
}

// Prefer canonical DB rows over fallback/alias rows so Admin edits always win
// cleanly and /blog cards agree with /blog/$slug headers.
function mergePosts(apiPosts: Array<BlogPost & { _isCanonicalRow?: boolean; _isStaticFallback?: boolean }>, fallbackPosts: BlogPost[] = []): BlogPost[] {
  const bySlug = new Map<string, BlogPost & { _isCanonicalRow?: boolean; _isStaticFallback?: boolean }>();
  const allCandidates: Array<BlogPost & { _isCanonicalRow?: boolean; _isStaticFallback?: boolean }> = [
    ...apiPosts,
    ...fallbackPosts.map((p) => {
      const cat = classifyBlogCategory(p.category, p.slug);
      return {
        ...p,
        category: cat,
        category_display: cat === "tech" ? "Tech Guides" : "Recruitment Guides",
        readTime: formatReadTime(p.content),
        _isCanonicalRow: true,
        _isStaticFallback: true,
      };
    }),
  ];

  for (const post of allCandidates) {
    const existing = bySlug.get(post.slug);
    if (!existing) {
      bySlug.set(post.slug, post);
      continue;
    }
    if (existing._isCanonicalRow && !existing._isStaticFallback && post._isStaticFallback) {
      continue;
    }
    const preferIncoming =
      (!existing._isCanonicalRow && Boolean(post._isCanonicalRow)) ||
      (Boolean(existing._isCanonicalRow) === Boolean(post._isCanonicalRow) &&
        !post._isStaticFallback &&
        (post.content || "").length > (existing.content || "").length);
    if (preferIncoming) {
      bySlug.set(post.slug, {
        ...existing,
        ...post,
        cover_image: post.cover_image !== undefined ? post.cover_image : existing.cover_image,
      });
    }
  }

  return Array.from(bySlug.values()).sort((a, b) => {
    const ta = Date.parse(a.published_date || a.created_at || "");
    const tb = Date.parse(b.published_date || b.created_at || "");
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

function BlogIndexPage() {
  const { initialPosts } = Route.useLoaderData();
  const { page: pageParam } = Route.useSearch();
  const navigate = useNavigate({ from: "/blog/" });
  const page = pageParam ?? 1;
  const setPage = (next: number) => {
    if (next === page) return;
    void navigate({ search: next > 1 ? { page: next } : {}, replace: false });
    if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [posts, setPosts] = useState<BlogPost[]>(() => initialPosts ?? mergePosts([]));
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (initialPosts !== null) return;
    async function loadPosts() {
      try {
        const res = await api.getBlogPosts();
        if (res && res.results && res.results.length > 0) {
          setPosts(mergePosts(mapApiPosts(res.results)));
        }
      } catch {
        // SSR loader provides full merged list; ignore transient client fallback failure
      }
    }
    loadPosts();
  }, [initialPosts]);

  const counts = useMemo(() => {
    const tech = posts.filter((p) => (p.category || "").toLowerCase().includes("tech")).length;
    return {
      all: posts.length,
      recruitment: posts.length - tech,
      tech,
    };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      const cat = (p.category || "").toLowerCase();
      if (activeCategory === "recruitment" && cat.includes("tech")) return false;
      if (activeCategory === "tech" && !cat.includes("tech")) return false;
      if (q) {
        const haystack = `${p.title} ${p.excerpt}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [posts, activeCategory, searchQuery]);

  const displayedPosts = useMemo(
    () => pageSlice(filteredPosts, page, 9),
    [filteredPosts, page],
  );

  // SEO P0 discovery: unfiltered listing pages are crawlable and
  // self-canonical (/blog, /blog?page=N). Search/category filters are
  // client state only: they reset to page 1, keep the plain /blog
  // canonical, and use button pagination so no filter URL is indexable.
  const isFiltered = activeCategory !== "all" || searchQuery.trim().length > 0;
  const blogTotalPages = totalPagesFor(filteredPosts.length, 9);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://www.recruitmentalert.com.ng/blog" },
    ],
  };

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Nigerian Recruitment Guides and Scam Checks",
    url: `https://www.recruitmentalert.com.ng${blogCanonicalPath(page, isFiltered)}`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: displayedPosts.length,
      itemListElement: displayedPosts.map((post, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: post.title,
        url: `https://www.recruitmentalert.com.ng/blog/${post.slug}`,
      })),
    },
  };

  const blogTitle =
    !isFiltered && page > 1
      ? `Nigerian Recruitment Guides and Scam Checks (Page ${page}) | RecruitmentAlert`
      : "Nigerian Recruitment Guides and Scam Checks | RecruitmentAlert";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={blogTitle}
        description="Guides that help you apply safely, prepare documents, check official portals, avoid scams, understand what happens after you apply."
        canonicalUrl={blogCanonicalPath(page, isFiltered)}
        prevUrl={!isFiltered && page > 1 ? blogPageHref(page - 1) : undefined}
        nextUrl={!isFiltered && page < blogTotalPages ? blogPageHref(page + 1) : undefined}
        jsonLd={[collectionSchema, breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1184px] w-full px-4 sm:px-6 py-8 sm:py-12 space-y-10 outline-none">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>

        <div className="space-y-4 text-left">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
              Guides
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              Guides: how to apply, and how to avoid scams
            </h1>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Guides that help you apply safely, prepare documents, check official portals, avoid scams, understand what happens after you apply.
          </p>

          {/* Category Filter Tabs + Search */}
          <div className="flex flex-col gap-3 pt-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter articles by category">
              <button
                type="button"
                aria-pressed={activeCategory === "all"}
                onClick={() => { setActiveCategory("all"); setPage(1); }}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  activeCategory === "all"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground border border-border"
                }`}
              >
                All Articles ({counts.all})
              </button>
              <button
                type="button"
                aria-pressed={activeCategory === "recruitment"}
                onClick={() => { setActiveCategory("recruitment"); setPage(1); }}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  activeCategory === "recruitment"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground border border-border"
                }`}
              >
                Recruitment Guides ({counts.recruitment})
              </button>
              <button
                type="button"
                aria-pressed={activeCategory === "tech"}
                onClick={() => { setActiveCategory("tech"); setPage(1); }}
                className={`min-h-[44px] px-4 py-2 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                  activeCategory === "tech"
                    ? "bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:bg-muted hover:text-foreground border border-border"
                }`}
              >
                Tech Guides ({counts.tech})
              </button>
            </div>

            <div className="w-full sm:w-64">
              <label htmlFor="blog-search" className="sr-only">
                Search blog articles
              </label>
              <input
                id="blog-search"
                name="blog_search"
                type="search"
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); if (page !== 1) setPage(1); }}
                placeholder="Search guides..."
                className="min-h-[44px] w-full rounded-full border border-border bg-card px-4 text-base sm:text-xs text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              />
            </div>
          </div>
        </div>

        {/* Articles Grid — entire card including cover image is clickable */}
        {filteredPosts.length === 0 ? (
          <div className="text-center py-16 bg-muted/60 dark:bg-card border border-border rounded-[16px] space-y-3">
            <p className="text-sm text-muted-foreground">No articles match your current filter.</p>
            {(activeCategory !== "all" || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setActiveCategory("all");
                  setSearchQuery("");
                  setPage(1);
                }}
                className="min-h-[44px] px-4 rounded-full border border-border bg-background text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                Show all articles
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {displayedPosts.map((post, index) => {
              const isTech = (post.category || "").toLowerCase().includes("tech");
              const categoryTag = isTech ? "Tech Guides" : "Recruitment Guides";

              return (
                <Link
                  key={post.slug}
                  to="/blog/$slug"
                  params={{ slug: post.slug }}
                  className="group flex min-w-0 flex-col rounded-[16px] border border-border bg-card p-4 transition-colors hover:border-primary/40"
                >
                  <div className="mb-4">
                    <BlogCover
                      coverImage={post.cover_image}
                      slug={post.slug}
                      categoryDisplay={categoryTag}
                      variant="index"
                      title={post.title}
                      priority={index < 3}
                      decorative
                    />
                  </div>
                  <div className="space-y-2.5 flex-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
                        {categoryTag}
                      </span>
                      <span className="font-sans text-muted-foreground text-[11px]">
                        {post.readTime}
                      </span>
                    </div>

                    <h2 className="text-lg sm:text-[19px] font-bold text-foreground leading-snug group-hover:text-primary group-hover:underline underline-offset-4">
                      {post.title}
                    </h2>

                    <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
                      {post.excerpt || getExcerpt(post.content || post.body || "", "")}
                    </p>
                  </div>

                  <div className="mt-4 flex items-center justify-between pt-3 border-t border-border/60 text-xs">
                    <span className="text-muted-foreground font-sans text-[11px]">{post.date}</span>
                    <span className="text-primary font-semibold inline-flex items-center gap-1">
                      <span>Read article</span>
                      <span aria-hidden="true">›</span>
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
          <Pagination label="Blog pagination" itemLabel="guides" page={page} total={filteredPosts.length} pageSize={9} onPageChange={setPage} hrefForPage={isFiltered ? undefined : blogPageHref} />
          </div>
        )}

        <div className="pt-4 border-t border-border flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span>Spotted a fake recruitment site?</span>
          <Link to="/contact" className="inline-flex min-h-[44px] items-center text-primary font-semibold hover:underline underline-offset-4">
            Report a fake portal <span aria-hidden="true" className="ml-1">›</span>
          </Link>
          <Link to="/agencies" className="inline-flex min-h-[44px] items-center text-muted-foreground hover:text-foreground font-semibold hover:underline underline-offset-4">
            Check official portals <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
