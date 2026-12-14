export function normalizeText(value: unknown): string {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** "all openings" (homepage capture) matches every job; otherwise every
 * keyword token must appear in the job text. */
export function keywordMatches(queryText: string, haystack: string): boolean {
  const query = normalizeText(queryText);
  if (!query || query === "all openings" || query === "all") return true;
  const text = ` ${normalizeText(haystack)} `;
  return query.split(" ").filter((t) => t.length >= 2).every((t) => text.includes(` ${t} `) || text.includes(t));
}

export function escapeHtml(value: unknown): string {
  return String(value || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

export type JobEmailInput = { title: string; agencyName: string; url: string; deadline?: string | null; keyword?: string };

export function buildJobEmail(job: JobEmailInput): { subject: string; text: string; html: string } {
  const subject = `New opening: ${job.title}`;
  const deadline = job.deadline ? `\nClosing: ${job.deadline}` : "";
  const text = `${job.title}\n${job.agencyName}${deadline}\n\nView the opening and official source:\n${job.url}\n\nYou asked for alerts${job.keyword ? ` matching "${job.keyword}"` : ""} on RecruitmentAlert. Application is free — never pay anyone for a government job form.\nTo stop these alerts, reply to this email or contact us via recruitmentalert.com.ng/contact.`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111"><p style="color:#0a5c38;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;font-size:12px">RecruitmentAlert</p><h1 style="font-size:22px;line-height:1.3">${escapeHtml(job.title)}</h1><p>${escapeHtml(job.agencyName)}${job.deadline ? `<br>Closing: <strong>${escapeHtml(job.deadline)}</strong>` : ""}</p><p><a href="${escapeHtml(job.url)}" style="display:inline-block;background:#0a5c38;color:#fff;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:bold">View opening</a></p><p style="color:#555;font-size:13px">Application is free — never pay anyone for a government job form. To stop these alerts, reply to this email or contact us via recruitmentalert.com.ng/contact.</p></div>`;
  return { subject, text, html };
}
