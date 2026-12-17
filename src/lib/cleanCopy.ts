// Visible-copy rule (Shamsuddeen, 2026-12-16): no em dash sign on
// the website. DB-held job, blog and agency copy is cleaned here at
// render time so old rows read like plain human writing without
// changing facts, dates or links. En dash ranges (17–21, A–Z) stay.

export function cleanVisibleCopy(text: string | null | undefined): string {
  if (!text) return text ?? "";
  let out = String(text);

  // Title separators read better with a pipe than a comma.
  out = out.replace(/\s+—\s+RecruitmentAlert\b/g, " | RecruitmentAlert");
  out = out.replace(/\bRecruitmentAlert\s+—\s+/g, "RecruitmentAlert | ");

  // Step headings: "Step 1 — Complete the form" -> "Step 1: Complete..."
  out = out.replace(/\b(Step\s+\d+)\s*—\s*/gi, "$1: ");

  // Signature line.
  out = out.replace(/^\s*—\s*RecruitmentAlert\s*$/gm, "RecruitmentAlert");

  // Placeholder dash on its own.
  out = out.replace(/^\s*—\s*$/gm, "-");

  // Normal prose: em dash becomes a comma. Paired dashes become
  // paired commas, which is how the sentence would be spoken.
  out = out.replace(/\s+—\s+/g, ", ");
  out = out.replace(/\s*—\s*/g, ", ");

  // En dash used as prose punctuation (spaced) also becomes a comma.
  // Unspaced ranges like 17–21 or A–Z are correct and stay.
  out = out.replace(/\s+–\s+/g, ", ");

  // Tidy punctuation the swaps can create.
  out = out
    .replace(/,\s*,/g, ",")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([.!?])\s*,\s*/g, "$1 ")
    .replace(/,\s*([.!?])/g, "$1")
    .replace(/\(\s*,\s*/g, "(")
    .replace(/,\s*\)/g, ")");

  // Repeated small words are typos in DB copy ("the the email").
  out = out.replace(/\b(the|a|an|to|of|and|in|on|for)\s+\1\b/gi, "$1");

  return out;
}

export function cleanVisibleTitle(text: string | null | undefined): string {
  if (!text) return text ?? "";
  // Page titles use a pipe separator, never an em dash or comma.
  return cleanVisibleCopy(String(text).replace(/\s+—\s+/g, " | "));
}

// Recursively clean strings in schema/SSR payloads. Keys that carry
// machine values (urls, slugs, ids, dates) are left untouched.
const SKIP_KEYS = new Set([
  "url",
  "slug",
  "ref",
  "id",
  "@id",
  "@type",
  "official_url",
  "source_url",
  "apply_url",
  "portal_url",
  "logo_url",
  "cover_image",
  "agency_logo_url",
  "closing_date",
  "published_at",
  "verified_at",
  "updated_at",
  "created_at",
  "original_published_date",
  "last_checked_at",
  "datePosted",
  "validThrough",
  "datePublished",
  "dateModified",
]);

export function cleanVisibleValue<T>(value: T): T {
  if (typeof value === "string") {
    return (value.includes("—") || value.includes(" – ") || /\b(the|a|an|to|of|and|in|on|for)\s+\1\b/i.test(value)
      ? cleanVisibleCopy(value)
      : value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => cleanVisibleValue(item)) as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SKIP_KEYS.has(key) ? item : cleanVisibleValue(item);
    }
    return out as T;
  }
  return value;
}
