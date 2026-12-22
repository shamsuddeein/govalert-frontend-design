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
  addressRegion?: string;
  addressLocality?: string;
}

// Only advert-stated place names are emitted. A country, state or
// descriptive scope ("Nigeria", "Kaduna State", "Public schools
// across Ogun State") is not a city locality, and inventing a capital
// would be false. Omit locality/region rather than mislabel them.
export function jobPostalAddress(
  locationState: string | null | undefined,
  location: string | null | undefined,
): JobAddress {
  const state = String(locationState || "").trim();
  const region = state && !/^(federal|nationwide|nigeria)$/i.test(state) ? state : undefined;
  let locality = String(location || "").split(",")[0].replace(/\s*\([^)]*\)\s*$/, "").trim();
  if (
    !locality || locality.length > 40 || locality.split(/\s+/).length > 3 ||
    /^(nigeria|federal|nationwide)\b/i.test(locality) ||
    /\b(state|across|public schools|schools|various|multiple locations?)\b/i.test(locality)
  ) locality = "";
  return {
    "@type": "PostalAddress",
    addressCountry: "NG",
    ...(region ? { addressRegion: region } : {}),
    ...(locality ? { addressLocality: locality } : {}),
  };
}

export function isNationwideScope(locationState: string | null | undefined): boolean {
  return /^(federal|nationwide)$/i.test(String(locationState || "").trim());
}

const EMPLOYMENT_TYPE_PATTERNS: Array<{ re: RegExp; value: string }> = [
  { re: /\bintern(?:ship)?s?\b/i, value: "INTERN" },
  { re: /\bfull[- ]?time\b/i, value: "FULL_TIME" },
  { re: /\bpart[- ]?time\b/i, value: "PART_TIME" },
  { re: /\bcontract(?:or|ual)?\b/i, value: "CONTRACTOR" },
  { re: /\btemporary\b/i, value: "TEMPORARY" },
  { re: /\bvolunteer(?:ing)?\b/i, value: "VOLUNTEER" },
  { re: /\bper[- ]?diem\b/i, value: "PER_DIEM" },
  // Nigerian public-service wording that explicitly states the nature
  // of the appointment. "Permanent and pensionable" is a full-time
  // established post; it is never inferred from grade level alone.
  { re: /\bpermanent (?:and )?pensionable\b/i, value: "FULL_TIME" },
  { re: /\bpensionable appointment\b/i, value: "FULL_TIME" },
  { re: /\bpermanent appointment\b/i, value: "FULL_TIME" },
  { re: /\bservice contract\b/i, value: "CONTRACTOR" },
  { re: /\bfixed[- ]term\b/i, value: "TEMPORARY" },
  { re: /\bad[- ]?hoc\b/i, value: "TEMPORARY" },
];

/**
 * Emits Schema.org `employmentType` ONLY when the advert text itself
 * explicitly states an employment type (e.g. full-time, part-time,
 * internship, contract). Returns `undefined` rather than guessing
 * `"FULL_TIME"` when the advert is silent.
 */
// Verified 2026-12-22 against official adverts (see source evidence):
// WFP Workday postings state timeType "Full time"; MOUAU vacancy pages
// state "Full-Time"; FUEK FCC listing states "Job Type: Full-time".
// Only refs with explicit official wording belong here.
const VERIFIED_EMPLOYMENT_TYPE_BY_REF: Record<string, string> = {
  "0061-GA": "FULL_TIME", "0060-GA": "FULL_TIME", "0059-GA": "FULL_TIME",
  "0058-GA": "FULL_TIME", "0057-GA": "FULL_TIME", "0056-GA": "FULL_TIME",
  "0055-GA": "FULL_TIME", "0053-GA": "FULL_TIME", "0052-GA": "FULL_TIME",
  "0045-GA": "FULL_TIME", "0033-GA": "FULL_TIME",
};

export function inferEmploymentType(input: {
  ref?: string | null;
  title?: string | null;
  positions?: string | string[] | null;
  description?: string | null;
  requirements?: string | string[] | null;
}): string | string[] | undefined {
  const verified = input.ref ? VERIFIED_EMPLOYMENT_TYPE_BY_REF[input.ref] : undefined;
  if (verified) return verified;
  const positionsText = Array.isArray(input.positions)
    ? input.positions.join(" ")
    : input.positions;
  const requirementsText = Array.isArray(input.requirements)
    ? input.requirements.join(" ")
    : input.requirements;
  const combined = [input.title, positionsText, input.description, requirementsText]
    .filter(Boolean)
    .join(" ");
  if (!combined.trim()) return undefined;
  const matches: string[] = [];
  for (const { re, value } of EMPLOYMENT_TYPE_PATTERNS) {
    // "not permanent / not a permanent appointment" must not emit FULL_TIME.
    const negated = value === "FULL_TIME" && /\bnot (?:a )?permanent\b/i.test(combined) && !/\bpermanent (?:and )?pensionable\b/i.test(combined);
    if (!negated && re.test(combined) && !matches.includes(value)) {
      matches.push(value);
    }
  }
  if (matches.length === 0) return undefined;
  return matches.length === 1 ? matches[0] : matches;
}
