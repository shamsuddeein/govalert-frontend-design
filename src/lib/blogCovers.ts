// Generated cover illustrations for blog/opportunity posts, self-hosted
// in public/blog/ (SVG wrapping a JPEG, so the asset can live in the
// repo as text — same convention as public/agencies/ and public/jobs/).
// Ordered by Shamsuddeen 2026-12-10: every blog post carries a fitting
// generated cover, shown on the article and blog index and used as the
// social share image.
//
// STYLE RULE (his confirmed taste, verdict 2026-12-10 18:19 "I like
// this kind of images it look good but you changed them"): CLEAN flat
// editorial illustration — Nigerian people, soft white/light-grey
// background, emerald green accent, lots of white space, no text, no
// logos, no flags, no coats of arms. Variety means a distinct scene
// per post in the SAME clean style. A rich/cinematic cover set was
// tried 2026-12-10 and rejected the same day; never darken or richen
// covers without his word. Covers never depict a real institution
// building, crest or named person, and imply no endorsement.
//
// CACHE RULE: /blog/*.svg is served immutable (1-year cache). Never
// replace a cover's contents at the same URL — ship a new versioned
// filename (<slug>-v2.svg, -v3, …), point this registry at it, and
// delete the old file in the same PR.
//
// To add a cover for a new post: generate the image (style rule
// above), save it as public/blog/<slug>.svg, and add the slug with
// its filename and pixel size below. Posts without a cover keep the
// calm branded band from BlogCover. No database column needed.
//
// Note: two older posts exist under different slugs in the API and in
// the static fallback data (src/lib/blogData.ts); both slug variants
// are registered and map to the same cover file.

