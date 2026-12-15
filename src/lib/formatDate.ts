// All public dates are Nigerian calendar dates. Timestamps are stored
// in UTC, so formatting must pin Africa/Lagos: ASCETA was verified
// 2026-12-09T23:25Z, which is 10 Dec in Lagos — the verification box
// (UTC on the server) said 9 Dec while the description said 10 Dec.
const LAGOS = "Africa/Lagos";

// SQLite CURRENT_TIMESTAMP strings ("YYYY-MM-DD HH:MM:SS") are UTC with no
// zone suffix: Safari returns Invalid Date on space-separated timestamps, and
// Node SSR (UTC) vs browsers (local TZ) diverge unless we append Z explicitly.
export function parseDateValue(val: string): Date {
  const trimmed = val.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }
  return new Date(trimmed);
}

export function safeFormatTime(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = parseDateValue(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: LAGOS });
  } catch {
    return val;
  }
}

export function safeFormatDate(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = parseDateValue(val);
  if (isNaN(d.getTime())) return val;
  try {
    // "10 Dec 2026" — day first, named month. The locale default
    // rendered "12/10/2026", which Nigerian readers parse as 12 Oct.
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: LAGOS });
  } catch {
    return val;
  }
}

export function safeFormatDateTime(val: string | null | undefined, fallback: string = "Recently"): string {
  if (!val) return fallback;
  const d = parseDateValue(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: LAGOS });
  } catch {
    return val;
  }
}

// Blog publish dates are shown as a plain date, e.g. "29 July 2026",
// so the same publish date reads the same on list cards, article
// headers and related articles.
export function formatBlogDate(val: string | null | undefined, fallback: string = ""): string {
  if (!val) return fallback;
  const d = parseDateValue(val);
  if (isNaN(d.getTime())) return val;
  try {
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: LAGOS });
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
    return `${Number(dmy[1])} ${dmy[2].slice(0, 3)} ${dmy[3]}`;
  }
  const mdy = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})\b/i);
  if (mdy) return `${Number(mdy[2])} ${mdy[1].slice(0, 3)} ${mdy[3]}`;
  const weeks = text.match(/\((\d+)\)\s*weeks?/i) || text.match(/\b(\d+)\s*weeks?\s+from/i);
  if (weeks) return `${weeks[1]} weeks after publication`;
  const months = text.match(/\((\d+)\)\s*months?/i) || text.match(/\b(\d+)\s*months?\s+from/i);
  if (months) return `${months[1]} months after publication`;
  return text;
}

// An unconfirmed closing date: no hand-entered ISO closing_date, and
// the advert wording itself only gives an earliest-reported /
// apply-well-before date (FPE: "Earliest reported closing 29 December
// 2026; some listings state 3 January 2027. Apply well before
// 29 December 2026"). That date must never be presented as the
// confirmed closing date on any surface. Returns the short
// apply-before date, or null when the closing date is confirmed or
// no such wording exists.
export function unconfirmedApplyBefore(
  closingDate: string | null | undefined,
  deadline: string | null | undefined,
): string | null {
  if (closingDate) return null;
  const text = (deadline || "").trim();
  if (!/earliest reported|apply well before|exact closing[^.]*unconfirmed|some listings state/i.test(text)) {
    return null;
  }
  const short = shortDeadline(text);
  return /\d{4}$/.test(short) ? short : null;
}

// Card closing label: the hand-entered ISO closing_date is the
// confirmed date; the free-text deadline is only the fallback. An
// unconfirmed date keeps its qualifier everywhere this label is used
// (homepage, /jobs, search, agency page, job detail) so no surface
// states a firmer date than another.
export function closingLabel(closingDate: string | null | undefined, deadline: string | null | undefined): string {
  // Closing dates are calendar dates: UNIZIK stored late 4 Jan UTC
  // rolled to 5 Jan in Lagos. Use the date part, never convert.
  if (closingDate) return safeFormatDate(closingDate.slice(0, 10));
  const applyBefore = unconfirmedApplyBefore(closingDate, deadline);
  if (applyBefore) return `Exact closing unconfirmed — apply well before ${applyBefore}`;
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

export function urgencyClass(closingDate: string | null | undefined): string { const l=daysLeftLabel(closingDate); if(l==="Closes today"||l==="1 day left") return "text-red-600 dark:text-red-400"; if(l&&parseInt(l)<=3) return "text-amber-600 dark:text-amber-400"; return "text-primary"; }
