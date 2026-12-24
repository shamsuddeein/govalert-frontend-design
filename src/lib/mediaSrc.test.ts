import { describe, expect, it } from "vitest";
import { mediaSrc } from "./mediaSrc";

describe("mediaSrc", () => {
  it("appends delivery epoch to versioned media URLs", () => {
    expect(mediaSrc("/api/v1/media/logo/wfp-abc?v=20261218123042")).toBe(
      "/api/v1/media/logo/wfp-abc?v=20261218123042&d=20261224",
    );
  });
  it("appends with ? when no query present", () => {
    expect(mediaSrc("/api/v1/media/logo/cbn")).toBe("/api/v1/media/logo/cbn?d=20261224");
  });
  it("leaves non-media and empty URLs untouched", () => {
    expect(mediaSrc("https://example.com/x.png")).toBe("https://example.com/x.png");
    expect(mediaSrc("")).toBe("");
    expect(mediaSrc(null)).toBe("");
    expect(mediaSrc(undefined)).toBe("");
  });
  it("does not double-append", () => {
    expect(mediaSrc("/api/v1/media/logo/cbn?d=20261224")).toBe(
      "/api/v1/media/logo/cbn?d=20261224",
    );
  });
});
