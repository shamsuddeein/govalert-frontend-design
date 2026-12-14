import { describe, expect, it } from "vitest";
import { closingLabel, safeFormatDate, unconfirmedApplyBefore } from "./formatDate";

const FPE_DEADLINE =
  "Six (6) weeks from the date of the advertisement (November 2026 advert — NOT from December republication). Earliest reported closing 29 December 2026; some listings state 3 January 2027. Apply well before 29 December 2026 and confirm on the official portal.";

describe("safeFormatDate", () => {
  it("formats UTC timestamps on the Lagos calendar day (ASCETA verified_at)", () => {
    // 23:25 UTC on 9 Dec is 00:25 on 10 Dec in Lagos (WAT, UTC+1).
    expect(safeFormatDate("2026-12-09T23:25:32.730Z")).toBe("10 Dec 2026");
  });

  it("normalizes SQLite space-separated UTC timestamps identically across engines", () => {
    expect(safeFormatDate("2026-12-09 23:25:32")).toBe("10 Dec 2026");
  });

  it("keeps a plain closing date on its own day", () => {
    expect(safeFormatDate("2026-12-23")).toBe("23 Dec 2026");
  });
});

describe("unconfirmed closing dates (FPE)", () => {
  it("detects the earliest-reported wording when no closing_date is confirmed", () => {
    expect(unconfirmedApplyBefore(null, FPE_DEADLINE)).toBe("29 Dec 2026");
  });

  it("never presents the earliest-reported date as a confirmed closing date", () => {
    expect(closingLabel(null, FPE_DEADLINE)).toBe(
      "Exact closing unconfirmed — apply well before 29 Dec 2026",
    );
  });

  it("a confirmed closing_date wins and carries no qualifier", () => {
    expect(unconfirmedApplyBefore("2026-12-23", FPE_DEADLINE)).toBeNull();
    expect(closingLabel("2026-12-23", "23 December 2026")).toBe("23 Dec 2026");
  });
});

describe("closing calendar date",()=>{it("does not roll UNIZIK 4 Jan to 5",()=>{expect(closingLabel("2027-01-04T23:30:00Z","4 January 2027")).toBe("4 Jan 2027")})});
