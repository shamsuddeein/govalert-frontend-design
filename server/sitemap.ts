import { eq, desc } from "drizzle-orm";
import { db, client, agencies, agencyStatusHubs, alerts, blogPosts, cmsPages } from "../db/index";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";
import { redirectManager } from "./redirects-instance";
import { publicPageCacheTags } from "./cache-tags";
import { jobSlug } from "../src/lib/jobSlug";
import { getActiveStateHubs } from "../src/lib/stateHubs";
import { hasVerificationEvidence } from "../src/lib/verification";
import {
  getSeoConfigReadOnly,
  isPrivateSitemapPath,
  recordSitemapGenerationStats,
} from "./seo-cover-service";

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";

// Last copy change to the static pages below (channel-only Telegram
// copy, 2026-12-16). Listing pages above keep a daily lastmod because
// their job/agency content really does change.
const STATIC_LASTMOD = "2026-12-16";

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

function resolveSitemapImage(raw: string | null | undefined): string | null {
  const s = String(raw || "").trim();
  if (!s || s.toLowerCase().endsWith(".svg")) return null;
  if (/^https?:\/\//i.test(s)) return s;
  const path = s.startsWith("/") ? s : `/${s}`;
  if (path.startsWith("/api/v1/media/")) {
    return `${SITE_ORIGIN}${path}${path.includes("?") ? "&" : "?"}og=1`;
  }
  return `${SITE_ORIGIN}${path}`;
}

type SitemapUrl = {
  loc: string;
  lastmod: string;
  changefreq: string;
  priority: string;
  image?: { url: string; title: string };
};

// The sitemap is generated from the live database on every request, so
// new jobs, agencies and blog posts appear automatically. The old
// static public/sitemap.xml listed no individual job pages at all and
// missed newer agency and blog pages. Wired into src/server.ts next to
// the /api/ handler, the same pattern the rest of the backend uses.
export async function handleSitemapRequest(options?: {
  recordStats?: boolean;
}): Promise<Response> {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const seoCfg = await getSeoConfigReadOnly(client).catch(() => null);
  const includeJobs = seoCfg ? seoCfg.sitemap_include_jobs : true;
  const includeAgencies = seoCfg ? seoCfg.sitemap_include_agencies : true;
  const includeBlog = seoCfg ? seoCfg.sitemap_include_blog : true;
  const includeStateHubs = seoCfg ? seoCfg.sitemap_include_state_hubs : true;
  const excludedSet = new Set(seoCfg?.sitemap_excluded_paths ?? []);
  const prio = seoCfg?.sitemap_priorities ?? {
    home: "1.0",
    jobs: "0.9",
    agencies: "0.8",
    blog: "0.85",
    state_hubs: "0.8",
    static: "0.6",
  };
  const freq = seoCfg?.sitemap_changefreqs ?? {
    home: "daily",
    jobs: "daily",
    agencies: "weekly",
    blog: "weekly",
    state_hubs: "daily",
    static: "monthly",
  };

  const urls: SitemapUrl[] = [
    { loc: "/", lastmod: today, changefreq: freq.home, priority: prio.home },
    { loc: "/jobs", lastmod: today, changefreq: "hourly", priority: prio.jobs },
    { loc: "/agencies", lastmod: today, changefreq: freq.agencies, priority: prio.agencies },
    { loc: "/blog", lastmod: today, changefreq: freq.blog, priority: prio.blog },
    { loc: "/university-jobs", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/healthcare-jobs", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/closing-soon", lastmod: today, changefreq: "daily", priority: "0.9" },
    { loc: "/latest-recruitment-in-nigeria", lastmod: today, changefreq: "daily", priority: "0.95" },
    { loc: "/institutions", lastmod: today, changefreq: "daily", priority: "0.9" },
    // Static pages carry the date their copy last changed, not today:
    // a lastmod that moves every day teaches crawlers to ignore it.
    // Bump STATIC_LASTMOD when any of these pages' copy changes.
    { loc: "/telegram", lastmod: STATIC_LASTMOD, changefreq: "weekly", priority: "0.85" },
    // /search canonicalizes to /jobs, so it is not listed.
    { loc: "/verification", lastmod: STATIC_LASTMOD, changefreq: freq.static, priority: "0.75" },
    { loc: "/about", lastmod: STATIC_LASTMOD, changefreq: freq.static, priority: "0.7" },
    { loc: "/shamsuddeen", lastmod: STATIC_LASTMOD, changefreq: freq.static, priority: "0.7" },
    { loc: "/faq", lastmod: STATIC_LASTMOD, changefreq: freq.static, priority: prio.static },
    { loc: "/contact", lastmod: STATIC_LASTMOD, changefreq: freq.static, priority: prio.static },
    { loc: "/privacy", lastmod: STATIC_LASTMOD, changefreq: "yearly", priority: "0.3" },
    { loc: "/terms", lastmod: STATIC_LASTMOD, changefreq: "yearly", priority: "0.3" },
  ];

  const [jobRows, agencyRows, statusHubRows, postRows, cmsRows] = await Promise.all([
    db
      .select({
        id: alerts.id,
        title: alerts.title,
        closingDate: alerts.closingDate,
        deadline: alerts.deadline,
        eventType: alerts.eventType,
        trustScore: alerts.trustScore,
        isVerified: alerts.isVerified,
        verifiedAt: alerts.verifiedAt,
        sourceUrl: alerts.sourceUrl,
        coverImageUrl: alerts.coverImageUrl,
        locationState: alerts.locationState,
        location: alerts.location,
        updatedAt: alerts.updatedAt,
        createdAt: alerts.createdAt,
      })
      .from(alerts)
      .where(eq(alerts.status, "APPROVED"))
      .orderBy(desc(alerts.createdAt)),
    db
      .select({ slug: agencies.slug, updatedAt: agencies.updatedAt })
      .from(agencies)
      .where(eq(agencies.isActive, true)),
    db
      .select({
        agencySlug: agencyStatusHubs.agencySlug,
        checkedDate: agencyStatusHubs.checkedDate,
      })
      .from(agencyStatusHubs)
      .where(eq(agencyStatusHubs.isActive, true))
      .catch(() => [] as Array<{ agencySlug: string; checkedDate: string }>),
    db
      .select({
        slug: blogPosts.slug,
        title: blogPosts.title,
        coverImageUrl: blogPosts.coverImageUrl,
        updatedAt: blogPosts.updatedAt,
        publishedDate: blogPosts.publishedDate,
        createdAt: blogPosts.createdAt,
      })
      .from(blogPosts)
      .where(eq(blogPosts.isPublished, true))
      .orderBy(desc(blogPosts.createdAt)),
    db
      .select({
        routePath: cmsPages.routePath,
        checkedDate: cmsPages.checkedDate,
        updatedAt: cmsPages.updatedAt,
        isActive: cmsPages.isActive,
      })
      .from(cmsPages)
      .where(eq(cmsPages.isActive, true))
      .catch(
        () =>
          [] as Array<{
            routePath: string;
            checkedDate: string;
            updatedAt: string;
            isActive: boolean;
          }>,
      ),
  ]);

  const cmsLastmodByRoute = new Map<string, string>();
  for (const c of cmsRows) {
    const route = String(c.routePath || "").trim();
    if (!route || !route.startsWith("/")) continue;
    const candidate = c.checkedDate
      ? toLastmod(c.checkedDate, STATIC_LASTMOD)
      : toLastmod(c.updatedAt, STATIC_LASTMOD);
    const prev = cmsLastmodByRoute.get(route) || STATIC_LASTMOD;
    if (candidate > prev) {
      cmsLastmodByRoute.set(route, candidate);
    }
  }
  for (const u of urls) {
    const cmsDate = cmsLastmodByRoute.get(u.loc);
    if (cmsDate && cmsDate > u.lastmod) {
      u.lastmod = cmsDate;
    }
  }

  const hubCheckedDateBySlug = new Map<string, string>();
  for (const h of statusHubRows) {
    const slugKey = String(h.agencySlug || "").trim().toLowerCase();
    const checked = String(h.checkedDate || "").trim();
    if (slugKey && checked) {
      hubCheckedDateBySlug.set(slugKey, checked);
    }
  }

  if (includeJobs) {
    for (const job of jobRows) {
      // Expired jobs leave the sitemap (the page stays up, labelled
      // Closed, for anyone holding the link). Search Console was
      // still being pointed at UDUTH weeks after it closed.
      const closingDay = String(job.closingDate || "").slice(0, 10);
      if (job.eventType === "RECRUITMENT_CLOSED") continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(closingDay) && closingDay < today) continue;
      // Unconfirmed adverts can carry an apply-well-before date in the
      // free-text deadline with no ISO closing date. Once that date has
      // passed, stop pointing Google at the listing instead of keeping
      // a dead job in the sitemap forever.
      const deadlineText = String(job.deadline || "");
      if (/\bclosed\b/i.test(deadlineText)) continue;
      if (!closingDay && /earliest reported|apply well before|exact closing[^.]*unconfirmed|some listings state/i.test(deadlineText)) {
        const months: Record<string, string> = { january: "01", february: "02", march: "03", april: "04", may: "05", june: "06", july: "07", august: "08", september: "09", october: "10", november: "11", december: "12" };
        const match = deadlineText.match(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i);
        if (match) {
          const applyBefore = `${match[3]}-${months[match[2].toLowerCase()]}-${match[1].padStart(2, "0")}`;
          if (applyBefore < today) continue;
        }
      }
      const itemLastmod = flooredLastmod(formatRef(job.id), job.updatedAt || job.createdAt, today);
      const imageUrl = resolveSitemapImage(job.coverImageUrl);
      urls.push({
        loc: `/jobs/${jobSlug(job.title, formatRef(job.id))}`,
        lastmod: itemLastmod,
        changefreq: freq.jobs,
        priority: prio.jobs,
        ...(imageUrl ? { image: { url: imageUrl, title: job.title } } : {}),
      });
    }
  }

  let latestOpenJobLastmod = "";
  const stateLastmodMap = new Map<string, string>();
  for (const job of jobRows) {
    const closingDay = String(job.closingDate || "").slice(0, 10);
    if (job.eventType === "RECRUITMENT_CLOSED") continue;
    if (/^\d{4}-\d{2}-\d{2}$/.test(closingDay) && closingDay < today) continue;
    const itemDate = flooredLastmod(formatRef(job.id), job.updatedAt || job.createdAt, today);
    if (itemDate > latestOpenJobLastmod) latestOpenJobLastmod = itemDate;
    const stKey = String(job.locationState || "").trim().toLowerCase();
    if (stKey && itemDate > (stateLastmodMap.get(stKey) || "")) {
      stateLastmodMap.set(stKey, itemDate);
    }
  }

  const seenLocs = new Set(urls.map((u) => u.loc));

  // Emit /jobs-by-state and individual state hubs ONLY where real open
  // approved jobs currently exist (no empty 37-state doorway pages).
  if (includeStateHubs) {
    const activeStateHubs = getActiveStateHubs(
      jobRows.map((job) => ({
        status:
          job.eventType === "RECRUITMENT_CLOSED"
            ? "closed"
            : hasVerificationEvidence({ ...job, status: "APPROVED" })
              ? "verified"
              : "likely",
        closingDate: job.closingDate,
        locationState: job.locationState,
        location: job.location,
      })),
    );
    if (activeStateHubs.length > 0) {
      urls.push({
        loc: "/jobs-by-state",
        lastmod: latestOpenJobLastmod || today,
        changefreq: freq.state_hubs,
        priority: "0.85",
      });
      seenLocs.add("/jobs-by-state");
      for (const hub of activeStateHubs) {
        const stateLoc = `/jobs-by-state/${hub.slug}`;
        if (!seenLocs.has(stateLoc)) {
          seenLocs.add(stateLoc);
          const hubDate =
            stateLastmodMap.get(hub.name.toLowerCase()) || latestOpenJobLastmod || today;
          urls.push({ loc: stateLoc, lastmod: hubDate, changefreq: freq.state_hubs, priority: prio.state_hubs });
        }
      }
    }
  }

  if (includeAgencies) {
    for (const agency of agencyRows) {
      // Only real slugs: a template variable or placeholder must never
      // reach the sitemap (GSC crawled /agencies/$agencyShort once).
      if (!agency.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(agency.slug)) continue;
      if (seenLocs.has(`/agencies/${agency.slug}`)) continue;
      seenLocs.add(`/agencies/${agency.slug}`);
      // Floor lastmod at the DB status hub checked date; a later
      // DB update wins. (Cutover stage 4: no code registry fallback;
      // NASIMS is a DB agency row since stage 2.)
      const checkedDate = hubCheckedDateBySlug.get(agency.slug.toLowerCase());
      const dbLastmod = flooredLastmod(agency.slug, agency.updatedAt, today);
      urls.push({
        loc: `/agencies/${agency.slug}`,
        lastmod: checkedDate && checkedDate > dbLastmod ? checkedDate : dbLastmod,
        changefreq: freq.agencies,
        priority: prio.agencies,
      });
    }
  }

  const activeRedirectedBlogSlugs = await redirectManager.getActiveBlogSlugRedirectSet().catch(
    () => new Set(Object.keys(BLOG_SLUG_REDIRECTS)),
  );

  if (includeBlog) {
    for (const post of postRows) {
      if (!post.slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) continue;
      if (seenLocs.has(`/blog/${post.slug}`)) continue;
      seenLocs.add(`/blog/${post.slug}`);
      // Duplicate slugs 301 to their canonical article and must not be
      // listed — the sitemap used to point at the orphan copies.
      if (activeRedirectedBlogSlugs.has(post.slug)) continue;
      const postLastmod = toLastmod(post.updatedAt || post.publishedDate || post.createdAt, today);
      const imageUrl = resolveSitemapImage(post.coverImageUrl);
      urls.push({
        loc: `/blog/${post.slug}`,
        lastmod: postLastmod,
        changefreq: freq.blog,
        priority: prio.blog,
        ...(imageUrl ? { image: { url: imageUrl, title: post.title || post.slug } } : {}),
      });
    }

  }

  // Refine listing/directory hub lastmod from actual underlying content dates rather than daily clock bumps.
  const latestBlogLastmod = postRows.reduce((best, post) => {
    const candidate = toLastmod(post.updatedAt || post.publishedDate || post.createdAt, "");
    return candidate > best ? candidate : best;
  }, "");
  const latestAgencyLastmod = agencyRows.reduce((best, ag) => {
    const candidate = toLastmod(ag.updatedAt, "");
    return candidate > best ? candidate : best;
  }, "");
  const latestContentDate =
    [latestOpenJobLastmod, latestBlogLastmod, latestAgencyLastmod].sort().pop() || today;

  const hubLastmodOverride: Record<string, string> = {
    "/": latestContentDate,
    "/jobs": latestOpenJobLastmod || latestContentDate,
    "/closing-soon": latestOpenJobLastmod || latestContentDate,
    "/latest-recruitment-in-nigeria": latestOpenJobLastmod || latestContentDate,
    "/university-jobs": latestOpenJobLastmod || latestContentDate,
    "/healthcare-jobs": latestOpenJobLastmod || latestContentDate,
    "/agencies": latestAgencyLastmod || latestContentDate,
    "/blog": latestBlogLastmod || latestContentDate,
  };
  for (const u of urls) {
    const override = hubLastmodOverride[u.loc];
    if (override) {
      const cmsFloor = cmsLastmodByRoute.get(u.loc) || "";
      u.lastmod = cmsFloor > override ? cmsFloor : override;
    }
  }

  // Enforce excluded paths and strictly strip any private/admin/account path.
  const finalUrls = urls.filter(
    (u) => !excludedSet.has(u.loc) && !isPrivateSitemapPath(u.loc),
  );

  // Only record sitemap generation metadata when Admin explicitly runs
  // POST /api/v1/admin/seo/sitemap/regenerate. Public GET /sitemap.xml
  // crawls must remain strictly read-only.
  if (options?.recordStats === true) {
    await recordSitemapGenerationStats(client, finalUrls.length).catch(() => {});
  }

  const body =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n` +
    finalUrls
      .map(
        (u) =>
          `  <url>\n    <loc>${SITE_ORIGIN}${escapeXml(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>${
            u.image
              ? `\n    <image:image>\n      <image:loc>${escapeXml(u.image.url)}</image:loc>\n      <image:title>${escapeXml(u.image.title)}</image:title>\n    </image:image>`
              : ""
          }\n  </url>`,
      )
      .join("\n") +
    `\n</urlset>\n`;

  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/xml; charset=utf-8",
      "cache-control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      "cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "vercel-cdn-cache-control": "public, s-maxage=3600, stale-while-revalidate=86400",
      "vercel-cache-tag": publicPageCacheTags("/sitemap.xml").join(","),
      "x-sitemap-urls": String(finalUrls.length),
    },
  });
}
