import { buildJobEmail, type JobEmailInput } from "../src/lib/notificationLogic";

export type EmailResult = { sent: boolean; configured: boolean; detail: string; id?: string };

async function sendResendEmail(payload: Record<string, unknown>): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false, configured: false, detail: "RESEND_API_KEY not set" };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        sent: false,
        configured: true,
        detail: `Resend ${res.status}: ${String(data?.message || data?.name || "send failed").slice(0, 200)}`,
      };
    }
    return { sent: true, configured: true, detail: "sent", id: data?.id };
  } catch (err: any) {
    return { sent: false, configured: true, detail: String(err?.message || err).slice(0, 200) };
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sends via Resend's HTTP API when RESEND_API_KEY is set. */
export async function sendJobEmail(to: string, job: JobEmailInput): Promise<EmailResult> {
  const from = process.env.EMAIL_FROM || "RecruitmentAlert <alerts@recruitmentalert.com.ng>";
  const mail = buildJobEmail(job);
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
  return sendResendEmail(payload);
}

/** Controlled single-recipient email test-send helper (fails cleanly when RESEND_API_KEY unset). */
export async function sendPlainTestEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const from = process.env.EMAIL_FROM || "RecruitmentAlert <alerts@recruitmentalert.com.ng>";
  const res = await sendResendEmail({
    from,
    to: [input.to],
    reply_to: process.env.EMAIL_REPLY_TO || "contact@recruitmentalert.com.ng",
    subject: input.subject,
    text: input.text,
  });
  return {
    ok: res.sent,
    id: res.id,
    error: res.sent ? undefined : res.detail,
  };
}

/** Sends contact / scam-desk reports to the RecruitmentAlert support inbox. */
export async function sendContactEmail(input: {
  name: string;
  email: string;
  department: string;
  subject: string;
  message: string;
}): Promise<EmailResult> {
  const from = process.env.EMAIL_FROM || "RecruitmentAlert <alerts@recruitmentalert.com.ng>";
  const to = process.env.EMAIL_REPLY_TO || "contact@recruitmentalert.com.ng";
  const subjectLine = `[${input.department}] ${input.subject}`.slice(0, 180);
  const text = [
    `Name: ${input.name}`,
    `Email: ${input.email}`,
    `Department: ${input.department}`,
    `Subject: ${input.subject}`,
    "",
    input.message,
  ].join("\n");
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;color:#1d1d1f;line-height:1.6">
      <h2 style="margin:0 0 12px;font-size:18px">RecruitmentAlert Contact &amp; Scam Desk</h2>
      <p style="margin:0 0 8px"><strong>Name:</strong> ${escapeHtml(input.name)}</p>
      <p style="margin:0 0 8px"><strong>Email:</strong> ${escapeHtml(input.email)}</p>
      <p style="margin:0 0 8px"><strong>Department:</strong> ${escapeHtml(input.department)}</p>
      <p style="margin:0 0 16px"><strong>Subject:</strong> ${escapeHtml(input.subject)}</p>
      <div style="padding:14px;background:#f5f5f7;border-radius:8px;white-space:pre-wrap">${escapeHtml(input.message)}</div>
    </div>
  `;
  return sendResendEmail({
    from,
    to: [to],
    reply_to: input.email,
    subject: subjectLine,
    text,
    html,
  });
}

/** Sends a time-limited, single-use password reset link via Resend. */
export async function sendPasswordResetEmail(to: string, resetUrl: string): Promise<EmailResult> {
  const from = process.env.EMAIL_FROM || "RecruitmentAlert <alerts@recruitmentalert.com.ng>";
  const subject = "Reset your RecruitmentAlert password";
  const text = [
    "We received a request to reset the password for your RecruitmentAlert account.",
    "",
    `Reset your password (valid for 30 minutes): ${resetUrl}`,
    "",
    "If you did not request this, you can safely ignore this email. Your password will remain unchanged.",
    "",
    "RecruitmentAlert",
  ].join("\n");
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#1d1d1f;line-height:1.6">
      <h2 style="margin:0 0 12px;font-size:20px">Reset your password</h2>
      <p style="margin:0 0 16px">We received a request to reset the password for your RecruitmentAlert account. This link expires in 30 minutes and can only be used once.</p>
      <p style="margin:0 0 20px">
        <a href="${escapeHtml(resetUrl)}" style="display:inline-block;padding:12px 24px;background:#0a5c38;color:#ffffff;text-decoration:none;border-radius:999px;font-weight:600">Reset password</a>
      </p>
      <p style="margin:0 0 8px;font-size:13px;color:#6e6e73">Or copy and paste this URL into your browser:</p>
      <p style="margin:0 0 20px;font-size:12px;word-break:break-all;color:#6e6e73">${escapeHtml(resetUrl)}</p>
      <p style="margin:0;font-size:13px;color:#6e6e73">If you did not request a password reset, you can safely ignore this email.</p>
    </div>
  `;
  return sendResendEmail({
    from,
    to: [to],
    reply_to: process.env.EMAIL_REPLY_TO || "contact@recruitmentalert.com.ng",
    subject,
    text,
    html,
  });
}
