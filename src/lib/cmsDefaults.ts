import { SITE_SELF_DESCRIPTION } from "./siteCopy";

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
 * Rejects `javascript:`, `data:`, `vbscript:`, protocol-relative `//`, and non-http schemes.
 */
export function isSafeCmsLinkUrl(raw: string, allowExternal = true): boolean {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("//")) return false;
  if (trimmed.startsWith("/")) {
    return !/[\s\r\n<>"]/.test(trimmed);
  }
  if (!allowExternal) return false;
  if (/^mailto:[^\s<>]+@[^\s<>]+\.[^\s<>]+$/i.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const DEFAULT_SITE_CHROME: CmsPageRecord<CmsSiteChromeContent> = {
  pageKey: "site_chrome",
  pageType: "navigation",
  routePath: "/",
  navLabel: "Navigation & Footer",
  eyebrow: "Global Site Chrome",
  headline: "Header Navigation & Footer",
  subtitle: "Primary header links, mobile support links, and footer directory columns.",
  seoTitle: "",
  seoDescription: "",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    primaryLinks: [
      { label: "Home", to: "/" },
      { label: "Jobs", to: "/jobs" },
      { label: "Agencies", to: "/agencies" },
      { label: "Institutions", to: "/institutions" },
      { label: "Verification", to: "/verification" },
      { label: "About", to: "/about" },
      { label: "Blog", to: "/blog" },
    ],
    mobileSearchLabel: "Search jobs",
    mobileSupportHeading: "Support & Legal",
    mobileSupportLinks: [
      { label: "Telegram Alerts", to: "/telegram" },
      { label: "Contact", to: "/contact" },
      { label: "FAQ", to: "/faq" },
      { label: "Privacy Policy", to: "/privacy" },
      { label: "Terms of Service", to: "/terms" },
    ],
    footerTagline: SITE_SELF_DESCRIPTION,
    footerColumns: [
      {
        heading: "Directory",
        links: [
          { label: "Latest jobs", to: "/jobs" },
          { label: "University jobs", to: "/university-jobs" },
          { label: "Healthcare jobs", to: "/healthcare-jobs" },
          { label: "Search jobs", to: "/search" },
          { label: "Agencies", to: "/agencies" },
          { label: "Telegram alerts", to: "/telegram" },
        ],
      },
      {
        heading: "Guides & Safety",
        links: [
          { label: "Guides", to: "/blog" },
          { label: "How to know a job is real", to: "/verification" },
          { label: "FAQ", to: "/faq" },
          { label: "Contact", to: "/contact" },
        ],
      },
      {
        heading: "About",
        links: [
          { label: "About RecruitmentAlert", to: "/about" },
          { label: "Privacy Policy", to: "/privacy" },
          { label: "Terms of Service", to: "/terms" },
        ],
      },
    ],
    footerCopyrightLabel: "RecruitmentAlert. All rights reserved.",
    footerLogoDisclaimer:
      "Logos only help you recognise the agency. They don't mean the agency supports us.",
  },
};

export const DEFAULT_HOME_PAGE: CmsPageRecord<CmsHomeContent> = {
  pageKey: "home",
  pageType: "homepage",
  routePath: "/",
  navLabel: "Homepage",
  eyebrow: SITE_SELF_DESCRIPTION,
  headline: "Your Gateway to Nigerian Government Job Opportunities",
  subtitle:
    "Federal, state and university jobs that are really open, plus a few private employers we have checked.",
  seoTitle: "Government Jobs in Nigeria 2026 | RecruitmentAlert",
  seoDescription:
    "Latest Nigerian government, university and healthcare recruitment with real closing dates. Read each advert, then apply only on the employer official page.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    heroEyebrow: SITE_SELF_DESCRIPTION,
    heroTitle: "Your Gateway to Nigerian Government Job Opportunities",
    heroSubtitle:
      "Federal, state and university jobs that are really open, plus a few private employers we have checked.",
    primaryCtaLabel: "Browse open jobs",
    primaryCtaTo: "/jobs",
    secondaryLinks: [
      { label: "Agency portals", to: "/agencies" },
      { label: "University jobs", to: "/university-jobs" },
      { label: "Healthcare jobs", to: "/healthcare-jobs" },
      { label: "Telegram alerts", to: "/telegram" },
    ],
    searchPlaceholder: "Search jobs, agency",
    portalsLabel: "Official agency portals",
    popularAgencyPortals: [
      { label: "NNPC", slug: "nnpc" },
      { label: "Customs", slug: "ncs" },
      { label: "NDA", slug: "nda" },
      { label: "EFCC", slug: "efcc" },
      { label: "Police", slug: "npf" },
      { label: "CBN", slug: "cbn" },
      { label: "NRS", slug: "nrs" },
      { label: "Immigration", slug: "nis" },
    ],
    agenciesBoxTitle: "Government agencies",
    agenciesBoxItems: [
      { short: "NNPC", label: "NNPC", slug: "nnpc" },
      { short: "NCS", label: "Customs", slug: "ncs" },
      { short: "EFCC", label: "EFCC", slug: "efcc" },
      { short: "NPF", label: "Police", slug: "npf" },
      { short: "CBN", label: "CBN", slug: "cbn" },
      { short: "NIS", label: "Immigration", slug: "nis" },
      { short: "INEC", label: "INEC", slug: "inec" },
      { short: "JAMB", label: "JAMB", slug: "jamb" },
      { short: "FRSC", label: "FRSC", slug: "frsc" },
      { short: "NSCDC", label: "NSCDC", slug: "nscdc" },
      { short: "Army", label: "Army", slug: "army" },
      { short: "Navy", label: "Navy", slug: "navy" },
    ],
    agenciesBoxFooterLabel: "Browse all agencies",
    closingSoonEyebrow: "Deadlines",
    closingSoonTitle: "Closing soon",
    closingSoonSubtitle: "Sorted by closing date. The one closing first is on top.",
    latestJobsEyebrow: "Open now",
    latestJobsTitle: "More open jobs",
    latestJobsSubtitle: "Jobs closing soonest are shown above.",
    latestJobsSortHint: "Sorted by closing date. The one closing first is on top.",
    guidesEyebrow: "Guides",
    guidesTitle: "Portals and scam checks",
    guidesAllLabel: "All guides",
    featuredGuideSlugs: [
      "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
      "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
      "how-to-spot-a-fake-nnpc-recruitment",
    ],
    emailCaptureEyebrow: "Alerts",
    emailCaptureTitle: "Sign up for job alerts",
    emailCaptureSubtitle:
      "Create a free account to save your alerts. Email sending has not started yet; Telegram alerts continue.",
    freeNoticeStrong: "Government recruitment in Nigeria is free.",
    freeNoticeDetail: "Do not pay anybody for a form, a shortlist, or a slot.",
    freeNoticeGuideLabel: "Why government jobs are free",
    freeNoticeGuideSlug: "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
    freeNoticeReportLabel: "Report a fake portal",
  },
};

