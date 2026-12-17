import { describe, it, expect } from "vitest";
import {
  normalizeOfficialDomainCandidate,
  extractCandidateDomainFromSourceUrl,
  addApprovedDomain,
  removeApprovedDomain,
} from "./domain-verification";

describe("normalizeOfficialDomainCandidate", () => {
  it("normalises valid official Nigerian agency domains and URLs", () => {
    expect(normalizeOfficialDomainCandidate("https://www.customs.gov.ng/recruitment")).toEqual({
      ok: true,
      domain: "customs.gov.ng",
    });
    expect(normalizeOfficialDomainCandidate("Portal.NIS.gov.ng/")).toEqual({
      ok: true,
      domain: "portal.nis.gov.ng",
    });
    expect(normalizeOfficialDomainCandidate("abu.edu.ng")).toEqual({
      ok: true,
      domain: "abu.edu.ng",
    });
  });

  it("rejects bare gov.ng and generic TLD roots", () => {
    expect(normalizeOfficialDomainCandidate("gov.ng").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("https://www.gov.ng/careers").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("com.ng").ok).toBe(false);
  });

  it("rejects blogspot, forms, social, and free hosting subdomains", () => {
    expect(normalizeOfficialDomainCandidate("fake-customs.blogspot.com").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("nigerianarmy.wordpress.com").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("https://forms.gle/abc123").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("https://t.me/fakejobs").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("my-agency.vercel.app").ok).toBe(false);
  });

  it("rejects IP addresses and malformed hostnames", () => {
    expect(normalizeOfficialDomainCandidate("192.168.1.1").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("localhost").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("not a domain").ok).toBe(false);
    expect(normalizeOfficialDomainCandidate("").ok).toBe(false);
  });
});

describe("extractCandidateDomainFromSourceUrl", () => {
  it("extracts valid https agency domain candidates and ignores http or blocked hosts", () => {
    expect(extractCandidateDomainFromSourceUrl("https://careers.cbn.gov.ng/vacancies/2026")).toBe(
      "careers.cbn.gov.ng",
    );
    expect(extractCandidateDomainFromSourceUrl("http://careers.cbn.gov.ng/vacancies/2026")).toBeNull();
    expect(extractCandidateDomainFromSourceUrl("https://scam.blogspot.com/apply")).toBeNull();
  });
});

describe("approved domain list helpers", () => {
  it("adds and removes domains cleanly without duplicates", () => {
    const added = addApprovedDomain(["customs.gov.ng"], "WWW.Updates.Customs.gov.ng");
    expect(added).toEqual(["customs.gov.ng", "updates.customs.gov.ng"]);
    const removed = removeApprovedDomain(added, "updates.customs.gov.ng");
    expect(removed).toEqual(["customs.gov.ng"]);
  });
});
