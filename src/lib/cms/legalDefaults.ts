import type { CmsPageRecord, CmsPrivacyContent, CmsTermsContent } from "../cmsTypes";
import { SITE_SELF_DESCRIPTION } from "../siteCopy";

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
  seoDescription: "RecruitmentAlert privacy policy: what account and alert data we collect, how it is used, and how to contact us about your data.",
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
  seoDescription: "RecruitmentAlert terms of service: using the site, job alerts, official employer links, and the free government recruitment warning.",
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
