import { createFileRoute, Link, notFound, redirect } from "@tanstack/react-router";
import { useState, useEffect, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import type { BlogPost } from "../lib/blogTypes";
import { api, validateAndSanitizeAgency, validateAndSanitizeJob, type ApiAgency, type ApiJob } from "../lib/api";
import { fetchAgenciesListForSsr, fetchBlogPostForSsr, fetchJobsListForSsr } from "../lib/ssr-data";
import { getContextLinksForBlogPost } from "../lib/seoInternalLinks";
import { BLOG_SLUG_REDIRECTS } from "../lib/blogSlugRedirects";
import { formatBlogDate } from "../lib/formatDate";
import { normalizeDatePosted } from "../lib/jobPostingSchema";
import { formatReadTime } from "../lib/readTime";
import { SeoHead, resolveSocialImage, toAbsoluteSiteUrl } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Breadcrumb } from "../components/Breadcrumb";
import { BlogCover } from "../components/BlogCover";
import { Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { ShareButtons } from "../components/ShareButtons";

export const Route = createFileRoute("/blog/$slug")({
  validateSearch: (search: Record<string, unknown>): { preview?: 1 | "1"; preview_token?: string } => {
    const out: { preview?: 1 | "1"; preview_token?: string } = {};
    if (search?.preview === 1 || search?.preview === "1" || search?.preview === true) {
      // Return numeric 1 so TanStack Router's default JSON search parser (?preview=1 -> 1)
      // does not emit a 307 canonicalizing redirect to ?preview=%221%22.
      out.preview = 1;
    }
    if (typeof search?.preview_token === "string" && search.preview_token.trim()) {
      out.preview_token = search.preview_token.trim();
    }
    return out;
  },
  loaderDeps: ({ search }) => ({ preview: search.preview, previewToken: search.preview_token }),
  loader: async ({ params, deps }) => {
    const previewToken = deps.previewToken || "";
    const previewRequested = deps.preview === 1 || deps.preview === "1" || Boolean(previewToken);
    const duplicateTarget = BLOG_SLUG_REDIRECTS[params.slug];
    if (duplicateTarget && !previewRequested) {
      throw redirect({ to: "/blog/$slug", params: { slug: duplicateTarget }, statusCode: 301 });
    }
    let raw: any = null;
    let rawAgencies: any = null;
    let rawJobs: any = null;
    try {
      [raw, rawAgencies, rawJobs] = await Promise.all([
        fetchBlogPostForSsr({ data: { slug: params.slug, previewToken: previewToken || undefined } }),
        fetchAgenciesListForSsr().catch(() => null),
        fetchJobsListForSsr({ data: { ordering: "deadline", pageSize: 40 } }).catch(() => null),
      ]);
    } catch {
      raw = null;
    }
    if (!raw || !raw.title) {
      if (!previewRequested) throw notFound();
      return {
        initialPost: null,
        initialRelated: null as BlogPost[] | null,
        initialAgencies: [] as ApiAgency[],
        initialJobs: [] as ApiJob[],
        previewRequested,
      };
    }
    const contentText = raw.body || raw.content || "";
    const initialPost: BlogPost = {
      id: raw.id,
      slug: raw.slug || params.slug,
      title: raw.title,
      excerpt: raw.excerpt || "",
      meta_description: raw.metaDescription || raw.meta_description || raw.excerpt || "",
      date: raw.date || formatBlogDate(raw.publishedDate || raw.published_date || raw.createdAt || raw.created_at, ""),
      published_date: raw.publishedDate || raw.published_date || raw.createdAt || raw.created_at,
      updated_at: raw.updatedAt || raw.updated_at || undefined,
      readTime: raw.readTime || formatReadTime(contentText),
      author: raw.author || "Shamsuddeen Yusuf",
      category: raw.category || "recruitment",
      category_display: raw.category_display || (raw.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
      content: contentText,
      cover_image: raw.coverImageUrl || raw.cover_image_url || raw.coverImage || raw.cover_image || undefined,
    };
    const initialRelated: BlogPost[] | null = Array.isArray(raw._related_posts)
      ? (raw._related_posts as BlogPost[])
      : null;
    const initialAgencies: ApiAgency[] = Array.isArray(rawAgencies?.results)
      ? rawAgencies.results
          .map((item: unknown) => validateAndSanitizeAgency(item))
          .filter((ag: ApiAgency | null): ag is ApiAgency => ag !== null)
      : [];
    const initialJobs: ApiJob[] = Array.isArray(rawJobs?.results)
      ? rawJobs.results
          .map((item: unknown) => validateAndSanitizeJob(item))
          .filter((j: ApiJob | null): j is ApiJob => j !== null)
      : [];
    return { initialPost, initialRelated, initialAgencies, initialJobs, previewRequested };
  },
  component: BlogPostDetailPage,
});

function authorInitials(name: string): string {
  const parts = (name || "RA").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
    <div className="relative group my-6 w-full max-w-full min-w-0 rounded-[10px] border border-border bg-[#0d1117] text-gray-100 overflow-hidden font-mono">
      <div className="flex items-center justify-between px-4 py-2 bg-[#161b22] border-b border-gray-800 text-[11px] font-semibold text-gray-400 select-none">
        <span className="uppercase tracking-wider font-mono">{language || "code"}</span>
        <button
          onClick={handleCopy}
          type="button"
          className="inline-flex min-h-[44px] items-center gap-1.5 px-3 py-1 rounded bg-gray-800 hover:bg-gray-700 text-gray-200 text-[11px] font-medium transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-400" aria-hidden="true" />
              <span className="text-emerald-400">Copied!</span>
            </>
          ) : (
            <>
              <Copy className="size-3.5" aria-hidden="true" />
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

const SAFE_HREF = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;
const EXTERNAL_HREF = /^https?:\/\//i;

type InlineLink = { href: string; label: string | null; start: number; end: number };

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
      let url = match[3];
      let end = match.index + url.length;
      while (/[.,;:!?]$/.test(url)) {
        url = url.slice(0, -1);
        end -= 1;
      }
      while (url.endsWith(")") && !url.includes("(")) {
        url = url.slice(0, -1);
        end -= 1;
      }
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
      className="text-primary font-semibold underline underline-offset-2 hover:opacity-80 break-words"
    >
      {children}
    </a>
  );
}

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
        </code>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function formatInline(text: string, keyPrefix: string): React.ReactNode[] {
  const links = findInlineLinks(text);
  if (links.length === 0) return formatEmphasis(text, keyPrefix);
  const nodes: React.ReactNode[] = [];
  let last = 0;
  links.forEach((link, idx) => {
    if (link.start > last) nodes.push(...formatEmphasis(text.slice(last, link.start), `${keyPrefix}-t${idx}`));
    let display = link.label ?? link.href;
    if (!link.label && link.href.length > 36) {
      try {
        display = new URL(link.href).hostname.replace(/^www\./, "");
      } catch {
        display = link.href;
      }
    }
    nodes.push(
      <InlineLinkEl key={`${keyPrefix}-a${idx}`} href={link.href}>
        {display}
      </InlineLinkEl>,
    );
    last = link.end;
  });
  if (last < text.length) nodes.push(...formatEmphasis(text.slice(last), `${keyPrefix}-tail`));
  return nodes;
}

// Render every paragraph safely as editorial prose without heuristically
// lifting links into official CTA buttons (prevents scam-example URLs
// near "apply" / "register" from ever rendering as endorsed buttons).
function renderParagraph(text: string, key: string): React.ReactNode {
  return (
    <p key={key} className="my-4 text-[17px] leading-[1.7] text-foreground font-sans">
      {formatInline(text, key)}
    </p>
  );
}

function renderMarkdownContent(content: string) {
  if (!content) return null;
  const normalizedContent = content.replace(/\r\n/g, "\n");
  const elements: React.ReactNode[] = [];
  // If an article uses ### without any ##, promote ### -> <h2> (and #### -> <h3>)
  // so every blog page maintains a valid H1 -> H2 -> H3 accessibility outline.
  const hasExplicitH2 = /^##\s+/m.test(normalizedContent);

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
    let quoteLines: string[] = [];
    let tableRows: string[][] = [];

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
          ),
        );
        listItems = [];
        inList = false;
        listOrdered = false;
        listStart = 1;
      }
    };

    const flushQuote = () => {
      if (quoteLines.length > 0) {
        const qKey = `bq-${keyCounter++}`;
        elements.push(
          <blockquote
            key={qKey}
            className="my-6 border-l-4 border-primary bg-muted/60 dark:bg-card rounded-r-[10px] px-5 py-4 text-[15px] leading-relaxed text-foreground space-y-1.5"
          >
            {quoteLines.map((ql, idx) => (
              <p key={idx}>{formatInline(ql, `${qKey}-${idx}`)}</p>
            ))}
          </blockquote>,
        );
        quoteLines = [];
      }
    };

    const flushTable = () => {
      if (tableRows.length >= 2) {
        const tKey = `tbl-${keyCounter++}`;
        const header = tableRows[0];
        const body = tableRows.slice(1).filter((r) => !r.every((c) => /^[-:\s]+$/.test(c)));
        elements.push(
          <div key={tKey} className="my-6 overflow-x-auto rounded-[10px] border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/70 border-b border-border">
                <tr>
                  {header.map((cell, ci) => (
                    <th key={ci} scope="col" className="px-4 py-2.5 font-semibold text-foreground">
                      {formatInline(cell, `${tKey}-h-${ci}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {body.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="px-4 py-2.5 text-muted-foreground align-top">
                        {formatInline(cell, `${tKey}-r${ri}-c${ci}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
      }
      tableRows = [];
    };

    const flushAll = () => {
      flushList();
      flushQuote();
      flushTable();
    };

    lines.forEach((line) => {
      const trimmed = line.trim();

      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        flushList();
        flushQuote();
        const cells = trimmed
          .slice(1, -1)
          .split("|")
          .map((c) => c.trim());
        tableRows.push(cells);
        return;
      } else {
        flushTable();
      }

      if (trimmed.startsWith("> ")) {
        flushList();
        quoteLines.push(trimmed.slice(2).trim());
        return;
      } else {
        flushQuote();
      }

      if (trimmed.startsWith("# ")) {
        flushList();
        elements.push(
          <h2 key={`h2-${keyCounter++}`} className="text-[26px] font-bold text-foreground mt-12 mb-4 font-sans tracking-tight leading-tight">
            {formatInline(trimmed.slice(2), `h2-${keyCounter}`)}
          </h2>,
        );
      } else if (trimmed.startsWith("#### ")) {
        flushList();
        const headingText = trimmed.slice(5);
        const headingKey = `h4-${keyCounter++}`;
        elements.push(
          hasExplicitH2 ? (
            <h4 key={headingKey} className="text-[18px] font-bold text-foreground mt-7 mb-2.5 font-sans tracking-tight leading-snug">
              {formatInline(headingText, headingKey)}
            </h4>
          ) : (
            <h3 key={headingKey} className="text-[19px] font-bold text-foreground mt-8 mb-3 font-sans tracking-tight leading-snug">
              {formatInline(headingText, headingKey)}
            </h3>
          ),
        );
      } else if (trimmed.startsWith("### ")) {
        flushList();
        const headingText = trimmed.slice(4);
        const headingKey = `h3-${keyCounter++}`;
        elements.push(
          hasExplicitH2 ? (
            <h3 key={headingKey} className="text-[20px] font-bold text-foreground mt-9 mb-3 font-sans tracking-tight leading-snug">
              {formatInline(headingText, headingKey)}
            </h3>
          ) : (
            <h2 key={headingKey} className="text-[24px] font-bold text-foreground mt-11 mb-3.5 font-sans tracking-tight leading-snug">
              {formatInline(headingText, headingKey)}
            </h2>
          ),
        );
      } else if (trimmed.startsWith("## ")) {
        flushList();
        const headingKey = `h2-${keyCounter++}`;
        elements.push(
          <h2 key={headingKey} className="text-[26px] font-bold text-foreground mt-12 mb-4 font-sans tracking-tight leading-tight">
            {formatInline(trimmed.slice(3), headingKey)}
          </h2>,
        );
      } else if (trimmed === "---") {
        flushList();
        elements.push(<hr key={`hr-${keyCounter++}`} className="my-8 border-border" />);
      } else if (trimmed.startsWith("- ") || /^\d+\.\s+/.test(trimmed)) {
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

    flushAll();
  };

  while ((match = codeBlockRegex.exec(normalizedContent)) !== null) {
    const textBefore = normalizedContent.substring(lastIndex, match.index);
    if (textBefore) processTextChunk(textBefore);

    const language = match[1] || "code";
    const code = match[2];
    elements.push(<CodeBlock key={`code-${keyCounter++}`} code={code} language={language} />);
    lastIndex = match.index + match[0].length;
  }

  const remainingText = normalizedContent.substring(lastIndex);
  if (remainingText) processTextChunk(remainingText);

  return elements;
}

function BlogPostDetailPage() {
  const { slug } = Route.useParams();
  const { preview, preview_token: previewToken } = Route.useSearch();
  const { initialPost, initialRelated, initialAgencies, initialJobs, previewRequested } = Route.useLoaderData();
  const isStaffPreview = preview === 1 || preview === "1";
  const isPreviewMode = isStaffPreview || Boolean(previewToken) || previewRequested;
  const [post, setPost] = useState<BlogPost | null>(isPreviewMode ? null : initialPost ?? null);
  const [loading, setLoading] = useState(isPreviewMode || !initialPost);
  const [isDraftPreview, setIsDraftPreview] = useState(false);
  const [allPosts, setAllPosts] = useState<BlogPost[]>(initialRelated ?? []);

  useEffect(() => {
    let cancelled = false;
    setIsDraftPreview(false);
    setPost(isPreviewMode ? null : initialPost ?? null);
    setAllPosts(initialRelated ?? []);
    setLoading(isPreviewMode || !initialPost);

    const shouldFetchDetail = isPreviewMode || !initialPost;
    const shouldFetchList = initialRelated === null;
    if (!shouldFetchDetail && !shouldFetchList) {
      return () => {
        cancelled = true;
      };
    }

    async function loadData() {
      try {
        const [detailRes, listRes] = await Promise.all([
          shouldFetchDetail
            ? api.getBlogPostDetail(slug, { preview: isStaffPreview, previewToken: previewToken || undefined })
            : Promise.resolve(null),
          shouldFetchList ? api.getBlogPosts() : Promise.resolve(null),
        ]);
        if (cancelled) return;

        if (detailRes && detailRes.title) {
          const contentText = detailRes.body || detailRes.content || "";
          setIsDraftPreview(
            Boolean(detailRes._draft_preview || detailRes.is_published === false || detailRes.isPublished === false),
          );
          setPost({
            id: detailRes.id,
            slug: detailRes.slug || slug,
            title: detailRes.title,
            excerpt: detailRes.excerpt || "",
            meta_description: detailRes.meta_description || detailRes.metaDescription || detailRes.excerpt || "",
            date: formatBlogDate(
              detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at,
              "",
            ),
            published_date:
              detailRes.publishedDate || detailRes.published_date || detailRes.createdAt || detailRes.created_at,
            updated_at: detailRes.updatedAt || detailRes.updated_at || undefined,
            readTime: detailRes.readTime || detailRes.read_time || formatReadTime(contentText),
            author: detailRes.author || "Shamsuddeen Yusuf",
            category: detailRes.category || "recruitment",
            category_display: detailRes.category_display || (detailRes.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
            content: contentText,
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
            const contentText = p.body || p.content || "";
            const readTime =
              p.readTime ||
              p.read_time ||
              (typeof p.readingTime === "number" ? `${p.readingTime} min read` : formatReadTime(contentText));
            mapped.push({
              id: p.id,
              slug: canonicalSlug,
              title: p.title,
              excerpt: p.excerpt || "",
              meta_description: p.meta_description || p.metaDescription,
              date: formatBlogDate(p.publishedDate || p.published_date || p.createdAt || p.created_at, ""),
              readTime,
              author: p.author || "Shamsuddeen Yusuf",
              category: p.category || "recruitment",
              category_display: p.category_display || (p.category === "tech" ? "Tech Guides" : "Recruitment Guides"),
              content: contentText,
            });
          }
          setAllPosts(mapped);
        }
      } catch {
        // Fallback already handled via SSR loader
      }
    }
    void loadData().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [slug, initialPost, initialRelated, isPreviewMode, isStaffPreview, previewToken]);

  const relatedPosts = useMemo(() => {
    if (!post) return [];
    const STOP = new Set(["the","and","for","with","your","you","how","what","when","from","that","this","are","into","nigeria","nigerian","recruitment","jobs","job","guide","guides"]);
    const tokens = (s: string) =>
      new Set((s || "").toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/[\s-]+/).filter((w) => w.length > 3 && !STOP.has(w)));
    const isTechPost = (p: BlogPost) =>
      (p.category || "").toLowerCase().includes("tech") ||
      p.slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included";
    const currentTokens = tokens(`${post.title} ${post.excerpt || ""} ${post.slug.replace(/-/g, " ")}`);
    const pool = new Map<string, BlogPost>();
    for (const p of allPosts) {
      if (p.slug && p.slug !== post.slug && !pool.has(p.slug)) pool.set(p.slug, p);
    }
    return Array.from(pool.values())
      .map((p) => {
        let score = 0;
        if (isTechPost(p) === isTechPost(post)) score += 2;
        if (p.category_display && post.category_display && p.category_display === post.category_display) score += 4;
        if ((p.category || "") === (post.category || "")) score += 2;
        for (const w of tokens(`${p.title} ${p.excerpt || ""} ${p.slug.replace(/-/g, " ")}`)) {
          if (currentTokens.has(w)) score += 1;
        }
        const when = Date.parse(p.published_date || p.created_at || p.date || "");
        return { p, score, when: Number.isNaN(when) ? 0 : when };
      })
      .sort((a, b) => b.score - a.score || b.when - a.when)
      .slice(0, 3)
      .map((x) => x.p);
  }, [allPosts, post]);

  const isTechCategory =
    (post?.category || "").toLowerCase().includes("tech") ||
    post?.slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included";
  const categoryDisplay = isTechCategory ? "Tech Guides" : "Recruitment Guides";
  const authorName = post?.author || "Shamsuddeen Yusuf";
  const isFounder = /shamsuddeen/i.test(authorName);

  const blogArticleSchema = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post?.title ?? "",
    description: post?.meta_description || post?.excerpt,
    datePublished: post?.published_date || undefined,
    dateModified: post?.updated_at || post?.published_date || undefined,
    image: resolveSocialImage(post?.cover_image),
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `https://www.recruitmentalert.com.ng/blog/${post?.slug}`,
    },
    author: {
      "@type": "Person",
      name: authorName,
      ...(isFounder ? { url: "https://www.recruitmentalert.com.ng/shamsuddeen" } : {}),
    },
    publisher: {
      "@type": "Organization",
      name: "RecruitmentAlert",
      url: "https://www.recruitmentalert.com.ng",
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Blog", item: "https://www.recruitmentalert.com.ng/blog" },
      { "@type": "ListItem", position: 3, name: post?.title ?? "", item: `https://www.recruitmentalert.com.ng/blog/${post?.slug}` },
    ],
  };

  const renderedMarkdown = useMemo(
    () => renderMarkdownContent(post?.content || post?.body || ""),
    [post?.content, post?.body],
  );
  const contextLinks = useMemo(
    () =>
      post
        ? getContextLinksForBlogPost({
            slug: post.slug,
            title: post.title,
            agencies: initialAgencies,
            jobs: initialJobs,
          })
        : { agencyLinks: [], jobLinks: [] },
    [post?.slug, post?.title, initialAgencies, initialJobs],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
        <Nav />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 py-10 sm:px-6 outline-none">
          <p className="text-sm text-muted-foreground">Loading article...</p>
        </main>
        <Footer />
      </div>
    );
  }
  if (!post) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
        <SeoHead title="Article Not Found | RecruitmentAlert" description="This article could not be found." noindex />
        <Nav />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 py-12 sm:px-6 outline-none space-y-4">
          <BackButton to="/blog" label="Back to Blog" />
          <h1 className="text-2xl font-bold tracking-tight">Article not found</h1>
          <p className="text-sm text-muted-foreground">
            This guide may have moved, expired from draft preview, or does not exist.
          </p>
        </main>
        <Footer />
      </div>
    );
  }

  const resolvedCover = post.cover_image || undefined;
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={`${post.title} | RecruitmentAlert`}
        description={post.meta_description || post.excerpt}
        canonicalUrl={`/blog/${post.slug}`}
        ogType="article"
        publishedTime={normalizeDatePosted(post.published_date)}
        modifiedTime={normalizeDatePosted(post.updated_at || post.published_date)}
        noindex={Boolean(isDraftPreview || isPreviewMode)}
        ogImage={resolvedCover ? toAbsoluteSiteUrl(resolvedCover) : undefined}
        preloadImage={resolvedCover}
        jsonLd={[blogArticleSchema, breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[760px] w-full px-4 sm:px-6 py-8 sm:py-12 outline-none">
        {isDraftPreview && (
          <div className="max-w-[680px] mx-auto mb-4 rounded-[10px] border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs text-foreground flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Staff Draft Preview:</strong> This article is currently unpublished and hidden from public <code className="font-mono">/blog</code> listings.
            </span>
            <Link to="/admin/blog" className="font-semibold text-primary hover:underline underline-offset-2">
              Manage in Blog Admin
            </Link>
          </div>
        )}
        <div className="max-w-[680px] mx-auto mb-3">
          <BackButton to="/blog" label="Back to Blog" />
        </div>

        <div className="max-w-[680px] mx-auto">
          <Breadcrumb
            items={[
              { label: "Home", to: "/" },
              { label: "Blog", to: "/blog" },
              { label: categoryDisplay },
            ]}
          />
        </div>

        {/* Header */}
        <div className="space-y-4 pb-2 text-left max-w-[680px] mx-auto">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-sans text-muted-foreground">
            <span className="font-bold uppercase tracking-[0.08em] text-[11px] text-primary">
              {categoryDisplay}
            </span>
            <span className="inline-flex items-center gap-2.5">
              <span aria-hidden="true">·</span>
              <span>{post.date ? `${post.date} · ${post.readTime}` : post.readTime}</span>
            </span>
            <span className="inline-flex items-center gap-2.5">
              <span aria-hidden="true">·</span>
              <span>
                By{" "}
                {isFounder ? (
                  <Link to="/shamsuddeen" className="text-foreground font-medium hover:text-primary hover:underline underline-offset-2">
                    {authorName}
                  </Link>
                ) : (
                  authorName
                )}
              </span>
            </span>
          </div>

          <h1 className="text-[clamp(1.625rem,5.5vw,2.5rem)] font-bold tracking-tight text-foreground leading-[1.12] font-sans break-words">
            {post.title}
          </h1>
          {post.slug === "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone" && (
            <p className="rounded-[14px] bg-muted/70 border border-border/70 px-4 py-3 text-[14px] leading-relaxed text-muted-foreground">
              <span className="font-bold text-foreground">Update checked 19 December 2026:</span> this list is from 8 December 2026 and is superseded where an employer has since opened. UNIZIK now lists 381 roles closing 29 Jan 2027, and WFP roles close 27 and 31 Dec 2026. Check the agency page and open jobs before you rely on this list.
            </p>
          )}
          {post.slug === "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included" && (
            <p className="rounded-[14px] bg-muted/70 border border-border/70 px-4 py-3 text-[14px] leading-relaxed text-muted-foreground">
              A free skills course, separate from Nigerian recruitment. For jobs, see <Link to="/jobs" className="font-semibold text-primary hover:underline underline-offset-4">open jobs</Link> and join Telegram alerts below.
            </p>
          )}
          {post.excerpt && (
            <p className="text-sm sm:text-base text-muted-foreground font-sans leading-relaxed">
              {post.excerpt}
            </p>
          )}
        </div>

        {/* Cover */}
        <div className="max-w-[680px] mx-auto mt-7">
          <BlogCover
            coverImage={post.cover_image}
            slug={post.slug}
            categoryDisplay={categoryDisplay}
            variant="article"
            title={post.title}
            priority
          />
        </div>

        {/* Article Body */}
        <article className="py-8 font-sans max-w-[680px] mx-auto text-[17px] leading-[1.7]">
          {renderedMarkdown}
        </article>

        {(contextLinks.agencyLinks.length > 0 || contextLinks.jobLinks.length > 0) && (
          <section
            aria-label="Related official portals and open jobs"
            className="max-w-[680px] mx-auto mb-8 rounded-[14px] border border-border bg-card p-5 space-y-3"
          >
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Related portals &amp; open jobs
            </p>
            <div className="flex flex-col divide-y divide-border/70 border-t border-border/70">
              {contextLinks.agencyLinks.map((item) => (
                <Link
                  key={item.href}
                  to={item.href as "/agencies"}
                  className="flex min-h-[44px] items-center justify-between gap-4 py-2.5 text-sm font-semibold text-foreground hover:text-primary hover:underline underline-offset-4"
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-primary">›</span>
                </Link>
              ))}
              {contextLinks.jobLinks.map((item) => (
                <Link
                  key={item.href}
                  to={item.href as "/jobs"}
                  className="flex min-h-[44px] items-center justify-between gap-4 py-2.5 text-sm font-semibold text-foreground hover:text-primary hover:underline underline-offset-4"
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-primary">›</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Next-step CTA on every post so no article is a dead end */}
        {(
          <div className="max-w-[680px] mx-auto mb-8 rounded-[14px] border border-border bg-muted/60 dark:bg-card p-5 space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-[0.1em] text-foreground">
              {isTechCategory ? "Get the next opportunity early" : "Check before you apply"}
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {isTechCategory
                ? "Join Telegram for alerts now, or see the jobs open today."
                : "Always check an agency\u2019s real portal address in our directory and do not pay anybody for a government job form or shortlist."}
            </p>
            <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold">
              <Link to="/telegram" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                Telegram alerts <span aria-hidden="true" className="ml-1">›</span>
              </Link>
              <Link to="/jobs" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                See open jobs <span aria-hidden="true" className="ml-1">›</span>
              </Link>
              <Link to="/agencies" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                Check Agency Directory <span aria-hidden="true" className="ml-1">›</span>
              </Link>
              <Link to="/verification" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                How to know a job is real <span aria-hidden="true" className="ml-1">›</span>
              </Link>
              <Link to="/contact" className="inline-flex min-h-[44px] items-center text-primary hover:underline underline-offset-4">
                Report a fake site <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            </div>
          </div>
        )}

        <div className="max-w-[680px] mx-auto">
          <ShareButtons title={post.title} path={`/blog/${post.slug}`} />
        </div>

        {/* Author Bio Card */}
        <div className="mt-10 max-w-[680px] mx-auto rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-5 sm:p-6">
          <div className="flex items-start gap-3.5">
            <div
              aria-hidden="true"
              className="size-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold text-sm font-sans shrink-0"
            >
              {authorInitials(authorName)}
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">
                Written by{" "}
                {isFounder ? (
                  <Link to="/shamsuddeen" className="text-primary hover:underline underline-offset-4">
                    {authorName}
                  </Link>
                ) : (
                  authorName
                )}
              </p>
              <p className="text-xs text-muted-foreground font-sans mt-1 leading-relaxed">
                {isFounder
                  ? "Founder of RecruitmentAlert. Posts real Nigerian jobs with the employer's own link and closing date."
                  : "Contributor at RecruitmentAlert."}
              </p>
            </div>
          </div>
        </div>

        {/* Related Posts Section */}
        {relatedPosts.length > 0 && (
          <section className="mt-14 max-w-[680px] mx-auto space-y-5">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-[22px] font-bold tracking-tight text-foreground font-sans">Related Articles</h2>
              <Link
                to="/blog"
                className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary hover:underline font-sans"
              >
                View all guides <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            </div>

            <div className="flex flex-col divide-y divide-border border-t border-b border-border">
              {relatedPosts.map((rel) => (
                <Link
                  key={rel.slug}
                  to="/blog/$slug"
                  params={{ slug: rel.slug }}
                  className="group py-5 block"
                >
                  <span className="text-[11px] font-bold uppercase tracking-[0.08em] font-sans text-muted-foreground">
                    {(rel.category || "").toLowerCase().includes("tech") ? "Tech Guides" : "Recruitment Guides"}
                  </span>
                  <h3 className="mt-1 text-[17px] font-bold text-foreground leading-snug line-clamp-2 group-hover:text-primary group-hover:underline underline-offset-4">
                    {rel.title}
                  </h3>
                  <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
                    <span>
                      {rel.date ? `${rel.date} · ` : ""}
                      {rel.readTime}
                    </span>
                    <span className="text-primary font-semibold">
                      Read <span aria-hidden="true">›</span>
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="mt-10 pt-6 border-t border-border max-w-[680px] mx-auto">
          <Link
            to="/blog"
            className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary hover:underline font-sans"
          >
            <span aria-hidden="true" className="mr-1">‹</span> Back to Blog
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
