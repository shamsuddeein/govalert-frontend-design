// Shared search/filter matching for public job listings.
// One implementation for the API and tests so a filter value shown in
// the UI matches exactly the rows the API returns for it.

export function normalizePlace(value: unknown): string {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\s+state$/, "")
    .trim();
}

const NATIONWIDE = new Set(["federal", "nationwide", "nigeria"]);
const FCT_ALIASES = new Set([
  "fct",
  "abuja",
  "abuja fct",
  "fct abuja",
  "federal capital territory",
]);

// A location filter matches the listing's displayed state (or its
// portal state / city), never a substring of free-text location —
// "Federal" must not return Bauchi/Anambra jobs whose location text
// happens to mention a federal institution.
export function locationMatches(
  filter: string,
  locationState?: string | null,
  portalLocationState?: string | null,
  location?: string | null,
): boolean {
  const wanted = normalizePlace(filter);
  if (!wanted) return true;
  const city = String(location || "").split(",")[0];
  const candidates = [locationState, portalLocationState, city].map(normalizePlace).filter(Boolean);
  if (NATIONWIDE.has(wanted)) return candidates.some((c) => NATIONWIDE.has(c));
  if (FCT_ALIASES.has(wanted)) return candidates.some((c) => FCT_ALIASES.has(c));
  return candidates.some((c) => c === wanted);
}

// Every word in the query must appear somewhere in the searchable
// fields, so "federal university", "UNIZIK Awka" and padded input
// ("  UNIZIK  ") all work the way a reader expects.
export function searchMatches(query: string, fields: Array<string | null | undefined>): boolean {
  const tokens = String(query || "").toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = fields.filter(Boolean).join(" \n ").toLowerCase();
  return tokens.every((t) => haystack.includes(t));
}

export function normalizeLocationLabel(value: unknown): string {
  const cleaned = String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+state$/i, "")
    .trim();
  return cleaned;
}

export function facetCounts(values: Array<string | null | undefined>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) {
    const key = String(v || "").trim();
    if (key) out[key] = (out[key] || 0) + 1;
  }
  return out;
}
