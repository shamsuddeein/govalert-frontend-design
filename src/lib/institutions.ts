export const INSTITUTION_CATEGORIES = [
  { order: 1, key: "university", label: "Universities" },
  { order: 2, key: "polytechnic-monotechnic", label: "Polytechnics and monotechnics" },
  { order: 3, key: "college-of-education", label: "Colleges of education" },
  { order: 4, key: "nursing-health-technology", label: "Nursing and health technology" },
  { order: 5, key: "hospital", label: "Hospitals" },
  { order: 6, key: "federal-mda", label: "Federal MDAs and parastatals" },
  { order: 7, key: "state-mda", label: "State government MDAs" },
  { order: 8, key: "research-specialist", label: "Research and specialist institutions" },
  { order: 9, key: "other", label: "Other institutions" },
] as const;

export type InstitutionCategory = (typeof INSTITUTION_CATEGORIES)[number]["key"];

export interface InstitutionInput {
  name: string;
  slug?: string | null;
  abbreviation?: string | null;
  category: string;
  ownership?: string | null;
  state?: string | null;
  lga?: string | null;
  city?: string | null;
  official_website?: string | null;
  recruitment_url?: string | null;
  source_url: string;
  source_name?: string | null;
  last_checked?: string | null;
  agency_slug?: string | null;
  logo_url?: string | null;
  institution_type?: string | null;
}

function slugPart(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

// Dirty state values found in the seed/database mapped to the canonical
// state name shown in filters. Cities (Ibadan, Yola) and typos (Jigwa,
// Ogu, Plataeu) must never appear as their own "state" in the UI, and
// every FCT spelling collapses to one entry.
const STATE_ALIASES: Record<string, string> = {
  fct: "FCT Abuja",
  "fct abuja": "FCT Abuja",
  abuja: "FCT Abuja",
  "federal capital territory": "FCT Abuja",
  "federal capital territory abuja": "FCT Abuja",
  ibadan: "Oyo",
  yola: "Adamawa",
  jigwa: "Jigawa",
  ogu: "Ogun",
  plataeu: "Plateau",
};

function cleanedStateName(state?: string | null): string {
  return String(state || "")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+state$/i, "")
    .trim();
}

/**
 * Canonical display name for a (possibly dirty) state value, e.g.
 * "Federal Capital Territory" -> "FCT Abuja", "Ibadan" -> "Oyo",
 * "Plataeu" -> "Plateau", "lagos state" -> "Lagos". Empty in, empty out.
 */
