import type { CmsFounderContent, CmsPageRecord } from "../cmsTypes";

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
