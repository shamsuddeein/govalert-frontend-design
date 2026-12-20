import type { CmsPageRecord, CmsTelegramContent } from "../cmsTypes";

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