export const DEFAULT_FAQ_PAGE: CmsPageRecord<CmsFaqContent> = {
  pageKey: "faq",
  pageType: "faq",
  routePath: "/faq",
  navLabel: "FAQ",
  eyebrow: "FAQ",
  headline: "Frequently Asked Questions",
  subtitle: "Simple answers about how RecruitmentAlert works and how to avoid scams.",
  seoTitle: "Frequently Asked Questions | RecruitmentAlert",
  seoDescription:
    "Answers about RecruitmentAlert | official sources, closing dates, and how to spot recruitment scams.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    searchPlaceholder: "Search questions (e.g., fees, closing dates, Telegram)...",
    telegramCtaLabel: "Join Telegram channel",
    telegramCtaUrl: "https://t.me/RecruitmentAlertch",
    jobsCtaLabel: "Browse job openings",
    jobsCtaTo: "/jobs",
    faqs: [
      {
        q: "What is RecruitmentAlert?",
        a: SITE_SELF_DESCRIPTION,
      },
      {
        q: "How do you check that a portal is real?",
        a: "We match each advert against the employer's real domain (like .gov.ng or .edu.ng), not a look-alike site. The application link must lead to the employer's own page and never to a site asking for money.",
      },
      {
        q: "Is RecruitmentAlert part of the Federal Government?",
        a: "No. We are not part of the Federal Government, FCSC, or any agency hiring here. We just share job information. That is all.",
      },
      {
        q: "Do I pay to apply for listed jobs?",
        a: "No. Government recruitment is free. If anybody asks you to pay for a form, CBT slot, medical check, or appointment letter, it is a scam. Walk away.",
      },
      {
        q: "How do I get alerts on Telegram?",
        a: "Join the RecruitmentAlert channel on Telegram at t.me/RecruitmentAlertch. Every new job is posted there and on this site.",
      },
      {
        q: "Where do I actually apply?",
        a: "On the employer's own site, email, or office linked from the job page. We do not collect applications ourselves. If a job is email-only or paper-only, the job page says so plainly.",
      },
      {
        q: "How do closing dates work on this site?",
        a: "Each job shows the real closing date from the employer's advert, counted from the date the advert was published in Nigeria time (Africa/Lagos), never from the day we posted it. When an advert is not clear about its closing date, we say so.",
      },
      {
        q: "What does a closed listing mean?",
        a: "The closing date has passed. We leave it up so you can still see it. You cannot apply.",
      },
      {
        q: "Someone asked me to pay for a form or a slot. What should I do?",
        a: "Do not pay anybody. Government recruitment is free. Report the fake link on our contact page so we can warn others.",
        hasContactLink: true,
      },
      {
        q: "How do I contact RecruitmentAlert or report a fake site?",
        a: "Use the contact page, or email contact@recruitmentalert.com.ng. Send the link and tell us what it asked you to do.",
        hasContactLink: true,
      },
    ],
  },
};

