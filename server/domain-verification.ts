export type DomainVerificationStatus = "pending" | "approved" | "rejected" | "revoked";

export const VALID_DOMAIN_STATUSES: readonly DomainVerificationStatus[] = [
  "pending",
  "approved",
  "rejected",
  "revoked",
] as const;

export const VALID_REVIEW_TRANSITIONS: readonly DomainVerificationStatus[] = [
  "approved",
  "rejected",
  "revoked",
] as const;

const DISALLOWED_GENERIC_OR_HOSTING_DOMAINS = new Set([
  // Bare Nigerian TLD/SLD roots (not agency-specific)
  "gov.ng",
  "com.ng",
  "org.ng",
  "edu.ng",
  "net.ng",
  "mil.ng",
  "ng",
  // Free hosting / social / form / shortener platforms
  "blogspot.com",
  "wordpress.com",
  "wixsite.com",
  "weebly.com",
  "sites.google.com",
  "docs.google.com",
  "forms.gle",
  "google.com",
  "facebook.com",
  "fb.com",
  "instagram.com",
  "x.com",
  "twitter.com",
  "t.me",
  "telegram.me",
  "whatsapp.com",
  "wa.me",
  "youtube.com",
  "youtu.be",
  "linkedin.com",
  "medium.com",
  "linktr.ee",
  "bit.ly",
  "tinyurl.com",
  "rebrand.ly",
  "vercel.app",
  "netlify.app",
  "herokuapp.com",
  "github.io",
  "localhost",
]);

const HOSTNAME_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const IPV4_RE = /^\d{1,3}(?:\.\d{1,3}){3}$/;

export type DomainNormalizationResult =
  | { ok: true; domain: string }
  | { ok: false; error: string };

/**
 * Normalises a submitted domain or URL into a canonical lowercase hostname
 * and rejects generic TLDs, IP literals, social/blog aggregators, and malformed hosts.
 */
export function normalizeOfficialDomainCandidate(raw: unknown): DomainNormalizationResult {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return { ok: false, error: "Domain is required." };
  }

  let host = trimmed.toLowerCase();
  if (/^https?:\/\//i.test(host)) {
    try {
      const parsed = new URL(host);
      host = parsed.hostname.toLowerCase();
    } catch {
      return { ok: false, error: `Invalid URL or domain: ${trimmed}` };
    }
  } else {
    // Strip path/query/port if pasted without scheme
    host = host.split(/[/?#]/)[0].split(":")[0];
  }

  host = host.replace(/^www\./, "").replace(/\.+$/, "").trim();

  if (!host || host.length > 253 || !host.includes(".")) {
    return { ok: false, error: `Invalid domain hostname: ${trimmed}` };
  }
  if (IPV4_RE.test(host) || host.includes(":")) {
    return { ok: false, error: "IP addresses cannot be registered as official agency domains." };
  }

  const labels = host.split(".");
  if (labels.some((label) => !HOSTNAME_LABEL_RE.test(label))) {
    return { ok: false, error: `Domain contains invalid characters: ${host}` };
  }
  if (labels[labels.length - 1].length < 2) {
    return { ok: false, error: `Domain has an invalid top-level suffix: ${host}` };
  }

  if (DISALLOWED_GENERIC_OR_HOSTING_DOMAINS.has(host)) {
    return {
      ok: false,
      error: `${host} is a generic, social, or shared hosting domain and cannot be verified as an agency's official domain.`,
    };
  }

  for (const blocked of DISALLOWED_GENERIC_OR_HOSTING_DOMAINS) {
    // Allow agency subdomains of .gov.ng / .edu.ng / .org.ng / .com.ng / .mil.ng / .net.ng / .ng
    if (["gov.ng", "com.ng", "org.ng", "edu.ng", "net.ng", "mil.ng", "ng"].includes(blocked)) {
      continue;
    }
    if (host.endsWith(`.${blocked}`)) {
      return {
        ok: false,
        error: `${host} is hosted on a third-party platform (${blocked}) and cannot be verified as an official agency domain.`,
      };
    }
  }

  return { ok: true, domain: host };
}

/**
 * Extracts a candidate hostname from an HTTPS source URL for pending submission
 * (never auto-approved). Returns null if the URL is invalid, non-HTTPS, or disallowed.
 */
export function extractCandidateDomainFromSourceUrl(rawUrl: unknown): string | null {
  const s = String(rawUrl || "").trim();
  if (!s) return null;
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== "https:") return null;
    const norm = normalizeOfficialDomainCandidate(parsed.hostname);
    return norm.ok ? norm.domain : null;
  } catch {
    return null;
  }
}

/**
 * Merges an approved domain into an existing list of official domains (deduplicated, sorted).
 */
export function addApprovedDomain(existing: string[], domain: string): string[] {
  const norm = domain.toLowerCase().replace(/^www\./, "").trim();
  const set = new Set(existing.map((d) => d.toLowerCase().replace(/^www\./, "").trim()).filter(Boolean));
  if (norm) set.add(norm);
  return Array.from(set).sort();
}

/**
 * Removes a revoked/rejected domain from an agency's approved official domains list.
 */
export function removeApprovedDomain(existing: string[], domain: string): string[] {
  const norm = domain.toLowerCase().replace(/^www\./, "").trim();
  return existing
    .map((d) => d.toLowerCase().replace(/^www\./, "").trim())
    .filter((d) => Boolean(d) && d !== norm);
}
