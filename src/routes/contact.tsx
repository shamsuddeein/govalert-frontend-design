import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Nav, Footer } from "../components/layout";
import { Mail, Send, AlertTriangle, MessageSquare, MapPin } from "lucide-react";

import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/contact")({
  component: ContactPage,
});

function ContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [inquiryType, setInquiryType] = useState("scam");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [mailed, setMailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const typeLabels: Record<string, string> = {
      scam: "Scam report",
      uptime: "Broken official link",
      support: "Technical support",
      partnership: "Partnerships & press",
    };
    const typeLabel = typeLabels[inquiryType] || "Enquiry";
    const subjectLine = subject.trim() ? `${typeLabel}: ${subject.trim()}` : `RecruitmentAlert enquiry — ${typeLabel}`;
    const body = ["Name: " + name, "Email: " + email, "Inquiry type: " + typeLabel, "Subject: " + subject, "", message].join("\n");
    window.location.href = "mailto:contact@recruitmentalert.com.ng?subject=" + encodeURIComponent(subjectLine) + "&body=" + encodeURIComponent(body);
    setMailed(true);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title="Contact RecruitmentAlert — Report Fake Portals & Support"
        description="Contact RecruitmentAlert to report a fake job portal or ask about a recruitment notice."
        canonicalUrl="/contact"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1040px] w-full px-4 sm:px-6 py-12 space-y-10 outline-none">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="space-y-4 text-left">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
              Contact
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              Contact & Scam Desk
            </h1>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Report a fake recruitment portal, tell us about a broken official link, or request general
            information.
          </p>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 border-t border-border pt-10 lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
          {/* Contact Form */}
          <div className="bg-muted/50 dark:bg-muted/20 rounded-[18px] p-6 sm:p-8">
            <h2 className="text-xl font-bold tracking-tight mb-6 flex items-center gap-2">
              <MessageSquare className="size-5 text-muted-foreground" />
              Inquiry & Reporting Details
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-name" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Your Name</label>
                  <input
                    id="contact-name"
                    type="text"
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="h-11 w-full rounded-[10px] border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-email" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Your Email</label>
                  <input
                    id="contact-email"
                    type="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="h-11 w-full rounded-[10px] border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-department" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Inquiry Department</label>
                  <select
                    id="contact-department"
                    value={inquiryType}
                    onChange={(e) => setInquiryType(e.target.value)}
                    className="h-11 w-full min-w-0 rounded-[10px] border border-border bg-background px-3.5 pr-10 py-2 text-sm focus:border-primary focus:outline-none"
                  >
                    <option value="scam">Scam report — fake portal</option>
                    <option value="uptime">Broken official link</option>
                    <option value="support">Technical support</option>
                    <option value="partnership">Partnerships & Press</option>
                  </select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="contact-subject" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Subject / Portal URL</label>
                  <input
                    id="contact-subject"
                    type="text"
                    placeholder={inquiryType === "scam" ? "e.g., Suspicious Portal URL: http://nnpc-recruitment-portal.xyz" : "e.g., Account sync issue"}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    required
                    className="h-11 w-full rounded-[10px] border border-border bg-background px-3.5 py-2 text-xs focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="contact-message" className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Description / Message</label>
                <textarea
                  id="contact-message"
                  rows={5}
                  placeholder="Tell us what you saw — where the link appeared and what it asked you to do."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  required
                  className="w-full resize-none rounded-[10px] border border-border bg-background px-3.5 py-3 text-xs leading-relaxed focus:border-primary focus:outline-none"
                />
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="inline-flex h-[44px] items-center gap-2 rounded-full bg-[#0a5c38] px-5 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#0c1015] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  <Send className="size-3.5" />
                  Send Report
                </button>
              </div>
              {mailed && (
                <p className="mt-4 bg-muted/50 dark:bg-muted/20 rounded-[18px] px-5 py-4 text-sm text-muted-foreground">
                  Your email app is opening with your report ready — press Send there and it comes straight
                  to us. If nothing opens, email us at{" "}
                  <a href="mailto:contact@recruitmentalert.com.ng" className="font-medium text-foreground underline decoration-muted-foreground underline-offset-4">contact@recruitmentalert.com.ng</a>.
                </p>
              )}
            </form>
          </div>
          <div className="space-y-6">
            <section className="bg-muted/50 dark:bg-muted/20 rounded-[18px] p-6">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans mb-4">
                <AlertTriangle className="size-4 text-warning inline-block mr-2 align-[-2px]" />
                Anti-Scam Operations
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                If you encounter a WhatsApp broadcast, Facebook post, or SMS directing you to a
                recruitment website whose address does not match the agency's official domain,
                please submit the link. Look-alike domains are the danger: scammers copy an
                official name into a slightly different address.
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mt-4">
                Reports help others avoid portals that do not match the official source.
              </p>
            </section>
            <section className="bg-muted/50 dark:bg-muted/20 rounded-[18px] p-6">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans mb-4">Direct Contact</h3>
              <div className="space-y-3 text-sm text-muted-foreground">
                <div>
                  <a href="mailto:contact@recruitmentalert.com.ng" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
                    <Mail className="size-4 shrink-0" />
                    <span>Email us</span>
                    <span aria-hidden="true">›</span>
                  </a>
                  <p className="mt-2 text-[13px]">contact@recruitmentalert.com.ng</p>
                </div>
                <p className="flex items-center gap-2">
                  <MapPin className="size-4 text-muted-foreground shrink-0" />
                  Kaduna, Nigeria (Shamsuddeen Yusuf)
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
