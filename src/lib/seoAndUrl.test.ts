import { describe, expect, it } from "vitest";
import { serializeJsonLd, toAbsoluteSiteUrl } from "../components/SeoHead";
import { safeExternalUrl } from "./api";

describe("serializeJsonLd", () => {
  it("escapes closing script tags and HTML-significant characters", () => {
    const out = serializeJsonLd({
      "@type": "JobPosting",
      title: "Test </script><script>alert(1)</script> & more",
    });
    expect(out).not.toContain("</script>");
    expect(out).not.toContain("<script>");
    expect(out).toContain("\\u003c/script\\u003e");
    expect(out).toContain("\\u0026");
    expect(JSON.parse(out).title).toBe("Test </script><script>alert(1)</script> & more");
  });
});

describe("toAbsoluteSiteUrl", () => {
  it("converts relative paths to canonical recruitmentalert.com.ng URLs", () => {
    expect(toAbsoluteSiteUrl("/api/v1/media/job-cover/0032-GA")).toBe(
      "https://www.recruitmentalert.com.ng/api/v1/media/job-cover/0032-GA",
    );
    expect(toAbsoluteSiteUrl("https://cdn.example.com/a.png")).toBe("https://cdn.example.com/a.png");
  });
});

describe("safeExternalUrl", () => {
  it("allows http/https URLs and blocks javascript:/data:/vbscript:", () => {
    expect(safeExternalUrl("https://customs.gov.ng/apply")).toBe("https://customs.gov.ng/apply");
    expect(safeExternalUrl("http://portal.gov.ng/news")).toBe("http://portal.gov.ng/news");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<script>alert(1)</script>")).toBeNull();
    expect(safeExternalUrl("   ")).toBeNull();
  });
});
