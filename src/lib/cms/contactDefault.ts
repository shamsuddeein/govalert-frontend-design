import type { CmsContactContent, CmsPageRecord } from "../cmsTypes";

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
