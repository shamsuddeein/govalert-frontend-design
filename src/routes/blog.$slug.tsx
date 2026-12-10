import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { blogPosts as fallbackPosts, BlogPost } from "../lib/blogData";
import { api } from "../lib/api";
import { fetchBlogPostForSsr } from "../lib/ssr-data";
import { BLOG_SLUG_REDIRECTS } from "../lib/permanent-redirects";
import { formatBlogDate } from "../lib/formatDate";
import { formatReadTime } from "../lib/readTime";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { BlogCover } from "../components/BlogCover";
import { blogCoverUrl } from "../lib/blogCovers";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/blog/$slug")({
  // Same SSR treatment as the job page: hand the article its data before
  // first render so the served HTML carries the content and SeoHead tags.
  // The API returns drizzle rows (camelCase keys). A miss with no static
  // fallback is a real 404 — the page used to serve a 200 shell and show
  // "Loading article..." forever.
  loader: async ({ params }) => {
    // Duplicate slugs 301 to their canonical article (the server entry
    // does the same at HTTP level; this covers client-side navigation).
    const duplicateTarget = BLOG_SLUG_REDIRECTS[params.slug];
    if (duplicateTarget) {
      throw redirect({ to: "/blog/$slug", params: { slug: duplicateTarget }, statusCode: 301 });
    }
    // The notFound throw must sit outside the try/catch: a blanket catch
    // would swallow it and the page would soft-404 again.
    let raw: any = null;
    try {
      raw = await fetchBlogPostForSsr({ data: { slug: params.slug } });
    } catch {
      raw = null;
    }
    const fb = fallbackPosts.find((p) => p.slug === params.slug);
    if (!raw || !raw.title) {
      if (!fb) throw notFound();
      return { initialPost: null };
    }
    const initialPost: BlogPost = {
      id: raw.id,
      slug: raw.slug || params.slug,
      title: raw.title,
      excerpt: raw.excerpt || "",
      meta_description: raw.metaDescription || raw.meta_description || raw.excerpt || "",
      date: formatBlogDate(raw.publishedDate || raw.published_date || raw.createdAt || raw.created_at, fb?.date ?? ""),
      published_date: raw.publishedDate || raw.published_date || raw.createdAt || raw.created_at || fb?.published_date,
      updated_at: raw.updatedAt || raw.updated_at || undefined,
      readTime: formatReadTime(raw.body || raw.content || fb?.content || ""),
      author: raw.author || "Shamsuddeen Yusuf",
      category: raw.category || "recruitment",
      category_display: raw.category_display || (raw.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
      content: raw.body || raw.content || "",
      cover_image: raw.coverImage || raw.cover_image || undefined,
    };
    return { initialPost };
  },
  component: BlogPostDetailPage,
});

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Code copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="relative group my-6 w-full max-w-full min-w-0 rounded-[8px] border border-border bg-[#0d1117] text-gray-100 overflow-hidden font-mono">
      <div className="flex items-center justify-between px-4 py-2 bg-[#161b22] border-b border-gray-800 text-[11px] font-semibold text-gray-400 select-none">
        <span className="uppercase tracking-wider font-mono">{language || "code"}</span>
        <button
          onClick={handleCopy}
          type="button"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-200 text-[11px] font-medium transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-400" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto whitespace-pre-wrap break-words text-[13.5px] leading-relaxed select-text font-mono text-gray-100 max-w-full min-w-0">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderMarkdownContent(content: string) {
  if (!content) return null;
  const elements: React.ReactNode[] = [];
  
  // Split into code block chunks and text chunks
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  let keyCounter = 0;

  const processTextChunk = (text: string) => {
    const lines = text.split("\n");
    let inList = false;
    let listItems: string[] = [];

    const flushList = () => {
      if (inList && listItems.length > 0) {
        elements.push(
          <ul key={`ul-${keyCounter++}`} className="my-5 list-disc pl-6 space-y-2 text-foreground font-sans text-[17px] leading-[1.7]">
            {listItems.map((item, idx) => (
              <li key={idx} dangerouslySetInnerHTML={{ __html: formatInline(item) }} />
            ))}
          </ul>
        );
        listItems = [];
        inList = false;
      }
    };

    lines.forEach((line) => {
      const trimmed = line.trim();

      if (trimmed.startsWith("### ")) {
        flushList();
        elements.push(
          <h3 key={`h3-${keyCounter++}`} className="text-xl font-bold text-foreground mt-8 mb-3 font-sans tracking-tight">
            {trimmed.replace("### ", "")}
          </h3>
        );
      } else if (trimmed.startsWith("## ")) {
        flushList();
        elements.push(
          <h2 key={`h2-${keyCounter++}`} className="text-[22px] font-bold text-foreground mt-10 mb-3 font-sans tracking-tight">
            {trimmed.replace("## ", "")}
          </h2>
        );
      } else if (trimmed === "---") {
        flushList();
        elements.push(<hr key={`hr-${keyCounter++}`} className="my-8 border-border" />);
      } else if (trimmed.startsWith("- ") || trimmed.startsWith("1. ") || trimmed.startsWith("2. ") || trimmed.startsWith("3. ") || trimmed.startsWith("4. ") || trimmed.startsWith("5. ") || trimmed.startsWith("6. ") || trimmed.startsWith("7. ") || trimmed.startsWith("8. ") || trimmed.startsWith("9. ")) {
        inList = true;
        listItems.push(trimmed.replace(/^[-1234567890\.]+\s+/, ""));
      } else if (trimmed.length > 0) {
        flushList();
        elements.push(
          <p
            key={`p-${keyCounter++}`}
            className="my-4 text-[17px] leading-[1.7] text-foreground font-sans"
            dangerouslySetInnerHTML={{ __html: formatInline(trimmed) }}
          />
        );
      }
    });

    flushList();
  };

  const formatInline = (text: string) => {
    // Escape stored content first so it can never inject markup; the
    // markdown substitutions below then add back only our own tags.
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
    return escaped
      .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.*?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code class='bg-muted px-1.5 py-0.5 rounded text-[13px] font-mono border border-border break-words'>$1</code>")
      .replace(/\[(.*?)\]\((.*?)\)/g, (_match, label: string, href: string) => {
        const safeHref = /^(https?:\/\/|mailto:|\/|#)/i.test(href.trim()) ? href.trim() : "#";
        return `<a href='${safeHref}' class='text-[#0a5c38] dark:text-[#3fb68e] font-semibold underline hover:opacity-80'>${label}</a>`;
      });
  };

  while ((match = codeBlockRegex.exec(content)) !== null) {
    const textBefore = content.substring(lastIndex, match.index);
    if (textBefore) {
      processTextChunk(textBefore);
    }

    const language = match[1] || "code";
    const code = match[2];
    elements.push(<CodeBlock key={`code-${keyCounter++}`} code={code} language={language} />);

    lastIndex = match.index + match[0].length;
  }

  const remainingText = content.substring(lastIndex);
  if (remainingText) {
    processTextChunk(remainingText);
  }

  return elements;
}

function BlogPostDetailPage() {
  const { slug } = Route.useParams();
  const fallback = fallbackPosts.find((p) => p.slug === slug);
  const { initialPost } = Route.useLoaderData();
  const [post, setPost] = useState<BlogPost | null>(initialPost ?? fallback ?? null); const [loading, setLoading] = useState(!(initialPost ?? fallback));
  const [allPosts, setAllPosts] = useState<BlogPost[]>(fallbackPosts);

  useEffect(() => {
    async function loadData() {
      try {
        const [detailRes, listRes] = await Promise.all([
          api.getBlogPostDetail(slug),
          api.getBlogPosts(),
        ]);

        if (detailRes && detailRes.title) {
          setPost({
            id: detailRes.id,
            slug: detailRes.slug || slug,
            title: detailRes.title,
            excerpt: detailRes.excerpt || "",
            meta_description: detailRes.meta_description || detailRes.excerpt || "",
            date: formatBlogDate(detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at, fallback?.date ?? ""),
            published_date: detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at || fallback?.published_date,
            updated_at: detailRes.updatedAt || detailRes.updated_at || undefined,
            readTime: formatReadTime(detailRes.body || detailRes.content || fallback?.content || ""),
            author: detailRes.author || "Shamsuddeen Yusuf",
            category: detailRes.category || "recruitment",
            category_display: detailRes.category_display || (detailRes.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
            content: detailRes.body || detailRes.content || "",
            cover_image: detailRes.coverImage || detailRes.cover_image || undefined,
          });
        }

        if (listRes && listRes.results && listRes.results.length > 0) {
          const mapped: BlogPost[] = listRes.results.map((p: any) => ({
            id: p.id,
            slug: p.slug,
            title: p.title,
            excerpt: p.excerpt || "",
            meta_description: p.meta_description,
            date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, fallbackPosts.find((s) => s.slug === p.slug)?.date ?? ""),
            readTime: formatReadTime(p.body || p.content || fallbackPosts.find((s) => s.slug === p.slug)?.content || ""),
            author: p.author || "Shamsuddeen Yusuf",
            category: p.category || "recruitment",
            category_display: p.category_display || (p.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
            content: p.body || p.content || "",
          }));
          setAllPosts(mapped);
        }
      } catch (e) {
        // Fallback to static post data
      }
    }
    void loadData().finally(() => setLoading(false));
  }, [slug]);

  // Find two related posts from the same category
  const relatedPosts = useMemo(() => {
    const categoryName = (post?.category || "").toLowerCase();
    const currentSlug = post?.slug;

    const sameCategory = allPosts.filter((p) => {
      if (p.slug === currentSlug) return false;
      const cat = (p.category || "").toLowerCase();
      if (categoryName.includes("tech")) return cat.includes("tech");
      return cat.includes("recruitment") || cat.includes("scam") || cat.includes("directory") || !cat.includes("tech");
    });

    if (sameCategory.length >= 2) return sameCategory.slice(0, 2);

    // Fallback: fill with other posts if category has < 2 other items
    const rest = allPosts.filter((p) => p.slug !== currentSlug && !sameCategory.includes(p));
    return [...sameCategory, ...rest].slice(0, 2);
  }, [allPosts, post]);

  const isTechCategory = (post?.category || "").toLowerCase().includes("tech");
  const categoryDisplay = isTechCategory ? "Tech Guides" : "Recruitment Guides";

  const blogArticleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post?.title ?? "",
    "description": post?.meta_description || post?.excerpt,
    "datePublished": post?.published_date || undefined,
    "dateModified": post?.updated_at || post?.published_date || undefined,
    // The article cover when one exists, otherwise the site's og-share
    // image — the same image the og:image tag carries.
    "image": post?.cover_image
      ? (post.cover_image.startsWith("http") ? post.cover_image : `https://www.recruitmentalert.com.ng${post.cover_image}`)
      : "https://www.recruitmentalert.com.ng/og-share.png",
    "author": {
      "@type": "Person",
      "name": "Shamsuddeen Yusuf",
      "url": "https://www.recruitmentalert.com.ng/shamsuddeen"
    },
    "publisher": {
      "@type": "Organization",
      "name": "RecruitmentAlert",
      "url": "https://www.recruitmentalert.com.ng"
    }
  };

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
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": post?.title ?? "",
        "item": `https://www.recruitmentalert.com.ng/blog/${post?.slug}`
      }
    ]
  };

