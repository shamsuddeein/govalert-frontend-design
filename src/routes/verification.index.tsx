import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { StatusBadge } from "../components/jobs/JobShared";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsVerificationContent,
} from "../lib/cmsTypes";
import { DEFAULT_VERIFICATION_PAGE } from "../lib/cms/verificationDefault";

export const Route = createFileRoute("/verification/")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "verification" } }).catch(() => null);
    return { rawCms };
  },
  component: VerificationPage,
});

function VerificationPage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage =
    mergeCmsRecordWithBase<CmsVerificationContent>(DEFAULT_VERIFICATION_PAGE, "verification", rawCms) ??
    DEFAULT_VERIFICATION_PAGE;
  const checks =
    Array.isArray(cmsPage.content.applicantChecks) && cmsPage.content.applicantChecks.length > 0
      ? cmsPage.content.applicantChecks
      : DEFAULT_VERIFICATION_PAGE.content.applicantChecks;
  const glossary =
    Array.isArray(cmsPage.content.glossaryItems) && cmsPage.content.glossaryItems.length > 0
      ? cmsPage.content.glossaryItems
      : DEFAULT_VERIFICATION_PAGE.content.glossaryItems;
  const ctas =
    Array.isArray(cmsPage.content.ctas) && cmsPage.content.ctas.length > 0
      ? cmsPage.content.ctas
      : DEFAULT_VERIFICATION_PAGE.content.ctas;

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
        title={cmsPage.seoTitle || "How to Know a Job Here Is Real | RecruitmentAlert"}
        description={
          cmsPage.seoDescription ||
          "Each job shows where we found it and the real closing date. Four simple checks before you apply."
        }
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
            {cmsPage.eyebrow || "Checks"}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "How to know a job here is real"}
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {cmsPage.subtitle}
          </p>
        </div>

        {/* Truth-first applicant checks */}
        <section className="mt-10 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.checksHeading || "Four things to check before you apply"}
          </h2>
          <ol className="mt-6 divide-y divide-border border-t border-b border-border">
            {checks.map((item, idx) => (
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
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.glossaryHeading || "What the labels mean"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {cmsPage.content.glossaryIntro}
          </p>
          <div className="mt-6 divide-y divide-border border-t border-b border-border">
            {glossary.map((g) => (
              <div key={g.status} className="py-4 flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6">
                <div className="w-40 shrink-0"><StatusBadge status={g.status} /></div>
                <p className="text-sm leading-relaxed text-muted-foreground">{g.description}</p>
              </div>
            ))}
            <p className="py-4 text-sm text-muted-foreground">{cmsPage.content.glossaryFootnote}</p>
          </div>
        </section>

        <div className="mt-10 border-t border-border pt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
          {ctas.map((cta, idx) => {
            const safeTo = isSafeCmsLinkUrl(cta.to, false) ? cta.to : "/jobs";
            if (idx === 0) {
              return (
                <Link
                  key={`${safeTo}:${cta.label}`}
                  to={safeTo as "/jobs"}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                >
                  {cta.label}
                </Link>
              );
            }
            return (
              <Link
                key={`${safeTo}:${cta.label}`}
                to={safeTo as "/agencies"}
                className="inline-flex min-h-[44px] items-center font-semibold text-primary hover:underline underline-offset-4"
              >
                {cta.label} <span aria-hidden="true" className="ml-1">›</span>
              </Link>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
