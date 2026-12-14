import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { blogPosts as fallbackPosts, BlogPost } from "../lib/blogData";
import { api } from "../lib/api";
import { fetchBlogPostForSsr } from "../lib/ssr-data";
import { BLOG_SLUG_REDIRECTS } from "../lib/permanent-redirects";
import { formatBlogDate } from "../lib/formatDate";
import { formatReadTime } from "../lib/readTime";
import { SeoHead, toAbsoluteSiteUrl } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { BlogCover } from "../components/BlogCover";
import { blogCoverUrl } from "../lib/blogCovers";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { ShareButtons } from "../components/ShareButtons";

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
      cover_image: raw.coverImageUrl || raw.cover_image_url || raw.coverImage || raw.cover_image || undefined,
    };
    return { initialPost };
  },
  component: BlogPostDetailPage,
});

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success("Code copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy the code.");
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

// ---------------------------------------------------------------------------
// Blog body renderer.
//
// Stored post text is parsed into React elements only — never injected as
// raw HTML — so post content cannot inject markup (see PR #18).
//
// Link rules (predictable, renderer-level; applies to every post):
//  1. Bare http(s) URLs and markdown links [label](url) in paragraphs and
//     list items become clickable links. External links open in a new tab
//     with rel="noopener noreferrer". Only http(s), mailto:, / and # hrefs
//     are honoured; anything else renders as plain text.
//  2. Pill button: when a paragraph contains exactly ONE link and the
//     paragraph mentions "official site", "register" or "apply", that link
//     is lifted out of the sentence and rendered below it as a standalone
//     emerald pill button labelled "Open official site ›" (or the markdown
//     label + " ›"). The sentence text stays, minus the raw URL.
// ---------------------------------------------------------------------------

const SAFE_HREF = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;
const EXTERNAL_HREF = /^https?:\/\//i;
const BUTTON_CONTEXT = /\b(official site|register|apply)\b/i;

type InlineLink = { href: string; label: string | null; start: number; end: number };

// Find markdown links and bare URLs in a line of text, in order.
function findInlineLinks(text: string): InlineLink[] {
  const links: InlineLink[] = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>"']+)/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match[1] !== undefined) {
      const href = match[2].trim();
      if (!SAFE_HREF.test(href)) continue;
      links.push({ href, label: match[1], start: match.index, end: match.index + match[0].length });
    } else {
      // Trim sentence punctuation glued to the end of a bare URL.
      let url = match[3];
      let end = match.index + url.length;
      while (/[.,;:!?]$/.test(url)) { url = url.slice(0, -1); end -= 1; }
      while (url.endsWith(")") && !url.includes("(")) { url = url.slice(0, -1); end -= 1; }
      links.push({ href: url, label: null, start: match.index, end });
    }
  }
  return links;
}

function InlineLinkEl({ href, children }: { href: string; children: React.ReactNode }) {
  const external = EXTERNAL_HREF.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold underline underline-offset-2 hover:opacity-80 break-words"
    >
      {children}
    </a>
  );
}

