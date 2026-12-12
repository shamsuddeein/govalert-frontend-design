export function safeFormatTime(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  } catch {
    return val;
  }
}

export function safeFormatDate(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  try {
    // "10 Dec 2026" — day first, named month. The locale default
    // rendered "12/10/2026", which Nigerian readers parse as 12 Oct.
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return val;
  }
}

export function safeFormatDateTime(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  } catch {
    return val;
  }
}

// Blog publish dates are shown as a plain date, e.g. "29 July 2026",
// so the same publish date reads the same on list cards, article
// headers and related articles.
export function formatBlogDate(val: string | null | undefined, fallback: string = ""): string {
  if (!val) return fallback;
  const d = new Date(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  } catch {
    return val;
  }
}

// Short form of a verbatim advert deadline for listing rows. Only
// shortens wording the advert itself gave — never computes a
// calendar date the advert did not state. The full verbatim text
// stays on the job detail page.
export function shortDeadline(val: string | null | undefined): string {
  const text = (val || "").trim();
  if (!text) return "Not stated";
  // An explicit calendar date in the deadline text is the real closing
  // date and must win over relative wording in the same string (e.g.
  // "1 January 2027 — Six (6) weeks from publication" previously
  // shortened to "6 weeks after publication", hiding the actual date).
  const dmy = text.match(/\b(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})\b/i);
  if (dmy) {
    const short = `${Number(dmy[1])} ${dmy[2].slice(0, 3)} ${dmy[3]}`;
    // Short label is the date only — "Closes Apply before …" must
    // never render. The unconfirmed/earliest-reported qualifier stays
    // in the full deadline wording on the job detail page.
    return short;
  }
  const mdy = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (mdy) return `${Number(mdy[2])} ${mdy[1].slice(0, 3)} ${mdy[3]}`;
  const weeks = text.match(/\((\d+)\)\s*weeks?/i) || text.match(/\b(\d+)\s*weeks?\s+from/i);
  if (weeks) return `${weeks[1]} weeks after publication`;
  const months = text.match(/\((\d+)\)\s*months?/i) || text.match(/\b(\d+)\s*months?\s+from/i);
  if (months) return `${months[1]} months after publication`;
  return text;
}

// Card closing label: the hand-entered ISO closing_date is the
// confirmed date; the free-text deadline is only the fallback.
export function closingLabel(closingDate: string | null | undefined, deadline: string | null | undefined): string {
  if (closingDate) return safeFormatDate(closingDate);
  return shortDeadline(deadline);
}

// One closed rule everywhere (detail page, cards, search, stats):
// status "closed" OR a confirmed closing_date before today in Lagos.
// A past-deadline listing must never show an Apply action anywhere.
export function daysLeftLabel(closingDate: string | null | undefined): string | null {
  if (!closingDate) return null;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const diff = Math.round((Date.parse(`${closingDate.slice(0,10)}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (Number.isNaN(diff)) return null;
  if (diff < 0) return "Closed";
  if (diff === 0) return "Closes today";
  if (diff === 1) return "1 day left";
  return `${diff} days left`;
}

export function isJobClosed(status: string | null | undefined, closingDate: string | null | undefined): boolean {
  if (status === "closed") return true;
  if (!closingDate) return false;
  const todayLagos = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  return closingDate.slice(0, 10) < todayLagos;
}
