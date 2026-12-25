import { useRouterState } from "@tanstack/react-router";
import { cleanVisibleCopy, cleanVisibleTitle, cleanVisibleValue } from "../lib/cleanCopy";

export interface SeoHeadProps {
  title: string;
  description: string;
  canonicalUrl?: string;
  ogType?: string;
  ogImage?: string;
  publishedTime?: string;
  modifiedTime?: string;
  preloadImage?: string;
  jsonLd?: Record<string, any> | Array<Record<string, any>>;
  noindex?: boolean;
  /** Keep following links while noindex (duplicate listing pages). */
  noindexFollow?: boolean;
  /** Paginated listing neighbours, rendered as link rel prev/next. */
  prevUrl?: string;
  nextUrl?: string;
}

const SITE_ORIGIN = "https://www.recruitmentalert.com.ng";
// Branded 1200x630 share card (wordmark, emerald accent, calm light
// background). NOTE: the PNG itself is a binary asset and must exist at
// public/og-share.png in the repo — it cannot be committed through the
// text-only connector, so it is supplied alongside this change. Until
// the file lands, crawlers fall back gracefully; the previous default
// was the 512px app icon, which cropped badly in share previews.
const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-share.png`;

export function toAbsoluteSiteUrl(value: string | null | undefined): string {
  const raw = String(value || "").trim();
  if (!raw) return SITE_ORIGIN;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${SITE_ORIGIN}${raw.startsWith("/") ? raw : "/" + raw}`;
}

// Escape HTML-significant characters inside JSON-LD <script> blocks so
// DB strings containing `</script>` can never break out into executable JS.
export function serializeJsonLd(schema: Record<string, any>): string {
  return JSON.stringify(schema)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function resolveSocialImage(ogImage?: string): string {
  const raw = String(ogImage || "").trim();
  if (!raw) return DEFAULT_OG_IMAGE;
  const absolute = toAbsoluteSiteUrl(raw);
  // Social crawlers (WhatsApp, Facebook, X, LinkedIn, Telegram) do not
  // render SVG og:image tags. Direct .svg URLs fall back to the branded
  // PNG share card; DB-backed /api/v1/media/ assets append ?og=1 so the
  // server unwraps embedded raster bytes or redirects pure SVGs cleanly.
  try {
    const parsed = new URL(absolute);
    const pathname = parsed.pathname.toLowerCase();
    if (pathname.endsWith(".svg")) return DEFAULT_OG_IMAGE;
    if (pathname.startsWith("/api/v1/media/")) {
      parsed.searchParams.set("og", "1");
      return parsed.toString();
    }
  } catch {
    return DEFAULT_OG_IMAGE;
  }
  return absolute;
}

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
  publishedTime,
  modifiedTime,
  preloadImage,
  jsonLd,
  noindex = false,
  noindexFollow = false,
  prevUrl,
  nextUrl,
}: SeoHeadProps) {
  const pathname = useRouterState({
    select: (s) => s.location.pathname,
  });
  const path = canonicalUrl ?? (pathname || "/");
  const fullCanonical = toAbsoluteSiteUrl(path);
  const resolvedOgImage = resolveSocialImage(ogImage);
  const robots = noindexFollow
    ? "noindex, follow"
    : noindex
      ? "noindex, nofollow"
      : "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
  const cleanTitle = cleanVisibleTitle(title);
  const cleanDescription = cleanVisibleCopy(description);
  const schemas = (jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : []).map((s) =>
    cleanVisibleValue(s),
  );

  return (
    <>
      <title>{cleanTitle}</title>
      <meta name="description" content={cleanDescription} />
      <meta name="robots" content={robots} />
      <meta property="og:title" content={cleanTitle} />
      <meta property="og:description" content={cleanDescription} />
      <meta property="og:url" content={fullCanonical} />
      <meta property="og:type" content={ogType} />
      {ogType === "article" && publishedTime ? (
        <meta property="article:published_time" content={publishedTime} />
      ) : null}
      {ogType === "article" && modifiedTime ? (
        <meta property="article:modified_time" content={modifiedTime} />
      ) : null}
      <meta property="og:image" content={resolvedOgImage} />
      {resolvedOgImage === DEFAULT_OG_IMAGE && (
        <>
          <meta property="og:image:type" content="image/png" />
          <meta property="og:image:width" content="1200" />
          <meta property="og:image:height" content="630" />
        </>
      )}
      <meta name="twitter:title" content={cleanTitle} />
      <meta name="twitter:description" content={cleanDescription} />
      <meta name="twitter:image" content={resolvedOgImage} />
      <link rel="canonical" href={fullCanonical} />
      {prevUrl ? <link rel="prev" href={toAbsoluteSiteUrl(prevUrl)} /> : null}
      {nextUrl ? <link rel="next" href={toAbsoluteSiteUrl(nextUrl)} /> : null}
      {preloadImage && <link rel="preload" as="image" href={preloadImage} fetchPriority="high" />}
      {schemas.map((schema, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }}
        />
      ))}
    </>
  );
}
