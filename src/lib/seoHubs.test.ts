import { describe, expect, it } from "vitest";
import { matchesSeoHub } from "./seoHubs";

describe("SEO hub matching", () => {
  it("matches university and college recruitment", () => {
    expect(
      matchesSeoHub("university", {
        title: "UNIZIK Awka Recruitment 2026",
        agency_name: "Nnamdi Azikiwe University, Awka",
        category: "Education",
      }),
    ).toBe(true);
    expect(
      matchesSeoHub("university", {
        title: "ASCETA Recruitment 2026",
        agency_name: "Abia State College of Education (Technical), Arochukwu",
        category: "Education",
      }),
    ).toBe(true);
  });

  it("does not put every education job in the university hub", () => {
    expect(
      matchesSeoHub("university", {
        title: "OgunTEACh Recruitment 2026",
        agency_name: "Ogun State Teaching Experience Acquisition Channel",
        category: "Education",
      }),
    ).toBe(false);
  });

  it("matches healthcare category and hospital names", () => {
    expect(matchesSeoHub("healthcare", { title: "Nursing Officer", category: "Health" })).toBe(true);
    expect(
      matchesSeoHub("healthcare", {
        title: "UDUTH Sokoto Recruitment 2026",
        agency_name: "Usmanu Danfodiyo University Teaching Hospital",
        category: "Education",
      }),
    ).toBe(true);
    expect(
      matchesSeoHub("healthcare", {
        title: "MOUAU Umudike Recruitment 2026",
        agency_name: "Michael Okpara University of Agriculture, Umudike",
        category: "Education",
        positions: "Nursing Officer, Medical Officer",
      }),
    ).toBe(false);
  });
});