export const DEFAULT_UNIVERSITY_HUB_PAGE: CmsPageRecord<CmsSeoHubContent> = {
  pageKey: "university-jobs",
  pageType: "seo_hub",
  routePath: "/university-jobs",
  navLabel: "University Jobs Hub",
  eyebrow: "University recruitment in Nigeria",
  headline: "University jobs in Nigeria",
  subtitle:
    "Federal and state universities, polytechnics and colleges recruit academic and non-teaching staff at different times. This page brings the open adverts we have checked into one place, with the real closing date on every listing.",
  seoTitle: "University Jobs in Nigeria 2026 | RecruitmentAlert",
  seoDescription:
    "Open university, polytechnic and college recruitment in Nigeria with closing dates, requirements and how to apply. Check each advert before the deadline.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    checksHeading: "Before you apply",
    checks: [
      "Read the rank and department carefully. Professor, Lecturer I and Graduate Assistant do not ask for the same qualifications.",
      "Check whether the advert wants an online form, hard copies, referee reports, or more than one step.",
      "Use the closing date on the advert, not the date a blog or WhatsApp message shared it.",
    ],
    alertKeyword: "university recruitment",
    guideLabel: "Read the CV guide",
    guideSlug: "how-to-write-your-cv-for-nigerian-government-jobs",
  },
};

export const DEFAULT_HEALTHCARE_HUB_PAGE: CmsPageRecord<CmsSeoHubContent> = {
  pageKey: "healthcare-jobs",
  pageType: "seo_hub",
  routePath: "/healthcare-jobs",
  navLabel: "Healthcare Jobs Hub",
  eyebrow: "Healthcare recruitment in Nigeria",
  headline: "Healthcare jobs in Nigeria",
  subtitle:
    "Teaching hospitals, federal medical centres, state hospitals and primary healthcare agencies recruit doctors, nurses, pharmacists, laboratory staff and support workers. This page lists the open adverts we have checked, with the real closing date on every listing.",
  seoTitle: "Healthcare Jobs in Nigeria 2026 | RecruitmentAlert",
  seoDescription:
    "Open hospital, nursing and primary healthcare recruitment in Nigeria with closing dates, requirements and how to apply. Check each advert before the deadline.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    checksHeading: "Before you apply",
    checks: [
      "Check the professional licence or registration the advert asks for before you start.",
      "Confirm the state or local government eligibility rule. Some health adverts are only for indigenes.",
      "Never pay for a form, screening slot or shortlist.",
    ],
    alertKeyword: "healthcare recruitment",
    guideLabel: "Check how to know a job is real",
    guideSlug: "",
  },
};

