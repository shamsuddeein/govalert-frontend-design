import { eq, desc } from "drizzle-orm";
import { db, agencies, alerts, blogPosts } from "../db/index";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";

// Same ref format as server/api.ts (alert id 32 -> "0032-GA").
function formatRef(id: number): string {
  return `${id.toString().padStart(4, "0")}-GA`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toLastmod(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const parsed = new Date(value.replace(" ", "T"));
  if (isNaN(parsed.getTime())) return fallback;
  return parsed.toISOString().slice(0, 10);
}

type SitemapUrl = {
  loc: string;
  lastmod: string;
  changefreq: string;
  priority: string;
};

// The sitemap is generated from the live database on every request, so
// new jobs, agencies and blog posts appear automatically. The old
// static public/sitemap.xml listed no individual job pages at all and
// missed newer agency and blog pages. Wired into src/server.ts next to
// the /api/ handler, the same pattern the rest of the backend uses.
export async function handleSitemapRequest(): Promise<Response> {
  const today = new Date().toISOString().slice(0, 10);

  const urls: SitemapUrl[] = [
    { loc: "/", lastmod: today, changefreq: "daily", priority: "1.0" },
    { loc: "/jobs", lastmod: today, changefreq: "hourly", priority: "0.95" },
    { loc: "/agencies", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/blog", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/telegram", lastmod: today, changefreq: "weekly", priority: "0.85" },
    // /search is deliberately absent: internal search pages are thin and
    // duplicate, and the page itself is noindex — it has no place in the
    // sitemap.
    { loc: "/verification", lastmod: today, changefreq: "monthly", priority: "0.75" },
    { loc: "/about", lastmod: today, changefreq: "monthly", priority: "0.7" },
    { loc: "/shamsuddeen", lastmod: today, changefreq: "monthly", priority: "0.7" },
    { loc: "/faq", lastmod: today, changefreq: "monthly", priority: "0.6" },
    { loc: "/contact", lastmod: today, changefreq: "monthly", priority: "0.6" },
    { loc: "/privacy", lastmod: today, changefreq: "yearly", priority: "0.3" },
    { loc: "/terms", lastmod: today, changefreq: "yearly", priority: "0.3" },
  ];

  const jobRows = await db
    .select({ id: alerts.id, updatedAt: alerts.updatedAt, createdAt: alerts.createdAt })
    .from(alerts)
    .where(eq(alerts.status, "APPROVED"))
    .orderBy(desc(alerts.createdAt));
  for (const job of jobRows) {
    urls.push({
      loc: `/jobs/${formatRef(job.id)}`,
      lastmod: toLastmod(job.updatedAt || job.createdAt, today),
      changefreq: "daily",
      priority: "0.9",
    });
  }

  const agencyRows = await db
    .select({ slug: agencies.slug, updatedAt: agencies.updatedAt })
    .from(agencies)
    .where(eq(agencies.isActive, true));
  for (const agency of agencyRows) {
    if (!agency.slug) continue;
    urls.push({
      loc: `/agencies/${agency.slug}`,
      lastmod: toLastmod(agency.updatedAt, today),
      changefreq: "weekly",
      priority: "0.8",
    });
  }

  const postRows = await db
    .select({
      slug: blogPosts.slug,
      updatedAt: blogPosts.updatedAt,
      publishedDate: blogPosts.publishedDate,
      createdAt: blogPosts.createdAt,
    })
    .from(blogPosts)
    .where(eq(blogPosts.isPublished, true))
    .orderBy(desc(blogPosts.createdAt));
  for (const post of postRows) {
    if (!post.slug) continue;
    // Duplicate slugs 301 to their canonical article and must not be
    // listed — the sitemap used to point at the orphan copies.
    if (post.slug in BLOG_SLUG_REDIRECTS) continue;
    urls.push({
      loc: `/blog/${post.slug}`,
      lastmod: toLastmod(post.updatedAt || post.publishedDate || post.createdAt, today),
      changefreq: "weekly",
      priority: "0.85",
    });
  }

  // Some canonical articles live only in the static fallback data; their
  // database rows are the duplicate copies that 301 to these slugs (see
  // BLOG_SLUG_REDIRECTS), so the DB query above never lists them. Add
  // them explicitly, with their real published dates as lastmod, unless
  // a DB row with the canonical slug appears later.
  const STATIC_BLOG_ARTICLES: Record<string, string> = {
    "how-to-spot-a-fake-nnpc-recruitment": "2026-07-24",
    "official-gov-ng-recruitment-portals-the-verified-list-for-2026": "2026-07-26",
    "documents-to-prepare-before-government-recruitment": "2026-12-10",
    "how-to-write-your-cv-for-nigerian-government-jobs": "2026-12-10",
    "what-happens-after-you-apply-government-recruitment": "2026-12-10",
  };
  for (const [slug, lastmod] of Object.entries(STATIC_BLOG_ARTICLES)) {
    if (urls.some((u) => u.loc === `/blog/${slug}`)) continue;
    urls.push({
      loc: `/blog/${slug}`,
      lastmod,
      changefreq: "weekly",
      priority: "0.85",
    });
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls
      .map(
        (u) =>
          `  <url>\n    <loc>${SITE_ORIGIN}${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
