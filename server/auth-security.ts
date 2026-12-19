/**
 * Phase A — Security primitives for RecruitmentAlert Admin Authentication:
 *  - Strict JWT_SECRET validation (rejects placeholders & low-entropy secrets)
 *  - HttpOnly / SameSite=Lax cookie parsing & serialization
 *  - Refresh-token session persistence, single-use rotation, and reuse detection
 *  - RFC 6238 TOTP MFA (pure Node crypto, zero external dependencies)
 *  - AES-256-GCM encryption for MFA secrets at rest + hashed single-use recovery codes
 */
import crypto from "node:crypto";
import { promisify } from "node:util";

const pbkdf2Async = promisify(crypto.pbkdf2);

export const ADMIN_ACCESS_COOKIE = "ra_admin_access";
export const ADMIN_REFRESH_COOKIE = "ra_admin_refresh";
export const ADMIN_STEP_UP_COOKIE = "ra_admin_stepup";
export const PUBLIC_ACCESS_COOKIE = "ra_access";
export const PUBLIC_REFRESH_COOKIE = "ra_refresh";
export const PUBLIC_ACCESS_TTL_SECONDS = 15 * 60;
export const PUBLIC_REFRESH_TTL_SECONDS = 14 * 24 * 3600;
export const ADMIN_ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes
export const ADMIN_REFRESH_TTL_SECONDS = 7 * 24 * 3600; // 7 days
export const ADMIN_STEP_UP_TTL_SECONDS = 10 * 60; // 10 minutes step-up window
export const MFA_CHALLENGE_TTL_SECONDS = 5 * 60; // 5 minutes

const KNOWN_PLACEHOLDER_SECRETS = new Set([
  "replace-with-a-long-random-secret",
  "replace-with-a-long-random-secret-key",
  "changeme-changeme-changeme-changeme",
  "your-super-secret-jwt-key-change-me",
  "your-secret-key-at-least-32-characters",
  "0123456789abcdef0123456789abcdef",
  "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "secret-secret-secret-secret-secret",
  "development-secret-do-not-use-in-prod",
]);

const PLACEHOLDER_PATTERNS = [
  /replace[-_\s]?with/i,
  /^changeme/i,
  /your[-_\s]?(?:jwt[-_\s]?)?secret/i,
  /^example[-_\s]?secret/i,
  /^placeholder/i,
  /do[-_\s]?not[-_\s]?use/i,
];

export interface SecretValidationResult {
  ok: boolean;
  reason?: string;
}

export function validateJwtSecret(
  rawSecret: string | undefined | null,
  options: { isProduction?: boolean } = {},
): SecretValidationResult {
  const secret = String(rawSecret || "").trim();
  if (!secret || secret.length < 32) {
    return {
      ok: false,
      reason: "JWT_SECRET environment variable is not set or is too short (minimum 32 characters).",
    };
  }
  const lower = secret.toLowerCase();
  if (KNOWN_PLACEHOLDER_SECRETS.has(lower) || PLACEHOLDER_PATTERNS.some((re) => re.test(lower))) {
    return {
      ok: false,
      reason: "JWT_SECRET uses an insecure placeholder value. Generate a random 64-byte secret (e.g. openssl rand -hex 32).",
    };
  }
  // Reject trivial repeated-character or ultra-low-diversity values everywhere.
  const uniqueChars = new Set(secret).size;
  if (uniqueChars < 8) {
    return {
      ok: false,
      reason: "JWT_SECRET has insufficient entropy (too few distinct characters).",
    };
  }
  const isProd =
    options.isProduction ??
    (process.env.VERCEL_ENV === "production" || process.env.NODE_ENV === "production");
  const freq = new Map<string, number>();
  for (const ch of secret) freq.set(ch, (freq.get(ch) || 0) + 1);
  const entropyPerChar = -[...freq.values()].reduce((sum, n) => { const q = n / secret.length; return sum + q * Math.log2(q); }, 0);
  if (!(/^[0-9a-fA-F]{64,}$/.test(secret) || /^[A-Za-z0-9+/=_-]{43,}$/.test(secret)) && entropyPerChar * secret.length < 128 || /(.)\1{7,}/.test(secret) || /^(.{2,8})\1{3,}$/.test(secret)) {
    return { ok: false, reason: "JWT_SECRET has insufficient estimated entropy. Generate a random 64-byte secret." };
  }
  if (isProd) {
    if (uniqueChars < 12) {
      return {
        ok: false,
        reason: "Production JWT_SECRET must have at least 12 distinct characters.",
      };
    }
    if (/(?:local[-_]?smoke|test[-_]?secret|dev[-_]?secret)/i.test(lower)) {
      return {
        ok: false,
        reason: "Production JWT_SECRET cannot be a local/test secret.",
      };
    }
  }
  return { ok: true };
}

