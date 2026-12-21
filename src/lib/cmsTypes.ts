export type CmsPageType = "navigation" | "homepage" | "faq" | "seo_hub" | "page";

export interface CmsLinkItem {
  label: string;
  to: string;
  external?: boolean;
}

export interface CmsFooterColumn {
  heading: string;
  links: CmsLinkItem[];
}

export interface CmsSiteChromeContent {
  primaryLinks: CmsLinkItem[];
  mobileSearchLabel: string;
  mobileSupportHeading: string;
  mobileSupportLinks: CmsLinkItem[];
  footerTagline: string;
  footerColumns: CmsFooterColumn[];
  footerCopyrightLabel: string;
  footerLogoDisclaimer: string;
}

export interface CmsAgencyLogoShowcaseItem {
  short: string;
  label: string;
  slug: string;
}

export interface CmsHomeContent {
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  primaryCtaLabel: string;
  primaryCtaTo: string;
  secondaryLinks: CmsLinkItem[];
  searchPlaceholder: string;
  portalsLabel: string;
  popularAgencyPortals: Array<{ label: string; slug: string }>;
  agenciesBoxTitle: string;
  agenciesBoxItems: CmsAgencyLogoShowcaseItem[];
  agenciesBoxFooterLabel: string;
  closingSoonEyebrow: string;
  closingSoonTitle: string;
  closingSoonSubtitle: string;
  latestJobsEyebrow: string;
  latestJobsTitle: string;
  latestJobsSubtitle: string;
  latestJobsSortHint: string;
  guidesEyebrow: string;
  guidesTitle: string;
  guidesAllLabel: string;
  featuredGuideSlugs: string[];
  emailCaptureEyebrow: string;
  emailCaptureTitle: string;
  emailCaptureSubtitle: string;
  freeNoticeStrong: string;
  freeNoticeDetail: string;
  freeNoticeGuideLabel: string;
  freeNoticeGuideSlug: string;
  freeNoticeReportLabel: string;
  introTitle?: string;
  introBody?: string;
  homeFaqs?: CmsFaqItem[];
}

export interface CmsFaqItem {
  q: string;
  a: string;
  hasContactLink?: boolean;
}

export interface CmsFaqContent {
  faqs: CmsFaqItem[];
  searchPlaceholder: string;
  telegramCtaLabel: string;
  telegramCtaUrl: string;
  jobsCtaLabel: string;
  jobsCtaTo: string;
}

export interface CmsSeoHubContent {
  checksHeading?: string;
  checks: string[];
  alertKeyword: string;
  alertHeading?: string;
  alertIntro?: string;
  guideLabel: string;
  guideSlug: string;
  nextSteps?: CmsLinkItem[];
}

export interface CmsVerificationCheck {
  title: string;
  detail: string;
}

export interface CmsStatusLabelGlossaryItem {
  status: "verified" | "likely" | "unknown" | "closed" | "new" | "urgent";
  description: string;
}

export interface CmsVerificationContent {
  checksHeading: string;
  applicantChecks: CmsVerificationCheck[];
  glossaryHeading: string;
  glossaryIntro: string;
  glossaryItems: CmsStatusLabelGlossaryItem[];
  glossaryFootnote: string;
  ctas: CmsLinkItem[];
}

export interface CmsTelegramContent {
  independenceNoticeStrong: string;
  independenceNoticeText: string;
  channelBadge: string;
  channelHandle: string;
  channelCardTitle: string;
  channelCardDescription: string;
  channelCtaLabel: string;
  channelUrl: string;
  warningTitle: string;
  warningBodyPrefix: string;
  warningContactLabel: string;
}

export interface CmsTextSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  linkLabel?: string;
  linkTo?: string;
  note?: string;
}

export interface CmsStandardPageContent {
  sections: CmsTextSection[];
  calloutHeading?: string;
  calloutBody?: string;
  primaryCtaLabel?: string;
  primaryCtaTo?: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
}

export interface CmsContactContent {
  supportEmail: string;
  locationLabel: string;
  formHeading: string;
  scamBoxHeading: string;
  scamBoxBody: string;
  directContactHeading: string;
  departmentLabels: Record<string, string>;
  subjectPlaceholders: Record<string, string>;
}

export interface CmsPrivacyTableRow {
  dataCollected: string;
  purpose: string;
  lawfulBasis: string;
  retentionPeriod: string;
}

export interface CmsPrivacyContent {
  introHeading: string;
  introParagraphs: string[];
  collectHeading: string;
  collectIntro: string;
  collectTableRows: CmsPrivacyTableRow[];
  rightsHeading: string;
  rightsIntro: string;
  rightsItems: Array<{ label: string; detail: string }>;
  infrastructureHeading: string;
  infrastructureIntro: string;
  infrastructureItems: Array<{ label: string; detail: string }>;
  controllerFooterNote: string;
}

export interface CmsTermsSection {
  heading: string;
  body: string;
  bullets?: string[];
}

export interface CmsTermsContent {
  warningHeading: string;
  warningBodyStrong: string;
  warningBodyRest: string;
  sections: CmsTermsSection[];
  questionsHeading: string;
  supportEmail: string;
  privacyLinkLabel: string;
}

export interface CmsFounderContent {
  paragraphs: string[];
  connectHeading: string;
  supportEmail: string;
  githubUrl: string;
  xUrl: string;
  linkedinUrl: string;
  instagramUrl: string;
  footerSectionHeading: string;
  footerSectionIntro: string;
  footerLinks: CmsLinkItem[];
}

