import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsStandardPageContent,
} from "../lib/cmsTypes";
import { DEFAULT_ABOUT_PAGE } from "../lib/cms/aboutDefault";

export const Route = createFileRoute("/about")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "about" } }).catch(() => null);
    return { rawCms };
  },
  component: AboutPage,
});

function AboutPage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage =
    mergeCmsRecordWithBase<CmsStandardPageContent>(DEFAULT_ABOUT_PAGE, "about", rawCms) ??
    DEFAULT_ABOUT_PAGE;
  const sections =
    Array.isArray(cmsPage.content.sections) && cmsPage.content.sections.length > 0
      ? cmsPage.content.sections
      : DEFAULT_ABOUT_PAGE.content.sections;

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "About", item: "https://www.recruitmentalert.com.ng/about" },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title={cmsPage.seoTitle || "About RecruitmentAlert"}
        description={cmsPage.seoDescription || SITE_SELF_DESCRIPTION}
        canonicalUrl="/about"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 pt-10 pb-20 outline-none">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            {cmsPage.eyebrow || "About"}
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "About RecruitmentAlert"}
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {cmsPage.subtitle || SITE_SELF_DESCRIPTION}
          </p>
        </div>

        {sections.map((sec) => (
          <section key={sec.heading} className="mt-12 border-t border-border pt-10">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{sec.heading}</h2>
            {sec.paragraphs.map((p, idx) => (
              <p key={idx} className="mt-4 text-base leading-relaxed text-foreground">
                {p}
              </p>
            ))}
            {sec.linkLabel && sec.linkTo && isSafeCmsLinkUrl(sec.linkTo, false) ? (
              <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
                <Link
                  to={sec.linkTo as "/verification"}
                  className="inline-flex min-h-[44px] items-center text-primary font-semibold hover:underline underline-offset-4"
                >
                  {sec.linkLabel} <span aria-hidden="true" className="ml-1">›</span>
                </Link>
              </p>
            ) : null}
            {sec.note ? (
              <p className="mt-4 text-sm text-muted-foreground leading-relaxed">{sec.note}</p>
            ) : null}
          </section>
        ))}

        <section className="mt-12 border-t border-border pt-10">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {cmsPage.content.calloutBody ||
                "Need to report a fake portal, flag a broken link, or ask a question? Use the Contact page or email contact@recruitmentalert.com.ng."}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/contact"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <span>Contact us</span>
                <span aria-hidden="true">›</span>
              </Link>
              <a
                href="mailto:contact@recruitmentalert.com.ng"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-semibold text-primary transition-colors hover:bg-muted"
              >
                <span>Email us</span>
                <span aria-hidden="true">›</span>
              </a>
            </div>
          </div>
        </section>

        <div className="mt-12 border-t border-border pt-8">
          <Link
            to={(isSafeCmsLinkUrl(cmsPage.content.primaryCtaTo || "/jobs", false) ? cmsPage.content.primaryCtaTo || "/jobs" : "/jobs") as "/jobs"}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>{cmsPage.content.primaryCtaLabel || "Browse latest job openings"}</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
