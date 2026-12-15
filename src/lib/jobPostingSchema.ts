// JobPosting structured-data helpers (Google Jobs).
//
// Truth rules:
// - validThrough comes only from the hand-entered ISO closing_date.
//   A date-only value means "closes that day in Nigeria", so it is
//   emitted as end-of-day Africa/Lagos in full ISO 8601 form —
//   Search Console flagged a non-ISO validThrough, and a bare date
//   can read as midnight UTC (already expired on the closing day).
// - No salary, street address or postal code is ever invented to
//   silence a non-critical warning. Those fields stay absent until
//   an advert actually states them.
// - Expired / closed jobs and jobs with no confirmed closing date
//   emit no JobPosting at all: Google asks for expired postings to
//   be removed from eligibility, and an unconfirmed deadline must
//   never be presented as a firm validThrough.

export function normalizeValidThrough(value: string | null | undefined): string | undefined {
  const raw = String(value || "").trim();
  if (!raw) return undefined;
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (dateOnly) {
    const [, y, m, d] = dateOnly;
    const parsed = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
    if (
      parsed.getUTCFullYear() !== Number(y) ||
      parsed.getUTCMonth() !== Number(m) - 1 ||
      parsed.getUTCDate() !== Number(d)
    ) {
      return undefined;
    }
    return `${raw}T23:59:59+01:00`;
  }
  // Datetime with an explicit zone: keep, once it parses.
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.test(raw)) {
    const parsed = new Date(raw.replace(" ", "T"));
    return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }
  // Naive datetime: Nigerian wall-clock time.
  const naive = raw.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}(?::\d{2})?)$/);
  if (naive) {
    const time = naive[2].length === 5 ? `${naive[2]}:00` : naive[2];
    const candidate = `${naive[1]}T${time}+01:00`;
    return isNaN(new Date(candidate).getTime()) ? undefined : candidate;
  }
  return undefined;
}

export function normalizeDatePosted(value: string | null | undefined): string | undefined {
  const raw = String(value || "").trim();
  if (!raw) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return normalizeValidThrough(raw)?.replace("T23:59:59+01:00", "T00:00:00+01:00");
  }
  // SQLite CURRENT_TIMESTAMP ("YYYY-MM-DD HH:MM:SS") is UTC.
  const sqlite = raw.match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})$/);
  if (sqlite) {
    const parsed = new Date(`${sqlite[1]}T${sqlite[2]}Z`);
    return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
  }
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export interface JobAddress {
  "@type": "PostalAddress";
  addressCountry: "NG";
  addressRegion: string;
  addressLocality: string;
}

// Region + locality are always present (Search Console warned about
// both missing). "Federal"/"Nationwide" are scopes, not regions, so
// the region falls back to the country the advert is actually in —
// never to an invented state. Locality is the first segment of the
// advert's own location text.
export function jobPostalAddress(
  locationState: string | null | undefined,
  location: string | null | undefined,
): JobAddress {
  const state = String(locationState || "").trim();
  const region = state && !/^(federal|nationwide|nigeria)$/i.test(state) ? state : "Nigeria";

  let locality = String(location || "")
    .split(",")[0]
    .replace(/\s*\([^)]*\)\s*$/, "")
    .trim();
  if (!locality || locality.length > 80 || /^nigeria\b/i.test(locality)) {
    locality = region;
  }
  return {
    "@type": "PostalAddress",
    addressCountry: "NG",
    addressRegion: region,
    addressLocality: locality,
  };
}

export function isNationwideScope(locationState: string | null | undefined): boolean {
  return /^(federal|nationwide)$/i.test(String(locationState || "").trim());
}
