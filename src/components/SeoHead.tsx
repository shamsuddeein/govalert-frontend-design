import { useRouterState } from "@tanstack/react-router";

export interface SeoHeadProps {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogType?: string;
  ogImage?: string;
  jsonLd?: Record<string, any> | Array<Record<string, any>>;
  noindex?: boolean;
}

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";
// Branded 1200x630 share card (wordmark, emerald accent, calm light
// background). NOTE: the PNG itself is a binary asset and must exist at
// public/og-share.png in the repo — it cannot be committed through the
// text-only connector, so it is supplied alongside this change. Until
// the file lands, crawlers fall back gracefully; the previous default
// was the 512px app icon, which cropped badly in share previews.
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-share.png`;

// SEO tags are rendered as real elements (React 19 hoists <title>, <meta> and
// <link> into <head>), so they are present in the server-rendered HTML that
// search engines and social crawlers read. The previous version set them only
// from useEffect, which meant the raw HTML of every page carried the root
// route's default title/description, no canonical link, and no JSON-LD.
export function SeoHead({
  title,
  description,
  canonicalUrl,
  ogType = "website",
  ogImage = DEFAULT_OG_IMAGE,
  jsonLd,
  noindex = false,
}: SeoHeadProps) {
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });
  const path = canonicalUrl ?? (pathname || "/");
  const fullCanonical = path.startsWith("http")
    ? path
    : `${SITE_ORIGIN}${path.startsWith("/") ? path : "/" + path}`;
  const robots = noindex
    ? "noindex, nofollow"
    : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  const schemas = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <>
      <title>{title}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={robots} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={fullCanonical} />
      <meta property="og:type" content={ogType} />
      <meta property="og:image" content={ogImage} />
      {ogImage === DEFAULT_OG_IMAGE && (
        <>
          <meta property="og:image:type" content="image/png" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
        </>
      )}
      {ogImage.endsWith(".svg") && (
        <>
          <meta property="og:image:type" content="image/svg+xml" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="600" />
        </>
      )}
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      <link rel="canonical" href={fullCanonical} />
      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </>
  );
}
