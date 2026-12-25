import { describe, it, expect } from "vitest";
import { getContextLinksForBlogPost, getGuidesForJob } from "./seoInternalLinks";
import { clampMetaDescription } from "./jobSeoMeta";
import type { ApiAgency, ApiJob } from "./api";

describe("seoInternalLinks & meta helpers", () => {
  it("populates relevant guide links even when a job has no manual override", () => {
    const cdcfibGuides = getGuidesForJob({
      agencySlug: "cdcfib",
      agencyAcronym: "CDCFIB",
      agencyName: "Civil Defence, Correctional, Fire and Immigration Services Board",
      category: "Paramilitary",
      isPrivate: false,
    });
    expect(cdcfibGuides.length).toBeGreaterThanOrEqual(4);
    expect(cdcfibGuides.some((g) => g.href.includes("cdcfib-documentation"))).toBe(true);
    expect(cdcfibGuides.some((g) => g.href.includes("documents-to-prepare"))).toBe(true);

    const genericPrivate = getGuidesForJob({
      agencySlug: "cap-plc",
      agencyAcronym: "CAP",
      agencyName: "CAP Plc",
      category: "Private",
      isPrivate: true,
    });
    expect(genericPrivate.length).toBeGreaterThanOrEqual(3);
    expect(
      genericPrivate.some((g) => g.href.includes("why-legitimate-nigerian-government-jobs")),
    ).toBe(false);
  });

  it("matches contextual agency portals and open jobs for blog posts without duplicating links", () => {
    const agencies: ApiAgency[] = [
      {
        id: 1,
        name: "Federal Road Safety Corps",
        acronym: "FRSC",
        slug: "frsc",
        description: "Road safety",
        category: "Paramilitary",
        portal_url: "https://frsc.gov.ng",
        jobs_available: 1,
      },
      {
        id: 2,
        name: "Independent National Electoral Commission",
        acronym: "INEC",
        slug: "inec",
        description: "Elections",
        category: "Electoral",
        portal_url: "https://inecnigeria.org",
        jobs_available: 0,
      },
    ];
    const jobs: ApiJob[] = [
      {
        ref: "0056-GA",
        title: "FRSC Officer Recruitment 2027",
        agency_name: "Federal Road Safety Corps",
        agency_acronym: "FRSC",
        agency_slug: "frsc",
        deadline: "15 Jan 2027",
        closing_date: "2027-01-15",
        status: "verified",
        positions: "Cadet",
        published_at: "2026-12-20",
        category: "Paramilitary",
        location_state: "Federal",
        official_url: "https://frsc.gov.ng",
      },
    ];

    const res = getContextLinksForBlogPost({
      slug: "frsc-recruitment-shortlist-training-status-2026",
      title: "FRSC Camp Invitation: Status Update",
      agencies,
      jobs,
    });
    expect(res.agencyLinks).toEqual([
      { href: "/agencies/frsc", label: "FRSC recruitment status & official portal" },
    ]);
    expect(res.jobLinks).toEqual([
      { href: "/jobs/frsc-officer-recruitment-2027-0056-ga", label: "FRSC Officer Recruitment 2027" },
    ]);
  });

  it("clamps long agency descriptions on sentence or word boundaries within 158 chars", () => {
    const longText =
      "Central Bank of Nigeria (CBN): CBN controls Nigeria's money policy and supervises banks. Openings are rare, so fake CBN adverts are common. Be extra careful. No CBN general recruitment exercise or open application portal was announced on cbn.gov.ng in checks up to December 2026.";
    const clamped = clampMetaDescription(longText, 158);
    expect(clamped.length).toBeLessThanOrEqual(158);
    expect(clamped.endsWith(".")).toBe(true);
  });
});