export function getValidatedJwtSecret(env: NodeJS.ProcessEnv = process.env): string {
  const isProduction = env.VERCEL_ENV === "production" || env.NODE_ENV === "production";
  const check = validateJwtSecret(env.JWT_SECRET, { isProduction });
  if (!check.ok) {
    throw new Error(check.reason || "Invalid JWT_SECRET");
  }
  return String(env.JWT_SECRET).trim();
}

// ─── Cookie Helpers ───────────────────────────────────────────────────────────

export function parseCookies(cookieHeader: string | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function isSecureRequest(request: Request): boolean {
  try {
    const proto = request.headers.get("x-forwarded-proto") || "";
    if (proto.toLowerCase().includes("https")) return true;
    const url = new URL(request.url);
    return url.protocol === "https:";
  } catch {
    return process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production";
  }
}

export function serializeCookie(
  name: string,
  value: string,
  options: {
    maxAge?: number;
    path?: string;
    httpOnly?: boolean;
    secure?: boolean;
    sameSite?: "Lax" | "Strict" | "None";
  } = {},
): string {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  parts.push(`Path=${options.path || "/"}`);
  if (typeof options.maxAge === "number") {
    parts.push(`Max-Age=${Math.max(0, Math.floor(options.maxAge))}`);
    if (options.maxAge === 0) {
      parts.push("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
    }
  }
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite || "Lax"}`);
  return parts.join("; ");
}

export function buildAdminSessionCookies(
  accessToken: string,
  refreshToken: string,
  secure: boolean,
): string[] {
  return [
    serializeCookie(ADMIN_ACCESS_COOKIE, accessToken, {
      maxAge: ADMIN_ACCESS_TTL_SECONDS,
      path: "/api",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    }),
    serializeCookie(ADMIN_REFRESH_COOKIE, refreshToken, {
      maxAge: ADMIN_REFRESH_TTL_SECONDS,
      path: "/api/v1/admin/auth",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    }),
  ];
}

export function buildClearAdminSessionCookies(secure: boolean): string[] {
  return [
    serializeCookie(ADMIN_ACCESS_COOKIE, "", {
      maxAge: 0,
      path: "/api",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    }),
    serializeCookie(ADMIN_REFRESH_COOKIE, "", {
      maxAge: 0,
      path: "/api/v1/admin/auth",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    }),
    serializeCookie(ADMIN_STEP_UP_COOKIE, "", {
      maxAge: 0,
      path: "/api",
      httpOnly: true,
      secure,
      sameSite: "Lax",
    }),
  ];
}

export function buildAdminStepUpCookie(
  stepUpToken: string,
  secure: boolean,
  maxAge = ADMIN_STEP_UP_TTL_SECONDS,
): string {
  return serializeCookie(ADMIN_STEP_UP_COOKIE, stepUpToken, {
    maxAge,
    path: "/api",
    httpOnly: true,
    secure,
    sameSite: "Lax",
  });
}

export function buildClearAdminStepUpCookie(secure: boolean): string {
  return serializeCookie(ADMIN_STEP_UP_COOKIE, "", {
    maxAge: 0,
    path: "/api",
    httpOnly: true,
    secure,
    sameSite: "Lax",
  });
}

export function buildPublicSessionCookies(accessToken: string, refreshToken: string, secure: boolean): string[] {
  return [
    serializeCookie(PUBLIC_ACCESS_COOKIE, accessToken, { maxAge: PUBLIC_ACCESS_TTL_SECONDS, path: "/api", httpOnly: true, secure, sameSite: "Lax" }),
    serializeCookie(PUBLIC_REFRESH_COOKIE, refreshToken, { maxAge: PUBLIC_REFRESH_TTL_SECONDS, path: "/api", httpOnly: true, secure, sameSite: "Lax" }),
  ];
}
export function buildClearPublicSessionCookies(secure: boolean): string[] {
  return [
    serializeCookie(PUBLIC_ACCESS_COOKIE, "", { maxAge: 0, path: "/api", httpOnly: true, secure, sameSite: "Lax" }),
    serializeCookie(PUBLIC_REFRESH_COOKIE, "", { maxAge: 0, path: "/api", httpOnly: true, secure, sameSite: "Lax" }),
  ];
}
export function appendSetCookies(headers: Headers, cookies: string[]): void {
  for (const c of cookies) {
    headers.append("Set-Cookie", c);
  }
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// ─── AES-256-GCM Secret Encryption (for TOTP secrets at rest) ─────────────────

function deriveMfaKey(jwtSecret: string): Buffer {
  return crypto.createHash("sha256").update(`recruitmentalert:mfa-key:v1:${jwtSecret}`).digest();
}

export function encryptSecret(plaintext: string, jwtSecret: string): string {
  const key = deriveMfaKey(jwtSecret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(ciphertext: string, jwtSecret: string): string | null {
  try {
    const parts = String(ciphertext || "").split(":");
    if (parts.length !== 4 || parts[0] !== "v1") return null;
    const key = deriveMfaKey(jwtSecret);
    const iv = Buffer.from(parts[1], "base64url");
    const tag = Buffer.from(parts[2], "base64url");
    const data = Buffer.from(parts[3], "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// ─── RFC 6238 TOTP (Base32 + HMAC-SHA1) ───────────────────────────────────────

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(raw: string): Buffer {
  const cleaned = raw.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(numBytes = 20): string {
  return base32Encode(crypto.randomBytes(numBytes));
}

export function buildOtpAuthUri(accountLabel: string, secret: string, issuer = "RecruitmentAlert Admin"): string {
  const label = encodeURIComponent(`${issuer}:${accountLabel}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export function generateTotpCode(secret: string, timeMs = Date.now(), stepSeconds = 30): string {
  const counter = Math.floor(timeMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  counterBuf.writeUInt32BE(counter >>> 0, 4);
  const key = base32Decode(secret);
  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(
  secret: string,
  code: string,
  options: { timeMs?: number; window?: number; lastUsedStep?: number | null } = {},
): { valid: boolean; matchedStep?: number } {
  const cleaned = String(code || "").replace(/\s|-/g, "");
  if (!/^\d{6}$/.test(cleaned)) return { valid: false };
  const timeMs = options.timeMs ?? Date.now();
  const window = options.window ?? 1;
  const currentStep = Math.floor(timeMs / 1000 / 30);
  const lastUsed = typeof options.lastUsedStep === "number" ? options.lastUsedStep : -1;

  for (let delta = -window; delta <= window; delta++) {
    const step = currentStep + delta;
    if (step <= lastUsed) continue; // prevent replay of an already-used TOTP code
    const expected = generateTotpCode(secret, step * 30 * 1000);
    const a = Buffer.from(cleaned);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return { valid: true, matchedStep: step };
    }
  }
  return { valid: false };
}

// ─── Single-Use Recovery Codes ────────────────────────────────────────────────

export interface RecoveryCodeEntry {
  salt: string;
  hash: string;
  usedAt?: string | null;
}

export function generateRecoveryCodes(count = 10): { plain: string[]; hashed: RecoveryCodeEntry[] } {
  const plain: string[] = [];
  const hashed: RecoveryCodeEntry[] = [];
  for (let i = 0; i < count; i++) {
    const raw = crypto.randomBytes(16).toString("hex").toUpperCase(); // 128-bit recovery code
    const formatted = raw.match(/.{1,8}/g)!.join("-");
    const salt = crypto.randomBytes(8).toString("hex");
    const hash = crypto.createHash("sha256").update(`${salt}:${raw}`).digest("hex");
    plain.push(formatted);
    hashed.push({ salt, hash, usedAt: null });
  }
  return { plain, hashed };
}

export function consumeRecoveryCode(
  entries: RecoveryCodeEntry[],
  inputCode: string,
): { valid: boolean; updated: RecoveryCodeEntry[] } {
  const normalized = String(inputCode || "").toUpperCase().replace(/[^A-F0-9]/g, "");
  if (normalized.length !== 10 && normalized.length !== 32) return { valid: false, updated: entries };
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry.usedAt) continue;
    const expected = crypto.createHash("sha256").update(`${entry.salt}:${normalized}`).digest("hex");
    const a = Buffer.from(expected);
    const b = Buffer.from(entry.hash);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      const updated = entries.map((e, idx) =>
        idx === i ? { ...e, usedAt: new Date().toISOString() } : e,
      );
      return { valid: true, updated };
    }
  }
  return { valid: false, updated: entries };
}

