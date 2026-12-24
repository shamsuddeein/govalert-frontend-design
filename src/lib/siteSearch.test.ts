import { describe, expect, it } from "vitest";
import { searchAgencyHubs, searchGuides, type AgencySearchInput } from "./siteSearch";
import type { BlogPost } from "./blogTypes";

const blogPosts: BlogPost[] = [
  "jamb-2027-utme-registration-dates-fees-how-to-register",
  "jamb-caps-admission-status-2026-how-to-check-accept",
  "jamb-profile-code-epin-cbt-centres-2027",
  "jamb-subject-combination-guide-2027",
  "jamb-result-direct-entry-mock-2027",
  "jamb-change-of-course-institution-2026-how-to-do-it",
].map((slug) => ({
  slug,
  title: `JAMB guide: ${slug}`,
  excerpt: "JAMB steps in plain English",
  author: "RecruitmentAlert",
  category: "recruitment",
  content: "JAMB",
})).concat([
  { slug: "how-to-spot-a-fake-nnpc-recruitment", title: "How to spot a fake NNPC recruitment", excerpt: "NNPC warning signs", author: "RecruitmentAlert", category: "recruitment", content: "NNPC" },
  { slug: "nigerian-army-92rri-final-list-training-date-status-2026", title: "Nigerian Army 92RRI final list", excerpt: "Army training date status", author: "RecruitmentAlert", category: "recruitment", content: "Army" },
  { slug: "nysc-mobilisation-guide", title: "NYSC mobilisation guide", excerpt: "NYSC senate list checks", author: "RecruitmentAlert", category: "recruitment", content: "NYSC" },
]);

const AGENCIES: AgencySearchInput[] = [
  {
    slug: "jamb",
    acronym: "JAMB",
    name: "Joint Admissions and Matriculation Board",
    category: "Education",
    description: "",
    jobs_available: 0,
  },
  {
    slug: "nnpc",
    acronym: "NNPC",
    name: "NNPC Limited",
    category: "Energy and Resources",
    description: "",
    jobs_available: 0,
  },
  {
    slug: "army",
    acronym: "Army",
    name: "Nigerian Army",
    category: "Security and Law Enforcement",
    description: "",
    jobs_available: 0,
  },
  {
    slug: "ncs",
    acronym: "NCS",
    name: "Nigeria Customs Service",
    category: "Security and Law Enforcement",
    description: "",
    jobs_available: 0,
  },
];

describe("searchAgencyHubs", () => {
  it("surfaces the JAMB portal hub even with zero open jobs", () => {
    const results = searchAgencyHubs("JAMB", AGENCIES);
    expect(results[0]).toMatchObject({ type: "agency", slug: "jamb", acronym: "JAMB", jobsAvailable: 0 });
  });

  it("finds NNPC and Army hubs by acronym and name", () => {
    expect(searchAgencyHubs("NNPC", AGENCIES)[0]?.slug).toBe("nnpc");
    expect(searchAgencyHubs("Army", AGENCIES)[0]?.slug).toBe("army");
    expect(searchAgencyHubs("nigerian army", AGENCIES)[0]?.slug).toBe("army");
  });

  it("returns nothing for a query with no matches or an empty query", () => {
    expect(searchAgencyHubs("zzzznotathing", AGENCIES)).toEqual([]);
    expect(searchAgencyHubs("   ", AGENCIES)).toEqual([]);
  });
});

describe("searchGuides", () => {
  it("surfaces the JAMB guides", () => {
    const results = searchGuides("JAMB", blogPosts);
    expect(results.length).toBeGreaterThanOrEqual(6);
    expect(results.every((r) => r.type === "guide")).toBe(true);
    expect(results.map((r) => r.slug)).toContain("jamb-2027-utme-registration-dates-fees-how-to-register");
    expect(results.map((r) => r.slug)).toContain("jamb-caps-admission-status-2026-how-to-check-accept");
  });

  it("finds NNPC and Army guides", () => {
    expect(searchGuides("NNPC", blogPosts).map((r) => r.slug)).toContain("how-to-spot-a-fake-nnpc-recruitment");
    expect(searchGuides("Army", blogPosts).map((r) => r.slug)).toContain(
      "nigerian-army-92rri-final-list-training-date-status-2026",
    );
  });

  it("returns nothing for a query with no matches or an empty query", () => {
    expect(searchGuides("zzzznotathing", blogPosts)).toEqual([]);
    expect(searchGuides("", blogPosts)).toEqual([]);
  });
});
