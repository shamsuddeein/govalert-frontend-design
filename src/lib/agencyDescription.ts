/**
 * Agency description for public pages after Phase 5 cutover stage 2
 * (24 Dec 2026): the database row is the source of truth. The static
 * profile registry (agencyProfiles.ts) is now seed/backfill source only
 * and is no longer consulted at runtime. Verified before removal: of 74
 * live agencies, runtime text differed from DB for exactly one row
 * (Zamfara, templated), backfilled by the v13 marker in the same deploy.
 */
export function agencyDescription(input: {
  slug?: string | null;
  name?: string | null;
  acronym?: string | null;
  category?: string | null;
  description?: string | null;
}): string {
  const dbDesc = String(input.description || "").trim();
  if (dbDesc && !/^official nigerian government institution\.?$/i.test(dbDesc)) {
    return dbDesc;
  }
  const name = String(input.name || input.acronym || "This organisation").trim();
  const cat = String(input.category || "").trim();
  return `${name}${cat ? ` (${cat})` : ""}. Open jobs and closing dates are posted here when announced.`;
}
