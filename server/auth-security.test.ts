import { describe, expect, it } from "vitest";
import {
  ADMIN_ACCESS_COOKIE,
  ADMIN_REFRESH_COOKIE,
  buildAdminSessionCookies,
  buildClearAdminSessionCookies,
  buildOtpAuthUri,
  consumeRecoveryCode,
  createMfaChallengeToken,
  decryptSecret,
  encryptSecret,
  generateRecoveryCodes,
  generateTotpCode,
  generateTotpSecret,
  parseCookies,
  validateJwtSecret,
  validateMutationOrigin,
  validateStaffPassword,
  verifyMfaChallengeToken,
  verifyTotpCode,
} from "./auth-security";

describe("validateJwtSecret", () => {
  it("rejects missing, short, placeholder, and low-entropy secrets", () => {
    expect(validateJwtSecret(undefined).ok).toBe(false);
    expect(validateJwtSecret("short-secret").ok).toBe(false);
    // Exact .env.example placeholder (33 chars!) MUST be rejected everywhere
    expect(validateJwtSecret("replace-with-a-long-random-secret").ok).toBe(false);
    expect(validateJwtSecret("replace-with-a-long-random-secret", { isProduction: true }).ok).toBe(false);
    expect(validateJwtSecret("changeme-changeme-changeme-changeme").ok).toBe(false);
    expect(validateJwtSecret("aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa").ok).toBe(false);
    expect(validateJwtSecret("local-smoke-test-secret-at-least-32-chars-long", { isProduction: true }).ok).toBe(false);
  });

  it("accepts high-entropy random secrets in production and local test secrets in non-production", () => {
    expect(
      validateJwtSecret("local-smoke-test-secret-at-least-32-chars-long", { isProduction: false }).ok,
    ).toBe(true);
    expect(
      validateJwtSecret("9f8e7d6c5b4a39281726354453627180a1b2c3d4e5f60718293a4b5c6d7e8f90", {
        isProduction: true,
      }).ok,
    ).toBe(true);
  });
});

describe("HttpOnly cookies", () => {
  it("serializes HttpOnly SameSite=Lax cookies and parses them back cleanly", () => {
    const cookies = buildAdminSessionCookies("acc.tok.val", "ref.tok.val", true);
    expect(cookies).toHaveLength(2);
    expect(cookies[0]).toContain(`${ADMIN_ACCESS_COOKIE}=`);
    expect(cookies[0]).toContain("HttpOnly");
    expect(cookies[0]).toContain("Secure");
    expect(cookies[0]).toContain("SameSite=Lax");
    expect(cookies[1]).toContain(`${ADMIN_REFRESH_COOKIE}=`);
    expect(cookies[1]).toContain("Path=/api/v1/admin/auth");

    const parsed = parseCookies(`${ADMIN_ACCESS_COOKIE}=acc.tok.val; ${ADMIN_REFRESH_COOKIE}=ref.tok.val`);
    expect(parsed[ADMIN_ACCESS_COOKIE]).toBe("acc.tok.val");
    expect(parsed[ADMIN_REFRESH_COOKIE]).toBe("ref.tok.val");

    const cleared = buildClearAdminSessionCookies(false);
    expect(cleared[0]).toContain("Max-Age=0");
    expect(cleared[1]).toContain("Max-Age=0");
  });
});

