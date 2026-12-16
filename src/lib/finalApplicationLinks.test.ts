import { describe, expect, it } from "vitest";
import { extractFinalApplicationLinks } from "./finalApplicationLinks";

describe("extractFinalApplicationLinks", () => {
  it("hides the OgunTEACh generic duplicate route", () => {
    const body =
      "Apply only through: https://ogsera.ogunstate.gov.ng/apply\nNever pay anyone.";
    expect(
      extractFinalApplicationLinks(body, ["https://ogsera.ogunstate.gov.ng/apply"]),
    ).toEqual([]);
  });

  it("hides a generic-labelled route even when its URL differs from the button", () => {
    const body = "Apply only through the official portal: https://ogsera.ogunstate.gov.ng";
    expect(
      extractFinalApplicationLinks(body, ["https://ogsera.ogunstate.gov.ng/apply"]),
    ).toEqual([]);
  });

  it("hides unlabelled bare URLs", () => {
    const body = "Open https://recruitment.adsphcda.org.ng and complete your application.";
    expect(
      extractFinalApplicationLinks(body, ["https://recruitment.adsphcda.org.ng/"]),
    ).toEqual([]);
  });

  it("keeps FUHSO teaching and non-teaching forms, normalised to viewform", () => {
    const body = [
      "- Teaching Staff: https://docs.google.com/forms/d/abc123/edit",
      "- Non-Teaching Staff: https://forms.gle/xchf3dnmQz24nbWW6",
    ].join("\n");
    const links = extractFinalApplicationLinks(body, ["https://www.fuhso.edu.ng/advert"]);
    expect(links).toEqual([
      { label: "Teaching staff form", href: "https://docs.google.com/forms/d/abc123/viewform" },
      { label: "Non-teaching staff form", href: "https://forms.gle/xchf3dnmQz24nbWW6" },
    ]);
  });

  it("keeps all four Nigerian Breweries tracks including the main-button track", () => {
    const body = [
      "- Brewing: https://careers.theheinekencompany.com/job/nigerian-breweries/nigeria/supply-chain-management-trainee-brewing",
      "- Packaging: https://careers.theheinekencompany.com/job/nigerian-breweries/nigeria/supply-chain-management-trainee-packaging",
      "- Logistics: https://careers.theheinekencompany.com/job/nigeria/supply-chain-management-trainee-logistics",
      "- Automation: https://careers.theheinekencompany.com/job/nigerian-breweries/nigeria/supply-chain-management-trainee-automation",
    ].join("\n");
    const links = extractFinalApplicationLinks(body, [
      "https://careers.theheinekencompany.com/job/nigerian-breweries/nigeria/supply-chain-management-trainee-brewing",
    ]);
    expect(links.map((l) => l.label)).toEqual([
      "Brewing application",
      "Packaging application",
      "Logistics application",
      "Automation application",
    ]);
  });

  it("hides a lone labelled route that duplicates the main button (www/trailing slash)", () => {
    const body = "- Brewing: https://www.careers.example.com/brewing/";
    expect(
      extractFinalApplicationLinks(body, ["https://careers.example.com/brewing"]),
    ).toEqual([]);
  });

  it("keeps a lone distinct labelled route the button does not cover", () => {
    const body = "- Academic staff form: https://forms.gle/abc123";
    expect(extractFinalApplicationLinks(body, ["https://example.edu.ng/advert"])).toEqual([
      { label: "Academic staff form", href: "https://forms.gle/abc123" },
    ]);
  });

  it("ignores emails and our own domain", () => {
    const body =
      "Send one PDF to registrar@claretianuniversity.edu.ng. See recruitmentalert.com.ng for alerts.";
    expect(extractFinalApplicationLinks(body, [])).toEqual([]);
  });
});
