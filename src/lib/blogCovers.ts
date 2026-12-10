// Generated cover images for blog/opportunity posts, self-hosted in
// public/blog/ by slug convention: the cover for a post lives at
// public/blog/<slug>.svg (an SVG wrapping the generated raster, so it
// can live in the repo as text — same approach as public/agencies/).
//
// Every new blog/opportunity post gets a fitting generated cover:
// generate the image, save it as public/blog/<slug>.svg, and add the
// slug to the set below. Posts without a cover keep the calm branded
// band from BlogCover. No database column needed for this convention.
//
// Note: two older posts exist under different slugs in the API and in
// the static fallback data (src/lib/blogData.ts); both slug variants
// are registered, with the same cover file under each name.

const COVER_SLUGS = new Set([
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included",
  "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications",
  "how-to-spot-a-fake-nnpc-recruitment",
  "spot-fake-nnpc-recruitment-warning-signs",
  "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
  "official-gov-ng-recruitment-portals-2026-list",
  "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
  "not-recruiting-these-agencies-say-they-have-no-open-recruitment-do-not-pay-anyone",
]);

export function blogCoverUrl(slug: string | null | undefined): string | null {
  const s = (slug || "").trim();
  return COVER_SLUGS.has(s) ? `/blog/${s}.svg` : null;
}
