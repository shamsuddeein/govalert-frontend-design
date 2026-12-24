// Shared security headers for the SSR/API entry (src/server.ts).
// vercel.json mirrors these values for static/platform responses; keep both
// in sync (securityHeaders.test.ts asserts the CSP match).
//
// CSP note: script-src/style-src still contain 'unsafe-inline'. That is not
// removable from static config alone: TanStack Start emits inline hydration
// scripts whose contents vary per route, and React/Radix emit inline style
// attributes. Removing it safely needs per-request nonce plumbing through
// the SSR renderer (script nonce + style nonce) and a report-only rollout.
// Until then we tighten everything around it: no inline event handlers
// (script-src-attr 'none'), no objects, no framing, restricted form/base,
// and the two first-party inline scripts we controlled (theme init, GA
// bootstrap) were moved out of inline HTML.

export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client https://www.googletagmanager.com https://va.vercel-scripts.com https://pagead2.googlesyndication.com https://*.adtrafficquality.google https://snap.licdn.com",
  "script-src-attr 'none'",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "style-src-attr 'unsafe-inline'",
  "font-src 'self' data:",
  "img-src 'self' data: blob: https:",
  "connect-src 'self' https://accounts.google.com/gsi/ https://oauth2.googleapis.com https://www.google-analytics.com https://region1.google-analytics.com https://www.googletagmanager.com https://vitals.vercel-insights.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://*.adtrafficquality.google https://px.ads.linkedin.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "media-src 'self' blob: data:",
  "frame-src 'self' https://accounts.google.com/gsi/ https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://*.adtrafficquality.google https://www.google.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

export const PERMISSIONS_POLICY =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=(), bluetooth=(), accelerometer=(), gyroscope=(), magnetometer=(), serial=(), hid=(), browsing-topics=(), interest-cohort=()";

const SENSITIVE_PREFIXES = [
  "/admin",
  "/dashboard",
  "/sign-in",
  "/login",
  "/register",
  "/forgot-password",
  "/unsubscribe",
  "/api/auth",
  "/api/v1/admin",
  "/api/v1/auth",
];


const TRACKING_PARAMS = new Set(["fbclid", "gclid", "msclkid", "ref", "source"]);
const STATIC_PUBLIC_PATHS = new Set([
  "/about",
  "/contact",
  "/faq",
  "/privacy",
  "/terms",
  "/telegram",
  "/shamsuddeen",
]);
const LISTING_PUBLIC_PATHS = new Set([
  "/",
  "/jobs",
  "/agencies",
  "/blog",
  "/closing-soon",
  "/latest-recruitment-in-nigeria",
  "/healthcare-jobs",
  "/university-jobs",
  "/institutions",
  "/jobs-by-state",
  "/verification",
]);

/**
 * Tiered CDN policy for public SSR HTML. Browsers still revalidate
 * (max-age=0); Vercel's edge keeps a ready copy. CPU batch 24 Dec 2026
 * (Vercel Fluid CPU 78% of Hobby rolling limit; cache is per-PoP and
 * cold PoPs re-ran SSR+DB): detail pages fifteen fresh minutes, listings
 * thirty minutes (new jobs can take up to ~30 minutes to surface on
 * listing/home caches; job detail page and Telegram are unaffected),
 * static information six hours, query variants five minutes.
 * Stale-while-revalidate means the first visitor after the fresh window
 * still gets an instant page while Vercel refreshes it in the background.
 * Non-tracking query strings (search/filter/preview-like variants) stay on
 * the short tier so filtered or personalised variants never go stale long.
 */
export function publicPageCacheControl(
  pathname: string,
  searchParams?: URLSearchParams,
): string {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  const hasContentQuery = searchParams
    ? [...searchParams.keys()].some(
        (key) => !key.toLowerCase().startsWith("utm_") && !TRACKING_PARAMS.has(key.toLowerCase()),
      )
    : false;
  if (hasContentQuery) {
    return "public, max-age=0, s-maxage=300, stale-while-revalidate=3600";
  }
  if (STATIC_PUBLIC_PATHS.has(path)) {
    return "public, max-age=0, s-maxage=21600, stale-while-revalidate=86400";
  }
  if (LISTING_PUBLIC_PATHS.has(path) || path.startsWith("/jobs-by-state/")) {
    // Long SWR: low traffic means many edge PoPs go cold between visits;
    // stale serves instantly while revalidation refreshes behind it, so a
    // visitor almost never waits on a cold function. Freshness still
    // updates seconds after the first stale hit triggers revalidation.
    return "public, max-age=0, s-maxage=1800, stale-while-revalidate=86400";
  }
  if (/^\/(jobs|agencies|blog|verification)\/[^/]+$/.test(path)) {
    return "public, max-age=0, s-maxage=900, stale-while-revalidate=86400";
  }
  return "public, max-age=0, s-maxage=300, stale-while-revalidate=3600";
}

export function publicPageCdnCacheControl(cacheControl: string): string {
  return cacheControl.replace("public, max-age=0, ", "public, ");
}

