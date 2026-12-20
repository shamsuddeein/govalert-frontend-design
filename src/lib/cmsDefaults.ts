import { mergeCmsRecordWithBase, type CmsPageRecord } from "./cmsTypes";
import { DEFAULT_SITE_CHROME } from "./siteChromeDefaults";
import { DEFAULT_HOME_PAGE } from "./cms/homeDefault";
import { DEFAULT_FAQ_PAGE } from "./cms/faqDefault";
import {
  DEFAULT_UNIVERSITY_HUB_PAGE,
  DEFAULT_HEALTHCARE_HUB_PAGE,
  DEFAULT_INSTITUTIONS_HUB_PAGE,
} from "./cms/hubsDefaults";
import { DEFAULT_ABOUT_PAGE } from "./cms/aboutDefault";
import { DEFAULT_CONTACT_PAGE } from "./cms/contactDefault";
import { DEFAULT_VERIFICATION_PAGE } from "./cms/verificationDefault";
import { DEFAULT_TELEGRAM_PAGE } from "./cms/telegramDefault";
import { DEFAULT_PRIVACY_PAGE, DEFAULT_TERMS_PAGE } from "./cms/legalDefaults";
import { DEFAULT_FOUNDER_PAGE } from "./cms/founderDefault";

export * from "./cmsTypes";
export { DEFAULT_SITE_CHROME } from "./siteChromeDefaults";
export { DEFAULT_HOME_PAGE } from "./cms/homeDefault";
export { DEFAULT_FAQ_PAGE } from "./cms/faqDefault";
export {
  DEFAULT_UNIVERSITY_HUB_PAGE,
  DEFAULT_HEALTHCARE_HUB_PAGE,
  DEFAULT_INSTITUTIONS_HUB_PAGE,
} from "./cms/hubsDefaults";
export { DEFAULT_ABOUT_PAGE } from "./cms/aboutDefault";
export { DEFAULT_CONTACT_PAGE } from "./cms/contactDefault";
export { DEFAULT_VERIFICATION_PAGE } from "./cms/verificationDefault";
export { DEFAULT_TELEGRAM_PAGE } from "./cms/telegramDefault";
export { DEFAULT_PRIVACY_PAGE, DEFAULT_TERMS_PAGE } from "./cms/legalDefaults";
export { DEFAULT_FOUNDER_PAGE } from "./cms/founderDefault";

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

export function mergeCmsPageWithFallback<T extends object = Record<string, unknown>>(
  pageKey: string,
  rawDb: Record<string, unknown> | null | undefined,
): CmsPageRecord<T> | null {
  const base = getDefaultCmsPage<T>(pageKey);
  return mergeCmsRecordWithBase(base, pageKey, rawDb);
}
