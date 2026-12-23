import { describe, expect, it } from "vitest";
import { agencyLogoIsWide, agencyLogoNeedsDarkChip, localAgencyLogoUrl } from "./agencyLogos";

describe("agencyLogoIsWide & agencyLogoNeedsDarkChip", () => {
  it("flags the very wide wordmarks that need a wider tile", () => {
    expect(agencyLogoIsWide("WFP")).toBe(true);
    expect(agencyLogoIsWide("FPE")).toBe(true);
    expect(agencyLogoIsWide("AUN")).toBe(true);
    expect(agencyLogoIsWide(" wfp ")).toBe(true);
    expect(agencyLogoIsWide("NASIMS")).toBe(true);
    expect(agencyLogoIsWide("FCSC")).toBe(true);
    expect(agencyLogoIsWide("INEC")).toBe(true);
    expect(agencyLogoIsWide("NAFDAC")).toBe(true);
    expect(agencyLogoIsWide("NIMASA")).toBe(true);
  });

  it("places white-wordmark logos like AUN, NSCDC, FMOE, and NUC on dark chips", () => {
    expect(agencyLogoNeedsDarkChip("AUN")).toBe(true);
    expect(agencyLogoNeedsDarkChip("NSCDC")).toBe(true);
    expect(agencyLogoNeedsDarkChip("FMOE")).toBe(true);
    expect(agencyLogoNeedsDarkChip("NUC")).toBe(true);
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