// ─── Signed MFA Challenge Token ───────────────────────────────────────────────

export interface MfaChallengePayload {
  uid: number;
  ver: number;
  exp: number;
  purpose: "admin-mfa";
}

export function createMfaChallengeToken(userId: number, tokenVersion: number, jwtSecret: string): string {
  const payload: MfaChallengePayload = {
    uid: userId,
    ver: tokenVersion,
    exp: Math.floor(Date.now() / 1000) + MFA_CHALLENGE_TTL_SECONDS,
    purpose: "admin-mfa",
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${jwtSecret}:admin-mfa`)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyMfaChallengeToken(token: string, jwtSecret: string): MfaChallengePayload | null {
  try {
    if (!token || token.length > 512) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", `${jwtSecret}:admin-mfa`)
      .update(body)
      .digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as MfaChallengePayload;
    if (
      payload.purpose !== "admin-mfa" ||
      typeof payload.uid !== "number" ||
      typeof payload.ver !== "number" ||
      typeof payload.exp !== "number" ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// ─── Step-Up Re-Authentication Token (Gate 5) ─────────────────────────────────

export type StepUpMethod = "mfa_totp" | "mfa_recovery" | "password";

export interface StepUpTokenPayload {
  uid: number;
  ver: number;
  fam: string;
  method: StepUpMethod;
  mfaAtIssue: boolean;
  iat: number;
  exp: number;
  jti: string;
  purpose: "admin-stepup";
}

export function createStepUpToken(
  params: {
    userId: number;
    tokenVersion: number;
    familyId: string;
    method: StepUpMethod;
    mfaEnabledAtIssue?: boolean;
    ttlSeconds?: number;
  },
  jwtSecret: string,
): string {
  const now = Math.floor(Date.now() / 1000);
  const ttl = Math.max(30, Math.min(ADMIN_STEP_UP_TTL_SECONDS, params.ttlSeconds ?? ADMIN_STEP_UP_TTL_SECONDS));
  const payload: StepUpTokenPayload = {
    uid: params.userId,
    ver: params.tokenVersion,
    fam: params.familyId,
    method: params.method,
    mfaAtIssue: Boolean(params.mfaEnabledAtIssue),
    iat: now,
    exp: now + ttl,
    jti: crypto.randomBytes(12).toString("hex"),
    purpose: "admin-stepup",
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", `${jwtSecret}:admin-stepup`)
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyStepUpToken(token: string, jwtSecret: string): StepUpTokenPayload | null {
  try {
    if (!token || token.length > 768) return null;
    const parts = token.split(".");
    if (parts.length !== 2) return null;
    const [body, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", `${jwtSecret}:admin-stepup`)
      .update(body)
      .digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as StepUpTokenPayload;
    if (
      payload.purpose !== "admin-stepup" ||
      typeof payload.uid !== "number" ||
      typeof payload.ver !== "number" ||
      typeof payload.fam !== "string" ||
      !payload.fam ||
      (payload.method !== "mfa_totp" && payload.method !== "mfa_recovery" && payload.method !== "password") ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number" ||
      payload.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// ─── Password Hashing, Verification & Policy Helpers ──────────────────────────

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  if (!encoded || password.length > 128) return false;
  if (encoded.startsWith("pbkdf2_sha256$")) {
    const parts = encoded.split("$");
    if (parts.length !== 4) return false;
    const [, iterationsStr, salt, hash] = parts;
    const iterations = parseInt(iterationsStr, 10);
    if (isNaN(iterations) || iterations < 1 || iterations > 2000000) return false;
    const computed = (await pbkdf2Async(password, salt, iterations, 32, "sha256")).toString("base64");
    try {
      const a = Buffer.from(computed);
      const b = Buffer.from(hash);
      return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
      return false;
    }
  }
  return false;
}

export async function hashPassword(password: string): Promise<string> {
  const iterations = 600000;
  const salt = crypto.randomBytes(16).toString("base64").replace(/\+/g, ".").replace(/=/g, "");
  const hash = (await pbkdf2Async(password, salt, iterations, 32, "sha256")).toString("base64");
  return `pbkdf2_sha256$${iterations}$${salt}$${hash}`;
}

export function validateStaffPassword(password: string): { ok: boolean; error?: string } {
  if (!password || password.length < 14) {
    return { ok: false, error: "Staff passwords must be at least 14 characters long." };
  }
  if (password.length > 128) {
    return { ok: false, error: "Password must be at most 128 characters long." };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    return { ok: false, error: "Staff passwords must include uppercase, lowercase, a number, and a symbol." };
  }
  if (/(password|recruitment|admin|qwerty|letmein)/i.test(password)) return { ok: false, error: "Staff passwords must not contain common or site-related words." };
  return { ok: true };
}

// ─── CSRF & Origin Validation for Cookie-Authenticated Mutations ──────────────

export interface OriginCheckResult {
  ok: boolean;
  status?: 403 | 415;
  reason?: string;
}

const DISALLOWED_SIMPLE_CSRF_CONTENT_TYPES = [
  "text/plain",
  "application/x-www-form-urlencoded",
  "multipart/form-data",
];

/**
 * Validates Origin / Referer / Sec-Fetch-Site / Content-Type on mutating requests
 * to defend HttpOnly-cookie-authenticated endpoints against cross-site CSRF.
 */
export function validateMutationOrigin(
  request: Request,
  allowedOrigins: ReadonlySet<string>,
): OriginCheckResult {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return { ok: true };
  }

  let requestOrigin = "";
  try {
    requestOrigin = new URL(request.url).origin;
  } catch {
    requestOrigin = "";
  }

  const secFetchSite = (request.headers.get("sec-fetch-site") || "").toLowerCase().trim();
  if (secFetchSite === "cross-site") {
    return { ok: false, status: 403, reason: "Cross-site state-changing request blocked (Sec-Fetch-Site: cross-site)." };
  }

  const originHeader = (request.headers.get("origin") || "").trim();
  if (originHeader) {
    const allowed = originHeader === requestOrigin || allowedOrigins.has(originHeader);
    if (!allowed) {
      return { ok: false, status: 403, reason: `Cross-origin request blocked (Origin: ${originHeader}).` };
    }
  } else {
    const refererHeader = (request.headers.get("referer") || "").trim();
    if (refererHeader) {
      try {
        const refOrigin = new URL(refererHeader).origin;
        const allowed = refOrigin === requestOrigin || allowedOrigins.has(refOrigin);
        if (!allowed) {
          return { ok: false, status: 403, reason: `Cross-origin request blocked (Referer origin: ${refOrigin}).` };
        }
      } catch {
        return { ok: false, status: 403, reason: "Malformed Referer header on mutating request." };
      }
    }
  }

  // If request relies on cookies (not Bearer header), reject browser simple-request
  // form/text content types that bypass CORS preflight.
  const hasAuthHeader = (request.headers.get("authorization") || "").startsWith("Bearer ");
  const hasCookie = Boolean(request.headers.get("cookie"));
  if (hasCookie && !hasAuthHeader) {
    const contentType = (request.headers.get("content-type") || "").toLowerCase().split(";")[0].trim();
    if (contentType && DISALLOWED_SIMPLE_CSRF_CONTENT_TYPES.includes(contentType)) {
      return {
        ok: false,
        status: 415,
        reason: `Unsupported Content-Type "${contentType}" for cookie-authenticated mutation. Use application/json.`,
      };
    }
  }

  return { ok: true };
}
