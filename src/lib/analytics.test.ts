import { describe, it, expect } from "vitest";
import {
  hasSensitiveQuery,
  isAnalyticsBlockedPath,
  sanitizeAnalyticsProps,
  sanitizeClientSearchTerm,
  scrubAnalyticsPath,
  scrubAnalyticsUrl,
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
