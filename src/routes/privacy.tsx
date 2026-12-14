import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPolicyPage,
});

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Privacy Policy — RecruitmentAlert (NDPA 2023 Compliant)"
        description="Read the official Privacy Policy for RecruitmentAlert. NDPA 2023 and NDPR compliant data privacy guidelines for job seekers."
        canonicalUrl="/privacy"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pt-10 pb-24 sm:px-6 outline-none">
        <div className="mb-8">
          <BackButton to="/" label="Back to Home" />
        </div>

        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            NDPR &amp; NDPA 2023 Compliance
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">Privacy Policy</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Last Updated: December 14, 2026 • Compliant with the Nigeria Data Protection Act (NDPA 2023) &amp; NDPR 2019.
          </p>
        </header>

        <section className="mt-12 border-t pt-10">
          <div className="rounded-[18px] bg-muted/50 p-6">
            <h2 className="text-2xl font-bold tracking-tight">1. Our Commitment to Your Privacy</h2>
            <p className="mt-4 text-base leading-relaxed">
              RecruitmentAlert.com.ng (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) runs a recruitment alerts website for Nigerian federal government jobs. Every alert is checked by a person before it is posted. We respect the privacy of every Nigerian job seeker who visits our site, subscribes to alerts, or interacts with our Telegram bot.
            </p>
            <p className="mt-4 text-base leading-relaxed">
              This Privacy Policy explains what personal data we collect, why we collect it, how long we retain it, and how you can exercise your legal rights under the <strong>Nigeria Data Protection Regulation (NDPR 2019)</strong> and the <strong>Nigeria Data Protection Act of 2023 (NDPA 2023)</strong>.
            </p>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">2. Personal Data We Collect &amp; Lawful Basis</h2>
          <p className="mt-4 text-base leading-relaxed">
            We collect only the minimum data necessary to provide you with verified job alerts. We do not sell your personal data to anyone.
          </p>
          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-muted-foreground">
                  <th className="py-3 pr-4 font-medium">Data Collected</th>
                  <th className="py-3 pr-4 font-medium">Purpose</th>
                  <th className="py-3 pr-4 font-medium">Lawful Basis (NDPR Art. 2.2)</th>
                  <th className="py-3 font-medium">Retention Period</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                <tr>
                  <td className="py-3 pr-4 align-top font-medium">Account Details (Full Name, Email Address, optional Phone Number, Google Sign-In ID)</td>
                  <td className="py-3 pr-4 align-top">Account authentication, profile display, and keyword alert delivery</td>
                  <td className="py-3 pr-4 align-top font-medium">Contract (Service fulfillment)</td>
                  <td className="py-3 align-top">Until you request account deletion (processed manually on request)</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top font-medium">Saved Jobs, Keyword Watchers &amp; In-App Notifications</td>
                  <td className="py-3 pr-4 align-top">Bookmarking openings and alerting you when matching roles are published</td>
                  <td className="py-3 pr-4 align-top font-medium">Consent &amp; Contract</td>
                  <td className="py-3 align-top">Until you remove them in your dashboard, unsubscribe, or delete your account</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top font-medium">Browser Push Subscriptions &amp; Telegram Bot Chat IDs</td>
                  <td className="py-3 pr-4 align-top">Delivering optional Web Push or Telegram bot updates you explicitly opt into</td>
                  <td className="py-3 pr-4 align-top font-medium">Consent</td>
                  <td className="py-3 align-top">Until you revoke browser notifications or stop/delete your subscription</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top font-medium">IP Address &amp; Security Metadata</td>
                  <td className="py-3 pr-4 align-top">Abuse prevention, rate-limiting &amp; platform security</td>
                  <td className="py-3 pr-4 align-top font-medium">Legitimate Interest (Platform safety)</td>
                  <td className="py-3 align-top">Ephemeral in-memory rate-limit counters; hosting request logs follow provider retention</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">3. Your Rights as a Data Subject</h2>
          <p className="mt-4 text-base leading-relaxed">
            Under Part IV of the Nigeria Data Protection Act 2023, you have the following rights regarding your personal data:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">Right to Access (Information):</strong> You can request a copy of all data we hold about you.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Rectification:</strong> You can request that inaccurate or incomplete data be corrected.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Erasure (Deletion):</strong> You can request complete deletion of your personal data from our systems.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Withdraw Consent:</strong> Every keyword alert email includes a one-click unsubscribe link, and you can also remove keyword alerts anytime from your Dashboard.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Object:</strong> You can object to processing based on legitimate interests.
            </li>
          </ul>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">4. Third-Party Infrastructure &amp; Security</h2>
          <p className="mt-4 text-base leading-relaxed">
            We do not share, rent, or sell your personal data with third-party marketers. To operate the service reliably, we use the following infrastructure providers strictly as data processors:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">HTTPS Encryption:</strong> All data between your browser and our servers travels over HTTPS.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Vercel &amp; Turso (libSQL):</strong> Web hosting, serverless API execution, and encrypted database storage.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Resend:</strong> Transactional email delivery for keyword job alerts you subscribe to.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Google Identity Services:</strong> Optional &ldquo;Sign in with Google&rdquo; authentication when you choose that sign-in method.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Telegram:</strong> Optional alert broadcasting and bot interactions if you join our channel or message <code className="font-mono text-xs">@govalerts_bot</code>.
            </li>
          </ul>
        </section>

        <div className="mt-12 border-t pt-8">
          <p className="text-sm leading-relaxed text-muted-foreground">
            For any question about your data, email us at contact@recruitmentalert.com.ng. We will answer as quickly as we can and delete your data when you ask.
          </p>
          <a href="mailto:contact@recruitmentalert.com.ng" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38] mt-4">
            <span>Email us</span>
            <span aria-hidden="true">›</span>
          </a>
          <Link to="/terms" className="mt-6 inline-block text-sm font-medium text-foreground underline decoration-muted-foreground underline-offset-4">
            Read the Terms of Service <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
