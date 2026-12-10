// Generated cover illustrations for blog/opportunity posts, self-hosted
// in public/blog/ (SVG wrapping a JPEG, so the asset can live in the
// repo as text — same convention as public/agencies/ and public/jobs/).
// Ordered by Shamsuddeen 2026-12-10: every blog post carries a fitting
// generated cover, shown on the article and blog index and used as the
// social share image.
//
// VARIETY + BEAUTY RULE (his verdicts 2026-12-10, "Same images" and
// "Make the image in post will make the website beautiful to
// visitors"): every cover must be visibly its own and beautiful —
// different composition, subject, angle and background, with rich
// colour depth, soft cinematic light, layered depth and a clear focal
// point; premium editorial quality. NEVER the flat, pale template of a
// group of people standing in a row on white. Prefer still life /
// close-up / environment scenes; people as the main subject in at most
// a minority of covers, and then seated, from behind, or in action —
// never posed facing camera. Brand coherence only: emerald as the
// accent colour (not the only colour), no text, no logos, no flags,
// no coats of arms. Covers never depict a real institution building,
// crest or named person, and imply no endorsement.
//
// CACHE RULE: /blog/*.svg is served immutable (1-year cache). Never
// replace a cover's contents at the same URL — ship a new versioned
// filename (<slug>-v2.svg, -v3, …), point this registry at it, and
// delete the old file in the same PR.
//
// To add a cover for a new post: generate the image (variety + beauty
// rule above), save it as public/blog/<slug>.svg, and add the slug
// with its filename and pixel size below. Posts without a cover keep
// the calm branded band from BlogCover. No database column needed.
//
// Note: two older posts exist under different slugs in the API and in
// the static fallback data (src/lib/blogData.ts); both slug variants
// are registered and map to the same cover file.

const BLOG_COVERS: Record<string, { file: string; width: number; height: number }> = {
  // Dubai skyline at dusk, glowing chat-bubble lanterns, certificate ribbon.
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included": {
    file: "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included-v2.svg",
    width: 1200,
    height: 600,
  },
  // Developer desk at night, phone lighting up with notifications.
  "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications": {
    file: "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications-v2.svg",
    width: 1200,
    height: 600,
  },
  // Magnifying glass over a suspicious letter, red warning glow.
  "how-to-spot-a-fake-nnpc-recruitment": {
    file: "how-to-spot-a-fake-nnpc-recruitment-v2.svg",
    width: 1200,
    height: 600,
  },
  // API slug alias of the fake-NNPC article — same cover file.
  "spot-fake-nnpc-recruitment-warning-signs": {
    file: "how-to-spot-a-fake-nnpc-recruitment-v2.svg",
    width: 1200,
    height: 600,
  },
  // Government colonnade in morning light, verified checklist hologram.
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026": {
    file: "official-gov-ng-recruitment-portals-the-verified-list-for-2026-v2.svg",
    width: 1200,
    height: 600,
  },
  // API slug alias of the official-portals article — same cover file.
  "official-gov-ng-recruitment-portals-2026-list": {
    file: "official-gov-ng-recruitment-portals-the-verified-list-for-2026-v2.svg",
    width: 1200,
    height: 600,
  },
  // Raised hand refusing an envelope of cash, glowing shield.
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment": {
    file: "why-legitimate-nigerian-government-jobs-never-ask-for-payment-v2.svg",
    width: 1200,
    height: 600,
  },
  // Chained iron gate and notice board at dusk.
  "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone": {
    file: "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone-v2.svg",
    width: 1200,
    height: 600,
  },
};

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
