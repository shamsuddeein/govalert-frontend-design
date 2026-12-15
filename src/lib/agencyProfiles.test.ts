import { describe, expect, it } from "vitest";
import { getAgencyProfileDescription, isTemplatedAgencyDescription } from "./agencyProfiles";

describe("agencyProfiles", () => {
  it("flags generic templated DB descriptions and replaces them with specific agency copy", () => {
    expect(isTemplatedAgencyDescription("")).toBe(true);
    expect(isTemplatedAgencyDescription("Official Nigerian government institution.")).toBe(true);
    expect(
      isTemplatedAgencyDescription(
        "The NIMC (NIMC) is a Nigerian public institution. This page carries its official portal address so job seekers can verify links and avoid fraudulent look-alike sites.",
      ),
    ).toBe(true);

    const nimc = getAgencyProfileDescription({
      slug: "nimc",
      acronym: "NIMC",
      name: "National Identity Management Commission",
      description: "Official Nigerian government institution.",
    });
    expect(nimc).toContain("National Identification Number");
    expect(nimc).not.toContain("look-alike");
  });

  it("preserves custom hand-written admin descriptions when present", () => {
    const custom = "Custom editorial note written directly in Admin for this commission.";
    expect(isTemplatedAgencyDescription(custom)).toBe(false);
    expect(
      getAgencyProfileDescription({
        slug: "nimc",
        acronym: "NIMC",
        name: "National Identity Management Commission",
        description: custom,
      }),
    ).toBe(custom);
  });

  it("clearly marks private universities and employers as non-government", () => {
    const fortune = getAgencyProfileDescription({
      slug: "fortune-university",
      acronym: "FU",
      name: "Fortune University",
      description: "",
    });
    expect(fortune.toLowerCase()).toContain("private university");
    expect(fortune.toLowerCase()).toContain("not a government agency");
  });
});
