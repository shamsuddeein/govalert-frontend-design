// Keyword-rich canonical job URLs, e.g.
// /jobs/unizik-awka-recruitment-2026-0038-ga
// The ref stays at the end so old /jobs/0038-GA links (Telegram,
// Google) resolve and 301-redirect to the canonical slug.
export function jobSlug(title: string | null | undefined, ref: string): string {
  const base = String(title || "government-recruitment")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
    .replace(/-+$/g, "");
  return `${base || "government-recruitment"}-${ref.toLowerCase()}`;
}

export function extractJobRef(param: string): string {
  const match = String(param || "").match(/(\d{1,6})-ga\b/i) || String(param || "").match(/^(\d{1,6})\b/);
  if (!match) return param;
  return `${match[1].padStart(4, "0")}-GA`;
}
