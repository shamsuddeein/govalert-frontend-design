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
});

describe("buildJobEmail", () => {
  it("escapes html and includes url and deadline", () => {
    const mail = buildJobEmail({ title: "<script>x</script> Jobs", agencyName: "A&B", url: "https://example.com/j", deadline: "22 Dec 2026", keyword: "jobs" });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("A&amp;B");
    expect(mail.text).toContain("https://example.com/j");
    expect(mail.subject).toContain("New opening:");
  });
});