export function normalizeInstitutionState(state?: string | null): string {
  const cleaned = cleanedStateName(state);
  if (!cleaned) return "";
  const alias = STATE_ALIASES[cleaned.toLowerCase()];
  if (alias) return alias;
  return cleaned
    .toLowerCase()
    .split(" ")
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/** Deduped, sorted canonical state names for a filter dropdown. */
export function normalizeInstitutionStates(
  states: Iterable<string | null | undefined>,
): string[] {
  const set = new Set<string>();
  for (const state of states) {
    const canonical = normalizeInstitutionState(state);
    if (canonical) set.add(canonical);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

/**
 * Every raw (lowercase) database spelling that maps to the same canonical
 * state as `state`, so a filter for "Oyo" also matches rows stored as
 * "Ibadan" and a filter for "FCT Abuja" matches all FCT spellings.
 */
export function institutionStateQueryVariants(state?: string | null): string[] {
  const canonical = normalizeInstitutionState(state);
  if (!canonical) return [];
  const variants = new Set<string>([canonical.toLowerCase()]);
  for (const [raw, target] of Object.entries(STATE_ALIASES)) {
    if (target === canonical) variants.add(raw);
  }
  // Rows are sometimes stored with a " State" suffix ("Lagos State").
  variants.add(`${canonical.toLowerCase()} state`);
  return Array.from(variants);
}

/**
 * Normalises Nigerian state names for consistent comparison and filtering
 * (e.g., FCT / FCT Abuja / Federal Capital Territory -> "fct").
 */
export function normalizeStateKey(state?: string | null): string {
  const canonical = normalizeInstitutionState(state);
  if (!canonical) return "";
  if (canonical === "FCT Abuja") return "fct";
  return canonical.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/**
 * Generates a state-aware institution slug so same-name institutions in
 * different states (e.g., "Ministry of Health" in Lagos vs Kaduna) never
 * collide. When `state` is omitted, returns the base name slug. When a
 * cross-category conflict still occurs in the same state, pass `category`
 * as a third disambiguator.
 */
export function institutionSlug(
  name: string,
  state?: string | null,
  category?: string | null,
): string {
  const base = slugPart(name);
  const stateKey = normalizeStateKey(state);
  let result = base;

  if (stateKey) {
    const tokens = new Set(base.split("-").filter(Boolean));
    const stateParts = stateKey.split("-").filter(Boolean);
    const alreadyContainsState =
      base.includes(stateKey) ||
      (stateParts.length > 0 && stateParts.every((p) => tokens.has(p)));
    if (!alreadyContainsState) {
      result = base ? `${base}-${stateKey}` : stateKey;
    }
  }

  if (category) {
    const catSlug = slugPart(category);
    if (catSlug && !result.endsWith(`-${catSlug}`)) {
      result = result ? `${result}-${catSlug}` : catSlug;
    }
  }

  return result;
}

export function validateInstitution(x: InstitutionInput): string[] {
  const errors: string[] = [];
  if (!x.name?.trim()) errors.push("name required");
  if (!INSTITUTION_CATEGORIES.some((c) => c.key === x.category)) errors.push("unknown category");
  if (!/^https?:\/\//.test(x.source_url || "")) errors.push("source_url required");
  for (const k of ["official_website", "recruitment_url"] as const) {
    const v = x[k];
    if (v && !/^https?:\/\//.test(v)) errors.push(`${k} must be http(s)`);
  }
  if (x.name?.includes("—")) errors.push("em dash not allowed");
  if (x.category === "state-mda" && !x.state?.trim()) errors.push("state required for state-mda");
  return errors;
}

export function dedupeKey(x: InstitutionInput): string {
  return `${x.category}|${x.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}|${normalizeStateKey(x.state)}`;
}

export interface SlugCollisionReport {
  baseSlugCollisions: Array<{ slug: string; count: number; states: string[]; categories: string[] }>;
  stateAwareCollisions: Array<{ slug: string; count: number; states: string[]; categories: string[] }>;
}

/**
 * Inspects a list of institutions for slug collisions without mutating any record.
 */
export function detectInstitutionSlugCollisions(items: InstitutionInput[]): SlugCollisionReport {
  const byBase = new Map<string, InstitutionInput[]>();
  const byStateAware = new Map<string, InstitutionInput[]>();

  for (const item of items) {
    const b = institutionSlug(item.name);
    const sa = institutionSlug(item.name, item.state);
    byBase.set(b, [...(byBase.get(b) || []), item]);
    byStateAware.set(sa, [...(byStateAware.get(sa) || []), item]);
  }

  const toSummary = (map: Map<string, InstitutionInput[]>) =>
    Array.from(map.entries())
      .filter(([, rows]) => rows.length > 1)
      .map(([slug, rows]) => ({
        slug,
        count: rows.length,
        states: Array.from(new Set(rows.map((r) => String(r.state || "(none)")))),
        categories: Array.from(new Set(rows.map((r) => r.category))),
      }))
      .sort((a, b) => b.count - a.count);

  return {
    baseSlugCollisions: toSummary(byBase),
    stateAwareCollisions: toSummary(byStateAware),
  };
}

export type PublishingTier = "A" | "B" | "C";

const TIER_A_MAJOR_CATEGORIES = new Set([
  "university",
  "hospital",
  "federal-mda",
  "research-specialist",
]);

const TIER_B_VERIFIED_CATEGORIES = new Set([
  "state-mda",
  "federal-mda",
  "university",
  "polytechnic-monotechnic",
  "college-of-education",
  "nursing-health-technology",
  "hospital",
  "research-specialist",
]);

export function publishingTier(x: InstitutionInput & { agency_slug?: string | null }): PublishingTier {
  const name = String(x.name || "").toLowerCase();
  const majorCategory = TIER_A_MAJOR_CATEGORIES.has(x.category);
  const teaching = /teaching hospital|federal medical cent|specialist hospital/.test(name);
  const hasGeoOrFederalScope = Boolean(
    x.state || x.category === "federal-mda" || x.category === "research-specialist",
  );

  if (
    x.agency_slug ||
    (majorCategory && x.official_website && hasGeoOrFederalScope) ||
    (teaching && x.official_website)
  ) {
    return "A";
  }

  if (
    x.source_url &&
    hasGeoOrFederalScope &&
    (x.official_website || TIER_B_VERIFIED_CATEGORIES.has(x.category))
  ) {
    return "B";
  }

  return "C";
}

export const TIER_LABELS = {
  A: "Tier A: publish substantial page first",
  B: "Tier B: verified, publish later",
  C: "Tier C: needs more research",
} as const;
