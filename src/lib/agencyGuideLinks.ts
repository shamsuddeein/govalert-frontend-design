export interface AgencyGuideLink {
  slug: string;
  label: string;
}

/**
 * SEO P0 internal links (2026-12-25). These three agency status hubs are
 * DB-driven and currently carry empty guideLinks, so the checked guide for
 * each agency is prepended in code. Existing DB guide links are preserved
 * after it and duplicates by slug are removed, so an admin can later move
 * the same link into the status hub without creating a duplicate.
 */
export const AGENCY_P0_GUIDE_LINKS: Record<string, AgencyGuideLink> = {
  cdcfib: {
    slug: "cdcfib-documentation-starts-29-december-2026",
    label: "CDCFIB documentation starts 29 December: check your offer and book",
  },
  nda: {
    slug: "nda-postgraduate-admission-2027-2028-programmes-fee-how-to-apply",
    label: "NDA Postgraduate Admission 2027/2028: programmes, ₦15,000 fee and how to apply",
  },
  inec: {
    slug: "inec-ad-hoc-staff-training-shortlist-status-2026",
    label: "INEC ad hoc staff training and shortlist status",
  },
};

export function withAgencyP0GuideLink(
  agencySlug: string | null | undefined,
  existing: AgencyGuideLink[] | null | undefined,
): AgencyGuideLink[] {
  const rest = Array.isArray(existing) ? existing : [];
  const p0 = AGENCY_P0_GUIDE_LINKS[String(agencySlug || "").trim().toLowerCase()];
  if (!p0) return rest;
  return [p0, ...rest.filter((guide) => guide.slug !== p0.slug)];
}
