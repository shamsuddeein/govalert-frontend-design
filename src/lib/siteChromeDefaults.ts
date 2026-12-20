import type { CmsPageRecord, CmsSiteChromeContent } from "./cmsTypes";
import { SITE_SELF_DESCRIPTION } from "./siteCopy";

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
