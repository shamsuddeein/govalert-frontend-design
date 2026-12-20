import type { CmsPageRecord, CmsSeoHubContent } from "../cmsTypes";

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
