/**
 * DB-only logo presence check (cutover stage 3, 24 Dec 2026).
 * An agency has a genuine logo only when its database row carries a
 * logo URL that is not a Clearbit placeholder. The old code registry
 * of local logo files no longer counts.
 */
export function agencyLogoIsInitialsFallback(
  _acronym: string | null | undefined,
  logoUrl: string | null | undefined,
): boolean {
  const url = (logoUrl || "").trim();
  return !url || url.includes("logo.clearbit.com");
}
