// Genuine official agency logos, self-hosted in public/agencies/.
//
// Each file is the agency's own published logo (sourced from the
// agency's official website; Nigeria Customs Service from the Nigeria
// Trade Hub, a federal government portal, because customs.gov.ng
// blocks automated access), stored as an SVG wrapping the original
// raster so it can live in the repo as text. Shown for identification
// only — these are the agencies' marks, not RecruitmentAlert branding,
// and their presence does not imply endorsement.
//
// PERMANENT RULE — AGENCY LOGO MANAGEMENT (Human Owner, 2026-12-12):
// every agency must carry its genuine official logo wherever one can
// be reliably obtained from the organisation's official website.
// Never substitute generic initials for an available official logo,
// never use random Google images or unofficial branding. If no
// official logo can be verified, the initials tile is a temporary
// fallback only and must be flagged for review (admin warns on it).
// This file + public/agencies/ is the central logo library, reused
// on job pages, agency profiles and listings. Publishing checklist:
// docs/agency-logo-library.md.
//
// Keys are the agency acronym slugified, matching agencies.acronym
// in the database (NCoS -> ncos, FMEnv -> fmenv, Army -> army,
// "Bauchi JSC" -> bauchi-jsc).

const LOCAL_LOGO_SLUGS = new Set([
  "army",
  "asceta",
  // Bauchi State Judicial Service Commission — official site logo
  // (coat of arms) from jsc.bu.gov.ng wp-content/uploads/2025/03/
  // download-2.jpeg, verified via the site's WP API site_logo.
  "bauchi-jsc",
  "cbn",
  "cdcfib",
  "credicorp",
  "dss",
  "efcc",
  "fcsc",
  "ffs",
  "fmard",
  "fmd",
  "fmenv",
  "fmf",
  "fmi",
  "fmj",
  "fmoe",
  "fmoh",
  "fmw",
  "fpe",
  // Fortune University, Magama — official emblem from
  // fortuneuniversity.edu.ng/themes/custom/fortune/images/brand/
  // logo-emblem-160.png (acronym "Fortune University").
  "fortune-university",
  "frsc",
  "fuek",
  "fuhso",
  "icpc",
  "inec",
  "jamb",
  // Kaduna SUBEB — official logo from portal.subeb.kdsg.gov.ng
  // assets/images/kadsubeb-logo.png (wide wordmark).
  "kaduna-subeb",
  "naf",
  "nafdac",
  // NASIMS — no separate NASIMS mark published; genuine official
  // logo of parent agency NSIPA from nsipa.gov.ng
  // (NSIPA-LOGO-MAIN.png), same pattern as OgunTEACh state logo.
  "nasims",
  "navy",
  // Nigerian Breweries Plc — genuine logo from nbplc.com
  // (storage/2021/10/nigerian-breweries-plc.svg), self-hosted as nb.svg.
  "nb",
  "nbte",
  "ncaa",
  "ncc",
  "ncos",
  "ncs",
  "nda",
  "ndlea",
  "nhia",
  "nimasa",
  "nimc",
  "nis",
  "nitda",
  "njc",
  "nmdpra",
  "nnpc",
  "nysc",
  "noh",
  // OgunTEACh — Ogun State official logo from ogunstate.gov.ng/logo.png
  // (state programme; no separate OgunTEACh mark on its portal).
  "ogunteach",
  "npa",
  "npc",
  "npf",
  "nrc",
  "nrs",
  "nscdc",
  "nuc",
  "nuprc",
  "psc",
  "scn",
  "trcn",
  "ubec",
  "uduth",
  "unizik",
]);

export const AGENCY_LOGO_SLUGS: ReadonlySet<string> = LOCAL_LOGO_SLUGS;

// White wordmarks on transparency: invisible on a white tile, so
// these sit on a dark emerald chip instead.
const DARK_CHIP_SLUGS = new Set(["nscdc", "fmoe", "nuc", "aun"]);

// Very wide wordmark logos: squeezed into the normal compact tile
// (1.45x height) they render only a few pixels tall and illegible
// (FPE is 192x23, ~8.3:1; WFP and AUN are wide banners too).
// AgencyLogo gives these a much wider tile so the mark stays readable.
const WIDE_LOGO_SLUGS = new Set([
  "wfp",
  "fpe",
  "aun",
  "kaduna-subeb",
  "nasims",
  "fuek",
  "nbte",
  "nimc",
  "npc",
  "nafdac",
  "fcsc",
  "icpc",
  "nscdc",
  "psc",
  "unicef",
  "ubec",
  "fmj",
  "nrs",
  "unops",
  "uduth",
  "fmoe",
  "fmenv",
  "inec",
  "nitda",
  "cbn",
  "fmoh",
  "nimasa",
]);

// Legacy/alternate acronym aliases that map to a genuine logo in the
// central library so older acronyms (e.g. FIRS -> NRS) never fall back
// to generic initials.
const ACRONYM_SLUG_ALIASES: Record<string, string> = {
  firs: "nrs",
  fmh: "fmoh",
  fme: "fmoe",
  fma: "fmard",
};

export function agencyLogoSlug(acronym: string | null | undefined): string {
  const raw = (acronym || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ACRONYM_SLUG_ALIASES[raw] || raw;
}

export function hasLocalAgencyLogo(
  acronym: string | null | undefined,
): boolean {
  return LOCAL_LOGO_SLUGS.has(agencyLogoSlug(acronym));
}

// True when an agency would render the generic initials tile: no
// admin-maintained logo_url and no genuine logo in the central
// library. Admin surfaces this as a warning — initials are a
// temporary fallback to flag for review, never the finished state.
export function agencyLogoIsInitialsFallback(
  acronym: string | null | undefined,
  logoUrl: string | null | undefined,
): boolean {
  const url = (logoUrl || "").trim();
  if (url && !url.includes("logo.clearbit.com")) return false;
  return !hasLocalAgencyLogo(acronym);
}

export function localAgencyLogoUrl(
  acronym: string | null | undefined,
): string | null {
  const slug = agencyLogoSlug(acronym);
  return LOCAL_LOGO_SLUGS.has(slug) ? `/agencies/${slug}.svg` : null;
}

export function agencyLogoNeedsDarkChip(
  acronym: string | null | undefined,
): boolean {
  return DARK_CHIP_SLUGS.has(agencyLogoSlug(acronym));
}

export function agencyLogoIsWide(
  acronym: string | null | undefined,
): boolean {
  return WIDE_LOGO_SLUGS.has(agencyLogoSlug(acronym));
}
