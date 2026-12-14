import { describe, expect, it } from "vitest";
import { buildJobEmail, keywordMatches } from "./notificationLogic";

describe("keywordMatches", () => {
  it("all openings matches everything", () => {
    expect(keywordMatches("all openings", "anything")).toBe(true);
  });
  it("requires every token", () => {
    expect(keywordMatches("customs officer", "Nigeria Customs Service officer recruitment")).toBe(true);
    expect(keywordMatches("customs officer", "Nigeria Customs Service recruitment")).toBe(false);
  });
  it("is case and punctuation insensitive", () => {
    expect(keywordMatches("NNPC!", "nnpc recruitment 2026")).toBe(true);
  });
  it("rejects single-character queries and avoids false substring matches on short acronyms", () => {
    expect(keywordMatches("a", "Nigeria Customs Service")).toBe(false);
    expect(keywordMatches("nb", "Inbuilt Federal Service Portal")).toBe(false);
    expect(keywordMatches("nb", "NB (Nigerian Breweries) Graduate Trainee")).toBe(true);
    expect(keywordMatches("ai", "Nigeria Immigration Service")).toBe(false);
    expect(keywordMatches("cbn", "CBN Graduate Recruitment")).toBe(true);
  });
});

describe("buildJobEmail", () => {
  it("escapes html and includes url, deadline, and unsubscribe link", () => {
    const mail = buildJobEmail({
      title: "<script>x</script> Jobs",
      agencyName: "A&B",
      url: "https://example.com/j",
      deadline: "22 Dec 2026",
      keyword: "jobs",
      unsubscribeUrl: "https://www.recruitmentalert.com.ng/api/v1/keyword-subscriptions/unsubscribe?id=1&token=abc",
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("A&amp;B");
    expect(mail.html).toContain("Unsubscribe");
    expect(mail.text).toContain("https://example.com/j");
    expect(mail.text).toContain("/api/v1/keyword-subscriptions/unsubscribe?id=1&token=abc");
    expect(mail.subject).toContain("New opening:");
  });
});
