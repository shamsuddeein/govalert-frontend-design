// Generated cover images for blog/opportunity posts, self-hosted in
// public/blog/ by slug convention: the cover for a post lives at
// public/blog/<slug>.svg (an SVG wrapping the generated raster, so it
// can live in the repo as text — same approach as public/agencies/).
//
// Every new blog/opportunity post gets a fitting generated cover:
// generate the image, save it as public/blog/<slug>.svg, and add the
// slug to the set below. Posts without a cover keep the calm branded
// band from BlogCover. No database column needed for this convention.

const COVER_SLUGS = new Set([
  "free-ai-course-dubai-s-one-million-prompters-is-open-certificate-included",
]);

export function blogCoverUrl(slug: string | null | undefined): string | null {
  const s = (slug || "").trim();
  return COVER_SLUGS.has(s) ? `/blog/${s}.svg` : null;
}
