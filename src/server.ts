import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "./lib/permanent-redirects";

// Resolve a retired URL to its permanent target, or null. Only the
// duplicate blog slugs live here; agency case variants are handled in
// the agency route loader, which needs the agency record to know the
// canonical slug.
function resolvePermanentRedirect(pathname: string): string | null {
  let decoded = pathname;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    // Malformed escape sequence: fall through with the raw path.
  }
  const path = decoded.replace(/\/$/, "") || "/";
  if (PATH_REDIRECTS[path]) return PATH_REDIRECTS[path];
  const blogMatch = path.match(/^\/blog\/([^/]+)$/);
  if (blogMatch) {
    const target = BLOG_SLUG_REDIRECTS[blogMatch[1]];
    if (target) return `/blog/${target}`;
  }
  return null;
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

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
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

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    const url = new URL(request.url);

    // Permanent redirects for retired URLs. This runs before the SSR
    // handler so crawlers (and any direct request) see a real 301, not
    // the SPA shell or a client-side navigation.
    const redirectTarget = resolvePermanentRedirect(url.pathname);
    if (redirectTarget) {
      return new Response(null, {
        status: 301,
        headers: { location: redirectTarget + url.search },
      });
    }

    if (url.pathname.startsWith("/api/")) {
      try {
        const { handleApiRequest } = await import("../server/api");
        const apiResponse = await handleApiRequest(request);
        if (apiResponse) return apiResponse;
        return new Response(JSON.stringify({ error: "Endpoint not found" }), {
          status: 404,
          headers: { "content-type": "application/json; charset=utf-8" },
        });
      } catch (apiError: any) {
        console.error("API Error in handleApiRequest:", apiError);
        return new Response(
          // Never leak internal error detail/stack to clients.
          JSON.stringify({ error: "Something went wrong. Please try again." }),
          {
            status: 500,
            headers: { "content-type": "application/json; charset=utf-8" },
          }
        );
      }
    }

    if (url.pathname === "/sitemap.xml") {
      try {
        const { handleSitemapRequest } = await import("../server/sitemap");
        return await handleSitemapRequest();
      } catch (sitemapError) {
        console.error("Sitemap generation failed:", sitemapError);
        return new Response("Sitemap temporarily unavailable", {
          status: 500,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
    }

    try {
      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error: any) {
      console.error("Critical SSR Error:", error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
