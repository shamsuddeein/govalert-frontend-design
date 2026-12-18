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
    title: "Check the web address first",
    detail: "Match the link against the agency's real .gov.ng, .edu.ng, or official company address in our Agency Directory. Watch out for extra hyphens, .online or .site domains, and blog links.",
  },
  {
    title: "Check the closing date on the original advert",
    detail: "Closing dates here are counted from the employer's own publication date in Nigeria time (Africa/Lagos). If an advert is unclear about its deadline, we say the exact date is unconfirmed.",
  },
  {
    title: "Never pay for a government job form or shortlist",
    detail: "Official Nigerian government recruitment is free. Any request to pay into a personal account, buy a PIN, or pay for a shortlist is a scam.",
  },
  {
    title: "Only fill a Google Form if you found it on the employer's own site",
    detail: "A few Nigerian universities link a Google Form from their .edu.ng site, while scammers share standalone forms on WhatsApp. Always confirm the form on the employer's website first.",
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
        title="How to Know a Job Here Is Real | RecruitmentAlert"
        description="Each job shows where we found it and the real closing date. Four simple checks before you apply."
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
            Checks
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            How to know a job here is real
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            Do not trust any website blindly, including ours. Each job shows where we found it and the real closing date so you can confirm it yourself before you apply.
          </p>
        </div>

        {/* Truth-first applicant checks */}
        <section className="mt-10 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Four things to check before you apply</h2>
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
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What the labels mean</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            RecruitmentAlert is independent and not a government agency. When a private university or private company is listed, it is clearly marked.
          </p>
          <div className="mt-6 divide-y divide-border border-t border-b border-border">
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="verified" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Open now. Checked on the employer&apos;s own website, with the closing date from the advert.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="likely" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                It looks real, but we have not confirmed it on the employer&apos;s own site yet. Check there before you apply.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="unknown" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We are still checking this one.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="closed" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                We leave it up so you can still see it. You cannot apply.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6"><div className="w-40 shrink-0"><StatusBadge status="new" /></div><p className="text-sm leading-relaxed text-muted-foreground">New Opening in filters. Recently added and open.</p></div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6"><div className="w-40 shrink-0"><StatusBadge status="urgent" /></div><p className="text-sm leading-relaxed text-muted-foreground">Closing Soon in filters. Deadline is near; red means today or tomorrow.</p></div>
            <p className="py-4 text-sm text-muted-foreground">Confirmed Source in filters means Open above: checked on employer site.</p>
          </div>
        </section>

        <div className="mt-10 border-t border-border pt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          <Link
            to="/jobs"
            className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Browse open jobs
          </Link>
          <Link to="/agencies" className="inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline underline-offset-4">
            Official agency portals <span aria-hidden="true" className="ml-1">›</span>
          </Link>
          <Link to="/contact" className="inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline underline-offset-4">
            Report a fake portal <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