export const DEFAULT_INSTITUTIONS_HUB_PAGE: CmsPageRecord<CmsSeoHubContent> = {
  pageKey: "institutions",
  pageType: "seo_hub",
  routePath: "/institutions",
  navLabel: "Institutions Directory",
  eyebrow: "Institution database",
  headline: "Nigerian institutions",
  subtitle:
    "Search Nigerian universities, polytechnics, colleges of education, nursing and health schools, hospitals, federal and state MDAs and other institutions in one directory. Institutions are listed in the order we are building the database. Recruitment status is unknown unless a verified job is open on RecruitmentAlert, so use this page to find the institution and its official website, then check open jobs before you apply anywhere.",
  seoTitle: "Nigerian Institutions Directory | RecruitmentAlert",
  seoDescription:
    "Search Nigerian universities, polytechnics, colleges, hospitals, MDAs and other institutions in one directory.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    checks: [],
    alertKeyword: "",
    guideLabel: "",
    guideSlug: "",
    nextSteps: [
      { label: "See open jobs", to: "/jobs" },
      { label: "Browse agencies", to: "/agencies" },
      { label: "Get alerts on Telegram", to: "https://t.me/RecruitmentAlertch", external: true },
    ],
  },
};

export const DEFAULT_ABOUT_PAGE: CmsPageRecord<CmsStandardPageContent> = {
  pageKey: "about",
  pageType: "page",
  routePath: "/about",
  navLabel: "About",
  eyebrow: "About",
  headline: "About RecruitmentAlert",
  subtitle: SITE_SELF_DESCRIPTION,
  seoTitle: "About RecruitmentAlert",
  seoDescription: SITE_SELF_DESCRIPTION,
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    sections: [
      {
        heading: "What we do",
        paragraphs: [
          "We find government and university jobs, check them on the employer's own website, then post them with the real closing date.",
        ],
        linkLabel: "How to know a job here is real",
        linkTo: "/verification",
      },
      {
        heading: "Why it matters",
        paragraphs: [
          "Fake job websites copy government logos, invent deadlines, and ask applicants to pay for forms or screening pins. Official government recruitment in Nigeria is free. Every job here links to the employer's own page so you can check it yourself before spending time or money.",
          "Nothing here is posted on a rumour.",
        ],
        note: "Logos only help you recognise the agency. They don't mean the agency supports us.",
      },
      {
        heading: "Who runs it",
        paragraphs: [
          "RecruitmentAlert was started by Shamsuddeen Yusuf, a developer in Kaduna who saw too many job seekers lose money to fake recruitment sites. We are not part of the Federal Government, FCSC, or any agency hiring here.",
        ],
        linkLabel: "Shamsuddeen Yusuf profile",
        linkTo: "/shamsuddeen",
      },
    ],
    calloutBody:
      "Need to report a fake portal, flag a broken link, or ask a question? Use the Contact page or email contact@recruitmentalert.com.ng.",
    primaryCtaLabel: "Browse latest job openings",
    primaryCtaTo: "/jobs",
  },
};

export const DEFAULT_CONTACT_PAGE: CmsPageRecord<CmsContactContent> = {
  pageKey: "contact",
  pageType: "page",
  routePath: "/contact",
  navLabel: "Contact",
  eyebrow: "Contact",
  headline: "Contact RecruitmentAlert",
  subtitle:
    "Report a fake portal, flag a broken link, or send a question straight from this page. No email app needed.",
  seoTitle: "Contact RecruitmentAlert | Report Fake Portals & Support",
  seoDescription:
    "Contact RecruitmentAlert to report a fake job portal, flag a broken official link, or ask about a recruitment notice.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    supportEmail: "contact@recruitmentalert.com.ng",
    locationLabel: "Kaduna, Nigeria",
    formHeading: "Send a message",
    scamBoxHeading: "Report a fake site",
    scamBoxBody:
      "If you see a WhatsApp broadcast, Facebook post, or SMS pointing to a recruitment site that does not match the agency's real domain, send the link here. Look-alike domains are the biggest trap, and reporting them helps warn other applicants.",
    directContactHeading: "Direct Contact",
    departmentLabels: {
      scam: "Fake portal / scam report",
      uptime: "Broken official link",
      support: "Technical help",
      partnership: "Press & general enquiry",
    },
    subjectPlaceholders: {
      scam: "e.g., Suspicious URL: nnpc-portal.xyz",
      uptime: "e.g., Broken link on UNIZIK listing",
      support: "e.g., Account sign-in or alert help",
      partnership: "e.g., Media or institutional enquiry",
    },
  },
};

