import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { StatusBadge } from "../components/jobs/JobShared";

export const Route = createFileRoute("/verification/")({
  component: VerificationPage,
});

const stages = [
  {
    n: 1,
    title: "Notice Found",
    body: "Each alert begins from an employer's official website, Federal Character Commission advert, or confirmed institutional publication — never from forwarded WhatsApp chains.",
  },
  {
    n: 2,
    title: "Details Checked",
    body: "Positions, eligibility requirements, closing date wording, and application method (online portal or paper submission) are checked against the notice.",
  },
  {
    n: 3,
    title: "Official Source Checked",
    body: "The application address is checked against the organisation's official domain (such as .gov.ng, .edu.ng, or confirmed corporate careers portal) so look-alike fee-collecting portals are rejected.",
  },
  {
    n: 4,
    title: "Published with Verification Record",
    body: "The alert is published on RecruitmentAlert and Telegram with a direct link to the official source and an individual verification report page recording the source evidence.",
  },
];

const scamChecklist = [
  {
    title: "Never pay for a government job form or shortlist",
    detail: "Official Nigerian federal and state recruitment portals do not charge application, screening, CBT, or appointment fees. Any request to pay into a personal or third-party bank account is a scam.",
  },
  {
    title: "Check the domain carefully before entering personal details",
    detail: "Look for the organisation's genuine .gov.ng, .edu.ng, or verified institutional domain in our Agency Directory. Watch out for look-alike spellings, extra hyphens, or free blog subdomains.",
  },
  {
    title: "Verify institutional forms from the agency's own notice",
    detail: "A few Nigerian universities legitimately link Google Forms from their official .edu.ng recruitment page, while scammers circulate standalone forms. Never fill a form unless you reached it from the employer's own official notice.",
  },
  {
    title: "Treat 'closing tonight' WhatsApp broadcasts with skepticism",
    detail: "Fake recruitment messages manufacture panic to push applicants into paying before checking. Always verify whether the agency is actually recruiting on its official portal or our directory.",
  },
];

function VerificationPage() {
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Verification Methodology", item: "https://www.recruitmentalert.com.ng/verification" },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="How RecruitmentAlert Checks Listings & How to Spot Scams"
        description="How RecruitmentAlert checks every recruitment notice against the official source before posting it, what each status label means, and how to spot recruitment scams."
        canonicalUrl="/verification"
        jsonLd={breadcrumbSchema}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Verification &amp; Safety
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            How Every Alert Is Checked
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            How RecruitmentAlert checks recruitment notices against official sources before publishing, what each status label means, and how to spot fake recruitment portals.
          </p>
        </div>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Four-step review process</h2>
          <ol className="mt-8 divide-y divide-border">
            {stages.map((s) => (
              <li key={s.n} className="flex gap-5 py-7 first:pt-0">
                <span className="font-mono text-sm font-bold text-primary shrink-0 pt-0.5">
                  {String(s.n).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-foreground">{s.title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Status label glossary */}
        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What our status labels mean</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            RecruitmentAlert is an independent alert platform, not a government body. We label the verification state of every listing honestly instead of claiming every post is guaranteed.
          </p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-[12px] border border-border bg-card p-4 space-y-2">
              <StatusBadge status="verified" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Traced directly to the employer&apos;s official website or FCC notice with editorial review and source timestamp recorded.
              </p>
            </div>
            <div className="rounded-[12px] border border-border bg-card p-4 space-y-2">
              <StatusBadge status="likely" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Strong source indicators, but full direct portal confirmation or exact closing date is still being cross-checked.
              </p>
            </div>
            <div className="rounded-[12px] border border-border bg-card p-4 space-y-2">
              <StatusBadge status="unknown" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Under review or source metadata pending update — always verify directly on the organisation&apos;s official portal.
              </p>
            </div>
            <div className="rounded-[12px] border border-border bg-card p-4 space-y-2">
              <StatusBadge status="closed" />
              <p className="text-xs leading-relaxed text-muted-foreground">
                The published closing date has passed (Africa/Lagos time) or the employer ended intake. Retained for archival reference only.
              </p>
            </div>
          </div>
        </section>

        {/* Scam-spotting checklist promised by title & intro */}
        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">How to spot recruitment scams</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            Use these checks whenever you see a Nigerian recruitment announcement on WhatsApp, Facebook, X, or Telegram:
          </p>
          <ul className="mt-6 space-y-4">
            {scamChecklist.map((item) => (
              <li key={item.title} className="rounded-[12px] border border-border bg-muted/50 dark:bg-card p-4 sm:p-5">
                <h3 className="text-[15px] font-bold text-foreground">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{item.detail}</p>
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap gap-4 text-sm">
            <Link to="/blog" className="inline-flex min-h-[36px] items-center font-semibold text-primary hover:underline underline-offset-4">
              Read anti-scam guides <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/agencies" className="inline-flex min-h-[36px] items-center font-semibold text-primary hover:underline underline-offset-4">
              Check official agency portals <span aria-hidden="true" className="ml-1">›</span>
            </Link>
            <Link to="/contact" className="inline-flex min-h-[36px] items-center font-semibold text-primary hover:underline underline-offset-4">
              Report a suspicious portal <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </section>

        <div className="mt-12 border-t border-border pt-8">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Get verified alerts on Telegram, or browse our frequently asked questions.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a
              href="https://t.me/RecruitmentAlertch"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
            >
              <span>Join Telegram channel</span>
              <span aria-hidden="true">›</span>
            </a>
            <Link
              to="/faq"
              className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
            >
              <span>Frequently Asked Questions</span>
              <span aria-hidden="true">›</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
