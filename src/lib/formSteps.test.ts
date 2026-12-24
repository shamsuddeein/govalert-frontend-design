import { describe, expect, it } from "vitest";
import { clampStep, firstInvalidStep, isFinalStep, nextStep, previousStep } from "./formSteps";

describe("form step helpers", () => {
  it("clamps steps", () => {
    expect(clampStep(-2, 5)).toBe(0);
    expect(clampStep(99, 5)).toBe(4);
    expect(clampStep(2, 0)).toBe(0);
  });

  it("blocks Next when current step is invalid", () => {
    expect(nextStep(0, 5, false)).toBe(0);
    expect(nextStep(0, 5, true)).toBe(1);
    expect(nextStep(4, 5, true)).toBe(4);
  });

  it("goes back without losing position bounds", () => {
    expect(previousStep(3, 5)).toBe(2);
    expect(previousStep(0, 5)).toBe(0);
  });

  it("identifies final and first invalid steps", () => {
    expect(isFinalStep(4, 5)).toBe(true);
    expect(isFinalStep(3, 5)).toBe(false);
    expect(firstInvalidStep([true, true, false, true])).toBe(2);
    expect(firstInvalidStep([true, true])).toBe(1);
  });
});
