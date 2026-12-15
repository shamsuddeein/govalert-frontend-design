import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";

export const Route = createFileRoute("/terms")({
  component: TermsOfServicePage,
});

export function TermsOfServicePage() {
  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Terms of Service — RecruitmentAlert"
        description="Read the Terms of Service for RecruitmentAlert.com.ng — independent Nigerian recruitment alerts."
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
            <h2 className="text-2xl font-bold tracking-tight text-foreground">Zero-Fee Policy: Beware of Scams</h2>
            <p className="mt-4 text-base leading-relaxed text-foreground">
              <strong>Official Nigerian government recruitment is 100% free.</strong> Legitimate federal and state agencies never demand money, processing fees, scratch cards, or transfers for application forms or shortlists. Selected private-sector employer openings listed on RecruitmentAlert also link directly to the employer&apos;s free official careers page. RecruitmentAlert.com.ng will NEVER charge you to view or apply for a job.
            </p>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">1. Independent Service Disclaimer</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            RecruitmentAlert.com.ng is an independent recruitment alerts website covering federal and state agencies, public institutions, and selected employers. We are not affiliated, associated, authorized, endorsed by, or officially connected with the Federal Government of Nigeria, the Federal Civil Service Commission (FCSC), or any hiring organisation. Organisation logos appear strictly for identification.
          </p>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">2. Nature of Information &amp; User Verification</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We review notices against official sources and clearly label verification status before publishing. Even so:
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>We do not originate, control, or guarantee employer recruitment announcements.</li>
            <li>
              Users are responsible for verifying every recruitment notice directly on the employer&apos;s official website before submitting personal credentials — always inspect the browser domain carefully.
            </li>
            <li>Deadlines, quotas, and eligibility requirements are controlled exclusively by the hiring organisation and may change without prior notice.</li>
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