const BLOG_COVERS: Record<string, { file: string; width: number; height: number }> = {
  "cdcfib-appointment-letter-collection-training-date-2026": { file: "cdcfib-appointment-letter-collection-training-date-2026.svg", width: 1200, height: 600 },
  "efcc-aptitude-test-date-real-or-fake-2026": { file: "efcc-aptitude-test-date-real-or-fake-2026.svg", width: 1200, height: 600 },
  "frsc-camp-invitation-email-what-to-do-2026": { file: "frsc-camp-invitation-email-what-to-do-2026.svg", width: 1200, height: 600 },

  "nysc-portal-registration-mobilisation-guide": { file: "nysc-portal-registration-mobilisation-guide.svg", width: 1200, height: 600 },
  "nysc-senate-list-call-up-letter-how-to-check": { file: "nysc-senate-list-call-up-letter-how-to-check.svg", width: 1200, height: 600 },
  "nysc-exemption-exclusion-certificate-who-qualifies": { file: "nysc-exemption-exclusion-certificate-who-qualifies.svg", width: 1200, height: 600 },
  "nysc-relocation-redeployment-marital-health-grounds": { file: "nysc-relocation-redeployment-marital-health-grounds.svg", width: 1200, height: 600 },
  "nysc-orientation-camp-ppa-certificate-guide": { file: "nysc-orientation-camp-ppa-certificate-guide.svg", width: 1200, height: 600 },
  "adsphcda-shortlist-interview-dates-2026": { file: "adsphcda-shortlist-interview-dates-2026.svg", width: 1200, height: 400 },
  "jamb-profile-code-epin-cbt-centres-2027": { file: "jamb-profile-code-epin-cbt-centres-2027.svg", width: 1200, height: 600 },
  "jamb-subject-combination-guide-2027": { file: "jamb-subject-combination-guide-2027.svg", width: 1200, height: 600 },
  "jamb-result-direct-entry-mock-2027": { file: "jamb-result-direct-entry-mock-2027.svg", width: 1200, height: 600 },
  "jamb-2027-utme-registration-dates-fees-how-to-register": { file: "jamb-2027-utme-registration-dates-fees-how-to-register.svg", width: 1200, height: 600 },
  "jamb-caps-admission-status-2026-how-to-check-accept": { file: "jamb-caps-admission-status-2026-how-to-check-accept.svg", width: 1200, height: 600 },
  "jamb-change-of-course-institution-2026-how-to-do-it": { file: "jamb-change-of-course-institution-2026-how-to-do-it.svg", width: 1200, height: 600 },

  "kaduna-subeb-recruitment-2026-opens-21-december": { file: "kaduna-subeb-recruitment-2026-opens-21-december.svg", width: 1200, height: 600 },
  "nigerian-army-92rri-final-list-training-date-status-2026": { file: "nigerian-army-92rri-final-list-training-date-status-2026.svg", width: 1200, height: 600 },
  "nigeria-customs-recruitment-second-batch-status-2026": { file: "nigeria-customs-recruitment-second-batch-status-2026.svg", width: 1200, height: 600 },
  "frsc-recruitment-shortlist-training-status-2026": { file: "frsc-recruitment-shortlist-training-status-2026.svg", width: 1200, height: 600 },

  "inec-ad-hoc-staff-training-shortlist-status-2026": { file: "inec-ad-hoc-staff-training-shortlist-status-2026.svg", width: 1200, height: 600 },
  "efcc-recruitment-shortlist-status-2026": { file: "efcc-recruitment-shortlist-status-2026.svg", width: 1200, height: 600 },
  "police-constables-training-date-status-2026": { file: "police-constables-training-date-status-2026.svg", width: 1200, height: 600 },

  // Young man with warning phone, woman signalling wait and check first.
  "nnpc-akk-training-2027-not-verified-yet": {
    file: "nnpc-akk-training-2027-not-verified-yet.svg",
    width: 1200,
    height: 600,
  },
  // Young man and woman learning at a laptop, emerald chat bubbles.
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included": {
    file: "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included-v3.svg",
    width: 1200,
    height: 600,
  },
  // Developer at a laptop, notification bubbles rising.
  "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications": {
    file: "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications-v3.svg",
    width: 1200,
    height: 400,
  },
  // Woman checking a phone with a magnifying glass, warning shield.
  "how-to-spot-a-fake-nnpc-recruitment": {
    file: "how-to-spot-a-fake-nnpc-recruitment-v3.svg",
    width: 1200,
    height: 600,
  },
  // API slug alias of the fake-NNPC article — same cover file.
  "spot-fake-nnpc-recruitment-warning-signs": {
    file: "how-to-spot-a-fake-nnpc-recruitment-v3.svg",
    width: 1200,
    height: 600,
  },
  // Man at a laptop with verified checkmarks, government building.
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026": {
    file: "official-gov-ng-recruitment-portals-the-verified-list-for-2026-v3.svg",
    width: 1200,
    height: 400,
  },
  // API slug alias of the official-portals article — same cover file.
  "official-gov-ng-recruitment-portals-2026-list": {
    file: "official-gov-ng-recruitment-portals-the-verified-list-for-2026-v3.svg",
    width: 1200,
    height: 400,
  },
  // Young man refusing a payment demand, shield checkmark.
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment": {
    file: "why-legitimate-nigerian-government-jobs-never-ask-for-payment-v3.svg",
    width: 1200,
    height: 600,
  },
  // Notice board and closed gate, shield checkmark.
  "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone": {
    file: "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone-v3.svg",
    width: 1200,
    height: 600,
  },
  // Woman and man organising certificates in a folder, ID card beside.
  "documents-to-prepare-before-government-recruitment": {
    file: "documents-to-prepare-before-government-recruitment.svg",
    width: 1200,
    height: 600,
  },
  // Man writing his CV at a desk, checklist beside him.
  "how-to-write-your-cv-for-nigerian-government-jobs": {
    file: "how-to-write-your-cv-for-nigerian-government-jobs.svg",
    width: 1200,
    height: 400,
  },
  // Applicants moving through stages: walking, computer test, documents.
  "what-happens-after-you-apply-government-recruitment": {
    file: "what-happens-after-you-apply-government-recruitment.svg",
    width: 1200,
    height: 600,
  },
  // Man and woman comparing two documents, checkmark and warning.
  "nin-name-mismatch-how-to-correct-it": {
    file: "nin-name-mismatch-how-to-correct-it.svg",
    width: 1200,
    height: 600,
  },
};

export const BLOG_COVER_ENTRIES: Readonly<Record<string, { file: string; width: number; height: number }>> =
  Object.freeze(BLOG_COVERS);

export interface BlogCover {
  url: string;
  width: number;
  height: number;
}

export function blogCover(slug: string | null | undefined): BlogCover | null {
  const key = (slug || "").trim();
  const cover = BLOG_COVERS[key];
  return cover ? { url: `/blog/${cover.file}`, width: cover.width, height: cover.height } : null;
}

export function blogCoverUrl(slug: string | null | undefined): string | null {
  return blogCover(slug)?.url ?? null;
}