if (loading) return (<div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25"><Nav /><main className="mx-auto w-full max-w-[680px] px-4 py-10 sm:px-6"><p className="text-sm text-muted-foreground">Loading article...</p></main><Footer /></div>); if (!post) throw notFound(); return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={`${post.title} — RecruitmentAlert`}
        description={post.meta_description || post.excerpt}
        canonicalUrl={`/blog/${post?.slug}`}
        ogType="article"
        ogImage={post.cover_image || (blogCoverUrl(post.slug) ? `https://www.recruitmentalert.com.ng${blogCoverUrl(post.slug)}` : undefined)}
        jsonLd={[blogArticleSchema, breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[960px] w-full px-4 sm:px-6 py-12 outline-none">
        
        <div className="max-w-[680px] mx-auto mb-6">
          <BackButton to="/blog" label="Back to Blog" />
        </div>

        {/* Breadcrumb */}
        <div className="mb-6 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground max-w-[680px] mx-auto">
          <Link to="/" className="hover:text-primary">Home</Link> › <Link to="/blog" className="hover:text-primary">Blog</Link> › {categoryDisplay}
        </div>

        {/* Header */}
        <div className="space-y-4 pb-2 text-left max-w-[680px] mx-auto">
          <div className="flex flex-wrap items-center gap-3 text-xs font-sans text-muted-foreground">
            <span
              className="font-bold uppercase tracking-[0.08em] text-[11px] text-[#0a5c38] dark:text-[#3fb68e]"
            >
              {categoryDisplay}
            </span>
            <span>&middot;</span>
            <span>{post.date ? `${post.date} · ${post.readTime}` : post.readTime}</span>
            <span>&middot;</span>
            <span>By Shamsuddeen Yusuf</span>
          </div>

          <h1 className="text-[clamp(1.5rem,5.5vw,2.5rem)] font-bold tracking-tight text-foreground leading-[1.12] font-sans break-words">
            {post.title}
          </h1>
          {post.excerpt && (
            <p className="text-sm sm:text-base text-muted-foreground font-sans leading-relaxed">
              {post.excerpt}
            </p>
          )}
        </div>

        {/* Cover — real cover image when the post has one, else the
            branded emerald band (see BlogCover). */}
        <div className="max-w-[680px] mx-auto mt-8">
          <BlogCover coverImage={post.cover_image || blogCoverUrl(post.slug)} categoryDisplay={categoryDisplay} variant="article" />
        </div>

        {/* Article Body - max 680px, font 17px, line height 1.7 */}
        <article className="py-8 font-sans max-w-[680px] mx-auto text-[17px] leading-[1.7]">
          {renderMarkdownContent(post.content || post.body || "")}
        </article>

        {/* Author Bio Card */}
        <div className="mt-12 max-w-[680px] mx-auto rounded-[18px] bg-muted/50 dark:bg-muted/20 p-6 space-y-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] flex items-center justify-center font-bold text-sm font-sans shrink-0">
              SY
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">Written by Shamsuddeen Yusuf</h4>
              <p className="text-xs text-muted-foreground font-sans mt-0.5">
                Founder of RecruitmentAlert — Nigerian government recruitment alerts with the official link and the real closing date for every opening.
              </p>
            </div>
          </div>
        </div>

        {/* Related Posts Section */}
        {relatedPosts.length > 0 && (
          <section className="mt-16 max-w-[680px] mx-auto space-y-6">
            <div className="flex items-center justify-between">
              <h3 className="text-[22px] font-bold tracking-tight text-foreground font-sans">Related Articles</h3>
              <Link to="/blog" className="text-xs font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:underline font-sans">
                View all guides <span aria-hidden="true">›</span>
              </Link>
            </div>

            <div className="flex flex-col divide-y divide-border border-t border-b border-border">
              {relatedPosts.map((rel) => (
                <article
                  key={rel.slug}
                  className="group py-5"
                >
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold uppercase tracking-[0.08em] font-sans text-muted-foreground">
                      {(rel.category || "").toLowerCase().includes("tech") ? "Tech Guides" : "Recruitment Guides"}
                    </span>
                    <h4 className="text-[17px] font-bold text-foreground leading-snug line-clamp-2">
                      <Link to="/blog/$slug" params={{ slug: rel.slug }}>
                        {rel.title}
                      </Link>
                    </h4>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span>{rel.date ? `${rel.date} · ` : ""}{rel.readTime}</span>
                    <Link
                      to="/blog/$slug"
                      params={{ slug: rel.slug }}
                      className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold hover:underline"
                    >
                      Read <span aria-hidden="true">›</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Footer Navigation */}
        <div className="mt-12 pt-6 border-t border-border flex flex-wrap items-center justify-between gap-4 text-xs font-semibold max-w-[680px] mx-auto">
          <Link to="/blog" className="text-[#0a5c38] dark:text-[#3fb68e] hover:underline font-sans">
            <span aria-hidden="true">‹</span> Back to Blog
          </Link>
        </div>

      </main>
      <Footer />
    </div>
  );
}