export const DEFAULT_VERIFICATION_PAGE: CmsPageRecord<CmsVerificationContent> = {
  pageKey: "verification",
  pageType: "page",
  routePath: "/verification",
  navLabel: "Verification Guide",
  eyebrow: "Checks",
  headline: "How to know a job here is real",
  subtitle:
    "Do not trust any website blindly, including ours. Each job shows where we found it and the real closing date so you can confirm it yourself before you apply.",
  seoTitle: "How to Know a Job Here Is Real | RecruitmentAlert",
  seoDescription:
    "Each job shows where we found it and the real closing date. Four simple checks before you apply.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    checksHeading: "Four things to check before you apply",
    applicantChecks: [
      {
        title: "Check the web address first",
        detail:
          "Match the link against the agency's real .gov.ng, .edu.ng, or official company address in our Agency Directory. Watch out for extra hyphens, .online or .site domains, and blog links.",
      },
      {
        title: "Check the closing date on the original advert",
        detail:
          "Closing dates here are counted from the employer's own publication date in Nigeria time (Africa/Lagos). If an advert is unclear about its deadline, we say the exact date is unconfirmed.",
      },
      {
        title: "Never pay for a government job form or shortlist",
        detail:
          "Official Nigerian government recruitment is free. Any request to pay into a personal account, buy a PIN, or pay for a shortlist is a scam.",
      },
      {
        title: "Only fill a Google Form if you found it on the employer's own site",
        detail:
          "A few Nigerian universities link a Google Form from their .edu.ng site, while scammers share standalone forms on WhatsApp. Always confirm the form on the employer's website first.",
      },
    ],
    glossaryHeading: "What the labels mean",
    glossaryIntro:
      "RecruitmentAlert is independent and not a government agency. When a private university or private company is listed, it is clearly marked.",
    glossaryItems: [
      {
        status: "verified",
        description:
          "Open now. Checked on the employer's own website, with the closing date from the advert.",
      },
      {
        status: "likely",
        description:
          "It looks real, but we have not confirmed it on the employer's own site yet. Check there before you apply.",
      },
      {
        status: "unknown",
        description: "We are still checking this one.",
      },
      {
        status: "closed",
        description: "We leave it up so you can still see it. You cannot apply.",
      },
      {
        status: "new",
        description: "New Opening in filters. Recently added and open.",
      },
      {
        status: "urgent",
        description:
          "Closing Soon in filters. Deadline is near; red means today or tomorrow.",
      },
    ],
    glossaryFootnote: "Confirmed Source in filters means Open above: checked on employer site.",
    ctas: [
      { label: "Browse open jobs", to: "/jobs" },
      { label: "Official agency portals", to: "/agencies" },
      { label: "Report a fake portal", to: "/contact" },
    ],
  },
};

export const DEFAULT_TELEGRAM_PAGE: CmsPageRecord<CmsTelegramContent> = {
  pageKey: "telegram",
  pageType: "page",
  routePath: "/telegram",
  navLabel: "Telegram Alerts",
  eyebrow: "Telegram Alerts",
  headline: "RecruitmentAlert on Telegram",
  subtitle: "Check the username well. Fake channels copy our name and ask for money.",
  seoTitle: "RecruitmentAlert on Telegram",
  seoDescription:
    "Join @RecruitmentAlertch for job alerts. Check the username well, fake channels copy our name and ask for money.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    independenceNoticeStrong: "Not a government site:",
    independenceNoticeText:
      "RecruitmentAlert is independent. We are not part of the Federal Government, FCSC, or any agency hiring here.",
    channelBadge: "Verified Channel",
    channelHandle: "@RecruitmentAlertch",
    channelCardTitle: "Alert Broadcast Channel",
    channelCardDescription:
      "Every new alert is posted to @RecruitmentAlertch with its closing date and link back to the listing page. The channel only posts alerts and does not reply to messages.",
    channelCtaLabel: "Join @RecruitmentAlertch",
    channelUrl: "https://t.me/RecruitmentAlertch",
    warningTitle: "Do not pay anybody",
    warningBodyPrefix:
      "We will never message you first to ask for money. To ask a question or report a fake Telegram channel, use the",
    warningContactLabel: "Contact page",
  },
};