// Parse **bold**, *italic* and `code` in a plain-text segment (no links —
// those are split out before this runs).
function formatEmphasis(text: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  if (depth >= 4) return [text];
  const nodes: React.ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let i = 0;
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index));
    if (match[1] !== undefined) {
      nodes.push(<strong key={`${keyPrefix}-b${i++}`}>{formatEmphasis(match[1], `${keyPrefix}-b${i}`, depth + 1)}</strong>);
    } else if (match[2] !== undefined) {
      nodes.push(<em key={`${keyPrefix}-i${i++}`}>{formatEmphasis(match[2], `${keyPrefix}-i${i}`, depth + 1)}</em>);
    } else {
      nodes.push(
        <code key={`${keyPrefix}-c${i++}`} className="bg-muted px-1.5 py-0.5 rounded text-[13px] font-mono border border-border break-words">
          {match[3]}
        </code>
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

// Full inline rendering: links first, emphasis in the text between them.
function formatInline(text: string, keyPrefix: string): React.ReactNode[] {
  const links = findInlineLinks(text);
  if (links.length === 0) return formatEmphasis(text, keyPrefix);
  const nodes: React.ReactNode[] = [];
  let last = 0;
  links.forEach((link, idx) => {
    if (link.start > last) nodes.push(...formatEmphasis(text.slice(last, link.start), `${keyPrefix}-t${idx}`));
    // Bare long URLs display as their host; href stays complete.
    let display = link.label ?? link.href;
    if (!link.label && link.href.length > 34) {
      try {
        display = `${new URL(link.href).hostname.replace(/^www\./, "")} ›`;
      } catch {
        display = link.href;
      }
    }
    nodes.push(
      <InlineLinkEl key={`${keyPrefix}-a${idx}`} href={link.href}>
        {display}
      </InlineLinkEl>
    );
    last = link.end;
  });
  if (last < text.length) nodes.push(...formatEmphasis(text.slice(last), `${keyPrefix}-tail`));
  return nodes;
}

function OfficialSiteButton({ href, label }: { href: string; label: string }) {
  const external = EXTERNAL_HREF.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="mt-3 flex w-full sm:inline-flex sm:w-auto min-h-[48px] items-center justify-center rounded-full bg-[#0a5c38] dark:bg-[#3fb68e] px-7 py-3 text-[16px] font-semibold text-white dark:text-[#0c1015] font-sans no-underline transition-opacity hover:opacity-90"
    >
      {label} <span aria-hidden="true" className="ml-1">›</span>
    </a>
  );
}

// Render one paragraph line, applying the pill-button rule when it applies.
function renderParagraph(text: string, key: string): React.ReactNode {
  const links = findInlineLinks(text);
  const cls = "my-4 text-[17px] leading-[1.7] text-foreground font-sans";
  if (links.length === 1 && BUTTON_CONTEXT.test(text)) {
    const link = links[0];
    // Sentence text with the link removed; tidy a dangling colon/space.
    const sentence = (text.slice(0, link.start) + text.slice(link.end))
      .replace(/\s+/g, " ")
      // No dangling "guide: ." when the lifted link sat before the
      // sentence-ending punctuation.
      .replace(/\s*:\s*([.!?])\s*$/, "$1")
      .replace(/\s+([.!?])\s*$/, "$1")
      .replace(/\s*:\s*$/, "")
      .trim();
    const label = link.label && !/^https?:\/\//i.test(link.label) ? link.label : "Open official site";
    return (
      <div key={key} className={cls}>
        {sentence && <p>{formatInline(sentence, key)}</p>}
        <OfficialSiteButton href={link.href} label={label} />
      </div>
    );
  }
  return (
    <p key={key} className={cls}>
      {formatInline(text, key)}
    </p>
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
    let listOrdered = false;
    let listStart = 1;
    let listItems: string[] = [];

    const flushList = () => {
      if (inList && listItems.length > 0) {
        const listKey = `${listOrdered ? "ol" : "ul"}-${keyCounter++}`;
        const items = listItems.map((item, idx) => (
          <li key={idx}>{formatInline(item, `${listKey}-li${idx}`)}</li>
        ));
        elements.push(
          listOrdered ? (
            <ol key={listKey} start={listStart} className="my-5 list-decimal pl-6 space-y-2 text-foreground font-sans text-[17px] leading-[1.7]">
              {items}
            </ol>
          ) : (
            <ul key={listKey} className="my-5 list-disc pl-6 space-y-2 text-foreground font-sans text-[17px] leading-[1.7]">
              {items}
            </ul>
          )
        );
        listItems = [];
        inList = false;
        listOrdered = false;
        listStart = 1;
      }
    };

    lines.forEach((line) => {
      const trimmed = line.trim();

      if (trimmed.startsWith("### ")) {
        flushList();
        elements.push(
          <h3 key={`h3-${keyCounter++}`} className="text-[20px] font-bold text-foreground mt-9 mb-3 font-sans tracking-tight leading-snug">
            {trimmed.replace("### ", "")}
          </h3>
        );
      } else if (trimmed.startsWith("## ")) {
        flushList();
        elements.push(
          <h2 key={`h2-${keyCounter++}`} className="text-[26px] font-bold text-foreground mt-12 mb-4 font-sans tracking-tight leading-tight">
            {trimmed.replace("## ", "")}
          </h2>
        );
      } else if (trimmed === "---") {
        flushList();
        elements.push(<hr key={`hr-${keyCounter++}`} className="my-8 border-border" />);
      } else if (trimmed.startsWith("- ") || /^\d+\.\s+/.test(trimmed)) {
        // Numbered items keep their numbering (including 10, 11, 12…,
        // which used to fall out of the list as plain paragraphs).
        const orderedMatch = trimmed.match(/^(\d+)\.\s+/);
        const ordered = Boolean(orderedMatch);
        if (inList && ordered !== listOrdered) flushList();
        if (!inList) {
          listOrdered = ordered;
          listStart = orderedMatch ? Number(orderedMatch[1]) : 1;
        }
        inList = true;
        listItems.push(trimmed.replace(/^(-|\d+\.)\s+/, ""));
      } else if (trimmed.length > 0) {
        flushList();
        elements.push(renderParagraph(trimmed, `p-${keyCounter++}`));
      }
    });

    flushList();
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
    let cancelled = false;
    const nextFallback = fallbackPosts.find((p) => p.slug === slug);
    setPost(initialPost ?? nextFallback ?? null);
    setLoading(!(initialPost ?? nextFallback));

    async function loadData() {
      try {
        const [detailRes, listRes] = await Promise.all([
          initialPost ? Promise.resolve(null) : api.getBlogPostDetail(slug),
          api.getBlogPosts(),
        ]);
        if (cancelled) return;

        if (detailRes && detailRes.title) {
          setPost({
            id: detailRes.id,
            slug: detailRes.slug || slug,
            title: detailRes.title,
            excerpt: detailRes.excerpt || "",
            meta_description: detailRes.meta_description || detailRes.metaDescription || detailRes.excerpt || "",
            date: formatBlogDate(detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at, nextFallback?.date ?? ""),
            published_date: detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at || nextFallback?.published_date,
            updated_at: detailRes.updatedAt || detailRes.updated_at || undefined,
            readTime: formatReadTime(detailRes.body || detailRes.content || nextFallback?.content || ""),
            author: detailRes.author || "Shamsuddeen Yusuf",
            category: detailRes.category || "recruitment",
            category_display: detailRes.category_display || (detailRes.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
            content: detailRes.body || detailRes.content || "",
            cover_image: detailRes.coverImageUrl || detailRes.cover_image_url || detailRes.coverImage || detailRes.cover_image || undefined,
          });
        }

        if (listRes && listRes.results && listRes.results.length > 0) {
          const seenSlugs = new Set<string>();
          const mapped: BlogPost[] = [];
          for (const p of listRes.results) {
            const canonicalSlug = BLOG_SLUG_REDIRECTS[p.slug] ?? p.slug;
            if (!canonicalSlug || seenSlugs.has(canonicalSlug)) continue;
            seenSlugs.add(canonicalSlug);
            mapped.push({
              id: p.id,
              slug: canonicalSlug,
              title: p.title,
              excerpt: p.excerpt || "",
              meta_description: p.meta_description || p.metaDescription,
              date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, fallbackPosts.find((s) => s.slug === canonicalSlug)?.date ?? ""),
              readTime: formatReadTime(p.body || p.content || fallbackPosts.find((s) => s.slug === canonicalSlug)?.content || ""),
              author: p.author || "Shamsuddeen Yusuf",
              category: p.category || "recruitment",
              category_display: p.category_display || (p.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
              content: p.body || p.content || "",
            });
          }
          setAllPosts(mapped);
        }
      } catch (e) {
        // Fallback to static post data
      }
    }
    void loadData().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [slug, initialPost]);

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
    // The article cover when one exists (DB cover_image first, then the
    // generated-cover registry — the same resolution the og:image tag
    // uses), otherwise the site's og-share image.
    "image": post?.cover_image
      ? (post.cover_image.startsWith("http") ? post.cover_image : `https://www.recruitmentalert.com.ng${post.cover_image}`)
      : (post?.slug && blogCoverUrl(post.slug)
          ? `https://www.recruitmentalert.com.ng${blogCoverUrl(post.slug)}`
          : "https://www.recruitmentalert.com.ng/og-share.png"),
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `https://www.recruitmentalert.com.ng/blog/${post?.slug}`
    },
    "author": {
      "@type": "Person",
      "name": post?.author || "Shamsuddeen Yusuf",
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
        ogImage={post.cover_image ? toAbsoluteSiteUrl(post.cover_image) : (blogCoverUrl(post.slug) ? toAbsoluteSiteUrl(blogCoverUrl(post.slug)) : undefined)}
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
            <span>By {post.author || "Shamsuddeen Yusuf"}</span>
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
          <BlogCover coverImage={post.cover_image || blogCoverUrl(post.slug)} categoryDisplay={categoryDisplay} variant="article" title={post.title} />
        </div>

        {/* Article Body - max 680px, font 17px, line height 1.7 */}
        <article className="py-8 font-sans max-w-[680px] mx-auto text-[17px] leading-[1.7]">
          {renderMarkdownContent(post.content || post.body || "")}
        </article>

        <div className="max-w-[680px] mx-auto">
          <ShareButtons title={post.title} path={`/blog/${post.slug}`} />
        </div>

        {/* Author Bio Card */}
        <div className="mt-12 max-w-[680px] mx-auto rounded-[18px] bg-muted/50 dark:bg-muted/20 p-6 space-y-3">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-full bg-[#0a5c38] dark:bg-[#3fb68e] text-white dark:text-[#0c1015] flex items-center justify-center font-bold text-sm font-sans shrink-0">
              SY
            </div>
            <div>
              <h4 className="text-sm font-bold text-foreground">Written by {post.author || "Shamsuddeen Yusuf"}</h4>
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
