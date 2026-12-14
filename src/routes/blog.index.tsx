import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { blogPosts as fallbackPosts, BlogPost } from "../lib/blogData";
import { api } from "../lib/api";
import { formatBlogDate } from "../lib/formatDate";
import { formatReadTime } from "../lib/readTime";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { BlogCover } from "../components/BlogCover";
import { blogCoverUrl } from "../lib/blogCovers";
import { fetchBlogListForSsr } from "../lib/ssr-data";
import { BLOG_SLUG_REDIRECTS } from "../lib/permanent-redirects";

export const Route = createFileRoute("/blog/")({
  // Server-render the real article list (same treatment as /jobs):
  // without this the served HTML only carried the four static
  // fallback posts, so newer articles were missing from the index
  // for crawlers and no-JS readers until the client fetch landed.
  loader: async () => {
    let initialPosts: BlogPost[] | null = null;
    try {
      const data = await fetchBlogListForSsr();
      if (data && Array.isArray(data.results) && data.results.length > 0) {
        initialPosts = mergePosts(mapApiPosts(data.results));
      }
    } catch {
      // Client fetch below is the fallback; never block the page.
    }
    return { initialPosts };
  },
  component: BlogIndexPage,
});

type CategoryFilter = "all" | "recruitment" | "tech";

export function getExcerpt(text: string, fallbackExcerpt: string): string {
  if (fallbackExcerpt && fallbackExcerpt.trim()) return fallbackExcerpt;
  if (!text) return "";
  // Strip markdown headings, code blocks, bold/italics
  const clean = text
    .replace(/```[\s\S]*?```/g, "")
    .replace(/^#+\s+/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/\n+/g, " ")
    .trim();
  
  // Extract first two sentences
  const sentences = clean.match(/[^.!?]+[.!?]+/g);
  if (sentences && sentences.length >= 2) {
    return (sentences[0] + " " + sentences[1]).trim();
  }
  return clean.slice(0, 160) + "...";
}

// One mapping from an API blog row to the card shape, shared by the
// server loader and the client fetch. Duplicate-slug rows are folded
// onto their canonical slug (see permanent-redirects), and static
// fallback articles the API list does not carry are merged in, so
// the index lists every article exactly once under its real URL.
function mapApiPosts(results: any[]): BlogPost[] {
  return results.map((p: any) => {
    const slug = BLOG_SLUG_REDIRECTS[p.slug] ?? p.slug;
    const fb = fallbackPosts.find((s) => s.slug === slug);
    // Database article wins (Admin System); static fallback only
    // fills gaps for rows the migration has not reached yet.
    return {
      id: p.id,
      slug,
      title: p.title || fb?.title,
      excerpt: p.excerpt || fb?.excerpt || getExcerpt(p.body || p.content || "", ""),
      date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, fb?.date ?? ""),
      published_date: p.publishedDate ?? p.published_date ?? p.createdAt ?? p.created_at ?? fb?.published_date,
      readTime: formatReadTime(p.body || p.content || fb?.content || ""),
      author: p.author || "Shamsuddeen Yusuf",
      category: (p.category || fb?.category || "recruitment").toLowerCase().includes("tech") ? "tech" : "recruitment",
      category_display: (p.category || fb?.category || "").toLowerCase().includes("tech") ? "Tech Guides" : "Recruitment Guides",
      content: p.body || p.content || fb?.content || "",
      meta_description: p.meta_description || p.metaDescription,
      cover_image: p.coverImageUrl || p.cover_image_url || p.coverImage || p.cover_image || undefined,
    };
  });
}

