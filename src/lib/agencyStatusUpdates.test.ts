import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { getAgencyStatusUpdate, getRelatedAgencyStatusLinks } from "./agencyStatusUpdates";
import { blogPosts } from "./blogData";

describe("getAgencyStatusUpdate", () => {
  it("returns the checked EFCC status update", () => {
    const update = getAgencyStatusUpdate("efcc");
    expect(update?.checkedLabel).toBe("Checked 15 Dec 2026");
    expect(update?.checkedDate).toBe("2026-12-15");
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
    ["cdcfib", "recruitment.cdcfib.gov.ng"],
    ["nis", "recruitment.cdcfib.gov.ng"],
    ["nscdc", "recruitment.cdcfib.gov.ng"],
    ["ffs", "recruitment.cdcfib.gov.ng"],
    ["ncos", "recruitment.cdcfib.gov.ng"],
    ["frsc", "recruitment.frsc.gov.ng"],
    ["ndlea", "ndlea.gov.ng"],
    ["inec", "pres.inecnigeria.org"],
    ["nnpc", "careers.nnpcgroup.com"],
    ["cbn", "cbn.gov.ng"],
    ["icpc", "icpc.gov.ng"],
    ["nafdac", "nafdac.gov.ng"],
  ])("returns checked status for %s", (slug, portal) => {
    const update = getAgencyStatusUpdate(slug);
    const cluster=["cdcfib","nis","nscdc","ffs","ncos"].includes(slug);
    expect(update?.checkedLabel).toBe(cluster?"Checked 19 Dec 2026":"Checked 15 Dec 2026");
    expect(update?.checkedDate).toBe(cluster?"2026-12-19":"2026-12-15");
    expect(update?.officialPortalUrl).toContain(portal);
    expect(update?.faqs.length).toBeGreaterThanOrEqual(3);
  });

  it("returns JAMB portal status with UTME, CAPS, cover and guides", () => {
    const update = getAgencyStatusUpdate("jamb");
    expect(update?.checkedDate).toBe("2026-12-21");
    expect(update?.applicationsOpen).toBe(true);
    expect(update?.summary).toContain("not a JAMB staff job");
    expect(update?.keyDates).toContainEqual(expect.objectContaining({ label: "Mock selection closed", value: "20 Dec 2026" }));
    expect(update?.fees).toContainEqual({ label: "UTME without mock", value: "₦7,200" });
    expect(update?.officialLinks?.map((l) => l.label)).toContain("efacility.jamb.gov.ng");
    expect(update?.steps?.length).toBeGreaterThanOrEqual(4);
    expect(update?.officialPortalUrl).toBe("https://jamb.gov.ng");
    expect(update?.feeAnswer).toContain("₦7,200");
    expect(update?.coverImage).toContain("jamb-2027-utme");
    expect(update?.guideLinks).toHaveLength(6);
    expect(update?.faqs.length).toBeGreaterThanOrEqual(10);
    expect(update?.candidateHub).toBe(true);
    expect(update?.seoTitle).toContain("JAMB Portal 2027");
    expect(update?.seoTitle).toContain("CAPS");
    expect(update?.seoTitle).toContain("Profile Code");
    expect(update?.seoTitle).toContain("Result");
    expect(update?.seoTitle).not.toContain("Recruitment Status");
    expect(update?.seoTitle).not.toContain("Shortlist");
    const questions = update?.faqs.map((f) => f.question) ?? [];
    expect(new Set(questions).size).toBe(questions.length);
    expect(questions.join(" ")).not.toContain("recruitment");
  });

  it("returns NYSC portal status with blog guide slugs, official FAQ and no JAMB candidate copy", () => {
    const update = getAgencyStatusUpdate("nysc");
    expect(update?.candidateHub).toBe(true);
    expect(update?.applicationsOpen).toBeFalsy();
    expect(update?.guideLinks?.map((guide) => guide.slug)).toEqual([
      "nysc-portal-registration-mobilisation-guide",
      "nysc-senate-list-call-up-letter-how-to-check",
      "nysc-name-not-found-on-senate-list-what-to-do",
      "nysc-exemption-exclusion-certificate-who-qualifies",
      "nysc-relocation-redeployment-marital-health-grounds",
      "nysc-orientation-camp-ppa-certificate-guide",
    ]);
    const blogSlugs = new Set(blogPosts.map((post) => post.slug));
    for (const guide of update?.guideLinks ?? []) {
      expect(blogSlugs.has(guide.slug)).toBe(true);
    }
    expect(update?.officialLinks).toContainEqual(
      expect.objectContaining({ label: "NYSC FAQ", url: "https://www.nysc.gov.ng/faq.html" }),
    );
    const candidateCopy = [
      update?.candidateAlertHeading,
      update?.candidateAlertText,
      update?.portalSafetyText,
      update?.closingSafetyText,
    ].join(" ");
    expect(candidateCopy).toContain("NYSC");
    expect(candidateCopy).not.toMatch(/JAMB|UTME|CAPS|e-PIN|CBT/);
  });

  it("marks NDA applications open with the checked fee, not free", () => {
    const update = getAgencyStatusUpdate("nda");
    expect(update?.applicationsOpen).toBe(true);
    expect(update?.feeAnswer).toContain("₦7,100");
    expect(update?.feeAnswer).not.toContain("Government recruitment is free");
  });

  it("aligns WFP and UNIZIK status and uses employer-specific fee wording for UN and NGO employers", () => {
    const wfp = getAgencyStatusUpdate("wfp");
    expect(wfp?.headline).toContain("27 Dec 2026");
    expect(wfp?.headline).toContain("31 Dec 2026");
    expect(wfp?.applicationsOpen).toBe(true);
    const unizik = getAgencyStatusUpdate("unizik");
    expect(unizik?.headline).toContain("381 roles");
    expect(unizik?.headline).toContain("29 Jan 2027");
    expect(unizik?.applicationsOpen).toBe(true);
    for (const slug of ["wfp", "unicef", "unops", "ipa"]) {
      const update = getAgencyStatusUpdate(slug);
      expect(update?.feeAnswer).toContain("is free. Never pay anybody");
      expect(update?.feeAnswer).not.toContain("Government recruitment is free");
    }
    expect(getAgencyStatusUpdate("nda")?.feeAnswer).not.toMatch(/^No\./);
  });

  it("returns checked top-page agency status for OgunTEACh, MOUAU, ASCETA and FUEK", () => {
    expect(getAgencyStatusUpdate("ogunteach")?.seoTitle).toContain("28 Dec");
    expect(getAgencyStatusUpdate("ogunteach")?.applicationsOpen).toBe(true);
    expect(getAgencyStatusUpdate("mouau")?.seoDescription).toContain("20 Jan 2027");
    expect(getAgencyStatusUpdate("asceta")?.headline).toContain("closed 18 Dec 2026");
    expect(getAgencyStatusUpdate("asceta")?.applicationsOpen).toBeFalsy();
    expect(getAgencyStatusUpdate("fuek")?.summary).toContain("paper application only");
    expect(getRelatedAgencyStatusLinks("unizik").map((l) => l.slug)).toEqual([
      "mouau",
      "ogunteach",
      "adsphcda",
      "kaduna-subeb",
      "fuek",
      "npf",
      "nasims",
      "efcc",
      "nnpc",
      "fcsc",
    ]);
    expect(getAgencyStatusUpdate("nasims")?.headline).toContain("not open");
    expect(getAgencyStatusUpdate("nasims")?.applicationsOpen).toBeFalsy();
    expect(getAgencyStatusUpdate("nasims")?.seoTitle).toContain("Batch D");
    expect(getAgencyStatusUpdate("nasims")?.seoTitle).not.toContain("Shortlist");
    expect(getAgencyStatusUpdate("nasims")?.faqs.map((faq) => faq.question)).toContain(
      "When will NASIMS open the portal?",
    );
    expect(JSON.stringify(getAgencyStatusUpdate("nasims"))).not.toContain("portal for 2026");
  });

  it("links related checked status pages without self-links", () => {
    const links = getRelatedAgencyStatusLinks("cdcfib");
    expect(links.map((l) => l.slug)).toEqual(["nis", "nscdc", "ffs", "ncos"]);
    for (const link of links) {
      expect(link.slug).not.toBe("cdcfib");
      expect(getAgencyStatusUpdate(link.slug)).not.toBeNull();
      expect(link.label).toContain("recruitment status");
    }
    expect(getRelatedAgencyStatusLinks("unknown-agency")).toEqual([]);
    expect(getRelatedAgencyStatusLinks(null)).toEqual([]);
  });

  it("returns null for agencies without a checked update", () => {
    expect(getAgencyStatusUpdate("unknown-agency")).toBeNull();
    expect(getAgencyStatusUpdate(null)).toBeNull();
    expect(getAgencyStatusUpdate(undefined)).toBeNull();
  });

  it("uses DB agency_status_hubs only for DB agencies after cutover stage 1, without bundling fallback in client route", () => {
    const ssrSrc = readFileSync(new URL("./ssr-data.ts", import.meta.url), "utf8");
    const routeSrc = readFileSync(new URL("../routes/agencies.$agencyShort.tsx", import.meta.url), "utf8");
    // Cutover stage 1 (24 Dec 2026): no static hub merge for DB agencies.
    // Static registry remains only for NASIMS, which has no DB agency row.
    expect(ssrSrc).toContain("status_hub: raw.status_hub ?? null");
    expect(ssrSrc).not.toContain("raw.status_hub ?? statusMod.getAgencyStatusUpdate");
    expect(ssrSrc).not.toContain("blogData");
    expect(routeSrc).not.toContain('import("../lib/agencyStatusUpdates")');
  });
});
