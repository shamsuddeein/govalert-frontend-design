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
        description="Read the Terms of Service for RecruitmentAlert.com.ng — independent, human-checked Nigerian government recruitment alerts."
        canonicalUrl="/terms"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pt-10 pb-24 sm:px-6 outline-none">
        <div className="mb-8">
          <BackButton to="/" label="Back to Home" />
        </div>

        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Legal Agreement
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">Terms of Service</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Last Updated: July 25, 2026 • Terms governing the use of RecruitmentAlert.com.ng.
          </p>
        </header>

        <section className="mt-12 border-t pt-10">
          <div className="rounded-[18px] bg-muted/50 p-6">
            <h2 className="text-2xl font-bold tracking-tight">Zero Fee Guarantee: Beware of Scams</h2>
            <p className="mt-4 text-base leading-relaxed">
              <strong>Official Nigerian Government recruitment is 100% FREE.</strong> Legitimate federal agencies (Customs, Immigration, Police, EFCC, Civil Service, NNPC) never demand money, processing fees, scratch cards, or payments for application forms. RecruitmentAlert.com.ng will NEVER ask you for money or fees. If anyone asks you for money in exchange for a government job, it is a scam.
            </p>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">1. Independent Service Disclaimer</h2>
          <p className="mt-4 text-base leading-relaxed">
            RecruitmentAlert.com.ng is an independent recruitment alerts website. Alerts are checked by a person before they are posted. We are not affiliated, associated, authorized, endorsed by, or in any way officially connected with the Federal Government of Nigeria, the Federal Civil Service Commission (FCSC), or any Ministries, Departments, and Agencies (MDAs).
          </p>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">2. Nature of Information &amp; User Verification</h2>
          <p className="mt-4 text-base leading-relaxed">
            We check recruitment notices against the official government websites before posting them. Even so:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>We do not originate or control government portal announcements.</li>
            <li>
              Users are solely responsible for verifying recruitment notices directly on the agency&apos;s official website before submitting credentials or personal information — check that the domain matches the agency&apos;s real official domain, because look-alike domains are the danger.
            </li>
            <li>Recruitment deadlines and requirements are determined exclusively by official agencies and may change without notice.</li>
          </ul>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">3. Acceptable Use Policy</h2>
          <p className="mt-4 text-base leading-relaxed">
            You agree to use RecruitmentAlert.com.ng for legitimate job search purposes. You must not:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>Attempt to scrape, overload, or compromise our alert distribution system.</li>
            <li>Use automated bots or scripts to query our public APIs beyond reasonable rate limits.</li>
            <li>Impersonate RecruitmentAlert staff or send fake job alerts to third parties.</li>
          </ul>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">4. Limitation of Liability</h2>
          <p className="mt-4 text-base leading-relaxed">
            RecruitmentAlert.com.ng provides recruitment alerts &quot;as is&quot; without warranties of any kind. In no event shall RecruitmentAlert or its operators be liable for any decision made or action taken by an applicant in reliance upon information retrieved from external portal URLs.
          </p>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">Questions Regarding Terms of Service?</h2>
          <p className="mt-4 text-base leading-relaxed">
            Email: <a href="mailto:contact@recruitmentalert.com.ng" className="font-medium text-foreground underline decoration-muted-foreground underline-offset-4">contact@recruitmentalert.com.ng</a>
          </p>
        </section>

        <div className="mt-12 border-t pt-8">
          <Link to="/privacy" className="text-sm font-medium text-foreground underline decoration-muted-foreground underline-offset-4">
            Read the Privacy Policy <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
