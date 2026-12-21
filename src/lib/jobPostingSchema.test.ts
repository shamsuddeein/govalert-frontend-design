import { describe, expect, it } from "vitest";
import {
  isNationwideScope,
  jobPostalAddress,
  normalizeDatePosted,
  normalizeValidThrough,
} from "./jobPostingSchema";

describe("normalizeValidThrough", () => {
  it("emits date-only closing dates as end-of-day Lagos ISO 8601", () => {
    expect(normalizeValidThrough("2026-12-30")).toBe("2026-12-30T23:59:59+01:00");
  });

  it("keeps zoned datetimes and treats naive datetimes as Nigerian time", () => {
    expect(normalizeValidThrough("2026-12-18T23:59:00+01:00")).toBe("2026-12-18T22:59:00.000Z");
    expect(normalizeValidThrough("2026-12-18 23:59")).toBe("2026-12-18T23:59:00+01:00");
  });

  it("rejects free-text and impossible dates instead of inventing one", () => {
    expect(normalizeValidThrough("six weeks from publication")).toBeUndefined();
    expect(normalizeValidThrough("2026-02-31")).toBeUndefined();
    expect(normalizeValidThrough(null)).toBeUndefined();
    expect(normalizeValidThrough("")).toBeUndefined();
  });
});

describe("normalizeDatePosted", () => {
  it("normalizes ISO, SQLite UTC and date-only values", () => {
    expect(normalizeDatePosted("2026-12-14T08:48:37.110Z")).toBe("2026-12-14T08:48:37.110Z");
    expect(normalizeDatePosted("2026-12-14 08:48:37")).toBe("2026-12-14T08:48:37.000Z");
    expect(normalizeDatePosted("2026-12-14")).toBe("2026-12-14T00:00:00+01:00");
    expect(normalizeDatePosted("not a date")).toBeUndefined();
  });
});

describe("jobPostalAddress", () => {
  it("uses the advert's own state and locality", () => {
    expect(jobPostalAddress("Imo", "Nekede, Owerri, Imo State")).toEqual({
      "@type": "PostalAddress",
      addressCountry: "NG",
      addressRegion: "Imo",
      addressLocality: "Nekede",
    });
  });

  it("omits country/state/descriptive scopes instead of mislabelling locality", () => {
    expect(
      jobPostalAddress("Nationwide", "Nigeria (geographical mobility within and outside Nigeria)"),
    ).toEqual({ "@type": "PostalAddress", addressCountry: "NG" });
    expect(jobPostalAddress("Kaduna", "Kaduna State")).toEqual({
      "@type": "PostalAddress", addressCountry: "NG", addressRegion: "Kaduna",
    });
    expect(jobPostalAddress("Ogun", "Public schools across Ogun State")).toEqual({
      "@type": "PostalAddress", addressCountry: "NG", addressRegion: "Ogun",
    });
    expect(isNationwideScope("Federal")).toBe(true);
    expect(isNationwideScope("Lagos")).toBe(false);
  });

  it("never invents region or locality when advert states none", () => {
    expect(jobPostalAddress(null, null)).toEqual({ "@type": "PostalAddress", addressCountry: "NG" });
  });
});
