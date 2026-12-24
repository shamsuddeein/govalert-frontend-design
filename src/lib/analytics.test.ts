import { describe, it, expect } from "vitest";
import {
  hasSensitiveQuery,
  isAnalyticsBlockedPath,
  sanitizeAnalyticsProps,
  sanitizeClientSearchTerm,
  scrubAnalyticsPath,
  scrubAnalyticsUrl,
  trackLinkedInConversion,
  LINKEDIN_CONVERSION_IDS,
} from "./analytics";

describe("analytics privacy", () => {
  it("drops personal fields", () => {
    expect(
      sanitizeAnalyticsProps({ job_slug: "x", email: "a@b.c", name: "N", keyword: "nursing", category: "health" }),
    ).toEqual({ job_slug: "x", category: "health" });
  });

  it("drops token/secret fields and token-like values", () => {
    expect(
      sanitizeAnalyticsProps({
        token: "abc",
        reset_token: "abc",
        session_id: "abc",
        category: "health",
        note: "aaaabbbb.ccccdddd.eeeeffff",
        contact: "person@example.com",
      }),
    ).toEqual({ category: "health" });
  });

  it("scrubs query strings from path-like props", () => {
    expect(
      sanitizeAnalyticsProps({
        source_path: "/forgot-password?token=supersecret",
        page_location: "https://recruitmentalert.com.ng/jobs/abc?token=supersecret#frag",
      }),
    ).toEqual({
      source_path: "/forgot-password",
      page_location: "https://recruitmentalert.com.ng/jobs/abc",
    });
  });
});

describe("analytics blocked paths", () => {
  it.each([
    "/admin",
    "/admin/login",
    "/admin/alerts",
    "/dashboard",
    "/sign-in",
    "/login",
    "/register",
    "/forgot-password",
    "/forgot-password?token=abc",
    "/unsubscribe",
    "/api/v1/jobs",
  ])("blocks %s", (path) => {
    expect(isAnalyticsBlockedPath(path)).toBe(true);
  });

  it.each(["/", "/jobs", "/jobs/customs-officer-123", "/blog/how-to-apply", "/administrator-guide", "/agencies/nnpc"])(
    "allows %s",
    (path) => {
      expect(isAnalyticsBlockedPath(path)).toBe(false);
    },
  );
});

describe("analytics URL scrubbing", () => {
  it("strips query and hash", () => {
    expect(scrubAnalyticsUrl("https://recruitmentalert.com.ng/forgot-password?token=abc#x")).toBe(
      "https://recruitmentalert.com.ng/forgot-password",
    );
    expect(scrubAnalyticsPath("/jobs/abc?utm_source=x&token=y")).toBe("/jobs/abc");
  });

  it("redacts token-like path segments but keeps word slugs", () => {
    expect(scrubAnalyticsPath("/reset/0123456789abcdef0123456789abcdef")).toBe("/reset/[redacted]");
    expect(scrubAnalyticsPath("/blog/documents-to-prepare-before-government-recruitment")).toBe(
      "/blog/documents-to-prepare-before-government-recruitment",
    );
  });

  it("detects sensitive query keys", () => {
    expect(hasSensitiveQuery("https://example.com/forgot-password?token=abc")).toBe(true);
    expect(hasSensitiveQuery("https://example.com/jobs?utm_source=telegram")).toBe(false);
  });

  it("sanitizes search terms safely and blocks emails, compact/spaced phones, URLs, and tokens", () => {
    expect(sanitizeClientSearchTerm("  NNPC  Graduate ")).toBe("nnpc graduate");
    expect(sanitizeClientSearchTerm("candidate@gmail.com")).toBeNull();
    expect(sanitizeClientSearchTerm("08031234567")).toBeNull();
    expect(sanitizeClientSearchTerm("0803 123 4567")).toBeNull();
    expect(sanitizeClientSearchTerm("+234 803 123 4567")).toBeNull();
    expect(sanitizeClientSearchTerm("0803-123-4567")).toBeNull();
    expect(sanitizeClientSearchTerm("https://phish.test/reset")).toBeNull();
    expect(sanitizeClientSearchTerm("eyJhbGciOiJIUzI1NiJ9.payload.sig")).toBeNull();
    expect(sanitizeClientSearchTerm("a")).toBeNull();
  });
});

describe("LinkedIn conversion events", () => {
  it("uses the exact Campaign Manager conversion IDs", () => {
    expect(LINKEDIN_CONVERSION_IDS.telegramClick).toBe(33306978);
    expect(LINKEDIN_CONVERSION_IDS.applyClick).toBe(33306986);
  });

  it("queues track calls when the Insight Tag has not loaded yet", () => {
    const w: any = { location: { pathname: "/jobs/abc", search: "" } };
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.telegramClick, w);
    expect(w.lintrk.q).toEqual([["track", { conversion_id: 33306978 }]]);
    // A second click appends to the same queue instead of replacing it.
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.applyClick, w);
    expect(w.lintrk.q).toEqual([
      ["track", { conversion_id: 33306978 }],
      ["track", { conversion_id: 33306986 }],
    ]);
  });

  it("calls an already-loaded lintrk directly and preserves its queue", () => {
    const calls: unknown[][] = [];
    const w: any = {
      location: { pathname: "/jobs/abc", search: "?utm_source=linkedin" },
      lintrk: Object.assign((...args: unknown[]) => calls.push(args), {
        q: [["track", { conversion_id: 33306978 }]],
      }),
    };
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.applyClick, w);
    expect(calls).toEqual([["track", { conversion_id: 33306986 }]]);
    expect(w.lintrk.q).toEqual([["track", { conversion_id: 33306978 }]]);
  });

  it("sends nothing on blocked paths or sensitive/preview URLs", () => {
    const admin: any = { location: { pathname: "/admin/jobs", search: "" } };
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.telegramClick, admin);
    expect(admin.lintrk).toBeUndefined();

    const token: any = {
      location: { pathname: "/jobs/abc", search: "?token=abc123" },
    };
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.applyClick, token);
    expect(token.lintrk).toBeUndefined();

    const preview: any = {
      location: { pathname: "/jobs/abc", search: "?preview=1" },
    };
    trackLinkedInConversion(LINKEDIN_CONVERSION_IDS.applyClick, preview);
    expect(preview.lintrk).toBeUndefined();
  });
});
