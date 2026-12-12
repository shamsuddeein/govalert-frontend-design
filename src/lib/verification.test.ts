import { describe, expect, it } from "vitest";
import { hasVerificationEvidence } from "./verification";
const full = { status: "APPROVED", trustScore: 100, isVerified: true, verifiedAt: "2026-12-12T00:00:00Z", sourceUrl: "https://agency.gov.ng/jobs/1" };
describe("verification evidence", () => {
  it("score 100 alone is not verified", () => {
    expect(hasVerificationEvidence({ status: "APPROVED", trustScore: 100 })).toBe(false);
  });
  it("pending is never verified", () => {
    expect(hasVerificationEvidence({ ...full, status: "PENDING" })).toBe(false);
    expect(hasVerificationEvidence({ ...full, status: "HELD" })).toBe(false);
  });
  it("full evidence is verified", () => {
    expect(hasVerificationEvidence(full)).toBe(true);
  });
  it("missing verified date or source downgrades", () => {
    expect(hasVerificationEvidence({ ...full, verifiedAt: null })).toBe(false);
    expect(hasVerificationEvidence({ ...full, sourceUrl: "" })).toBe(false);
  });
});
