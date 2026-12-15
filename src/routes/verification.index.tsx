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
    detail: "A few Nigerian universities genuinely use Google Forms linked from their .edu.ng site, while scammers circulate standalone forms on WhatsApp. Always confirm the form on the employer's website first.",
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
            Checks
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            How to check a recruitment notice
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            Do not trust any website blindly, including this one. Every listing here carries the official source link and the real closing date so you can confirm it yourself before applying.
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
                Open listing matched to the employer&apos;s official notice or portal, with the closing date recorded.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="likely" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Real announcement, but the direct portal link or exact closing date is still being confirmed.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="unknown" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Source details are still being checked. Confirm directly on the employer&apos;s website before applying.
              </p>
            </div>
            <div className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
              <div className="w-40 shrink-0"><StatusBadge status="closed" /></div>
              <p className="text-sm leading-relaxed text-muted-foreground">
                The closing date has passed (Nigeria time) or applications have ended. Kept for reference only.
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
