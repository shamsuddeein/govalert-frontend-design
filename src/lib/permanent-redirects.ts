// Permanent (301) redirects for URLs that must never be served again.
// One source of truth, used by the server entry (HTTP-level, so crawlers
// see the 301) and by the blog loader (client-side navigation).

export const PATH_REDIRECTS: Record<string, string> = {
  "/sign-up": "/register",
  "/signup": "/register",
  // Retired routes Search Console still reports as 4xx. Send readers
  // (and crawlers) to the living equivalent instead of a dead end.
  "/portals": "/agencies",
  "/states": "/jobs",
  "/categories": "/jobs",
  "/status": "/jobs",
  "/audit-log": "/",
  "/login": "/sign-in",
  "/jobs/university": "/university-jobs",
  "/jobs/healthcare": "/healthcare-jobs",
  "/telegram-alerts": "/telegram",
  "/about/shamsuddeen-yusuf": "/shamsuddeen",
  // Template/placeholder agency URLs that leaked into the crawl
  // (GSC: /agencies/$agencyShort). Never serve them again.
  "/agencies/$agencyShort": "/agencies",
  "/agencies/%24agencyShort": "/agencies",
  "/agencies/undefined": "/agencies",
  "/agencies/null": "/agencies",
  // Legacy job URLs Google indexed before canonical ref slugs. Closed
  // exercises go to the living agency status page; open/closed job
  // records go to their canonical ref URL (loader then 301s to title).
  "/jobs/cdcfib-recruitment-2025": "/agencies/cdcfib",
  "/jobs/federal-fire-service-recruitment-2025": "/agencies/ffs",
  "/jobs/nigeria-army-recruitment-2025-2026": "/agencies/army",
  "/jobs/ogun-teach-recruitment-2026": "/jobs/ogunteach-recruitment-2026-0042-ga",
  "/jobs/asceta-recruitment-2026": "/jobs/asceta-arochukwu-recruitment-2026-0036-ga",
  "/jobs/unizik-recruitment-2026": "/jobs/unizik-awka-recruitment-2026-0038-ga",
  "/jobs/uduth-recruitment-2026": "/jobs/uduth-recruitment-2026-0034-ga",
};
export const BLOG_SLUG_REDIRECTS: Record<string, string> = {
  // Duplicate copies of articles whose canonical slug is the other one.
  // The duplicates are separate rows in the database and are left in
  // place — deleting data is not needed; they are simply unreachable now
  // (and excluded from the sitemap). The redirected portals copy also
  // carries a stale "51 federal agencies" sentence, which dies with the
  // redirect.
  "spot-fake-nnpc-recruitment-warning-signs": "how-to-spot-a-fake-nnpc-recruitment",
  "official-gov-ng-recruitment-portals-2026-list": "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
};
