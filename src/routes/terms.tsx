import { Link, createFileRoute } from "@tanstack/react-router";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  mergeCmsRecordWithBase,
  type CmsTermsContent,
} from "../lib/cmsTypes";
import { DEFAULT_TERMS_PAGE } from "../lib/cms/legalDefaults";

export const Route = createFileRoute("/terms")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "terms" } }).catch(() => null);
    return { rawCms };
  },
  component: TermsOfServiceRoute,
});

function TermsOfServiceRoute() {
  const { rawCms } = Route.useLoaderData();
  return <TermsOfServicePage rawCms={rawCms} />;
}

export function TermsOfServicePage({
  rawCms = null,
}: {
  rawCms?: Record<string, unknown> | null;
} = {}) {
  const cmsPage =
    mergeCmsRecordWithBase<CmsTermsContent>(DEFAULT_TERMS_PAGE, "terms", rawCms) ??
    DEFAULT_TERMS_PAGE;
  const sections =
    Array.isArray(cmsPage.content.sections) && cmsPage.content.sections.length > 0
      ? cmsPage.content.sections
      : DEFAULT_TERMS_PAGE.content.sections;
  const supportEmail = cmsPage.content.supportEmail || "contact@recruitmentalert.com.ng";

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title={cmsPage.seoTitle || "Terms of Service | RecruitmentAlert"}
        description={cmsPage.seoDescription || SITE_SELF_DESCRIPTION}
        canonicalUrl="/terms"
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {cmsPage.eyebrow || "Legal Agreement"}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "Terms of Service"}
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {cmsPage.subtitle}
          </p>
        </div>

        <section className="mt-10 border-t border-border pt-8">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              {cmsPage.content.warningHeading || "Do not pay anybody"}
            </h2>
            <p className="mt-4 text-base leading-relaxed text-foreground">
              <strong>{cmsPage.content.warningBodyStrong}</strong>{" "}
              {cmsPage.content.warningBodyRest}
            </p>
          </div>
        </section>

        {sections.map((sec) => (
          <section key={sec.heading} className="mt-10 border-t border-border pt-8">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{sec.heading}</h2>
            <p className="mt-4 text-base leading-relaxed text-foreground">{sec.body}</p>
            {Array.isArray(sec.bullets) && sec.bullets.length > 0 ? (
              <ul className="mt-4 list-disc space-y-2.5 pl-5 text-base leading-relaxed text-muted-foreground">
                {sec.bullets.map((b, idx) => (
                  <li key={idx}>{b}</li>
                ))}
              </ul>
            ) : null}
          </section>
        ))}

        <section className="mt-10 border-t border-border pt-8">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {cmsPage.content.questionsHeading || "5. Questions Regarding Terms of Service"}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Email{" "}
            <a
              href={`mailto:${supportEmail}`}
              className="font-medium text-primary underline underline-offset-4"
            >
              {supportEmail}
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
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-foreground underline decoration-muted-foreground underline-offset-4 hover:text-primary"
          >
            {cmsPage.content.privacyLinkLabel || "Read the Privacy Policy"} <span aria-hidden="true" className="ml-1">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
