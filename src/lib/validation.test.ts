import { describe, it, expect } from "vitest";
import { isValidEmail } from "./validation";
describe("isValidEmail", () => {
  it("accepts normal addresses", () => { expect(isValidEmail("a.b@example.com")).toBe(true); });
  it("rejects junk from bug hunt", () => {
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("x@y")).toBe(false);
    expect(isValidEmail("a..b@example.com")).toBe(false);
    expect(isValidEmail("a".repeat(250) + "@example.com")).toBe(false);
  });
});