export type CmsPageRecord<T = Record<string, unknown>> = {
  id?: number;
  pageKey: string;
  pageType: CmsPageType;
  routePath: string;
  navLabel: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  seoTitle: string;
  seoDescription: string;
  content: T;
  isActive: boolean;
  checkedDate: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
};

/**
 * Allows only internal `/...` paths or safe `https://` / `mailto:` links for CMS navigation/CTA items.
 * Rejects backslashes (`\`, `/\evil`), protocol-relative (`//`), `javascript:`, `data:`, `vbscript:`, and control chars.
 */
export function isSafeCmsLinkUrl(raw: string, allowExternal = true): boolean {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return false;
  if (trimmed.includes("\\") || trimmed.startsWith("//")) return false;
  if (trimmed.startsWith("/")) {
    return !/[\\\s\r\n<>"]/.test(trimmed);
  }
  if (!allowExternal) return false;
  if (/^mailto:[^\s<>\\]+@[^\s<>\\]+\.[^\s<>\\]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeCmsLinkList(
  raw: unknown,
  fallback: CmsLinkItem[],
  allowExternal = true,
): CmsLinkItem[] {
  if (!Array.isArray(raw)) return fallback;
  const cleaned = raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const r = item as Record<string, unknown>;
      const label = String(r.label || "").trim();
      const to = String(r.to || "").trim();
      if (!label || !isSafeCmsLinkUrl(to, allowExternal)) return null;
      const external = r.external !== undefined ? Boolean(r.external) : /^https?:\/\//i.test(to);
      return external ? { label, to, external: true } : { label, to };
    })
    .filter((item): item is CmsLinkItem => item !== null);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function mergeCmsRecordWithBase<T extends object = Record<string, unknown>>(
  base: CmsPageRecord<T> | null,
  pageKey: string,
  rawDb: Record<string, unknown> | null | undefined,
): CmsPageRecord<T> | null {
  if (!base && !rawDb) return null;
  if (!rawDb) {
    return base
      ? {
          ...base,
          content: JSON.parse(JSON.stringify(base.content)) as T,
        }
      : null;
  }

  const rawContent = (() => {
    if (rawDb.content && typeof rawDb.content === "object" && !Array.isArray(rawDb.content)) {
      return rawDb.content as Record<string, unknown>;
    }
    if (typeof rawDb.content_json === "string" && rawDb.content_json.trim()) {
      try {
        const parsed = JSON.parse(rawDb.content_json);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // ignore invalid JSON, fall back to base content
      }
    }
    return {};
  })();

  const mergedContent = {
    ...((base?.content ? JSON.parse(JSON.stringify(base.content)) : {}) as Record<string, unknown>),
    ...rawContent,
  } as T;

  return {
    id: typeof rawDb.id === "number" ? rawDb.id : undefined,
    pageKey: String(rawDb.pageKey ?? rawDb.page_key ?? base?.pageKey ?? pageKey),
    pageType: String(rawDb.pageType ?? rawDb.page_type ?? base?.pageType ?? "page") as CmsPageType,
    routePath: String(rawDb.routePath ?? rawDb.route_path ?? base?.routePath ?? "/"),
    navLabel: String(rawDb.navLabel ?? rawDb.nav_label ?? base?.navLabel ?? ""),
    eyebrow:
      rawDb.eyebrow !== undefined && rawDb.eyebrow !== null
        ? String(rawDb.eyebrow)
        : (base?.eyebrow ?? ""),
    headline:
      rawDb.headline !== undefined && rawDb.headline !== null && String(rawDb.headline).trim()
        ? String(rawDb.headline)
        : (base?.headline ?? ""),
    subtitle:
      rawDb.subtitle !== undefined && rawDb.subtitle !== null
        ? String(rawDb.subtitle)
        : (base?.subtitle ?? ""),
    seoTitle:
      rawDb.seoTitle !== undefined && rawDb.seoTitle !== null
        ? String(rawDb.seoTitle)
        : rawDb.seo_title !== undefined && rawDb.seo_title !== null
          ? String(rawDb.seo_title)
          : (base?.seoTitle ?? ""),
    seoDescription:
      rawDb.seoDescription !== undefined && rawDb.seoDescription !== null
        ? String(rawDb.seoDescription)
        : rawDb.seo_description !== undefined && rawDb.seo_description !== null
          ? String(rawDb.seo_description)
          : (base?.seoDescription ?? ""),
    content: mergedContent,
    isActive:
      rawDb.isActive !== undefined
        ? Boolean(rawDb.isActive)
        : rawDb.is_active !== undefined
          ? Boolean(Number(rawDb.is_active))
          : (base?.isActive ?? true),
    checkedDate: String(rawDb.checkedDate ?? rawDb.checked_date ?? base?.checkedDate ?? ""),
    updatedBy: rawDb.updatedBy
      ? String(rawDb.updatedBy)
      : rawDb.updated_by
        ? String(rawDb.updated_by)
        : base?.updatedBy,
    createdAt: rawDb.createdAt
      ? String(rawDb.createdAt)
      : rawDb.created_at
        ? String(rawDb.created_at)
        : base?.createdAt,
    updatedAt: rawDb.updatedAt
      ? String(rawDb.updatedAt)
      : rawDb.updated_at
        ? String(rawDb.updated_at)
        : base?.updatedAt,
  };
}
