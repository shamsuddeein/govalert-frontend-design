// Dedicated website invite link for @RecruitmentAlertch, created 23 Dec 2026.
// Telegram shows joins for this named link separately from the public
// username and primary invite link. Channel baseline at creation: 21 members.
export const TELEGRAM_WEBSITE_INVITE_URL = "https://t.me/+q4siPQlqjic5YzA8";

export interface TelegramJobSegment {
  key: string;
  label: string;
}

export function telegramJobSegment(input: {
  title?: string | null;
  agencyName?: string | null;
  agencyAcronym?: string | null;
  category?: string | null;
}): TelegramJobSegment {
  const text = [input.title, input.agencyName, input.agencyAcronym, input.category]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  const category = String(input.category || "").toLowerCase();

  if (/\b(university|polytechnic|college of education|unizik|fuoye|mouau|fuhso)\b/.test(text)) {
    return { key: "university", label: "Get university job updates on Telegram" };
  }
  if (category.includes("health") || /\b(hospital|medical|nursing|health care|healthcare|primary health)\b/.test(text)) {
    return { key: "healthcare", label: "Get healthcare job updates on Telegram" };
  }
  if (/\b(police|army|navy|air force|customs|immigration|correctional|fire service|civil defence|security)\b/.test(text)) {
    return { key: "security", label: "Get security job updates on Telegram" };
  }
  if (category.includes("international") || /\b(unicef|wfp|unops|unfpa|ngo|humanitarian|development programme)\b/.test(text)) {
    return { key: "ngo", label: "Get NGO job updates on Telegram" };
  }
  if (category.includes("education") || /\b(teacher|teaching|subeb|school|education board)\b/.test(text)) {
    return { key: "teaching", label: "Get teaching job updates on Telegram" };
  }
  if (/\b(bank|finance|revenue|tax|insurance|pension|accountant|audit)\b/.test(text)) {
    return { key: "finance", label: "Get finance job updates on Telegram" };
  }
  if (category.includes("judiciary") || category.includes("legal") || /\b(court|judiciary|legal)\b/.test(text)) {
    return { key: "legal", label: "Get legal job updates on Telegram" };
  }
  if (category.includes("private")) {
    return { key: "private-sector", label: "Get private-sector job updates on Telegram" };
  }
  if (category.includes("civil service") || /\b(state government|ministry|commission|civil service)\b/.test(text)) {
    return { key: "government", label: "Get government job updates on Telegram" };
  }
  return { key: "verified-jobs", label: "Get verified job updates on Telegram" };
}
