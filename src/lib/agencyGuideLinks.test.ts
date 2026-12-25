import { describe, expect, it } from "vitest";
import { withAgencyP0GuideLink } from "./agencyGuideLinks";

describe("agency P0 guide links", () => {
  it("prepends the exact checked guide for CDCFIB, NDA and INEC", () => {
    expect(withAgencyP0GuideLink("cdcfib", [])).toEqual([
      {
        slug: "cdcfib-documentation-starts-29-december-2026",
        label: "CDCFIB documentation starts 29 December: check your offer and book",
      },
    ]);
    expect(withAgencyP0GuideLink("nda", [])).toEqual([
      {
        slug: "nda-postgraduate-admission-2027-2028-programmes-fee-how-to-apply",
        label: "NDA Postgraduate Admission 2027/2028: programmes, ₦15,000 fee and how to apply",
      },
    ]);
    expect(withAgencyP0GuideLink("inec", [])).toEqual([
      {
        slug: "inec-ad-hoc-staff-training-shortlist-status-2026",
        label: "INEC ad hoc staff training and shortlist status",
      },
    ]);
  });

  it("dedupes by slug and preserves other DB guide links after the P0 link", () => {
    const merged = withAgencyP0GuideLink("NDA", [
      { slug: "nda-postgraduate-admission-2027-2028-programmes-fee-how-to-apply", label: "Old label" },
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents" },
    ]);
    expect(merged.map((guide) => guide.slug)).toEqual([
      "nda-postgraduate-admission-2027-2028-programmes-fee-how-to-apply",
      "documents-to-prepare-before-government-recruitment",
    ]);
    expect(merged[0].label).toContain("₦15,000");
  });

  it("leaves other agencies unchanged", () => {
    const existing = [{ slug: "some-guide", label: "Some guide" }];
    expect(withAgencyP0GuideLink("unizik", existing)).toEqual(existing);
    expect(withAgencyP0GuideLink(undefined, undefined)).toEqual([]);
  });
});