export const DEFAULT_PRIVACY_PAGE: CmsPageRecord<CmsPrivacyContent> = {
  pageKey: "privacy",
  pageType: "page",
  routePath: "/privacy",
  navLabel: "Privacy Policy",
  eyebrow: "NDPA 2023 & NDPR Compliance",
  headline: "Privacy Policy",
  subtitle:
    "Last Updated: December 16, 2026 · Compliant with the Nigeria Data Protection Act (NDPA 2023) & NDPR 2019.",
  seoTitle: "Privacy Policy | RecruitmentAlert",
  seoDescription: SITE_SELF_DESCRIPTION,
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    introHeading: "1. Your privacy",
    introParagraphs: [
      `${SITE_SELF_DESCRIPTION} RecruitmentAlert.com.ng is run by Shamsuddeen Yusuf in Kaduna, Nigeria.`,
      "This page explains what personal data we collect, why we collect it, how long we keep it, and your rights under the Nigeria Data Protection Act 2023 (NDPA 2023) and the Nigeria Data Protection Regulation (NDPR 2019).",
    ],
    collectHeading: "2. What we collect & why",
    collectIntro:
      "We collect only what we need to send you alerts and save your jobs. We never sell or rent your personal data.",
    collectTableRows: [
      {
        dataCollected:
          "Account Details (Full Name, Email Address, optional Phone Number, Google Sign-In ID)",
        purpose:
          "Account authentication, profile display, password recovery, and alert delivery",
        lawfulBasis: "Contract (s.25(1)(b)(i))",
        retentionPeriod:
          "Until you delete your account in Dashboard Settings or request erasure by email (processed within 7 business days)",
      },
      {
        dataCollected: "Saved Jobs, Keyword Watchers & In-App Notifications",
        purpose:
          "Bookmarking openings and alerting you when matching roles are published",
        lawfulBasis: "Consent & Contract (s.25(1)(a)-(b))",
        retentionPeriod:
          "Until you remove them in your dashboard, click unsubscribe, or delete your account",
      },
      {
        dataCollected: "Browser Web Push Subscriptions",
        purpose:
          "Delivering optional browser push notifications when you explicitly opt in",
        lawfulBasis: "Consent (s.25(1)(a))",
        retentionPeriod:
          "Until you disable push notifications in browser or Dashboard Settings",
      },
      {
        dataCollected:
          "Website Analytics (pages viewed, traffic source, device type, and actions such as Apply, Telegram, sign-up, alert and institution filter clicks)",
        purpose:
          "Counting visitors and improving the site. Analytics events do not include your name, email, phone, password, or alert keyword.",
        lawfulBasis: "Legitimate Interest (s.25(1)(b)(v))",
        retentionPeriod:
          "Kept in aggregate analytics reports under the provider retention settings",
      },
      {
        dataCollected: "IP Address & Security Logs",
        purpose: "Abuse prevention, rate-limiting, and keeping the site running safely",
        lawfulBasis: "Legitimate Interest (s.25(1)(b)(v))",
        retentionPeriod:
          "Short-lived in-memory rate-limit counters; hosting request logs follow provider retention",
      },
    ],
    rightsHeading: "3. Your Rights as a Data Subject",
    rightsIntro:
      "Under Part VI of the Nigeria Data Protection Act 2023, you have the following rights regarding your personal data:",
    rightsItems: [
      {
        label: "Right to Access & Data Portability:",
        detail:
          "Download a JSON copy of your account profile, saved jobs, keyword watchers, and notifications anytime from Dashboard Settings, or request a copy by email.",
      },
      {
        label: "Right to Rectification:",
        detail:
          "Update your name and phone number directly in Dashboard Settings or ask us to correct inaccurate records.",
      },
      {
        label: "Right to Erasure (Deletion):",
        detail:
          "Permanently delete your account and associated records directly in Dashboard Settings, or email us for manual erasure within 7 business days.",
      },
      {
        label: "Right to Withdraw Consent:",
        detail:
          "Every keyword alert email includes a one-click unsubscribe link, and you can remove keyword alerts or browser push subscriptions anytime.",
      },
      {
        label: "Right to Object:",
        detail:
          "You can object to processing based on legitimate interests by contacting us.",
      },
    ],
    infrastructureHeading: "4. Third-Party Infrastructure & Security",
    infrastructureIntro:
      "We do not share, rent, or sell your personal data to marketers. We use the services below only to run the site and send alerts:",
    infrastructureItems: [
      {
        label: "HTTPS Encryption:",
        detail: "All traffic between your browser and our servers is encrypted over HTTPS.",
      },
      {
        label: "Vercel & Turso (libSQL):",
        detail: "Web hosting, serverless API execution, and encrypted database storage.",
      },
      {
        label: "Vercel Web Analytics and Speed Insights:",
        detail:
          "Privacy-focused visitor counts, traffic sources, page performance, and the action events listed above.",
      },
      {
        label: "Google Analytics 4:",
        detail:
          "Visitor and traffic-source measurement, including page views and action events such as Apply, Telegram and sign-up clicks. IP anonymisation is enabled in our setup and personal details are not sent in events. Our admin dashboard also keeps first-party event counts for 180 days using hashed anonymous visitor and session IDs, page path, source and action type. Raw IP addresses are not stored in that table.",
      },
      {
        label: "Resend:",
        detail:
          "Transactional email delivery for keyword alerts, password resets, and contact reports.",
      },
      {
        label: "Google Identity Services:",
        detail:
          'Optional "Sign in with Google" authentication when you choose that sign-in method.',
      },
      {
        label: "Telegram:",
        detail: "Public broadcast channel (@RecruitmentAlertch) for job alerts.",
      },
    ],
    controllerFooterNote:
      "Data Controller: Shamsuddeen Yusuf (RecruitmentAlert, Kaduna, Nigeria). For privacy enquiries, email contact@recruitmentalert.com.ng or use our Contact page.",
  },
};

