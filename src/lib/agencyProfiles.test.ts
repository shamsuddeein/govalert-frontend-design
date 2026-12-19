import { describe, expect, it } from "vitest";
import { getAgencyProfileDescription, isTemplatedAgencyDescription } from "./agencyProfiles";

describe("agencyProfiles", () => {
  it("replaces empty, placeholder, name-repeat, and AI-superlative descriptions with specific human copy", () => {
    expect(isTemplatedAgencyDescription("")).toBe(true);
    expect(isTemplatedAgencyDescription("Official Nigerian government institution.")).toBe(true);
    expect(
      isTemplatedAgencyDescription(
        "The Nigeria Customs Service (NCS) is a Nigerian government agency. This page carries its official portal address.",
      ),
    ).toBe(true);
    expect(
      isTemplatedAgencyDescription(
        "Adamawa State Primary Health Care Development Agency",
        "Adamawa State Primary Health Care Development Agency",
        "ADSPHCDA",
      ),
    ).toBe(true);
    expect(
      isTemplatedAgencyDescription("The Central Bank of Nigeria is the apex monetary authority of Nigeria."),
    ).toBe(true);

    const ncs = getAgencyProfileDescription({
      slug: "ncs",
      acronym: "NCS",
      name: "Nigeria Customs Service",
      description: "Official Nigerian government institution.",
    });
    expect(ncs).toContain("borders and ports");
    expect(ncs).not.toContain("Official Nigerian government institution");
  });

  it("preserves custom hand-written descriptions saved in Admin", () => {
    const custom = "Custom editorial note written directly by Shamsuddeen in Admin for special verification context.";
    expect(
      getAgencyProfileDescription({
        slug: "cbn",
        acronym: "CBN",
        name: "Central Bank of Nigeria",
        description: custom,
      }),
    ).toBe(custom);
  });

  it("locates Fortune University at Magama, Toro LGA, Bauchi State and marks private institutions clearly", () => {
    const fortune = getAgencyProfileDescription({
      slug: "fortune-university",
      acronym: "FU",
      name: "Fortune University",
      description: "",
    });
    expect(fortune).toContain("Magama, Toro LGA, Bauchi State");
    expect(fortune.toLowerCase()).toContain("private university");
    expect(fortune.toLowerCase()).not.toContain("free");

    const jamb = getAgencyProfileDescription({
      slug: "jamb",
      acronym: "JAMB",
      name: "Joint Admissions and Matriculation Board",
      description: "",
    });
    expect(jamb).toContain("UTME registration");
    expect(jamb).toContain("not a staff job");
  });
});
