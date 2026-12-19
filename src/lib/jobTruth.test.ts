import { describe, expect, it } from "vitest";
import {
  advertStatesApplicationFree,
  classifyInstitution,
  detectApplicationMethod,
  isThirdPartyFormUrl,
} from "./jobTruth";

describe("classifyInstitution", () => {
  it("classifies Claretian University and Fortune University as private universities even under Education category", () => {
    expect(
      classifyInstitution({
        name: "Claretian University of Nigeria",
        acronym: "CUN",
        slug: "claretian-university",
        category: "Education",
      }),
    ).toMatchObject({ isPrivate: true, kind: "private-university" });

    expect(
      classifyInstitution({
        name: "Fortune University, Magama",
        acronym: "FU",
        slug: "fortune-university",
        category: "Education",
      }),
    ).toMatchObject({ isPrivate: true, kind: "private-university" });
  });

  it("keeps public Nigerian universities and MDAs as government institutions", () => {
    expect(
      classifyInstitution({
        name: "Nnamdi Azikiwe University, Awka",
        acronym: "UNIZIK",
        slug: "unizik",
        category: "Education",
      }),
    ).toMatchObject({ isPrivate: false, kind: "government" });

    expect(
      classifyInstitution({
        name: "Nigeria Customs Service",
        acronym: "NCS",
        slug: "ncs",
        category: "Security & Paramilitary",
      }),
    ).toMatchObject({ isPrivate: false, kind: "government" });
  });

  it("classifies private-sector employers as private companies", () => {
    expect(
      classifyInstitution({
        name: "Nigerian Breweries Plc",
        acronym: "NB",
        slug: "nigerian-breweries",
        category: "Private Sector",
      }),
    ).toMatchObject({ isPrivate: true, kind: "private-company" });
  });

  it("classifies UN/NGO employers as international, not government", () => {
    for (const acronym of ["WFP", "UNICEF", "UNOPS", "IPA"]) {
      expect(classifyInstitution({ name: acronym, acronym })).toMatchObject({
        kind: "international",
      });
    }
  });
});

describe("detectApplicationMethod", () => {
  it("detects paper submission on Bauchi JSC without contradicting the advert", () => {
    const res = detectApplicationMethod({
      title: "Bauchi State Judicial Service Commission Recruitment 2026",
      description: "## How to apply\n\n1. Obtain application forms from the Commission Secretariat and submit hard copies in person.",
      sourceUrl: "https://jsc.bu.gov.ng/vacancies-2026",
      agencyAcronym: "BAUCHI-JSC",
    });
    expect(res.method).toBe("paper");
    expect(res.ctaLabel).toBe("Open official announcement");
  });

  it("detects email application and single-PDF requirement on Claretian University", () => {
    const res = detectApplicationMethod({
      title: "Claretian University Academic Staff Recruitment 2026",
      description: "## How to apply\n\n1. Prepare your application as one single PDF document.\n2. Send the PDF by email to registrar@claretianuniversity.edu.ng before the deadline.",
      sourceUrl: "https://claretianuniversity.edu.ng/careers",
      agencyAcronym: "CUN",
    });
    expect(res.method).toBe("email");
    expect(res.emailAddress).toBe("registrar@claretianuniversity.edu.ng");
    expect(res.singlePdfRequired).toBe(true);
    expect(res.ctaLabel).toBe("View official advert");
  });

  it("detects online form plus hard copies (FUHSO) without denying either step", () => {
    const res = detectApplicationMethod({
      title: "FUHSO Otukpo Recruitment 2026",
      description:
        "## How to apply\n\n**Step 1 — Complete the online form:**\n\n- Teaching Staff: https://docs.google.com/forms/d/abc/edit\n- Non-Teaching Staff: https://forms.gle/xyz\n\n**Step 2 — Submit your hard copies:**\n\nMake five (5) hard copies and send them to the Office of the Registrar.",
      sourceUrl: "https://www.fuhso.edu.ng/?cbid=1518218",
      agencyAcronym: "FUHSO",
    });
    expect(res.method).toBe("online-and-paper");
    expect(res.ctaLabel).toBe("View official advert");
    expect(res.usesExternalForm).toBe(true);
  });

  it("only marks private adverts as free when the advert text explicitly says so", () => {
    expect(advertStatesApplicationFree("The university says applying is free.")).toBe(true);
    expect(advertStatesApplicationFree("Application is free on the official careers page.")).toBe(true);
    expect(advertStatesApplicationFree("Send one PDF by email to registrar@claretianuniversity.edu.ng.")).toBe(false);
  });

  it("flags Google Forms (FUHSO) and distinguishes verified institutional source vs standalone form", () => {
    expect(isThirdPartyFormUrl("https://docs.google.com/forms/d/e/1FAIpQL/viewform")).toBe(true);
    expect(isThirdPartyFormUrl("https://forms.gle/abc123")).toBe(true);

    const backed = detectApplicationMethod({
      title: "FUHSO Recruitment 2026",
      description: "## How to apply\n\nComplete the online form linked from the university portal.",
      applyUrl: "https://docs.google.com/forms/d/e/1FAIpQL/viewform",
      sourceUrl: "https://fuhso.edu.ng/recruitment-2026",
      agencyAcronym: "FUHSO",
    });
    expect(backed.method).toBe("google-form");
    expect(backed.hasDistinctOfficialSource).toBe(true);
    expect(backed.sourceHost).toBe("fuhso.edu.ng");

    const unbacked = detectApplicationMethod({
      title: "FUHSO Recruitment 2026",
      description: "Complete the Google form.",
      applyUrl: "https://forms.gle/xyz",
      sourceUrl: "https://forms.gle/xyz",
      agencyAcronym: "FUHSO",
    });
    expect(unbacked.method).toBe("google-form");
    expect(unbacked.hasDistinctOfficialSource).toBe(false);
  });

  it("keeps standard official portal applications as portal", () => {
    const res = detectApplicationMethod({
      title: "UNIZIK Staff Recruitment 2026",
      description: "## How to apply\n\n1. Apply online at https://unizik.edu.ng/careers.",
      sourceUrl: "https://unizik.edu.ng/careers",
      agencyAcronym: "UNIZIK",
    });
    expect(res.method).toBe("portal");
    expect(res.ctaLabel).toBe("Apply on official site");
  });
});
