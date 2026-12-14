import { eq, desc } from "drizzle-orm";
import { db, agencies, alerts, blogPosts } from "../db/index";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";
import { jobSlug } from "../src/lib/jobSlug";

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
  const raw = String(value).trim();
  const normalized = /(Z|[+-]\d{2}:?\d{2})$/.test(raw) ? raw : `${raw.replace(" ", "T")}Z`;
  const parsed = new Date(normalized);
  if (isNaN(parsed.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(parsed);
}

// Pages whose rendered content changed in a code fix without a
// database edit (2026-12-12: FPE unconfirmed-deadline wording on
// 0035-GA, ASCETA Lagos last-verified date on 0036-GA, Nigerian
// Breweries logo/location/intro on 0039-GA + its agency page).
// lastmod is floored at the fix date; a later DB update still wins.
const CONTENT_UPDATED_FLOOR: Record<string, string> = {
  "0035-GA": "2026-12-12",
  "0036-GA": "2026-12-12",
  "0039-GA": "2026-12-12",
  "nigerian-breweries": "2026-12-12",
};
function flooredLastmod(key: string, value: string | null | undefined, fallback: string): string {
  const lastmod = toLastmod(value, fallback);
  const floor = CONTENT_UPDATED_FLOOR[key];
  return floor && floor > lastmod ? floor : lastmod;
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
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

  const urls: SitemapUrl[] = [
    { loc: "/", lastmod: today, changefreq: "daily", priority: "1.0" },
    { loc: "/jobs", lastmod: today, changefreq: "hourly", priority: "0.95" },
    { loc: "/agencies", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/blog", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/telegram", lastmod: today, changefreq: "weekly", priority: "0.85" },
    // /search server-renders the current listings and is indexable;
    // its content changes with the listings, hence daily.
    { loc: "/search", lastmod: today, changefreq: "daily", priority: "0.8" },
    { loc: "/verification", lastmod: today, changefreq: "monthly", priority: "0.75" },
    { loc: "/about", lastmod: today, changefreq: "monthly", priority: "0.7" },
    { loc: "/shamsuddeen", lastmod: today, changefreq: "monthly", priority: "0.7" },
    { loc: "/faq", lastmod: today, changefreq: "monthly", priority: "0.6" },
    { loc: "/contact", lastmod: today, changefreq: "monthly", priority: "0.6" },
    { loc: "/privacy", lastmod: today, changefreq: "yearly", priority: "0.3" },
    { loc: "/terms", lastmod: today, changefreq: "yearly", priority: "0.3" },
  ];

  const [jobRows, agencyRows, postRows] = await Promise.all([
    db
      .select({ id: alerts.id, title: alerts.title, updatedAt: alerts.updatedAt, createdAt: alerts.createdAt })
      .from(alerts)
      .where(eq(alerts.status, "APPROVED"))
      .orderBy(desc(alerts.createdAt)),
    db
      .select({ slug: agencies.slug, updatedAt: agencies.updatedAt })
      .from(agencies)
      .where(eq(agencies.isActive, true)),
    db
      .select({
        slug: blogPosts.slug,
        updatedAt: blogPosts.updatedAt,
        publishedDate: blogPosts.publishedDate,
        createdAt: blogPosts.createdAt,
      })
      .from(blogPosts)
      .where(eq(blogPosts.isPublished, true))
      .orderBy(desc(blogPosts.createdAt)),
  ]);

  for (const job of jobRows) {
    urls.push({
      loc: `/jobs/${jobSlug(job.title, formatRef(job.id))}`,
      lastmod: flooredLastmod(formatRef(job.id), job.updatedAt || job.createdAt, today),
      changefreq: "daily",
      priority: "0.9",
    });
  }

  for (const agency of agencyRows) {
    if (!agency.slug) continue;
    urls.push({
      loc: `/agencies/${agency.slug}`,
      lastmod: flooredLastmod(agency.slug, agency.updatedAt, today),
      changefreq: "weekly",
      priority: "0.8",
    });
  }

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

  // Every canonical article is a blog_posts row now (Admin System
  // migration moved the static articles into the database), so the
  // DB query above is the complete list. No hardcoded slugs.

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
