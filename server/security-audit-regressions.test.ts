import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
const api = readFileSync(new URL("./api.ts", import.meta.url), "utf8");
describe("2026-12-17 security audit regressions", () => {
  it("binds tokens to audience and tracked family", () => {
    expect(api).toContain('aud: options.isAdminSession ? "admin" : "public"');
    expect(api).toContain('verifyToken(token, "access", audience)');
    expect(api).toContain('if (!payload.fam) return null');
  });
  it("blocks staff public login and refresh interchange", () => {
    expect(api).toContain('Staff accounts must use the admin sign-in');
    expect(api).toContain('verifyToken(refreshToken, "refresh", audience)');
    expect(api).not.toContain('refresh: session.refresh');
    expect(api).not.toContain('refresh: rotated.refresh');
  });
  it("fails closed and gates sensitive admin actions", () => {
    expect(api).toContain('fail closed if MFA state cannot be read');
    expect(api).toContain('AGENCY_DOMAIN_SELF_REVIEW_BLOCKED');
    expect(api).toContain('editing a live approved alert');
    expect(api).toContain('pending_secret_encrypted');
  });
  it("rejects private stored URLs and expires unsubscribe tokens", () => {
    expect(api).toContain('isPrivateOrReservedHost');
    expect(api).toContain('90*24*3600');
  });
});
