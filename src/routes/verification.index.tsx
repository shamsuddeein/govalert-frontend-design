import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { StatusBadge } from "../components/jobs/JobShared";

export const Route = createFileRoute("/verification/")({
  component: VerificationPage,
});

const applicantChecks = [
  {
    title: "Check the domain before entering any details",
    detail: "Confirm the address against the organisation's genuine .gov.ng, .edu.ng, or confirmed corporate domain in our Agency Directory. Watch out for extra hyphens, .online/.site domains, or blog subdomains.",
  },
  {
    title: "Confirm the closing date on the original notice",
    detail: "Closing dates on RecruitmentAlert are counted from the employer's own advert date in Africa/Lagos time. Whenever an advert gives an ambiguous period, we say the exact date is unconfirmed.",
  },
  {
    title: "Never pay for a government job form, PIN, or shortlist",
    detail: "Official Nigerian federal and state recruitment is free. Any request for payment into a personal or third-party account is a scam.",
  },
  {
    title: "Verify institutional Google Forms from the employer's website",
    detail: "A few Nigerian universities link a Google Form directly from their own .edu.ng announcement, while scammers share standalone forms in WhatsApp chats. Only fill a form you confirmed on the employer's own site.",
  },
];

function VerificationPage() {
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Sources & Scam Checks", item: "https://www.recruitmentalert.com.ng/verification" },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="How to Check Any Nigerian Recruitment Notice — RecruitmentAlert"
        description="Every RecruitmentAlert listing carries its official source link and real closing date. Learn how to confirm official domains, read status labels, and spot recruitment scams."
        canonicalUrl="/verification"
        jsonLd={breadcrumbSchema}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Sources &amp; Safety
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Confirm the official source before you apply
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            Do not take any website&apos;s word for a vacancy — including ours. Every listing on RecruitmentAlert links directly to the employer&apos;s official notice and states the real closing date so you can verify it yourself.
          </p>
        </div>

        {/* Truth-first applicant checks */}
        <section className="mt-10 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Four checks before applying</h2>
          <ol className="mt-6 divide-y divide-border border-t border-b border-border">
            {applicantChecks.map((item, idx) => (
              <li key={item.title} className="flex gap-4 py-5">
                <span className="font-mono text-sm font-bold text-primary shrink-0 pt-0.5">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-base font-bold text-foreground">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Plain status label glossary */}
        <section className="mt-10 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What listing labels mean</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            RecruitmentAlert is an independent tracker, not a government agency. Private universities and private employers are marked plainly where listed.
          </p>
          <div className="mt-6 divide-y divide-border border-t border-b border-border">
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="verified" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Active opening traced directly to the employer&apos;s official notice or portal, with closing date recorded.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="likely" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Credible announcement, but direct portal URL or exact closing date is still being confirmed.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="unknown" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Source details are being checked — confirm directly on the employer&apos;s official website before applying.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="closed" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                The closing date has passed (Africa/Lagos time) or applications have ended. Kept for reference only.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-10 border-t border-border pt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <Link
            to="/jobs"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Browse open jobs
          </Link>
          <Link to="/agencies" className="inline-flex min-h-[36px] items-center font-semibold text-primary hover:underline underline-offset-4">
            Official agency portals <span aria-hidden="true" className="ml-1">›</span>
          </Link>
          <Link to="/contact" className="inline-flex min-h-[36px] items-center font-semibold text-primary hover:underline underline-offset-4">
            Report a fake portal <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
