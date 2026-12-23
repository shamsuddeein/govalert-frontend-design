import { isJobClosed } from "./formatDate";

/**
 * Canonical Nigerian states (36 states + FCT) for `/jobs-by-state`.
 * Non-state scopes ("Federal", "Nationwide", "Abroad", "Various") are
 * intentionally excluded, and state hub pages are only indexed when real
 * open jobs exist in that state.
 */
export const NIGERIAN_STATES: readonly string[] = [
  "Abia",
  "Adamawa",
  "Akwa Ibom",
  "Anambra",
  "Bauchi",
  "Bayelsa",
  "Benue",
  "Borno",
  "Cross River",
  "Delta",
  "Ebonyi",
  "Edo",
  "Ekiti",
  "Enugu",
  "FCT",
  "Gombe",
  "Imo",
  "Jigawa",
  "Kaduna",
  "Kano",
  "Katsina",
  "Kebbi",
  "Kogi",
  "Kwara",
  "Lagos",
  "Nasarawa",
  "Niger",
  "Ogun",
  "Ondo",
  "Osun",
  "Oyo",
  "Plateau",
  "Rivers",
  "Sokoto",
  "Taraba",
  "Yobe",
  "Zamfara",
];

export function stateSlug(stateName: string): string {
  return stateName
    .trim()
    .toLowerCase()
    .replace(/\s+state$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SLUG_TO_CANONICAL_STATE = new Map<string, string>(
  NIGERIAN_STATES.map((name) => [stateSlug(name), name]),
);
SLUG_TO_CANONICAL_STATE.set("abuja", "FCT");
SLUG_TO_CANONICAL_STATE.set("fct-abuja", "FCT");
SLUG_TO_CANONICAL_STATE.set("federal-capital-territory", "FCT");

export function resolveCanonicalStateName(raw: string | null | undefined): string | null {
  const cleaned = String(raw || "")
    .trim()
    .replace(/\s+state$/i, "")
    .replace(/\(abuja\)/gi, "")
    .trim();
  if (!cleaned) return null;
  const normalized = stateSlug(cleaned);
  return SLUG_TO_CANONICAL_STATE.get(normalized) ?? null;
}

export function stateFromSlug(slug: string | null | undefined): { name: string; slug: string } | null {
  const canonical = resolveCanonicalStateName(slug);
  if (!canonical) return null;
  return { name: canonical, slug: stateSlug(canonical) };
}

export interface StateJobCandidate {
  status?: string | null;
  closing_date?: string | null;
  closingDate?: string | null;
  location_state?: string | null;
  locationState?: string | null;
  location?: string | null;
}

export function jobMatchesState(job: StateJobCandidate, canonicalStateName: string): boolean {
  const target = resolveCanonicalStateName(canonicalStateName);
  if (!target) return false;
  const primary = resolveCanonicalStateName(job.location_state ?? job.locationState);
  if (primary === target) return true;
  const locationText = String(job.location || "");
  if (!locationText) return false;
  if (target === "FCT") {
    return /\b(fct|abuja)\b/i.test(locationText);
  }
  const escaped = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(locationText);
}

export interface ActiveStateHub {
  name: string;
  slug: string;
  openCount: number;
  closedCount: number;
}

/**
 * Returns ONLY Nigerian states that currently have at least one real open
 * approved job (sorted by highest open count, then alphabetically).
 */
export function getActiveStateHubs<T extends StateJobCandidate>(jobs: T[]): ActiveStateHub[] {
  const buckets = new Map<string, { openCount: number; closedCount: number }>();
  for (const job of jobs) {
    const stateName =
      resolveCanonicalStateName(job.location_state ?? job.locationState) ??
      extractStateFromLocationText(job.location);
    if (!stateName) continue;
    const closed = isJobClosed(job.status, job.closing_date ?? job.closingDate);
    const statusNorm = String(job.status || "").toLowerCase();
    const isUnconfirmed = statusNorm === "likely" || statusNorm === "warning" || statusNorm === "unknown";
    const current = buckets.get(stateName) ?? { openCount: 0, closedCount: 0 };
    if (closed) current.closedCount += 1;
    else if (!isUnconfirmed) current.openCount += 1;
    buckets.set(stateName, current);
  }

  return Array.from(buckets.entries())
    .filter(([, counts]) => counts.openCount >= 1)
    .map(([name, counts]) => ({
      name,
      slug: stateSlug(name),
      openCount: counts.openCount,
      closedCount: counts.closedCount,
    }))
    .sort((a, b) => b.openCount - a.openCount || a.name.localeCompare(b.name));
}

function extractStateFromLocationText(location: string | null | undefined): string | null {
  const raw = String(location || "").trim();
  if (!raw) return null;
  if (/\b(fct|abuja)\b/i.test(raw)) return "FCT";
  for (const state of NIGERIAN_STATES) {
    if (state === "FCT") continue;
    const escaped = state.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(raw)) {
      return state;
    }
  }
  return null;
}
