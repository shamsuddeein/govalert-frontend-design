import { describe, expect, it } from "vitest";
import {
  inferEmploymentType,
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

describe("inferEmploymentType", () => {
  it("omits employmentType when advert text never specifies one", () => {
    expect(
      inferEmploymentType({
        title: "Nigeria Customs Service Recruitment 2026",
        positions: "Superintendents, Inspectors",
        description: "Applicants must have a B.Sc or HND and be medically fit.",
      }),
    ).toBeUndefined();
  });

  it("emits employmentType only when explicitly stated in the advert", () => {
    expect(
      inferEmploymentType({
        title: "OgunTEACh Teaching Internship Recruitment 2026",
        positions: "Teaching interns",
      }),
    ).toBe("INTERN");
    expect(
      inferEmploymentType({
        title: "FMC Consultants Recruitment 2026",
        description: "Applications are invited for full-time and part-time clinical roles.",
      }),
    ).toEqual(["FULL_TIME", "PART_TIME"]);
    expect(
      inferEmploymentType({
        title: "UNICEF Field Officer 2026",
        description: "12-month temporary contract appointment.",
      }),
    ).toEqual(["CONTRACTOR", "TEMPORARY"]);
  });

  it("maps explicit Nigerian appointment wording, never grade level alone", () => {
    expect(inferEmploymentType({ description: "Permanent and pensionable appointment on GL 08." })).toBe("FULL_TIME");
    expect(inferEmploymentType({ description: "This is not a permanent appointment." })).toBeUndefined();
    expect(inferEmploymentType({ description: "Service contract, SC-8." })).toBe("CONTRACTOR");
    expect(inferEmploymentType({ requirements: "Fixed-term appointment for 12 months." })).toBe("TEMPORARY");
    expect(inferEmploymentType({ description: "Appointment on Grade Level 08." })).toBeUndefined();
    expect(inferEmploymentType({ ref: "0061-GA" })).toBe("FULL_TIME");
    expect(inferEmploymentType({ ref: "0062-GA", description: "Teachers on GL 07." })).toBeUndefined();
  });
});