export function isSensitivePath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return SENSITIVE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

export function isPreviewRequest(urlOrSearchParams: URL | URLSearchParams): boolean {
  const params =
    urlOrSearchParams instanceof URL ? urlOrSearchParams.searchParams : urlOrSearchParams;
  for (const [rawKey, rawValue] of params.entries()) {
    const key = rawKey.toLowerCase();
    if (key === "preview_token") return true;
    if (key === "preview") {
      // TanStack Router may canonicalize string "1" to JSON-quoted '"1"' (?preview=%221%22).
      const value = rawValue.trim().replace(/^["']+|["']+$/g, "").toLowerCase();
      if (value === "1" || value === "true") return true;
    }
  }
  return false;
}

/**
 * Add security headers to a response without overriding stricter headers a
 * handler already set (e.g. the media endpoint's `default-src 'none'; sandbox`
 * CSP). Sensitive paths and draft preview URLs (`?preview=1` / `?preview_token=...`)
 * additionally get no-store (+ private on previews), noindex, and no-referrer
 * so drafts, reset tokens, and session URLs are never cached by CDN/browsers,
 * indexed by search engines, or leaked via the Referer header.
 */
export function applySecurityHeaders(response: Response, requestUrl?: string): Response {
  // Non-standard statuses (e.g. 101 Switching Protocols) cannot be rebuilt
  // with the Response constructor; pass them through untouched.
  if (response.status < 200 || response.status > 599) return response;
  const headers = new Headers(response.headers);
  let pathname = "/";
  let isHttps = false;
  let previewRequest = false;
  let searchParams: URLSearchParams | undefined;
  try {
    const raw = requestUrl || "https://localhost/";
    const isAbsolute = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(raw);
    const url = isAbsolute ? new URL(raw) : new URL(raw, "http://localhost");
    pathname = url.pathname;
    isHttps = isAbsolute && url.protocol === "https:";
    previewRequest = isPreviewRequest(url);
    searchParams = url.searchParams;
  } catch {
    // Keep defaults.
  }
  const sensitive = isSensitivePath(pathname);

  if (!headers.has("content-security-policy")) {
    headers.set(
      "content-security-policy",
      isHttps
        ? CONTENT_SECURITY_POLICY
        : CONTENT_SECURITY_POLICY.replace("; upgrade-insecure-requests", ""),
    );
  }
  if (!headers.has("x-content-type-options")) headers.set("x-content-type-options", "nosniff");
  if (!headers.has("x-frame-options")) headers.set("x-frame-options", "DENY");
  // Legacy XSS auditor is deprecated and can introduce its own issues; disable it.
  if (!headers.has("x-xss-protection")) headers.set("x-xss-protection", "0");
  if (!headers.has("permissions-policy")) headers.set("permissions-policy", PERMISSIONS_POLICY);
  if (!headers.has("cross-origin-opener-policy")) {
    // allow-popups keeps Google sign-in popup/iframe flows working.
    headers.set("cross-origin-opener-policy", "same-origin-allow-popups");
  }
  if (isHttps && !headers.has("strict-transport-security")) {
    headers.set("strict-transport-security", "max-age=63072000; includeSubDomains");
  }
  headers.set(
    "referrer-policy",
    sensitive || previewRequest
      ? "no-referrer"
      : headers.get("referrer-policy") || "strict-origin-when-cross-origin",
  );
  const existingCacheControl = (headers.get("cache-control") || "").toLowerCase();
  const hasPrivateOrNoStore =
    existingCacheControl.includes("no-store") || existingCacheControl.includes("private");

  if (previewRequest) {
    headers.set("cache-control", "no-store, private");
    headers.set("x-robots-tag", "noindex, nofollow");
  } else if (sensitive) {
    headers.set("cache-control", "no-store");
    if (!pathname.startsWith("/api/")) headers.set("x-robots-tag", "noindex, nofollow");
  } else if (
    response.status === 200 &&
    !pathname.startsWith("/api/") &&
    (headers.get("content-type") || "").includes("text/html") &&
    !headers.has("set-cookie") &&
    !hasPrivateOrNoStore
  ) {
    // Public SSR pages were re-rendered on most mobile visits because the
    // old 60s edge TTL expired between visits and each Vercel region caches
    // separately. Tiered s-maxage + stale-while-revalidate keeps repeat
    // visits instant while bounding how stale deadlines/listings can be.
    // Preserve a stricter/longer policy already set by the SSR entry.
    if (!existingCacheControl.includes("s-maxage")) {
      const cacheControl = publicPageCacheControl(pathname, searchParams);
      headers.set("cache-control", cacheControl);
      headers.set("cdn-cache-control", publicPageCdnCacheControl(cacheControl));
      headers.set("vercel-cdn-cache-control", publicPageCdnCacheControl(cacheControl));
    }
  }
  headers.delete("x-powered-by");

  const nullBodyStatus = [204, 205, 304].includes(response.status);
  return new Response(nullBodyStatus ? null : response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
