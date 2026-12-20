import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Nav, Footer } from "../components/layout";
import { Mail, Send, AlertTriangle, MessageSquare, MapPin, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  mergeCmsRecordWithBase,
  type CmsContactContent,
} from "../lib/cmsTypes";
import { DEFAULT_CONTACT_PAGE } from "../lib/cms/contactDefault";

export const Route = createFileRoute("/contact")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "contact" } }).catch(() => null);
    return { rawCms };
  },
  component: ContactPage,
});

const SUPPORT_EMAIL = "contact@recruitmentalert.com.ng";

const DEPARTMENT_LABELS: Record<string, string> = {
  scam: "Fake portal / scam report",
  uptime: "Broken official link",
  support: "Technical help",
  partnership: "Press & general enquiry",
};

const SUBJECT_PLACEHOLDERS: Record<string, string> = {
  scam: "e.g., Suspicious URL: nnpc-portal.xyz",
  uptime: "e.g., Broken link on UNIZIK listing",
  support: "e.g., Account sign-in or alert help",
  partnership: "e.g., Media or institutional enquiry",
};

function ContactPage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage =
    mergeCmsRecordWithBase<CmsContactContent>(DEFAULT_CONTACT_PAGE, "contact", rawCms) ??
    DEFAULT_CONTACT_PAGE;
  const activeEmail = cmsPage.content.supportEmail || SUPPORT_EMAIL;
  const deptLabels = {
    ...DEPARTMENT_LABELS,
    ...(cmsPage.content.departmentLabels || {}),
  };
  const subjPlaceholders = {
    ...SUBJECT_PLACEHOLDERS,
    ...(cmsPage.content.subjectPlaceholders || {}),
  };

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inquiryType, setInquiryType] = useState("scam");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedNote, setSubmittedNote] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string,string>>({});

  const buildPlainReport = () => {
    const dept = deptLabels[inquiryType] || "Enquiry";
    return [
      `To: ${activeEmail}`,
      `Department: ${dept}`,
      `Name: ${name || "(not provided)"}`,
      `Email: ${email || "(not provided)"}`,
      `Subject: ${subject || "(not provided)"}`,
      "",
      message || "",
    ].join("\n");
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(activeEmail);
      setCopiedEmail(true);
      toast.success("Support email copied");
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      toast.error(`Please copy ${activeEmail} manually.`);
    }
  };

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainReport());
      setCopiedReport(true);
      toast.success("Report details copied");
      setTimeout(() => setCopiedReport(false), 2000);
    } catch {
      toast.error("Could not copy report text.");
    }
  };

  const handleOpenMailto = () => {
    const dept = deptLabels[inquiryType] || "Enquiry";
    const subjectLine = subject.trim() ? `${dept}: ${subject.trim()}` : `RecruitmentAlert | ${dept}`;
    const body = buildPlainReport();
    window.location.href = `mailto:${activeEmail}?subject=${encodeURIComponent(subjectLine)}&body=${encodeURIComponent(body)}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmittedNote(null);

    const errors: Record<string,string> = {};
    if (!name.trim()) errors.name = "Enter your name.";
    if (!email.trim()) errors.email = "Enter your email.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = "Enter a valid email address.";
    if (!subject.trim()) errors.subject = "Enter a subject or the portal URL.";
    if (!message.trim()) errors.message = "Write your message.";
    setFieldErrors(errors);
    if (Object.keys(errors).length) { setSubmitError("Please fix the fields marked below."); return; }

    setSubmitting(true);
    try {
      const res = await api.submitContact({
        name: name.trim(),
        email: email.trim(),
        department: DEPARTMENT_LABELS[inquiryType] || "Enquiry",
        subject: subject.trim(),
        message: message.trim(),
      });
      if (res?.ok) {
        setSubmittedNote(
          res.emailed
            ? "Message sent. Thank you for writing in, we will review it soon."
            : "Message saved. If you need to send a screenshot, you can also email contact@recruitmentalert.com.ng below.",
        );
        toast.success("Message sent.");
        setSubject("");
        setMessage("");
      } else {
        setSubmitError(
          res?.detail || "Could not send directly right now. Use Copy Report or Open Email App below so nothing you typed is lost.",
        );
      }
    } catch {
      setSubmitError("Network error while sending. Use Copy Report or Open Email App below so nothing you typed is lost.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={cmsPage.seoTitle || "Contact RecruitmentAlert | Report Fake Portals & Support"}
        description={
          cmsPage.seoDescription ||
          "Contact RecruitmentAlert to report a fake job portal, flag a broken official link, or ask about a recruitment notice."
        }
        canonicalUrl="/contact"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1040px] w-full px-4 sm:px-6 py-8 sm:py-12 space-y-10 outline-none">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="space-y-3 text-left">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
              {cmsPage.eyebrow || "Contact"}
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              {cmsPage.headline || "Contact RecruitmentAlert"}
            </h1>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            {cmsPage.subtitle ||
              "Report a fake portal, flag a broken link, or send a question straight from this page. No email app needed."}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 border-t border-border pt-10 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          {/* Contact Form */}
          <div className="bg-muted/70 dark:bg-card border border-border/70 rounded-[16px] p-5 sm:p-8">
            <h2 className="text-xl font-bold tracking-tight mb-2 flex items-center gap-2 text-foreground">
              <MessageSquare className="size-5 text-primary" aria-hidden="true" />
              <span>{cmsPage.content.formHeading || "Send a message"}</span>
            </h2>
            <p className="text-xs text-muted-foreground mb-6">
              Fields marked <span className="text-destructive font-semibold">*</span> are required.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-name" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Your Name <span className="text-destructive" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="contact-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => { setName(e.target.value); setFieldErrors((p) => ({ ...p, name: "" })); }}
                    required
                    aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "contact-name-error" : undefined}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3.5 py-2 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                  />
                  {fieldErrors.name && <p id="contact-name-error" role="alert" className="text-xs font-medium text-destructive">{fieldErrors.name}</p>}
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-email" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Your Email <span className="text-destructive" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="contact-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setFieldErrors((p) => ({ ...p, email: "" })); }}
                    required
                    aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "contact-email-error" : undefined}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3.5 py-2 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                  />
                  {fieldErrors.email && <p id="contact-email-error" role="alert" className="text-xs font-medium text-destructive">{fieldErrors.email}</p>}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-department" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Enquiry Topic
                  </label>
                  <select
                    id="contact-department"
                    name="department"
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value)}
                    className="min-h-[44px] w-full min-w-0 rounded-[8px] border border-border bg-background px-3.5 py-2 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary cursor-pointer"
                  >
                    <option value="scam">Fake portal / scam report</option>
                    <option value="uptime">Broken official link</option>
                    <option value="support">Technical help</option>
                    <option value="partnership">Press &amp; general enquiry</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-subject" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Subject / Portal URL <span className="text-destructive" aria-hidden="true">*</span>
                  </label>
                  <input
                    id="contact-subject"
                    name="subject"
                    type="text"
                    placeholder={subjPlaceholders[inquiryType] || "Short summary or URL"}
                    value={subject}
                    onChange={(e) => { setSubject(e.target.value); setFieldErrors((p) => ({ ...p, subject: "" })); }}
                    required
                    aria-invalid={Boolean(fieldErrors.subject)} aria-describedby={fieldErrors.subject ? "contact-subject-error" : undefined}
                    className="min-h-[44px] w-full rounded-[8px] border border-border bg-background px-3.5 py-2 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                  />
                  {fieldErrors.subject && <p id="contact-subject-error" role="alert" className="text-xs font-medium text-destructive">{fieldErrors.subject}</p>}
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label htmlFor="contact-message" className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Description / Message <span className="text-destructive" aria-hidden="true">*</span>
                </label>
                <textarea
                  id="contact-message"
                  name="message"
                  rows={5}
                  placeholder="Tell us what you saw, where the link appeared, and what it asked you to do."
                  value={message}
                  onChange={(e) => { setMessage(e.target.value); setFieldErrors((p) => ({ ...p, message: "" })); }}
                  required
                  aria-invalid={Boolean(fieldErrors.message)} aria-describedby={fieldErrors.message ? "contact-message-error" : undefined}
                  className="w-full resize-y rounded-[8px] border border-border bg-background px-3.5 py-3 text-base sm:text-sm leading-relaxed text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                />
                  {fieldErrors.message && <p id="contact-message-error" role="alert" className="text-xs font-medium text-destructive">{fieldErrors.message}</p>}
              </div>

              {submitError && (
                <div role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive space-y-2">
                  <p>{submitError}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleOpenMailto}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                    >
                      <Mail className="size-3.5" aria-hidden="true" />
                      <span>Open in email app</span>
                    </button>
                  </div>
                </div>
              )}

              {submittedNote && (
                <div role="status" aria-live="polite" className="rounded-[10px] border border-primary/30 bg-primary/10 px-4 py-3.5 text-sm text-foreground">
                  {submittedNote}
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleCopyReport}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                >
                  {copiedReport ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                  <span>{copiedReport ? "Report copied" : "Copy report text"}</span>
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary px-6 text-[14px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <Send className="size-4" aria-hidden="true" />
                  <span>{submitting ? "Sending..." : "Send message"}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Sidebar — uses h2 for valid H1 -> H2 hierarchy */}
          <div className="space-y-6">
            <section className="bg-muted/70 dark:bg-card border border-border/70 rounded-[16px] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-foreground font-sans mb-3 flex items-center gap-2">
                <AlertTriangle className="size-4 text-warning shrink-0" aria-hidden="true" />
                <span>{cmsPage.content.scamBoxHeading || "Report a fake site"}</span>
              </h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                {cmsPage.content.scamBoxBody}
              </p>
            </section>

            <section className="bg-muted/70 dark:bg-card border border-border/70 rounded-[16px] p-6">
              <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-foreground font-sans mb-4">
                {cmsPage.content.directContactHeading || "Direct Contact"}
              </h2>
              <div className="space-y-4 text-sm text-muted-foreground">
                <div className="space-y-2.5">
                  <p className="font-mono text-xs text-foreground break-all">{activeEmail}</p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleCopyEmail}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                    >
                      {copiedEmail ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                      <span>{copiedEmail ? "Copied email" : "Copy email"}</span>
                    </button>
                    <a
                      href={`mailto:${activeEmail}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-primary hover:bg-muted"
                    >
                      <Mail className="size-3.5" aria-hidden="true" />
                      <span>Open email app</span>
                    </a>
                  </div>
                </div>
                <p className="flex items-center gap-2 text-xs">
                  <MapPin className="size-4 text-muted-foreground shrink-0" aria-hidden="true" />
                  <span>{cmsPage.content.locationLabel || "Kaduna, Nigeria"}</span>
                </p>
              </div>
            </section>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
