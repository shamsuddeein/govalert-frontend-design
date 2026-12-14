import { buildJobEmail, type JobEmailInput } from "../src/lib/notificationLogic";

export type EmailResult = { sent: boolean; configured: boolean; detail: string; id?: string };

/** Sends via Resend's HTTP API when RESEND_API_KEY is set. Without a
 * provider key the delivery is reported honestly as not configured —
 * callers queue it for retry instead of claiming it was sent. */
export async function sendJobEmail(to: string, job: JobEmailInput): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, configured: false, detail: "RESEND_API_KEY not set" };
  const from = process.env.EMAIL_FROM || "RecruitmentAlert <alerts@recruitmentalert.com.ng>";
  const mail = buildJobEmail(job);
  try {
    const payload: Record<string, unknown> = {
      from,
      to: [to],
      reply_to: process.env.EMAIL_REPLY_TO || "contact@recruitmentalert.com.ng",
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    };
    if (job.unsubscribeUrl) {
      payload.headers = {
        "List-Unsubscribe": `<${job.unsubscribeUrl}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      };
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) return { sent: false, configured: true, detail: `Resend ${res.status}: ${String(data?.message || data?.name || "send failed").slice(0, 200)}` };
    return { sent: true, configured: true, detail: "sent", id: data?.id };
  } catch (err: any) {
    return { sent: false, configured: true, detail: String(err?.message || err).slice(0, 200) };
  }
}
