import { describe, expect, it } from "vitest";
import { cleanVisibleCopy, cleanVisibleTitle, cleanVisibleValue } from "./cleanCopy";

describe("cleanVisibleCopy", () => {
  it("removes the homepage em dash naturally", () => {
    expect(
      cleanVisibleCopy(
        "Federal, state and university jobs that are really open — plus a few private employers we have checked.",
      ),
    ).toBe(
      "Federal, state and university jobs that are really open, plus a few private employers we have checked.",
    );
  });

  it("turns paired dashes into paired commas", () => {
    expect(cleanVisibleCopy("Institutions — universities and agencies — ask for a CV.")).toBe(
      "Institutions, universities and agencies, ask for a CV.",
    );
  });

  it("keeps en dash ranges", () => {
    expect(cleanVisibleCopy("Age 17–21, grades A–Z, CONUASS 1–7.")).toBe(
      "Age 17–21, grades A–Z, CONUASS 1–7.",
    );
  });

  it("cleans step headings with a colon", () => {
    expect(cleanVisibleCopy("**Step 1 — Complete the online form:**")).toBe(
      "**Step 1: Complete the online form:**",
    );
  });

  it("cleans titles with a pipe", () => {
    expect(cleanVisibleTitle("Contact RecruitmentAlert — Report Fake Portals")).toBe(
      "Contact RecruitmentAlert | Report Fake Portals",
    );
    expect(cleanVisibleTitle("MOUAU Recruitment 2026 — RecruitmentAlert")).toBe(
      "MOUAU Recruitment 2026 | RecruitmentAlert",
    );
  });

  it("fixes repeated small-word typos", () => {
    expect(cleanVisibleCopy("Apply through the the email address")).toBe("Apply through the email address");
  });

  it("cleans nested values but leaves urls and slugs alone", () => {
    const out = cleanVisibleValue({
      title: "Job — open now",
      slug: "job-open-now",
      official_url: "https://example.gov.ng/a—b",
      nested: [{ description: "Free — never pay." }],
    });
    expect(out.title).toBe("Job, open now");
    expect(out.slug).toBe("job-open-now");
    expect(out.official_url).toBe("https://example.gov.ng/a—b");
    expect(out.nested[0].description).toBe("Free, never pay.");
  });
});
