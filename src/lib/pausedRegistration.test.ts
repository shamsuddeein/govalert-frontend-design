import { describe, expect, it } from "vitest";
import { isRegistrationPaused } from "./pausedRegistration";

describe("isRegistrationPaused", () => {
  it("detects the UNIZIK paused wording", () => {
    expect(isRegistrationPaused("applications are paused and applicant registration is not yet open")).toBe(true);
    expect(isRegistrationPaused("Registration is not yet open on the official portal.")).toBe(true);
  });
  it("does not flag normal open applications", () => {
    expect(isRegistrationPaused("Applications are open. Apply online before the deadline.")).toBe(false);
    expect(isRegistrationPaused("")).toBe(false);
    expect(isRegistrationPaused(null)).toBe(false);
  });
});
