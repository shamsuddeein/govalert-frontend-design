import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "./lib/permanent-redirects";
import {
  applySecurityHeaders,
  publicPageCacheControl,
  publicPageCdnCacheControl,
} from "./lib/securityHeaders";
import {
  applyVercelCacheTags,
  isPublicCacheableResponse,
  publicPageCacheTags,
} from "../server/cache-tags";

function redactPreviewTokenInLog(input: unknown): string {
  const text =
    input instanceof Error
      ? input.stack || input.message
      : typeof input === "string"
        ? input
        : String(input ?? "");
  return text
    .replace(/([?&]preview_token=)[^&\s"'`]+/gi, "$1[REDACTED]")
    .replace(/(%3Fpreview_token%3D|%26preview_token%3D)[^%\s"'`&]+/gi, "$1[REDACTED]");
}

// Resolve a retired URL to its permanent target, or null. Only the
// duplicate blog slugs live here; agency case variants are handled in
// the agency route loader, which needs the agency record to know the
// canonical slug.
function resolveStaticFallbackRedirect(pathname: string): { targetPath: string; statusCode: number } | null {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // Malformed escape sequence: fall through with the raw path.
  }
  const path = decoded.replace(/\/$/, "") || "/";
  if (PATH_REDIRECTS[path]) return { targetPath: PATH_REDIRECTS[path], statusCode: 301 };
  const blogMatch = path.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const target = BLOG_SLUG_REDIRECTS[blogMatch[1]];
    if (target) return { targetPath: `/blog/${target}`, statusCode: 301 };
  }
  return null;
}

function buildRedirectLocation(targetPath: string, incomingSearch: string): string {
  if (!incomingSearch) return targetPath;
  if (targetPath.includes("?")) {
    return `${targetPath}&${incomingSearch.slice(1)}`;
  }
  return `${targetPath}${incomingSearch}`;
}

async function resolvePermanentRedirect(
  pathname: string,
): Promise<{ targetPath: string; statusCode: number } | null> {
  const clean = pathname.replace(/\/$/, "") || "/";
  if (clean === "/api" || clean.startsWith("/api/") || clean === "/admin" || clean.startsWith("/admin/")) {
    return null;
  }
  try {
    const { redirectManager } = await import("../server/redirects-instance");
    return await redirectManager.resolveHttpRedirect(pathname);
  } catch {
    return resolveStaticFallbackRedirect(pathname);
  }
}

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} : try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(response: Response): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(redactPreviewTokenInLog(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`)));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}


const PRIVATE_PREFIXES = ["/admin","/dashboard","/sign-in","/login","/register","/forgot-password","/unsubscribe","/api/"];
export function applyPublicPageCache(response: Response, request: Request, url: URL): Response {
  if (request.method !== "GET" || response.status !== 200) return response;
  if (PRIVATE_PREFIXES.some((p)=>url.pathname===p||url.pathname.startsWith(p+"/"))) return response;
  if (url.searchParams.has("preview_token") || url.searchParams.has("preview")) return response;
  if (response.headers.has("set-cookie")) return response;
  const existingCacheControl = (response.headers.get("cache-control") || "").toLowerCase();
  if (
    existingCacheControl.includes("private") ||
    existingCacheControl.includes("no-store") ||
    existingCacheControl.includes("no-cache")
  ) {
    const headers = new Headers(response.headers);
    headers.delete("vercel-cache-tag");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  // Authenticated SSR variants must never enter the shared edge cache.
  if (request.headers.has("authorization")) return response;
  const ct=response.headers.get("content-type")||"";
  if (!ct.includes("text/html")) return response;
  const headers=new Headers(response.headers);
  // Tiered edge freshness + SWR (see publicPageCacheControl): detail pages
  // five fresh minutes, listings two, static pages an hour. The previous
  // flat 60s TTL expired between normal visits, so most regions served MISS.
  const cacheControl = publicPageCacheControl(url.pathname, url.searchParams);
  const cdnCacheControl = publicPageCdnCacheControl(cacheControl);
  headers.set("Cache-Control", cacheControl);
  headers.set("CDN-Cache-Control", cdnCacheControl);
  headers.set("Vercel-CDN-Cache-Control", cdnCacheControl);
  // Do not label cookie-bearing SSR variants as shared purgeable content.
  // Their existing cache policy is unchanged; they simply rely on TTL.
  if (
    !request.headers.has("cookie") &&
    isPublicCacheableResponse({
      method: request.method,
      pathname: url.pathname,
      searchParams: url.searchParams,
      status: response.status,
      headers,
    })
  ) {
    applyVercelCacheTags(headers, publicPageCacheTags(url.pathname, url.searchParams));
  } else {
    headers.delete("vercel-cache-tag");
  }
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);

    // Permanent redirects for retired URLs. This runs before the SSR
    // handler so crawlers (and any direct request) see a real 301, not
    // the SPA shell or a client-side navigation.
    // Empty WordPress-style ?s= URLs from old crawls are duplicates of
    // the clean page (GSC other-4xx bucket). Strip only that parameter.
    if (url.searchParams.get("s") === "") {
      const clean = new URL(url);
      clean.searchParams.delete("s");
      return new Response(null, {
        status: 301,
        headers: { location: clean.pathname + clean.search },
      });
    }
    // Literal route-template paths (/blog/$slug, /jobs/$jobId, ...)
    // extracted by crawlers from the JS bundle are not real pages.
    // 410 Gone tells Google to drop them instead of retrying a 404.
    let decodedPath = url.pathname;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      // Keep raw path on malformed escapes.
    }
    if (/(^|\/)\$[A-Za-z][A-Za-z0-9_]*(\/|$)/.test(decodedPath)) {
      return applySecurityHeaders(
        new Response("Gone", {
          status: 410,
          headers: { "content-type": "text/plain; charset=utf-8", "x-robots-tag": "noindex" },
        }),
        request.url,
      );
    }
    // Trailing-slash variants must 301 to the canonical path, not the
    // router's temporary 307 (GSC crawled /jobs-by-state/ separately).
    if (
      (request.method === "GET" || request.method === "HEAD") &&
      url.pathname.length > 1 &&
      url.pathname.endsWith("/") &&
      !url.pathname.startsWith("/api/") &&
      !url.pathname.startsWith("/admin/")
    ) {
      const clean = new URL(url);
      clean.pathname = url.pathname.replace(/\/+$/, "") || "/";
      return applySecurityHeaders(
        new Response(null, {
          status: 301,
          headers: { location: clean.pathname + clean.search },
        }),
        request.url,
      );
    }
    const redirectMatch = await resolvePermanentRedirect(url.pathname);
    if (redirectMatch) {
      return applySecurityHeaders(
        new Response(null, {
          status: redirectMatch.statusCode,
          headers: { location: buildRedirectLocation(redirectMatch.targetPath, url.search) },
        }),
        request.url,
      );
    }

    // Every response (API, SSR, sitemap, errors) carries security headers
    // from here, not only from vercel.json, so non-Vercel/preview serving
    // is covered too. Handlers' stricter headers (e.g. media CSP) win.
    const secure = (response: Response) => applySecurityHeaders(response, request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        const { handleApiRequest } = await import("../server/api");
        const apiResponse = await handleApiRequest(request);
        if (apiResponse) return secure(apiResponse);
        return secure(
          new Response(JSON.stringify({ error: "Endpoint not found" }), {
            status: 404,
            headers: { "content-type": "application/json; charset=utf-8" },
          }),
        );
      } catch (apiError: unknown) {
        console.error("API Error in handleApiRequest:", redactPreviewTokenInLog(apiError));
        return secure(
          new Response(
            // Never leak internal error detail/stack to clients.
            JSON.stringify({ error: "Something went wrong. Please try again." }),
            {
              status: 500,
              headers: { "content-type": "application/json; charset=utf-8" },
            },
          ),
        );
      }
    }

    if (url.pathname === "/sitemap.xml") {
      try {
        const { handleSitemapRequest } = await import("../server/sitemap");
        return secure(await handleSitemapRequest());
      } catch (sitemapError) {
        console.error("Sitemap generation failed:", redactPreviewTokenInLog(sitemapError));
        return secure(
          new Response("Sitemap temporarily unavailable", {
            status: 500,
            headers: { "content-type": "text/plain; charset=utf-8" },
          }),
        );
      }
    }

    if (url.pathname === "/robots.txt" || url.pathname === "/llms.txt") {
      try {
        const { client } = await import("../db/index");
        const { handleRobotsTxtRequest, handleLlmsTxtRequest } = await import(
          "../server/seo-cover-service"
        );
        return secure(
          url.pathname === "/robots.txt"
            ? await handleRobotsTxtRequest(client)
            : await handleLlmsTxtRequest(client),
        );
      } catch (seoTxtError) {
        console.error("Dynamic SEO txt failed:", redactPreviewTokenInLog(seoTxtError));
      }
    }

    if (/^\/[A-Za-z0-9-]{8,128}\.txt$/.test(url.pathname)) {
      try {
        const { client } = await import("../db/index");
        const { handleIndexNowKeyRequest } = await import("../server/seo-cover-service");
        const keyResp = await handleIndexNowKeyRequest(url.pathname, client);
        if (keyResp) return secure(keyResp);
      } catch {
        // Fall through to router if not an IndexNow key file
      }
    }

    try {
      const handler = await getServerEntry();
      const response = await normalizeCatastrophicSsrResponse(await handler.fetch(request, env, ctx));
      return secure(applyPublicPageCache(response, request, url));

    } catch (error: unknown) {
      console.error("Critical SSR Error:", redactPreviewTokenInLog(error));
      return secure(
        new Response(renderErrorPage(), {
          status: 500,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
      );
    }
  },
};
