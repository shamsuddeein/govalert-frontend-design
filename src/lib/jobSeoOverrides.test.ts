import { describe, expect, it } from "vitest";
import { getJobSeoOverride, JOB_SEO_OVERRIDES } from "./jobSeoOverrides";
import { PATH_REDIRECTS } from "./permanent-redirects";

describe("job SEO overrides", () => {
  it("keeps UNIZIK facts exact without changing its indexed title", () => {
    const unizik = getJobSeoOverride("0038-GA");
    expect(unizik?.title).toBeUndefined();
    expect(unizik?.description).toContain("381 roles");
    expect(unizik?.description).toContain("29 Jan 2027");
    expect(unizik?.faqs?.map((f) => f.q).join(" ")).toContain("shortlist");
  });

  it("answers portal, closing date and shortlist intent for top pages", () => {
    expect(getJobSeoOverride("0042-GA")?.title).toContain("28 Dec");
    expect(getJobSeoOverride("0043-GA")?.description).toContain("21 to 23 Dec 2026");
    expect(getJobSeoOverride("0043-GA")?.notice?.text).toContain("Jimeta, Yola");
    expect(getJobSeoOverride("0045-GA")?.description).toContain("20 Jan 2027");
    expect(getJobSeoOverride("0033-GA")?.faqs?.[0].a).toContain("paper application only");
  });

  it("uses no em dash or official domain in early override copy", () => {
    const copy = JSON.stringify(JOB_SEO_OVERRIDES);
    expect(copy).not.toContain("—");
    expect(copy).not.toMatch(/careers\.unizik|ogsera\.ogunstate|recruitment\.adsphcda/);
  });

  it("redirects exact Search Console long job URLs to canonical refs", () => {
    expect(
      PATH_REDIRECTS["/jobs/nnamdi-azikiwe-university-awka-recruitment-2026-unizik"],
    ).toBe("/jobs/unizik-awka-recruitment-2026-0038-ga");
    expect(
      PATH_REDIRECTS[
        "/jobs/ogun-state-teaching-service-commission-recruitment-2026-ogunteach-ogun-public-schools"
      ],
    ).toContain("0042-ga");
    expect(
      PATH_REDIRECTS[
        "/jobs/adamawa-state-primary-health-care-development-agency-recruitment-2026-adsphcda"
      ],
    ).toBe("/jobs/adsphcda-recruitment-2026-0043-ga");
  });
});
