import { describe, expect, it } from "vitest";
import { telegramJobSegment, TELEGRAM_WEBSITE_INVITE_URL } from "./telegramJobButton";

describe("telegramJobSegment", () => {
  it("uses the exact university label for UNIZIK", () => {
    expect(
      telegramJobSegment({
        title: "UNIZIK Awka Recruitment 2026",
        agencyName: "Nnamdi Azikiwe University, Awka (UNIZIK)",
        agencyAcronym: "UNIZIK",
        category: "Education",
      }),
    ).toEqual({ key: "university", label: "Get university job updates on Telegram" });
  });

  it("tailors other job pages without promising a separate channel", () => {
    expect(telegramJobSegment({ title: "UNICEF Recruitment", category: "International & Development" }).key).toBe("ngo");
    expect(telegramJobSegment({ title: "Teaching Hospital Recruitment", category: "Health" }).key).toBe("healthcare");
    expect(telegramJobSegment({ title: "Kaduna SUBEB Recruitment", category: "Education" }).key).toBe("teaching");
    expect(telegramJobSegment({ title: "Zamfara State Government Recruitment", category: "Civil Service" }).key).toBe("government");
  });

  it("uses the dedicated website invite link", () => {
    expect(TELEGRAM_WEBSITE_INVITE_URL).toMatch(/^https:\/\/t\.me\/\+/);
    expect(TELEGRAM_WEBSITE_INVITE_URL).not.toContain("RecruitmentAlertch");
  });
});
