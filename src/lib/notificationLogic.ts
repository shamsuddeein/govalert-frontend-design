export function normalizeText(value: unknown): string {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** "all openings" (homepage capture) matches every job; otherwise every
 * keyword token must appear in the job text. Short tokens (<= 3 chars,
 * e.g. "nb", "cbn", "ai") require whole-word boundaries so "nb" does
 * not match "inbuilt"; 1-char queries never match everything. */
export function keywordMatches(queryText: string, haystack: string): boolean {
  const query = normalizeText(queryText);
  if (!query || query === "all openings" || query === "all") return true;
  const tokens = query.split(" ").filter(Boolean);
  const meaningful = tokens.filter((t) => t.length >= 2);
  if (meaningful.length === 0) return false;
  const text = ` ${normalizeText(haystack)} `;
  return meaningful.every((t) =>
    t.length <= 3 ? text.includes(` ${t} `) : text.includes(` ${t}`),
  );
}

export function escapeHtml(value: unknown): string {
  return String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export type JobEmailInput = {
  title: string;
  agencyName: string;
  url: string;
  deadline?: string | null;
  keyword?: string;
  unsubscribeUrl?: string;
};

export function buildJobEmail(job: JobEmailInput): { subject: string; text: string; html: string } {
  const subject = `New opening: ${job.title}`;
  const deadline = job.deadline ? `\nClosing: ${job.deadline}` : "";
  const unsubText = job.unsubscribeUrl
    ? `To stop these alerts in one click, open:\n${job.unsubscribeUrl}`
    : `To stop these alerts, reply to this email or contact us via https://www.recruitmentalert.com.ng/contact.`;
  const unsubHtml = job.unsubscribeUrl
    ? `<a href="${escapeHtml(job.unsubscribeUrl)}" style="color:#0a5c38">Unsubscribe in one click</a>.`
    : `Reply to this email or contact us via <a href="https://www.recruitmentalert.com.ng/contact" style="color:#0a5c38">recruitmentalert.com.ng/contact</a>.`;
  const text = `${job.title}\n${job.agencyName}${deadline}\n\nView the opening and official source:\n${job.url}\n\nYou asked for alerts${job.keyword ? ` matching "${job.keyword}"` : ""} on RecruitmentAlert. Application is free — never pay anyone for a government job form.\n${unsubText}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111"><p style="color:#0a5c38;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;font-size:12px">RecruitmentAlert</p><h1 style="font-size:22px;line-height:1.3">${escapeHtml(job.title)}</h1><p>${escapeHtml(job.agencyName)}${job.deadline ? `<br>Closing: <strong>${escapeHtml(job.deadline)}</strong>` : ""}</p><p><a href="${escapeHtml(job.url)}" style="display:inline-block;background:#0a5c38;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">View opening</a></p><p style="color:#555;font-size:13px">Application is free — never pay anyone for a government job form. ${unsubHtml}</p></div>`;
  return { subject, text, html };
}
