// Job pages are read-first (his order 2026-12-16): the official
// domain/link appears only in the final "Ready to apply?" section.
// Listing bodies are DB-held and some name the official portal early
// ("linked from mouau.edu.ng", bare apply URLs in How to apply), so
// the display copy is sanitised here. Structured data/metadata keep
// the official URL for SEO; only visible early copy changes.

import { cleanVisibleCopy } from "./cleanCopy";

const END_LINK = "the official portal linked at the end of this page";
const END_EMAIL = "the email address at the end of this page";

// Domain-like token, optionally with a path. TLD list is deliberate:
// it must not eat abbreviations (P.M.B., MBCh.B) or filenames.
const DOMAIN =
  String.raw`(?:[a-z0-9-]+\.)+(?:gov\.ng|edu\.ng|org\.ng|com\.ng|mil\.ng|ng|com|org|net|edu|gle|io|co)(?:\/[^\s)\]]*)?`;
const URL_RE = /https?:\/\/[^\s)\]]+/gi;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const DOMAIN_RE = new RegExp(String.raw`\b${DOMAIN}\b`, "gi");

function isOwnSite(token: string): boolean {
  return /(^|\.)recruitmentalert\.com\.ng$/i.test(token.replace(/^https?:\/\//i, "").split("/")[0]);
}

export function sanitizeEarlyOfficialLinks(
  text: string | undefined | null,
): string {
  if (!text) return text ?? "";
  let out = String(text);

  // Markdown links: keep a human label, drop the target. A label that
  // is itself a URL/domain becomes the end-of-page pointer.
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/gi, (_m, label: string, url: string) => {
    if (isOwnSite(url)) return `[${label}](${url})`;
    return /^(https?:\/\/|www\.)/i.test(label.trim()) || new RegExp(`^${DOMAIN}$`, "i").test(label.trim())
      ? END_LINK
      : label;
  });

  // Emails first, so their domains are not half-replaced.
  out = out.replace(EMAIL_RE, (email) =>
    /@recruitmentalert\.com\.ng$/i.test(email) ? email : END_EMAIL,
  );

  // Bare URLs. Form routes are named as forms, not portals.
  out = out.replace(URL_RE, (url) =>
    isOwnSite(url)
      ? url
      : /forms\.gle|docs\.google\.com\/forms|forms\.office\.com|tally\.so|jotform\.com/i.test(url)
        ? "the application form linked at the end of this page"
        : END_LINK,
  );

  // Routes moved to the end, so body pointers to them move too.
  out = out.replace(/\b(?:official\s+)?email address above\b/gi, END_EMAIL);
  out = out.replace(/\bemail above\b/gi, END_EMAIL);
  out = out.replace(/\blinks below\b/gi, "links at the end of this page");
  out = out.replace(/\blink below\b/gi, "link at the end of this page");

  // "linked from mouau.edu.ng" reads badly after a blind swap.
  out = out.replace(
    new RegExp(String.raw`\blinked from\s+${DOMAIN}\b`, "gi"),
    "linked at the end of this page",
  );
  out = out.replace(
    new RegExp(String.raw`\b(?:from|on|at|via|through)\s+${DOMAIN}\b`, "gi"),
    (match) => (isOwnSite(match) ? match : `${match.split(/\s+/)[0]} ${END_LINK}`),
  );

  // Any remaining bare official/external domain mention.
  out = out.replace(DOMAIN_RE, (token) => (isOwnSite(token) ? token : END_LINK));

  return cleanVisibleCopy(out);
}