export const DEFAULT_TERMS_PAGE: CmsPageRecord<CmsTermsContent> = {
  pageKey: "terms",
  pageType: "page",
  routePath: "/terms",
  navLabel: "Terms of Service",
  eyebrow: "Legal Agreement",
  headline: "Terms of Service",
  subtitle:
    "Last Updated: December 15, 2026 · Terms governing the use of RecruitmentAlert (recruitmentalert.com.ng).",
  seoTitle: "Terms of Service | RecruitmentAlert",
  seoDescription: SITE_SELF_DESCRIPTION,
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    warningHeading: "Do not pay anybody",
    warningBodyStrong: "Government recruitment in Nigeria is free.",
    warningBodyRest:
      "Real federal and state agencies do not ask for money, scratch cards, or bank transfers for job forms or shortlists. RecruitmentAlert will never ask you to pay to see or apply for a job.",
    sections: [
      {
        heading: "1. Not a government site",
        body: `${SITE_SELF_DESCRIPTION} We are not part of the Federal Government, FCSC, or any agency hiring here. Logos only help you recognise the agency. They don't mean the agency supports us.`,
      },
      {
        heading: "2. Check the employer's own advert",
        body: "We check every advert on the employer's own website before posting it. Even so:",
        bullets: [
          "We do not run or control any employer's recruitment.",
          "Always check the employer's own website before you enter your details, check the web address carefully in your browser.",
          "Closing dates, positions, and requirements are set by the hiring organisation and can change at any time.",
        ],
      },
      {
        heading: "3. Acceptable Use Policy",
        body: "You agree to use RecruitmentAlert for legitimate job discovery and research. You must not:",
        bullets: [
          "Attempt to scrape, overload, or compromise our alert distribution system.",
          "Use automated bots or scripts to query our public APIs beyond reasonable rate limits.",
          "Impersonate RecruitmentAlert staff or distribute fraudulent recruitment alerts.",
        ],
      },
      {
        heading: "4. Limitation of Liability",
        body: 'RecruitmentAlert provides recruitment summaries "as is" without warranties of any kind. In no event shall RecruitmentAlert or its operators be liable for any decision made or action taken by an applicant in reliance upon external websites or employer notices.',
      },
    ],
    questionsHeading: "5. Questions Regarding Terms of Service",
    supportEmail: "contact@recruitmentalert.com.ng",
    privacyLinkLabel: "Read the Privacy Policy",
  },
};

