import type { CmsPageRecord, CmsStandardPageContent } from "../cmsTypes";
import { SITE_SELF_DESCRIPTION } from "../siteCopy";

export const DEFAULT_ABOUT_PAGE: CmsPageRecord<CmsStandardPageContent> = {
  pageKey: "about",
  pageType: "page",
  routePath: "/about",
  navLabel: "About",
  eyebrow: "About",
  headline: "About RecruitmentAlert",
  subtitle: SITE_SELF_DESCRIPTION,
  seoTitle: "About RecruitmentAlert",
  seoDescription: "About RecruitmentAlert: who runs it, how real Nigerian government jobs are checked, and why every listing carries the employer link and closing date.",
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
