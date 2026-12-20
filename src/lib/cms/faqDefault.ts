import type { CmsFaqContent, CmsPageRecord } from "../cmsTypes";
import { SITE_SELF_DESCRIPTION } from "../siteCopy";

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
