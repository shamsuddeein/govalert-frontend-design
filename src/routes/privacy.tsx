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
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pb-24 sm:px-6 outline-none">
        <div className="mb-8">
          <BackButton to="/" label="Back to Home" />
        </div>

        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            NDPR &amp; NDPA 2023 Compliance
          </p>
          <h1 className="mt-3 text-4xl font-bold tracking-tight sm:text-5xl">Privacy Policy</h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            Last Updated: July 25, 2026 • Compliant with the Nigeria Data Protection Act (NDPA 2023) &amp; NDPR 2019.
          </p>
        </header>

        <section className="mt-12 border-t pt-10">
          <div className="rounded-[18px] bg-muted/50 p-6">
            <h2 className="text-2xl font-bold tracking-tight">1. Our Commitment to Your Privacy</h2>
            <p className="mt-4 text-base leading-relaxed">
              RecruitmentAlert.com.ng (&quot;we&quot;, &quot;our&quot;, or &quot;us&quot;) runs a recruitment alerts website for Nigerian federal and state government agencies. We are committed to protecting your personal data and respecting your rights under the Nigeria Data Protection Act (NDPA 2023) and the Nigeria Data Protection Regulation (NDPR 2019). We respect the privacy of every Nigerian job seeker who visits our site, subscribes to alerts, or interacts with our content.
            </p>
            <p className="mt-4 text-base leading-relaxed">
              This Privacy Policy explains what personal data we collect, why we collect it, how long we retain it, who we share it with (if at all), and what rights you have over it.
            </p>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">2. Personal Data We Collect &amp; Lawful Basis</h2>
          <p className="mt-4 text-base leading-relaxed">
            We collect only the minimum data necessary to provide you with verified job alerts. We do not sell, rent, or share your personal data with third parties for marketing purposes. Every alert is checked by a person before it is posted.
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
                  <td className="py-3 pr-4 align-top">Email Address</td>
                  <td className="py-3 pr-4 align-top">Send you job alerts and notifications</td>
                  <td className="py-3 pr-4 align-top">Consent (Art. 2.2(a))</td>
                  <td className="py-3 align-top">Until you unsubscribe or request deletion</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">First Name (Optional)</td>
                  <td className="py-3 pr-4 align-top">Personalize alerts and salutations</td>
                  <td className="py-3 pr-4 align-top">Consent (Art. 2.2(a))</td>
                  <td className="py-3 align-top">Until you unsubscribe or request deletion</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">IP Address, Browser &amp; Device Data (Analytics)</td>
                  <td className="py-3 pr-4 align-top">Understand site usage, prevent fraud &amp; improve content</td>
                  <td className="py-3 pr-4 align-top">Legitimate Interest (Art. 2.2(b))</td>
                  <td className="py-3 align-top">Anonymized after 90 days</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">Job Preferences / Interests</td>
                  <td className="py-3 pr-4 align-top">Filter alerts to match your profile</td>
                  <td className="py-3 pr-4 align-top">Consent (Art. 2.2(a))</td>
                  <td className="py-3 align-top">Until you unsubscribe or request deletion</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">Contact Messages (Name, Email, Message Content)</td>
                  <td className="py-3 pr-4 align-top">Respond to your inquiries and feedback</td>
                  <td className="py-3 pr-4 align-top">Legitimate Interest (Art. 2.2(b))</td>
                  <td className="py-3 align-top">12 months after resolution</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">Cookie Data (Session, Preferences)</td>
                  <td className="py-3 pr-4 align-top">Remember your preferences and ensure security</td>
                  <td className="py-3 pr-4 align-top">Legitimate Interest (Art. 2.2(b))</td>
                  <td className="py-3 align-top">6 months (Session: until browser close)</td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 align-top">Telegram Chat ID (if subscribed via Telegram)</td>
                  <td className="py-3 pr-4 align-top">Send alerts directly to your Telegram</td>
                  <td className="py-3 pr-4 align-top">Consent (Art. 2.2(a))</td>
                  <td className="py-3 align-top">Until you unsubscribe</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">3. How We Use Your Information</h2>
          <p className="mt-4 text-base leading-relaxed">We use your personal data solely to:</p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>Send you timely, accurate recruitment alerts for Nigerian government agencies.</li>
            <li>Personalize the alerts based on your stated preferences.</li>
            <li>Respond to your questions, feedback, or complaints.</li>
            <li>Analyze aggregated, anonymized usage data to improve our service.</li>
            <li>Comply with our legal obligations under the NDPA 2023.</li>
          </ul>
          <p className="mt-4 text-base leading-relaxed">
            We will never sell your data. We do not share your personal data with any third-party advertiser. We only share data with our service providers (e.g., email delivery, hosting) under strict data processing agreements, and only to the extent necessary to operate the service.
          </p>
        </section>

        <section className="mt-12 border-t pt-10">
          <div className="rounded-[18px] bg-muted/50 p-6">
            <h2 className="text-2xl font-bold tracking-tight">4. How to Exercise Your Rights (Instant Options)</h2>
          </div>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">5. Your Rights Under the NDPA 2023</h2>
          <p className="mt-4 text-base leading-relaxed">
            As a Nigerian data subject, you have the following rights. You can exercise any of these rights at any time by emailing privacy@recruitmentalert.com.ng, and we will respond within 30 days, as required by law:
          </p>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-base leading-relaxed text-muted-foreground">
            <li>
              <strong className="font-semibold text-foreground">Right to Access:</strong> Request a copy of the personal data we hold about you.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Rectification:</strong> Ask us to correct inaccurate or incomplete data.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Erasure:</strong> Request deletion of your personal data (&quot;right to be forgotten&quot;).
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Restriction:</strong> Ask us to restrict processing of your data in certain circumstances.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Data Portability:</strong> Receive your data in a structured, commonly used format.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Object:</strong> Object to processing based on legitimate interest.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Withdraw Consent:</strong> Withdraw your consent at any time, without affecting the lawfulness of processing before withdrawal.
            </li>
            <li>
              <strong className="font-semibold text-foreground">Right to Lodge a Complaint:</strong> Complain to the Nigeria Data Protection Commission (NDPC) if you believe your rights have been violated.
            </li>
          </ul>
          <p className="mt-4 text-base leading-relaxed">
            To exercise your rights, simply email privacy@recruitmentalert.com.ng with your request. We will verify your identity before fulfilling your request to protect your data from unauthorized access.
          </p>
        </section>

        <div className="mt-12 border-t pt-8">
          <p className="text-sm leading-relaxed text-muted-foreground">
            For any question, complaint, or to exercise your rights, contact our Data Protection Officer at privacy@recruitmentalert.com.ng. If you are not satisfied with our response, you have the right to lodge a complaint with the Nigeria Data Protection Commission (NDPC) at info@ndpc.gov.ng.
          </p>
          <Link to="/terms" className="mt-6 inline-block text-sm font-medium text-foreground underline decoration-muted-foreground underline-offset-4">
            Read the Terms of Service <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
