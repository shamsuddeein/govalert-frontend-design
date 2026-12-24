import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  applySecurityHeaders,
  CONTENT_SECURITY_POLICY,
  isPreviewRequest,
  isSensitivePath,
  publicPageCacheControl,
} from "./securityHeaders";

describe("security headers", () => {
  it("adds CSP and hardening headers to public pages", () => {
    const res = applySecurityHeaders(
      new Response("<html></html>", { headers: { "content-type": "text/html" } }),
      "https://recruitmentalert.com.ng/jobs",
    );
    expect(res.headers.get("content-security-policy")).toBe(CONTENT_SECURITY_POLICY);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(res.headers.get("cache-control")).toBe(
      "public, max-age=0, s-maxage=1800, stale-while-revalidate=86400",
    );
    expect(res.headers.get("cdn-cache-control")).toBe(
      "public, s-maxage=1800, stale-while-revalidate=86400",
    );
  });

  it("tiers public page CDN cache by page type and query", () => {
    expect(publicPageCacheControl("/")).toContain("s-maxage=1800");
    expect(publicPageCacheControl("/jobs/fuoye-recruitment-2026-0064-ga")).toContain("s-maxage=900");
    expect(publicPageCacheControl("/agencies/fuoye")).toContain("s-maxage=900");
    expect(publicPageCacheControl("/blog/some-guide")).toContain("s-maxage=900");
    expect(publicPageCacheControl("/about")).toContain("s-maxage=21600");
    expect(publicPageCacheControl("/")).toContain("stale-while-revalidate=86400");
    expect(publicPageCacheControl("/jobs/fuoye-recruitment-2026-0064-ga")).toContain("stale-while-revalidate=86400");
    expect(publicPageCacheControl("/jobs", new URLSearchParams("q=nurse"))).toContain("s-maxage=300");
    expect(publicPageCacheControl("/jobs", new URLSearchParams("q=nurse"))).toContain("stale-while-revalidate=3600");
    expect(publicPageCacheControl("/jobs/fuoye-recruitment-2026-0064-ga", new URLSearchParams("utm_source=facebook"))).toContain("s-maxage=900");
  });

  it("sensitive paths get no-store, no-referrer and noindex", () => {
    for (const path of ["/admin/login", "/forgot-password", "/dashboard", "/sign-in"]) {
      const res = applySecurityHeaders(new Response("ok"), `https://recruitmentalert.com.ng${path}`);
      expect(res.headers.get("cache-control")).toBe("no-store");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    }
    const api = applySecurityHeaders(new Response("{}"), "https://recruitmentalert.com.ng/api/auth/token/");
    expect(api.headers.get("cache-control")).toBe("no-store");
    expect(api.headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("does not override a stricter handler CSP (media endpoint)", () => {
    const res = applySecurityHeaders(
      new Response("img", { headers: { "content-security-policy": "default-src 'none'; sandbox" } }),
      "https://recruitmentalert.com.ng/api/v1/media/cover.png",
    );
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; sandbox");
  });

  it("omits HSTS and upgrade-insecure-requests over plain http (local dev)", () => {
    const res = applySecurityHeaders(new Response("ok"), "http://localhost:3000/jobs");
    expect(res.headers.get("strict-transport-security")).toBeNull();
    expect(res.headers.get("content-security-policy")).not.toContain("upgrade-insecure-requests");
  });

  it("handles null-body statuses", () => {
    const res = applySecurityHeaders(new Response(null, { status: 204 }), "https://recruitmentalert.com.ng/api/v1/jobs");
    expect(res.status).toBe(204);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("classifies sensitive paths", () => {
    expect(isSensitivePath("/admin")).toBe(true);
    expect(isSensitivePath("/admin/alerts")).toBe(true);
    expect(isSensitivePath("/api/v1/admin/alerts")).toBe(true);
    expect(isSensitivePath("/jobs")).toBe(false);
    expect(isSensitivePath("/administrator-guide")).toBe(false);
  });

  it("vercel.json mirrors the CSP and sensitive-route headers", () => {
    type VercelHeader = { key: string; value: string };
    type VercelRule = { source: string; headers: VercelHeader[] };
    const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8")) as {
      headers: VercelRule[];
    };
    const globalRule = config.headers.find((rule) => rule.source === "/(.*)");
    const csp = globalRule?.headers.find((h) => h.key === "Content-Security-Policy");
    expect(csp?.value).toBe(CONTENT_SECURITY_POLICY);
    expect(csp?.value).toContain("script-src-attr 'none'");
    expect(csp?.value).toMatch(/script-src [^;]*https:\/\/\*\.adtrafficquality\.google/);
    expect(csp?.value).toMatch(/connect-src [^;]*https:\/\/\*\.adtrafficquality\.google/);
    expect(csp?.value).toMatch(/frame-src [^;]*https:\/\/\*\.adtrafficquality\.google/);
    expect(csp?.value).toMatch(/frame-src [^;]*https:\/\/www\.google\.com/);
    // LinkedIn Insight Tag: script host + collect/beacon host only.
    expect(csp?.value).toMatch(/script-src [^;]*https:\/\/snap\.licdn\.com/);
    expect(csp?.value).toMatch(/connect-src [^;]*https:\/\/px\.ads\.linkedin\.com/);
    expect(csp?.value).toContain("object-src 'none'");
    expect(csp?.value).toContain("frame-ancestors 'none'");

    const sensitiveRule = config.headers.find((rule) => rule.source.includes("forgot-password"));
    const sensitiveHeaders = Object.fromEntries((sensitiveRule?.headers ?? []).map((h) => [h.key, h.value]));
    expect(sensitiveHeaders["Cache-Control"]).toBe("no-store");
    expect(sensitiveHeaders["Referrer-Policy"]).toBe("no-referrer");
  });

  it("blocks CDN caching, search indexing, and referer leakage on preview_token and preview=1 HTML pages", () => {
    const previewUrls = [
      "https://recruitmentalert.com.ng/jobs/sample-recruitment-2026-0039-ga?preview_token=secret-token-123",
      "https://recruitmentalert.com.ng/jobs/sample-recruitment-2026-0039-ga?preview=1",
      "https://recruitmentalert.com.ng/jobs/sample-recruitment-2026-0039-ga?preview=%221%22",
      "https://recruitmentalert.com.ng/blog/sample-guide?preview_token=secret-token-456",
      "https://recruitmentalert.com.ng/blog/sample-guide?preview=1",
      "/jobs/relative-draft?preview=1",
    ];
    for (const url of previewUrls) {
      const res = applySecurityHeaders(
        new Response("<html><body>Preview</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        }),
        url,
      );
      expect(res.headers.get("cache-control")).toBe("no-store, private");
      expect(res.headers.get("cache-control")).not.toContain("s-maxage");
      expect(res.headers.get("cache-control")).not.toContain("public");
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
      expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    }

    const notFoundPreview = applySecurityHeaders(
      new Response("<html>Not found</html>", {
        status: 404,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
      "https://recruitmentalert.com.ng/jobs/bad-draft?preview_token=bad-token",
    );
    expect(notFoundPreview.headers.get("cache-control")).toBe("no-store, private");
    expect(notFoundPreview.headers.get("x-robots-tag")).toContain("noindex");
    expect(notFoundPreview.headers.get("referrer-policy")).toBe("no-referrer");

    expect(isPreviewRequest(new URL("https://recruitmentalert.com.ng/jobs/foo?preview_token=abc"))).toBe(true);
    expect(isPreviewRequest(new URL("https://recruitmentalert.com.ng/jobs/foo?preview=1"))).toBe(true);
    expect(isPreviewRequest(new URL("https://recruitmentalert.com.ng/jobs/foo?preview=true"))).toBe(true);
    expect(isPreviewRequest(new URL("https://recruitmentalert.com.ng/jobs/foo?preview=0"))).toBe(false);
    expect(isPreviewRequest(new URL("https://recruitmentalert.com.ng/jobs/foo"))).toBe(false);

    // Pre-existing private/no-store HTML responses must never be downgraded to public s-maxage
    const preMarkedPrivate = applySecurityHeaders(
      new Response("<html>Private</html>", {
        status: 200,
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "private, no-store",
        },
      }),
      "https://recruitmentalert.com.ng/jobs/some-job",
    );
    expect(preMarkedPrivate.headers.get("cache-control")).toBe("private, no-store");
  });

  it("keeps offline.html CSP-compliant without inline scripts/event handlers and wires service-worker pre-cache", () => {
    const offlineHtml = readFileSync(new URL("../../public/offline.html", import.meta.url), "utf8");
    const offlineJs = readFileSync(new URL("../../public/offline.js", import.meta.url), "utf8");
    const swJs = readFileSync(new URL("../../public/service-worker.js", import.meta.url), "utf8");

    // Must not contain inline event handlers blocked by `script-src-attr 'none'`
    expect(offlineHtml).not.toMatch(/\son[a-z]+\s*=/i);

    // Must not contain inline <script> blocks; scripts must load from external same-origin files
    const scriptTags = [...offlineHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
    expect(scriptTags.length).toBeGreaterThanOrEqual(2);
    for (const [, attrs, body] of scriptTags) {
      expect(attrs).toMatch(/\bsrc=["']\/(?:theme-init|offline)\.js["']/i);
      expect(body.trim()).toBe("");
    }

    // offline.js must bind reload via addEventListener instead of inline onclick or innerHTML
    expect(offlineJs).toContain("addEventListener");
    expect(offlineJs).toContain("retry-connection-btn");
    expect(offlineJs).not.toContain("innerHTML");

    // service-worker.js must pre-cache offline.html, offline.js, and theme-init.js and skip preview URLs
    expect(swJs).toContain('"/offline.html"');
    expect(swJs).toContain('"/offline.js"');
    expect(swJs).toContain('"/theme-init.js"');
    expect(swJs).toContain("isPreviewUrl");
    const timeoutMatch = swJs.match(/NAVIGATION_TIMEOUT_MS\s*=\s*(\d+)/);
    expect(Number(timeoutMatch?.[1] || 0)).toBeGreaterThanOrEqual(8000);
  });
});
