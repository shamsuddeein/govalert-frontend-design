import { describe, expect, it } from "vitest";
import {
  buildJobFreeText,
  buildJobMetaDescription,
  formatRequirementsQuickAnswer,
} from "./jobSeoMeta";
import { getJobSeoOverride } from "./jobSeoOverrides";

describe("buildJobFreeText", () => {
  it("does not claim international jobs are free unless the advert states it", () => {
    const silentIntl = buildJobFreeText({
      institutionKind: "international",
      agencyName: "World Food Programme",
      statesFree: false,
    });
    expect(silentIntl.metaSuffix.toLowerCase()).not.toContain("free");
    expect(silentIntl.quickAnswer).not.toMatch(/^yes\./i);
    expect(silentIntl.quickAnswer.toLowerCase()).not.toContain("applying on its official careers page is free");

    const explicitIntl = buildJobFreeText({
      institutionKind: "international",
      agencyName: "UNICEF Nigeria",
      statesFree: true,
    });
    expect(explicitIntl.metaSuffix.toLowerCase()).toContain("free");
    expect(explicitIntl.quickAnswer).toMatch(/^Yes\./);
  });

  it("preserves free government notice and advert-only free rule for private employers", () => {
    expect(
      buildJobFreeText({
        institutionKind: "government",
        agencyName: "Nigeria Customs Service",
        statesFree: false,
      }).quickAnswer,
    ).toContain("Government recruitment is free");

    expect(
      buildJobFreeText({
        institutionKind: "private-company",
        agencyName: "Nigerian Breweries Plc",
        statesFree: false,
      }).metaSuffix,
    ).not.toContain("free");
  });
});

describe("buildJobMetaDescription", () => {
  it("keeps descriptions <= 160 chars, omits relative daysLeft / Closes today, and avoids repeating the agency name", () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    const meta = buildJobMetaDescription({
      title: "Federal Medical Centre Makurdi Residency and Clinical Staff Recruitment 2026",
      agencyName: "Federal Medical Centre, Makurdi",
      agencyAcronym: "FMC Makurdi",
      closingDate: today,
      deadline: null,
      isClosed: false,
      registrationPaused: false,
      applyBefore: null,
      freeMetaSuffix: "Applying is free.",
    });
    expect(meta.length).toBeLessThanOrEqual(160);
    expect(meta.toLowerCase()).not.toContain("closes today");
    expect(meta.toLowerCase()).not.toContain("days left");
    // Must not repeat "by Federal Medical Centre, Makurdi (FMC Makurdi)"
    expect(meta.toLowerCase()).not.toContain("by federal medical centre");
    // Fixed date should appear instead of relative countdown
    expect(meta).toContain("closes ");
  });

  it("includes short name once when omitted from title and stays under 160 chars", () => {
    const meta = buildJobMetaDescription({
      title: "Graduate Technical Officer Programme 2026",
      agencyName: "Nigerian National Petroleum Company",
      agencyAcronym: "NNPC",
      closingDate: "2027-02-15",
      deadline: null,
      isClosed: false,
      registrationPaused: false,
      applyBefore: null,
      freeMetaSuffix: "Applying is free.",
    });
    expect(meta).toContain("(NNPC)");
    expect(meta).toContain("15 Feb 2027");
    expect(meta.length).toBeLessThanOrEqual(160);
  });

  it("all job SEO overrides remain <= 160 chars and use full sentences in FAQs", () => {
    for (const ref of ["0038-GA", "0042-GA", "0043-GA", "0045-GA", "0036-GA", "0033-GA"]) {
      const ov = getJobSeoOverride(ref);
      if (ov?.description) {
        expect(ov.description.length).toBeLessThanOrEqual(160);
      }
      for (const faq of ov?.faqs ?? []) {
        expect(faq.a.trim()).toMatch(/[.!?]$/);
        expect(faq.a).not.toMatch(/^(?:381 roles|21, 22|Printed interview)/);
      }
    }
  });
});

describe("formatRequirementsQuickAnswer", () => {
  it("turns bullet fragments into grammatical full sentences", () => {
    const ans = formatRequirementsQuickAnswer({
      requirementLines: ["- B.Sc or HND in Nursing", "• Valid NYSC discharge certificate"],
      isClosed: false,
      registrationPaused: false,
    });
    expect(ans).toMatch(/^Applicants must meet/);
    expect(ans).toContain("B.Sc or HND in Nursing");
    expect(ans).toContain("valid NYSC discharge certificate");
    expect(ans).toMatch(/\.$/);
  });

  it("returns fallback full sentences when requirements list is empty or closed", () => {
    expect(
      formatRequirementsQuickAnswer({
        requirementLines: [],
        isClosed: false,
        registrationPaused: false,
      }),
    ).toMatch(/^See the eligibility requirements.*\.$/);
    expect(
      formatRequirementsQuickAnswer({
        requirementLines: [],
        isClosed: true,
        registrationPaused: false,
      }),
    ).toMatch(/^Applications have closed.*\.$/);
  });
});

describe("WCAG AA homepage & deadline contrast helpers", () => {
  it("uses accessible dark-amber and dark-red urgency classes instead of low-contrast amber-600/red-600", async () => {
    const { urgencyClass } = await import("./formatDate");
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
    const inTwoDays = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(
      new Date(Date.now() + 2 * 86_400_000),
    );
    expect(urgencyClass(today)).toContain("text-red-700");
    expect(urgencyClass(inTwoDays)).toContain("text-[#92400e]");
  });
});

describe("SiteChrome SSR payload parser", () => {
  it("extracts site_chrome and safe internal announcement banner from /api/v1/site-config", async () => {
    const { parseSiteConfigPayload } = await import("../components/layout");
    const parsed = parseSiteConfigPayload({
      settings: {
        "site.announcement_banner_enabled": true,
        "site.announcement_banner_text": "  Portal Open Today  ",
        "site.announcement_banner_href": "/jobs/0001-GA",
      },
      site_chrome: {
        footerTagline: "Trusted Nigerian government recruitment alerts.",
      },
    });
    expect(parsed.announcement).toEqual({
      text: "Portal Open Today",
      href: "/jobs/0001-GA",
    });
    expect(parsed.chrome.footerTagline).toBe("Trusted Nigerian government recruitment alerts.");

    const unsafeHref = parseSiteConfigPayload({
      settings: {
        "site.announcement_banner_enabled": true,
        "site.announcement_banner_text": "Notice",
        "site.announcement_banner_href": "//evil.example/phish",
      },
    });
    expect(unsafeHref.announcement).toEqual({ text: "Notice", href: "" });
  });
});
