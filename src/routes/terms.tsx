import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";

export const Route = createFileRoute("/terms")({
  component: TermsOfServicePage,
});

export function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Terms of Service — RecruitmentAlert"
        description={SITE_SELF_DESCRIPTION}
        canonicalUrl="/terms"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Legal Agreement
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Terms of Service
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            Last Updated: December 15, 2026 · Terms governing the use of RecruitmentAlert.com.ng.
          </p>
        </div>

        <section className="mt-10 border-t border-border pt-8">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">Do not pay anybody</h2>
            <p className="mt-4 text-base leading-relaxed text-foreground">
              <strong>Government recruitment in Nigeria is free.</strong> Real federal and state agencies do not ask for money, scratch cards, or bank transfers for job forms or shortlists. RecruitmentAlert.com.ng will never ask you to pay to see or apply for a job.
            </p>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">1. Not a government site</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            {SITE_SELF_DESCRIPTION} We are not part of the Federal Government, FCSC, or any agency hiring here. Logos only help you recognise the agency. They don&apos;t mean the agency supports us.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">2. Check the employer&apos;s own advert</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We check every advert on the employer&apos;s own website before posting it. Even so:
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>We do not run or control any employer&apos;s recruitment.</li>
            <li>
              Always check the employer&apos;s own website before you enter your details — check the web address carefully in your browser.
            </li>
            <li>Closing dates, positions, and requirements are set by the hiring organisation and can change at any time.</li>
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">3. Acceptable Use Policy</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            You agree to use RecruitmentAlert.com.ng for legitimate job discovery and research. You must not:
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>Attempt to scrape, overload, or compromise our alert distribution system.</li>
            <li>Use automated bots or scripts to query our public APIs beyond reasonable rate limits.</li>
            <li>Impersonate RecruitmentAlert staff or distribute fraudulent recruitment alerts.</li>
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">4. Limitation of Liability</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            RecruitmentAlert.com.ng provides recruitment summaries &quot;as is&quot; without warranties of any kind. In no event shall RecruitmentAlert or its operators be liable for any decision made or action taken by an applicant in reliance upon external websites or employer notices.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">5. Questions Regarding Terms of Service</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Email{" "}
            <a
              href="mailto:contact@recruitmentalert.com.ng"
              className="font-medium text-primary underline underline-offset-4"
            >
              contact@recruitmentalert.com.ng
            </a>{" "}
            or visit our{" "}
            <Link to="/contact" className="font-medium text-primary underline underline-offset-4">
              Contact page
            </Link>
            .
          </p>
        </section>

        <div className="mt-12 border-t border-border pt-8">
          <Link
            to="/privacy"
            className="inline-flex min-h-[36px] items-center text-sm font-semibold text-foreground underline decoration-muted-foreground underline-offset-4 hover:text-primary"
          >
            Read the Privacy Policy <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
