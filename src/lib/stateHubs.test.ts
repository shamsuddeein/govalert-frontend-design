import { describe, expect, it } from "vitest";
import {
  getActiveStateHubs,
  jobMatchesState,
  resolveCanonicalStateName,
  stateFromSlug,
} from "./stateHubs";

describe("stateHubs", () => {
  it("resolves canonical Nigerian state names and aliases while ignoring Federal/Nationwide", () => {
    expect(resolveCanonicalStateName("Lagos State")).toBe("Lagos");
    expect(resolveCanonicalStateName("Abuja")).toBe("FCT");
    expect(resolveCanonicalStateName("Federal")).toBeNull();
    expect(resolveCanonicalStateName("Nationwide")).toBeNull();
    expect(stateFromSlug("fct")).toEqual({ name: "FCT", slug: "fct" });
    expect(stateFromSlug("abuja")).toEqual({ name: "FCT", slug: "fct" });
    expect(stateFromSlug("atlantis")).toBeNull();
  });

  it("builds state hubs ONLY for states that currently have real open jobs", () => {
    const hubs = getActiveStateHubs([
      { status: "verified", closingDate: "2099-02-01", locationState: "Lagos" },
      { status: "verified", closingDate: "2099-02-05", locationState: "Lagos" },
      { status: "verified", closingDate: "2099-03-01", locationState: "Federal" },
      { status: "likely", closingDate: "2099-02-08", locationState: "Taraba" },
      { status: "closed", closingDate: "2020-01-01", locationState: "Kano" },
      { status: "verified", closingDate: "2099-02-10", locationState: "Ogun" },
    ]);
    expect(hubs.map((h) => h.slug)).toEqual(["lagos", "ogun"]);
    expect(hubs[0].openCount).toBe(2);
    expect(hubs.some((h) => h.slug === "taraba")).toBe(false);
    expect(hubs.some((h) => h.slug === "kano")).toBe(false);
    expect(hubs.some((h) => h.slug === "federal")).toBe(false);
  });

  it("matches jobs by location_state or advert location string", () => {
    expect(jobMatchesState({ location_state: "Anambra" }, "Anambra")).toBe(true);
    expect(jobMatchesState({ location_state: "Federal", location: "Abuja, Nigeria" }, "FCT")).toBe(
      true,
    );
    expect(jobMatchesState({ location_state: "Enugu", location: "Nsukka" }, "Lagos")).toBe(false);
  });
});
