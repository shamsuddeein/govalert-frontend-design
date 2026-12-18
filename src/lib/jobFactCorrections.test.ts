import { describe, expect, it } from "vitest";
import { jobFactCorrections } from "./jobFactCorrections";

describe("jobFactCorrections", () => {
  it("UNIZIK correction carries the 18 Dec 2026 official recheck", () => {
    const c = jobFactCorrections.find((x) => x.alertId === 38);
    expect(c).toBeDefined();
    expect(c!.closingDate).toBe("2027-01-29");
    expect(c!.positionsSummary).toBe("381 open roles");
    expect(c!.lastCheckedAt).toBe("2026-12-18");
    expect(c!.description).toContain("381 open roles");
    expect(c!.description).toContain("applications are paused");
    expect(c!.description).toContain("29 January 2027");
    expect(c!.description).toContain("Last verified 18 December 2026");
    expect(c!.description).not.toContain("4 January 2027");
    // No em dashes in visible copy.
    expect(c!.description).not.toContain("—");
  });

  it("versions are unique", () => {
    const versions = jobFactCorrections.map((c) => c.version);
    expect(new Set(versions).size).toBe(versions.length);
  });
});
