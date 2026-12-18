import { describe, expect, it, vi, afterEach } from "vitest";
import { selectClosingSoonJobs } from "./closingSoon";

describe("selectClosingSoonJobs", () => {
  afterEach(() => vi.useRealTimers());

  it("includes jobs closing today and on 20 Dec, soonest first", () => {
    vi.useFakeTimers();
    // 18 Dec 2026, 10:15 Africa/Lagos.
    vi.setSystemTime(new Date("2026-12-18T09:15:00.000Z"));
    const jobs = [
      { id: "unops", status: "open", closingDate: "2026-12-21" },
      { id: "aun", status: "open", closingDate: "2026-12-20" },
      { id: "asceta", status: "open", closingDate: "2026-12-18" },
      { id: "adsphcda", status: "open", closingDate: "2026-12-18" },
      { id: "yesterday", status: "open", closingDate: "2026-12-17" },
      { id: "closed", status: "closed", closingDate: "2026-12-18" },
      { id: "nodate", status: "open", closingDate: null },
    ];
    expect(selectClosingSoonJobs(jobs).map((j) => j.id)).toEqual([
      "asceta",
      "adsphcda",
      "aun",
    ]);
  });
});
