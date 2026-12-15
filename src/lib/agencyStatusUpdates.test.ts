import { describe, expect, it } from "vitest";
import { getAgencyStatusUpdate } from "./agencyStatusUpdates";

describe("getAgencyStatusUpdate", () => {
  it("returns the checked EFCC status update", () => {
    const update = getAgencyStatusUpdate("efcc");
    expect(update?.checkedLabel).toBe("Checked 15 Dec 2026");
    expect(update?.summary).toContain("closed on 1 Nov 2026");
    expect(update?.officialPortalUrl).toBe("https://recruitment.efcc.gov.ng");
    expect(update?.warning).toContain("fake notice");
  });

  it.each([
    ["ncs", "customs.gov.ng"],
    ["navy", "joinnigeriannavy.navy.mil.ng"],
    ["army", "nashortservice.army.mil.ng"],
    ["naf", "nafrecruitment.airforce.mil.ng"],
    ["psc", "npfapplication.psc.gov.ng"],
    ["npf", "npfapplication.psc.gov.ng"],
    ["nimc", "nimc.gov.ng"],
    ["nda", "rc.nda.edu.ng"],
    ["fcsc", "recruitment.fedcivilservice.gov.ng"],
  ])("returns checked status for %s", (slug, portal) => {
    const update = getAgencyStatusUpdate(slug);
    expect(update?.checkedLabel).toBe("Checked 15 Dec 2026");
    expect(update?.officialPortalUrl).toContain(portal);
    expect(update?.faqs.length).toBeGreaterThanOrEqual(3);
  });

  it("returns null for agencies without a checked update", () => {
    expect(getAgencyStatusUpdate("cbn")).toBeNull();
    expect(getAgencyStatusUpdate(null)).toBeNull();
    expect(getAgencyStatusUpdate(undefined)).toBeNull();
  });
});
