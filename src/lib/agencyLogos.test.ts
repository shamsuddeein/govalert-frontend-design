import { describe, expect, it } from "vitest";
import { agencyLogoIsWide, localAgencyLogoUrl } from "./agencyLogos";

describe("agencyLogoIsWide", () => {
  it("flags the very wide wordmarks that need a wider tile", () => {
    expect(agencyLogoIsWide("WFP")).toBe(true);
    expect(agencyLogoIsWide("FPE")).toBe(true);
    expect(agencyLogoIsWide("AUN")).toBe(true);
    expect(agencyLogoIsWide(" wfp ")).toBe(true);
    expect(agencyLogoIsWide("NASIMS")).toBe(true);
  });

  it("serves the genuine NSIPA logo for NASIMS, not initials", () => {
    expect(localAgencyLogoUrl("NASIMS")).toBe("/agencies/nasims.svg");
  });

  it("does not flag normal crest logos", () => {
    expect(agencyLogoIsWide("NNPC")).toBe(false);
    expect(agencyLogoIsWide("JAMB")).toBe(false);
    expect(agencyLogoIsWide("")).toBe(false);
    expect(agencyLogoIsWide(null)).toBe(false);
    expect(agencyLogoIsWide(undefined)).toBe(false);
  });
});
