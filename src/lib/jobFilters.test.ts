import { describe, expect, it } from "vitest";
import { facetCounts, locationMatches, normalizeLocationLabel, searchMatches } from "./jobFilters";

describe("locationMatches", () => {
  it("matches displayed state with or without 'State' suffix", () => {
    expect(locationMatches("Bauchi", "Bauchi State")).toBe(true);
    expect(locationMatches("Bauchi State", "Bauchi State")).toBe(true);
    expect(locationMatches("Lagos", "Lagos", null, "Igbobi, Lagos")).toBe(true);
    expect(locationMatches("Igbobi", "Lagos", null, "Igbobi, Lagos")).toBe(true);
  });
  it("does not let Federal match state jobs via location text", () => {
    expect(locationMatches("Federal", "Bauchi State", null, "Bauchi, Bauchi State")).toBe(false);
    expect(locationMatches("Federal", "Anambra", null, "Awka, Anambra State")).toBe(false);
    expect(locationMatches("Federal", "Nationwide")).toBe(true);
    expect(locationMatches("Nationwide", "Federal")).toBe(true);
  });
  it("matches FCT, Abuja, and Federal Capital Territory without matching Nationwide", () => {
    expect(locationMatches("FCT", "Federal Capital Territory", null, "Abuja, FCT")).toBe(true);
    expect(locationMatches("Federal Capital Territory", "FCT", null, "Abuja")).toBe(true);
    expect(locationMatches("Abuja", "Federal Capital Territory", null, "Abuja, Nigeria")).toBe(true);
    expect(locationMatches("FCT", "Nationwide", null, "Nigeria")).toBe(false);
  });
});

describe("searchMatches", () => {
  const fields = ["UNIZIK Awka Recruitment 2026", "Nnamdi Azikiwe University, Awka (UNIZIK)", "Education", "Anambra"];
  it("trims padding and matches every token across fields", () => {
    expect(searchMatches("  UNIZIK  ", fields)).toBe(true);
    expect(searchMatches("university awka", fields)).toBe(true);
    expect(searchMatches("education anambra", fields)).toBe(true);
    expect(searchMatches("university lagos", fields)).toBe(false);
    expect(searchMatches("   ", fields)).toBe(true);
  });
});

describe("facetCounts", () => {
  it("counts present values only", () => {
    expect(facetCounts(["Education", "Health", "Education", "", null])).toEqual({ Education: 2, Health: 1 });
  });
});

describe("normalizeLocationLabel", () => {
  it("strips trailing State suffix and collapses whitespace", () => {
    expect(normalizeLocationLabel("Bauchi State")).toBe("Bauchi");
    expect(normalizeLocationLabel("Ogun state")).toBe("Ogun");
    expect(normalizeLocationLabel("  Federal  ")).toBe("Federal");
    expect(normalizeLocationLabel("FCT Abuja")).toBe("FCT Abuja");
    expect(normalizeLocationLabel("")).toBe("");
    expect(normalizeLocationLabel(null)).toBe("");
  });
});