export const DEFAULT_FOUNDER_PAGE: CmsPageRecord<CmsFounderContent> = {
  pageKey: "shamsuddeen",
  pageType: "page",
  routePath: "/shamsuddeen",
  navLabel: "Founder Profile",
  eyebrow: "Founder, RecruitmentAlert",
  headline: "Shamsuddeen Yusuf",
  subtitle: "Full stack developer based in Kaduna, Nigeria.",
  seoTitle: "Shamsuddeen Yusuf | Founder, RecruitmentAlert",
  seoDescription:
    "Full stack developer based in Kaduna, Nigeria, and founder of RecruitmentAlert.",
  isActive: true,
  checkedDate: "2026-12-16",
  content: {
    paragraphs: [
      "Shamsuddeen Yusuf is a full stack developer based in Kaduna, Nigeria. He is completing an HND in Software & Web Development at Kaduna Polytechnic and builds web applications, and backend services.",
      "He built RecruitmentAlert, an independent service that posts Nigerian federal and state recruitment alerts, each linked to its official source. He also built the Telegram channel (@RecruitmentAlertch).",
      "He works with Python, Django, TypeScript, React, TanStack Router, SQLite/PostgreSQL.",
    ],
    connectHeading: "Connect",
    supportEmail: "contact@recruitmentalert.com.ng",
    githubUrl: "https://github.com/shamsuddeein",
    xUrl: "https://x.com/shamsuddeein",
    linkedinUrl: "https://linkedin.com/in/shamsuddeiin",
    instagramUrl: "https://instagram.com/devdeein",
    footerSectionHeading: "RecruitmentAlert",
    footerSectionIntro:
      "RecruitmentAlert posts Nigerian federal and state recruitment alerts, each linked to its official source.",
    footerLinks: [
      { to: "/jobs", label: "See open jobs" },
      { to: "/agencies", label: "Agency recruitment status" },
      { to: "/telegram", label: "Telegram alerts" },
      { to: "/blog", label: "Guides: how to apply, and how to avoid scams" },
      { to: "/about", label: "About RecruitmentAlert" },
    ],
  },
};

export const ALL_DEFAULT_CMS_PAGES: readonly CmsPageRecord<object>[] = [
  DEFAULT_SITE_CHROME,
  DEFAULT_HOME_PAGE,
  DEFAULT_FAQ_PAGE,
  DEFAULT_UNIVERSITY_HUB_PAGE,
  DEFAULT_HEALTHCARE_HUB_PAGE,
  DEFAULT_INSTITUTIONS_HUB_PAGE,
  DEFAULT_ABOUT_PAGE,
  DEFAULT_CONTACT_PAGE,
  DEFAULT_VERIFICATION_PAGE,
  DEFAULT_TELEGRAM_PAGE,
  DEFAULT_PRIVACY_PAGE,
  DEFAULT_TERMS_PAGE,
  DEFAULT_FOUNDER_PAGE,
];

const DEFAULT_CMS_BY_KEY = new Map<string, CmsPageRecord<object>>(
  ALL_DEFAULT_CMS_PAGES.map((p) => [p.pageKey, p]),
);

export function getDefaultCmsPage<T extends object = Record<string, unknown>>(
  pageKey: string,
): CmsPageRecord<T> | null {
  const normalized = String(pageKey || "").trim().toLowerCase();
  const found = DEFAULT_CMS_BY_KEY.get(normalized);
  if (!found) return null;
  return {
    ...found,
    content: JSON.parse(JSON.stringify(found.content)) as T,
  };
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

export function mergeCmsPageWithFallback<T extends object = Record<string, unknown>>(
  pageKey: string,
  rawDb: Record<string, unknown> | null | undefined,
): CmsPageRecord<T> | null {
  const base = getDefaultCmsPage<T>(pageKey);
  if (!base && !rawDb) return null;

  if (!rawDb) {
    return base;
  }

  // If DB exists and is explicitly deactivated, respect deactivation only for
  // secondary content — callers still check `isActive` cleanly.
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
    ...(base?.content ?? {}),
    ...rawContent,
  } as T;

  return {
    id: typeof rawDb.id === "number" ? rawDb.id : undefined,
    pageKey: String(rawDb.pageKey ?? rawDb.page_key ?? base?.pageKey ?? pageKey),
    pageType: (String(rawDb.pageType ?? rawDb.page_type ?? base?.pageType ?? "page") as CmsPageType),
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
