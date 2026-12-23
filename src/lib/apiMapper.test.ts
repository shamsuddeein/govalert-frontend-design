import { describe, expect, it } from "vitest";
import {
  validateAndSanitizeAgency,
  validateAndSanitizeJob,
  validateAndSanitizeVerification,
} from "./api";

describe("API trust-data mappers", () => {
  it("rejects absent job, agency, and verification payloads", () => {
    expect(validateAndSanitizeJob(null)).toBeNull();
    expect(validateAndSanitizeAgency(null)).toBeNull();
    expect(validateAndSanitizeVerification(null)).toBeNull();
  });

  it("uses unknown states rather than optimistic trust defaults", () => {
    const job = validateAndSanitizeJob({ ref: "101", title: "Analyst role" });
    const agency = validateAndSanitizeAgency({ id: 42, acronym: "FIRS" });
    const verification = validateAndSanitizeVerification({ ref: "101" });

    expect(job?.status).toBe("unknown");
    expect(job).not.toHaveProperty("confidence_score");
    expect(job).not.toHaveProperty("confidence_factors");
    expect(job).not.toHaveProperty("portal_status");
    expect(job).not.toHaveProperty("portal_last_checked");
    expect(job).not.toHaveProperty("portal_uptime_percent");
    expect(agency?.official_domains).toEqual([]);
    expect(
      validateAndSanitizeAgency({ id: 1, acronym: "NCS", official_domains: ["customs.gov.ng"] })?.official_domains
    ).toEqual(["customs.gov.ng"]);
    expect(agency).not.toHaveProperty("status");
    expect(agency).not.toHaveProperty("vetted_score");
    expect(verification).not.toHaveProperty("ai_classification");
    expect(verification).not.toHaveProperty("ai_confidence");
    expect(verification).not.toHaveProperty("ai_red_flags");
    expect(verification).not.toHaveProperty("confidence_score");
    expect(verification).not.toHaveProperty("confidence_factors");
    expect(verification).not.toHaveProperty("last_monitored");
    expect(verification?.is_verified).toBeNull();
  });

  it("preserves application_tracks and registration_paused on sanitized jobs", () => {
    const job = validateAndSanitizeJob({
      ref: "0102",
      title: "Graduate Trainee",
      status: "verified",
      registration_paused: true,
      application_tracks: [
        { label: "Teaching Portal", url: "https://portal.example.gov.ng/teach", method: "online" },
      ],
    });
    expect(job?.registration_paused).toBe(true);
    expect(job?.application_tracks).toEqual([
      { label: "Teaching Portal", url: "https://portal.example.gov.ng/teach", method: "online" },
    ]);
  });
});
