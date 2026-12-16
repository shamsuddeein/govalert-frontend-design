import { describe, expect, it } from "vitest";
import { sanitizeEarlyOfficialLinks } from "./jobBodySanitize";

describe("sanitizeEarlyOfficialLinks", () => {
  it("removes the MOUAU early domain mention", () => {
    const out = sanitizeEarlyOfficialLinks(
      "Apply through the form linked from mouau.edu.ng before the deadline.",
    );
    expect(out).not.toContain("mouau.edu.ng");
    expect(out).toContain("linked at the end of this page");
  });

  it("replaces bare apply URLs in How to apply steps", () => {
    const out = sanitizeEarlyOfficialLinks(
      "1. Open the official recruitment portal: https://recruitassess.com.ng/federalpolyede/Apply\n2. Choose your position.",
    );
    expect(out).not.toContain("recruitassess.com.ng");
    expect(out).toContain("official portal linked at the end of this page");
    expect(out).toContain("Choose your position");
  });

  it("replaces external form links and emails", () => {
    const out = sanitizeEarlyOfficialLinks(
      "Teaching Staff: https://forms.gle/xchf3dnmQz24nbWW6 or send one PDF to registrar@claretianuniversity.edu.ng.",
    );
    expect(out).not.toContain("forms.gle");
    expect(out).not.toContain("claretianuniversity.edu.ng");
    expect(out).toContain("email address at the end of this page");
  });

  it("names form routes as forms and moves above/below pointers to the end", () => {
    const out = sanitizeEarlyOfficialLinks(
      "Teaching Staff: https://docs.google.com/forms/d/abc/edit\nApply only through the official email address above. Open your track (links below).",
    );
    expect(out).toContain("Teaching Staff: the application form linked at the end of this page");
    expect(out).toContain("the email address at the end of this page");
    expect(out).toContain("(links at the end of this page)");
    expect(out).not.toContain("above");
  });

  it("keeps markdown labels but drops external targets", () => {
    expect(
      sanitizeEarlyOfficialLinks("See the [official advert](https://asceta.edu.ng/recruitment/apply)."),
    ).toBe("See the official advert.");
  });

  it("preserves abbreviations, dates and our own domain", () => {
    const text =
      "Send copies to P.M.B. 39 by 18 January 2027. MBCh.B holders may apply. See recruitmentalert.com.ng for alerts.";
    expect(sanitizeEarlyOfficialLinks(text)).toBe(text);
  });

  it("handles empty input", () => {
    expect(sanitizeEarlyOfficialLinks("")).toBe("");
    expect(sanitizeEarlyOfficialLinks(null)).toBe("");
    expect(sanitizeEarlyOfficialLinks(undefined)).toBe("");
  });
});