function mergePosts(apiPosts: BlogPost[]): BlogPost[] {
  const seen = new Set<string>();
  const merged: BlogPost[] = [];
  for (const post of [...apiPosts, ...fallbackPosts]) {
    if (seen.has(post.slug)) continue;
    seen.add(post.slug);
    merged.push(post);
  }
  return merged.sort((a, b) => {
    const ta = Date.parse(a.published_date || a.created_at || "");
    const tb = Date.parse(b.published_date || b.created_at || "");
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

function BlogIndexPage() {
  const { initialPosts } = Route.useLoaderData();
  const [posts, setPosts] = useState<BlogPost[]>(initialPosts ?? fallbackPosts);
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");

  useEffect(() => {
    if (initialPosts !== null) return;
    async function loadPosts() {
      try {
        const res = await api.getBlogPosts();
        if (res && res.results && res.results.length > 0) {
          setPosts(mergePosts(mapApiPosts(res.results)));
        }
      } catch (e) {
        // Fallback to static articles
      }
    }
    loadPosts();
  }, [initialPosts]);

  const filteredPosts = useMemo(() => {
    if (activeCategory === "all") return posts;
    return posts.filter((p) => {
      const cat = (p.category || "").toLowerCase();
      if (activeCategory === "recruitment") return cat === "recruitment" || cat.includes("scam") || cat.includes("verified");
      if (activeCategory === "tech") return cat === "tech" || cat.includes("tech");
      return true;
    });
  }, [posts, activeCategory]);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://www.recruitmentalert.com.ng"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Blog",
        "item": "https://www.recruitmentalert.com.ng/blog"
      }
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title="Recruitment Guides and Tech Tutorials — RecruitmentAlert Blog"
        description="Practical articles on spotting fake Nigerian recruitment portals and software development tutorials by Shamsuddeen Yusuf."
        canonicalUrl="/blog"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1040px] w-full px-4 sm:px-6 py-12 space-y-10 outline-none">
        
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>

        <div className="space-y-4 text-left">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
              Knowledge Hub & Developer Guides
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              RecruitmentAlert Blog
            </h1>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Practical guides on spotting recruitment scams, verifying federal portal addresses, and software engineering tutorials by Shamsuddeen Yusuf.
          </p>

          {/* Category Filter Tabs */}
          <div className="flex items-center gap-2 pt-4">
            <button
              onClick={() => setActiveCategory("all")}
              className={`px-4 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                activeCategory === "all"
                  ? "bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] shadow-xs"
                  : "bg-white dark:bg-transparent text-muted-foreground hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08] hover:text-foreground border border-border"
              }`}
            >
              All Articles ({posts.length})
            </button>
            <button
              onClick={() => setActiveCategory("recruitment")}
              className={`px-4 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                activeCategory === "recruitment"
                  ? "bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] shadow-xs"
                  : "bg-white dark:bg-transparent text-muted-foreground hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08] hover:text-foreground border border-border"
              }`}
            >
              Recruitment Guides
            </button>
            <button
              onClick={() => setActiveCategory("tech")}
              className={`px-4 py-2 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                activeCategory === "tech"
                  ? "bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] shadow-xs"
                  : "bg-white dark:bg-transparent text-muted-foreground hover:bg-[#f5f5f7] dark:hover:bg-white/[0.08] hover:text-foreground border border-border"
              }`}
            >
              Tech Guides
            </button>
          </div>
        </div>

        {/* Articles Grid */}
        {filteredPosts.length === 0 ? (
          <div className="text-center py-16 bg-muted/50 dark:bg-muted/20 rounded-[18px]">
            <p className="text-sm text-muted-foreground">No articles found in this category.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPosts.map((post) => {
              const isTech = (post.category || "").toLowerCase().includes("tech");
              const categoryTag = isTech ? "Tech Guides" : "Recruitment Guides";

              return (
                <article
                  key={post.slug}
                  className="group flex min-w-0 flex-col"
                >
                  <div className="mb-4">
                    <BlogCover coverImage={post.cover_image || blogCoverUrl(post.slug)} categoryDisplay={categoryTag} variant="index" title={post.title} />
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span
                        className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#0a5c38] dark:text-[#3fb68e]"
                      >
                        {categoryTag}
                      </span>
                      <span className="font-sans text-muted-foreground text-[11px]">
                        {post.readTime}
                      </span>
                    </div>

                    <h2 className="text-xl sm:text-[22px] font-bold text-foreground leading-snug">
                      <Link to="/blog/$slug" params={{ slug: post.slug }}>
                        {post.title}
                      </Link>
                    </h2>

                    <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
                      {post.excerpt || getExcerpt(post.content || post.body || "", "")}
                    </p>
                  </div>

                  <div className="mt-auto flex items-center justify-between pt-4 text-xs">
                    <span className="text-muted-foreground font-sans text-[11px]">{post.date}</span>
                    <Link
                      to="/blog/$slug"
                      params={{ slug: post.slug }}
                      className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold hover:underline flex items-center gap-1"
                    >
                      <span>Read article</span>
                      <span aria-hidden="true">›</span>
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <div className="pt-4 text-xs text-muted-foreground">
          Spot a suspicious portal?{" "}
          <Link to="/agencies" className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold hover:underline">
            See the agency directory <span aria-hidden="true">›</span>
          </Link>
        </div>

      </main>
      <Footer />
    </div>
  );
}
