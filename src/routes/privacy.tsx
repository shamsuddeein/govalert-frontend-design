import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPolicyPage,
});

export function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Privacy Policy | RecruitmentAlert"
        description={SITE_SELF_DESCRIPTION}
        canonicalUrl="/privacy"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            NDPA 2023 &amp; NDPR Compliance
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Privacy Policy
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            Last Updated: December 16, 2026 · Compliant with the Nigeria Data Protection Act (NDPA 2023) &amp; NDPR 2019.
          </p>
        </div>

        <section className="mt-10 border-t border-border pt-8">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">1. Your privacy</h2>
            <p className="mt-4 text-base leading-relaxed text-foreground">
              {SITE_SELF_DESCRIPTION} RecruitmentAlert.com.ng is run by Shamsuddeen Yusuf in Kaduna, Nigeria.
            </p>
            <p className="mt-4 text-base leading-relaxed text-foreground">
              This page explains what personal data we collect, why we collect it, how long we keep it, and your rights under the <strong>Nigeria Data Protection Act 2023 (NDPA 2023)</strong> and the <strong>Nigeria Data Protection Regulation (NDPR 2019)</strong>.
            </p>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">2. What we collect &amp; why</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We collect only what we need to send you alerts and save your jobs. We never sell or rent your personal data.
          </p>
          <div className="mt-6 overflow-x-auto rounded-[12px] border border-border" tabIndex={0} aria-label="Personal data table, scroll sideways on small screens">
            <table className="w-full min-w-[640px] text-left text-sm">
              <caption className="sr-only">
                Categories of personal data collected by RecruitmentAlert, their purpose, NDPA 2023 Section 25 lawful basis, and retention period
              </caption>
              <thead className="bg-muted/70 dark:bg-card border-b border-border">
                <tr className="text-foreground">
                  <th scope="col" className="py-3 px-4 font-semibold">Data Collected</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Purpose</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Lawful Basis (NDPA 2023 s.25)</th>
                  <th scope="col" className="py-3 px-4 font-semibold">Retention Period</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="py-3 px-4 align-top font-medium">Account Details (Full Name, Email Address, optional Phone Number, Google Sign-In ID)</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Account authentication, profile display, password recovery, and alert delivery</td>
                  <td className="py-3 px-4 align-top font-medium">Contract (s.25(1)(b)(i))</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Until you delete your account in Dashboard Settings or request erasure by email (processed within 7 business days)</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 align-top font-medium">Saved Jobs, Keyword Watchers &amp; In-App Notifications</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Bookmarking openings and alerting you when matching roles are published</td>
                  <td className="py-3 px-4 align-top font-medium">Consent &amp; Contract (s.25(1)(a)-(b))</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Until you remove them in your dashboard, click unsubscribe, or delete your account</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 align-top font-medium">Browser Web Push Subscriptions</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Delivering optional browser push notifications when you explicitly opt in</td>
                  <td className="py-3 px-4 align-top font-medium">Consent (s.25(1)(a))</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Until you disable push notifications in browser or Dashboard Settings</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 align-top font-medium">Website Analytics (pages viewed, traffic source, device type, and actions such as Apply, Telegram, sign-up, alert and institution filter clicks)</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Counting visitors and improving the site. Analytics events do not include your name, email, phone, password, or alert keyword.</td>
                  <td className="py-3 px-4 align-top font-medium">Legitimate Interest (s.25(1)(b)(v))</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Kept in aggregate analytics reports under the provider retention settings</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 align-top font-medium">IP Address &amp; Security Logs</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Abuse prevention, rate-limiting, and keeping the site running safely</td>
                  <td className="py-3 px-4 align-top font-medium">Legitimate Interest (s.25(1)(b)(v))</td>
                  <td className="py-3 px-4 align-top text-muted-foreground">Short-lived in-memory rate-limit counters; hosting request logs follow provider retention</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">3. Your Rights as a Data Subject</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Under Part VI of the Nigeria Data Protection Act 2023, you have the following rights regarding your personal data:
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">Right to Access &amp; Data Portability:</strong> Download a JSON copy of your account profile, saved jobs, keyword watchers, and notifications anytime from Dashboard Settings, or request a copy by email.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Rectification:</strong> Update your name and phone number directly in Dashboard Settings or ask us to correct inaccurate records.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Erasure (Deletion):</strong> Permanently delete your account and associated records directly in Dashboard Settings, or email us for manual erasure within 7 business days.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Withdraw Consent:</strong> Every keyword alert email includes a one-click unsubscribe link, and you can remove keyword alerts or browser push subscriptions anytime.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Object:</strong> You can object to processing based on legitimate interests by contacting us.
            </li>
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">4. Third-Party Infrastructure &amp; Security</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We do not share, rent, or sell your personal data to marketers. We use the services below only to run the site and send alerts:
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">HTTPS Encryption:</strong> All traffic between your browser and our servers is encrypted over HTTPS.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Vercel &amp; Turso (libSQL):</strong> Web hosting, serverless API execution, and encrypted database storage.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Vercel Web Analytics and Speed Insights:</strong> Privacy-focused visitor counts, traffic sources, page performance, and the action events listed above.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Google Analytics 4:</strong> Visitor and traffic-source measurement, including page views and action events such as Apply, Telegram and sign-up clicks. IP anonymisation is enabled in our setup and personal details are not sent in events. Our admin dashboard also keeps first-party event counts for 180 days using hashed anonymous visitor and session IDs, page path, source and action type. Raw IP addresses are not stored in that table.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Resend:</strong> Transactional email delivery for keyword alerts, password resets, and contact reports.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Google Identity Services:</strong> Optional &ldquo;Sign in with Google&rdquo; authentication when you choose that sign-in method.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Telegram:</strong> Public broadcast channel (<code className="font-mono text-xs">@RecruitmentAlertch</code>) for job alerts.
            </li>
          </ul>
        </section>

        <div className="mt-12 border-t border-border pt-8 space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Data Controller: Shamsuddeen Yusuf (RecruitmentAlert, Kaduna, Nigeria). For privacy enquiries, email{" "}
            <span className="font-mono text-foreground">contact@recruitmentalert.com.ng</span> or use our Contact page.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href="mailto:contact@recruitmentalert.com.ng"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>Email us</span>
              <span aria-hidden="true">›</span>
            </a>
            <Link
              to="/contact"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-card px-5 text-sm font-semibold text-primary transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span>Contact page</span>
              <span aria-hidden="true">›</span>
            </Link>
            <Link
              to="/terms"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-foreground underline decoration-muted-foreground underline-offset-4 hover:text-primary"
            >
              Read the Terms of Service <span aria-hidden="true" className="ml-1">›</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
