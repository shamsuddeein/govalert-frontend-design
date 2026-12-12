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
// Keys are the agency acronym lowercased, matching agencies.acronym
// in the database (NCoS -> ncos, FMEnv -> fmenv, Army -> army).

const LOCAL_LOGO_SLUGS = new Set([
  "army",
  "asceta",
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
  "frsc",
  "fuek",
  "fuhso",
  "icpc",
  "inec",
  "jamb",
  "naf",
  "nafdac",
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
  "noh",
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

// White wordmarks on transparency: invisible on a white tile, so
// these sit on a dark emerald chip instead.
const DARK_CHIP_SLUGS = new Set(["nscdc", "fmoe", "nuc"]);

export function agencyLogoSlug(acronym: string | null | undefined): string {
  return (acronym || "").trim().toLowerCase();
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
