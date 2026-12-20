import type { CmsPageRecord, CmsVerificationContent } from "../cmsTypes";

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
