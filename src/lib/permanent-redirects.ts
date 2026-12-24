import { BLOG_SLUG_REDIRECTS } from "./blogSlugRedirects";

export { BLOG_SLUG_REDIRECTS };

// Permanent (301) redirects for URLs that must never be served again.
// Server-only: imported by the server entry (HTTP-level, so crawlers
// see the 301). Never import this from a route/component, or the whole
// table ships in the phone bundle. Client code that only needs the two
// duplicate blog slugs uses ./blogSlugRedirects instead.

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
  // Exact long URLs Search Console reported for 12 to 18 Dec 2026.
  // They 404 after job titles were shortened, because they carry no
  // ref. Send each winning indexed URL to its canonical ref slug.
  "/jobs/nnamdi-azikiwe-university-awka-recruitment-2026-unizik": "/jobs/unizik-awka-recruitment-2026-0038-ga",
  "/jobs/michael-okpara-university-of-agriculture-umudike-recruitment-2026-mouau": "/jobs/mouau-umudike-recruitment-2026-0045-ga",
  "/jobs/ogun-state-teaching-service-commission-recruitment-2026-ogunteach-ogun-public-schools": "/jobs/ogunteach-recruitment-2026-teaching-interns-for-ogun-public-schools-0042-ga",
  "/jobs/adamawa-state-primary-health-care-development-agency-recruitment-2026-adsphcda": "/jobs/adsphcda-recruitment-2026-0043-ga",
  "/jobs/abia-state-college-of-education-technical-arochukwu-recruitment-2026-asceta": "/jobs/asceta-arochukwu-recruitment-2026-0036-ga",
  "/jobs/federal-polytechnic-ede-recruitment-2026": "/jobs/federal-polytechnic-ede-recruitment-2026-0035-ga",
  "/jobs/nigerian-breweries-plc-graduate-management-trainee-2026": "/jobs/nigerian-breweries-recruitment-2026-0039-ga",
  // Stale truncated slug Search Console reported under "Page with
  // redirect" (20 Dec 2026) that now 404s. Same WFP Nutritionist role.
  "/jobs/nutritionist-world-food-programme-wfp-nigeria-abuja-2026-00": "/jobs/wfp-recruitment-2026-nutritionist-nob-abuja-0061-ga",
  // GSC 22 Dec 2026 top pages 404ing: old UNIZIK (405 clicks) and
  // old Ogun teachers (56 clicks) URLs. Send to current listings.
  "/jobs/unizik-recruitment-2025-0013-gh": "/jobs/unizik-awka-recruitment-2026-0038-ga",
  "/jobs/ogun-state-teachers-recruitment-2026-0053-kw": "/jobs/ogunteach-recruitment-2026-teaching-interns-for-ogun-public-schools-0042-ga",
  // Same audit, rest of GSC top 10 pages (22 Dec 2026): 4 more 404s.
  "/blog/free-ai-course-dubai-s-one-million-prompters-programme-2025": "/blog/free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included",
  "/jobs/federal-college-of-education-abeokuta-recruitment-2026-0010-fq": "/university-jobs",
  "/jobs/inec-recruitment-2026-0034-km": "/agencies/inec",
  "/jobs/lagos-state-university-teaching-hospital-recruitment-2026-0014-cf": "/healthcare-jobs",
  "/blog/free-ai-course-dubai-s-one-million-prompters-is-open-certificate-2026": "/blog/free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included",
  // GSC 22 Dec 2026 almost pages with old agency slugs now 404ing.
  "/agencies/nigeria-police-force": "/agencies/npf",
  "/agencies/federal-civil-service-commission": "/agencies/fcsc",
  "/agencies/nigeria-army": "/agencies/army",
  "/agencies/nigeria-navy": "/agencies/navy",
  "/jobs/nasims-recruitment-2026-apply-n-power-batch-d": "/agencies/nasims",
  // GSC 24 Dec 2026 full-bucket audit: dead indexed URLs with a living
  // equivalent. Old long FUHSO slug, closed WAEC exercise (no agency
  // page exists, send to live listings), renamed portals guide slug.
  "/jobs/federal-university-of-health-sciences-azare-recruitment-2026-apply": "/jobs/fuhso-otukpo-recruitment-2026-0037-ga",
  "/jobs/waec-recruitment-2026-apply-for-vacancies": "/jobs",
  "/blog/official-gov-ng-recruitment-portals-the-complete-verified-list-for-2026": "/blog/official-gov-ng-recruitment-portals-the-verified-list-for-2026",
};
