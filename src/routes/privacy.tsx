import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  mergeCmsRecordWithBase,
  type CmsPrivacyContent,
} from "../lib/cmsTypes";
import { DEFAULT_PRIVACY_PAGE } from "../lib/cms/legalDefaults";

export const Route = createFileRoute("/privacy")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "privacy" } }).catch(() => null);
    return { rawCms };
  },
  component: PrivacyPolicyRoute,
});

function PrivacyPolicyRoute() {
  const { rawCms } = Route.useLoaderData();
  return <PrivacyPolicyPage rawCms={rawCms} />;
}

export function PrivacyPolicyPage({
  rawCms = null,
}: {
  rawCms?: Record<string, unknown> | null;
} = {}) {
  const cmsPage =
    mergeCmsRecordWithBase<CmsPrivacyContent>(DEFAULT_PRIVACY_PAGE, "privacy", rawCms) ??
    DEFAULT_PRIVACY_PAGE;
  const rows =
    Array.isArray(cmsPage.content.collectTableRows) && cmsPage.content.collectTableRows.length > 0
      ? cmsPage.content.collectTableRows
      : DEFAULT_PRIVACY_PAGE.content.collectTableRows;
  const rightsItems =
    Array.isArray(cmsPage.content.rightsItems) && cmsPage.content.rightsItems.length > 0
      ? cmsPage.content.rightsItems
      : DEFAULT_PRIVACY_PAGE.content.rightsItems;
  const infraItems =
    Array.isArray(cmsPage.content.infrastructureItems) && cmsPage.content.infrastructureItems.length > 0
      ? cmsPage.content.infrastructureItems
      : DEFAULT_PRIVACY_PAGE.content.infrastructureItems;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title={cmsPage.seoTitle || "Privacy Policy | RecruitmentAlert"}
        description={cmsPage.seoDescription || SITE_SELF_DESCRIPTION}
        canonicalUrl="/privacy"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {cmsPage.eyebrow || "NDPA 2023 & NDPR Compliance"}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "Privacy Policy"}
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {cmsPage.subtitle}
          </p>
        </div>

        <section className="mt-10 border-t border-border pt-8">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {cmsPage.content.introHeading || "1. Your privacy"}
            </h2>
            {(cmsPage.content.introParagraphs || DEFAULT_PRIVACY_PAGE.content.introParagraphs).map((p, i) => (
              <p key={i} className="mt-4 text-base leading-relaxed text-foreground">
                {p}
              </p>
            ))}
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.collectHeading || "2. What we collect & why"}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            {cmsPage.content.collectIntro}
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
                {rows.map((row) => (
                  <tr key={row.dataCollected}>
                    <td className="py-3 px-4 align-top font-medium">{row.dataCollected}</td>
                    <td className="py-3 px-4 align-top text-muted-foreground">{row.purpose}</td>
                    <td className="py-3 px-4 align-top font-medium">{row.lawfulBasis}</td>
                    <td className="py-3 px-4 align-top text-muted-foreground">{row.retentionPeriod}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.rightsHeading || "3. Your Rights as a Data Subject"}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            {cmsPage.content.rightsIntro}
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            {rightsItems.map((item) => (
              <li key={item.label}>
                <strong className="font-semibold text-foreground">{item.label}</strong>{" "}
                {item.detail}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.infrastructureHeading || "4. Third-Party Infrastructure & Security"}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            {cmsPage.content.infrastructureIntro}
          </p>
          <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
            {infraItems.map((item) => (
              <li key={item.label}>
                <strong className="font-semibold text-foreground">{item.label}</strong>{" "}
                {item.detail}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            5. Cookies &amp; Advertising
          </h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We use cookies and similar technologies to keep you signed in, remember
            your preferences, and measure how the site is used, including through
            Google Analytics.
          </p>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We also use Google AdSense to show advertising. Google is a third-party
            vendor and uses cookies, including the DoubleClick cookie, to serve ads
            based on your visits to this site and other sites on the internet.
            Google&apos;s use of advertising cookies enables it and its partners to
            serve ads to you based on your visit to this site and other sites.
          </p>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            You can opt out of personalised advertising in{" "}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline decoration-muted-foreground underline-offset-4 hover:text-foreground"
            >
              Google Ads Settings
            </a>
            , and opt out of some third-party vendors&apos; use of cookies for
            personalised advertising at{" "}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-primary underline decoration-muted-foreground underline-offset-4 hover:text-foreground"
            >
              aboutads.info
            </a>
            . You can also block or delete cookies in your browser settings, though
            some parts of the site may not work properly if you do.
          </p>
        </section>

        <div className="mt-12 border-t border-border pt-8 space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {cmsPage.content.controllerFooterNote}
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