describe("TOTP MFA, encryption, recovery codes, and challenge tokens", () => {
  const jwtSecret = "9f8e7d6c5b4a39281726354453627180a1b2c3d4e5f60718293a4b5c6d7e8f90";

  it("encrypts and decrypts TOTP secrets with AES-256-GCM", () => {
    const secret = generateTotpSecret();
    expect(secret.length).toBeGreaterThanOrEqual(32);
    const enc = encryptSecret(secret, jwtSecret);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(decryptSecret(enc, jwtSecret)).toBe(secret);
    expect(decryptSecret(enc, "different-secret-0123456789abcdef0123456789abcdef")).toBeNull();
  });

  it("generates and verifies RFC 6238 TOTP codes and blocks replay on the same step", () => {
    const secret = generateTotpSecret();
    const uri = buildOtpAuthUri("admin@recruitmentalert.com.ng", secret);
    expect(uri).toContain("otpauth://totp/");
    expect(uri).toContain(`secret=${secret}`);

    const now = 1_765_900_000_000;
    const code = generateTotpCode(secret, now);
    expect(code).toMatch(/^\d{6}$/);

    const first = verifyTotpCode(secret, code, { timeMs: now });
    expect(first.valid).toBe(true);
    expect(typeof first.matchedStep).toBe("number");

    // Replaying the same step must fail
    const replay = verifyTotpCode(secret, code, { timeMs: now, lastUsedStep: first.matchedStep });
    expect(replay.valid).toBe(false);

    // Wrong code must fail
    expect(verifyTotpCode(secret, "000000", { timeMs: now }).valid).toBe(false);
  });

  it("generates 10 single-use recovery codes and prevents reuse", () => {
    const { plain, hashed } = generateRecoveryCodes(10);
    expect(plain).toHaveLength(10);
    expect(plain[0].replace(/-/g, "")).toHaveLength(32);
    expect(hashed).toHaveLength(10);

    const firstUse = consumeRecoveryCode(hashed, plain[0]);
    expect(firstUse.valid).toBe(true);
    const secondUse = consumeRecoveryCode(firstUse.updated, plain[0]);
    expect(secondUse.valid).toBe(false);
  });

  it("creates and verifies signed MFA challenge tokens", () => {
    const token = createMfaChallengeToken(42, 3, jwtSecret);
    const parsed = verifyMfaChallengeToken(token, jwtSecret);
    expect(parsed).toMatchObject({ uid: 42, ver: 3, purpose: "admin-mfa" });
    expect(verifyMfaChallengeToken(`${token}tampered`, jwtSecret)).toBeNull();
  });

  it("enforces strong staff password policy", () => {
    expect(validateStaffPassword("short1A").ok).toBe(false);
    expect(validateStaffPassword("alllowercase1234").ok).toBe(false);
    expect(validateStaffPassword("NoNumbersHereAtAll").ok).toBe(false);
    expect(validateStaffPassword("StrongStaffPass2026").ok).toBe(false);
    expect(validateStaffPassword("StrongStaffPass2026!").ok).toBe(true);
  });

  it("blocks cross-site CSRF origins, Sec-Fetch-Site: cross-site, and form content-types on cookie mutations", () => {
    const allowed = new Set(["https://www.recruitmentalert.com.ng"]);
    const badOrigin = new Request("https://www.recruitmentalert.com.ng/api/v1/admin/alerts/", {
      method: "POST",
      headers: { origin: "https://evil.example", cookie: "ra_admin_access=abc", "content-type": "application/json" },
    });
    expect(validateMutationOrigin(badOrigin, allowed)).toMatchObject({ ok: false, status: 403 });

    const crossSite = new Request("https://www.recruitmentalert.com.ng/api/v1/admin/alerts/", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site", cookie: "ra_admin_access=abc" },
    });
    expect(validateMutationOrigin(crossSite, allowed)).toMatchObject({ ok: false, status: 403 });

    const textPlain = new Request("https://www.recruitmentalert.com.ng/api/v1/admin/alerts/", {
      method: "POST",
      headers: {
        origin: "https://www.recruitmentalert.com.ng",
        cookie: "ra_admin_access=abc",
        "content-type": "text/plain",
      },
    });
    expect(validateMutationOrigin(textPlain, allowed)).toMatchObject({ ok: false, status: 415 });

    const validReq = new Request("https://preview-abc.vercel.app/api/v1/admin/alerts/", {
      method: "POST",
      headers: {
        origin: "https://preview-abc.vercel.app",
        "sec-fetch-site": "same-origin",
        cookie: "ra_admin_access=abc",
        "content-type": "application/json",
      },
    });
    expect(validateMutationOrigin(validReq, allowed).ok).toBe(true);
  });
});
