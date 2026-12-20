import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Mail, Github, Linkedin, Instagram } from "lucide-react";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsFounderContent,
} from "../lib/cmsTypes";
import { DEFAULT_FOUNDER_PAGE } from "../lib/cms/founderDefault";

export const Route = createFileRoute("/shamsuddeen")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "shamsuddeen" } }).catch(() => null);
    return { rawCms };
  },
  component: ShamsuddeenProfilePage,
});

function ShamsuddeenProfilePage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage =
    mergeCmsRecordWithBase<CmsFounderContent>(DEFAULT_FOUNDER_PAGE, "shamsuddeen", rawCms) ??
    DEFAULT_FOUNDER_PAGE;
  const paragraphs =
    Array.isArray(cmsPage.content.paragraphs) && cmsPage.content.paragraphs.length > 0
      ? cmsPage.content.paragraphs
      : DEFAULT_FOUNDER_PAGE.content.paragraphs;
  const footerLinks =
    Array.isArray(cmsPage.content.footerLinks) && cmsPage.content.footerLinks.length > 0
      ? cmsPage.content.footerLinks
      : DEFAULT_FOUNDER_PAGE.content.footerLinks;

  const githubUrl = isSafeCmsLinkUrl(cmsPage.content.githubUrl, true)
    ? cmsPage.content.githubUrl
    : DEFAULT_FOUNDER_PAGE.content.githubUrl;
  const xUrl = isSafeCmsLinkUrl(cmsPage.content.xUrl, true)
    ? cmsPage.content.xUrl
    : DEFAULT_FOUNDER_PAGE.content.xUrl;
  const linkedinUrl = isSafeCmsLinkUrl(cmsPage.content.linkedinUrl, true)
    ? cmsPage.content.linkedinUrl
    : DEFAULT_FOUNDER_PAGE.content.linkedinUrl;
  const instagramUrl = isSafeCmsLinkUrl(cmsPage.content.instagramUrl, true)
    ? cmsPage.content.instagramUrl
    : DEFAULT_FOUNDER_PAGE.content.instagramUrl;
  const supportEmail = cmsPage.content.supportEmail || DEFAULT_FOUNDER_PAGE.content.supportEmail;

  const profileSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: cmsPage.headline || "Shamsuddeen Yusuf",
    jobTitle: "Full Stack Developer",
    address: {
      "@type": "PostalAddress",
      addressLocality: "Kaduna",
      addressCountry: "Nigeria",
    },
    almaMater: "Kaduna Polytechnic",
    url: "https://www.recruitmentalert.com.ng/shamsuddeen",
    sameAs: [githubUrl, xUrl, linkedinUrl, instagramUrl],
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title={cmsPage.seoTitle || "Shamsuddeen Yusuf | Founder, RecruitmentAlert"}
        description={
          cmsPage.seoDescription ||
          "Full stack developer based in Kaduna, Nigeria, and founder of RecruitmentAlert."
        }
        canonicalUrl="/shamsuddeen"
        jsonLd={[profileSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[760px] px-4 sm:px-6 py-8 sm:py-12 space-y-10 outline-none font-sans">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="space-y-4 text-left">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            {cmsPage.eyebrow || "Founder, RecruitmentAlert"}
          </span>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "Shamsuddeen Yusuf"}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            {cmsPage.subtitle || "Full stack developer based in Kaduna, Nigeria."}
          </p>
        </div>
        <section className="border-t border-border pt-8">
          <article className="space-y-5 text-[15px] sm:text-[16px] leading-[1.75] text-foreground font-sans">
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </article>
        </section>
        <section className="border-t border-border pt-8 space-y-3.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            {cmsPage.content.connectHeading || "Connect"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`mailto:${supportEmail}`}
              aria-label="Email Shamsuddeen Yusuf"
              className="flex size-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/10"
            >
              <Mail className="size-6" aria-hidden="true" />
            </a>
            <a
              href={githubUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="GitHub (opens in new tab)"
              className="flex size-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/10"
            >
              <Github className="size-6" aria-hidden="true" />
            </a>
            <a
              href={xUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="X (opens in new tab)"
              className="flex size-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/10"
            >
              <svg className="size-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a
              href={linkedinUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn (opens in new tab)"
              className="flex size-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/10"
            >
              <Linkedin className="size-6" aria-hidden="true" />
            </a>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram (opens in new tab)"
              className="flex size-11 items-center justify-center rounded-full text-primary transition hover:bg-primary/10"
            >
              <Instagram className="size-6" aria-hidden="true" />
            </a>
          </div>
        </section>
        <section className="border-t border-border pt-8 space-y-3.5">
          <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            {cmsPage.content.footerSectionHeading || "RecruitmentAlert"}
          </h2>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            {cmsPage.content.footerSectionIntro}
          </p>
          <div className="flex flex-col divide-y divide-border border-t border-b border-border">
            {footerLinks.map((item) => {
              const safeTo = isSafeCmsLinkUrl(item.to, false) ? item.to : "/jobs";
              return (
                <Link
                  key={`${safeTo}:${item.label}`}
                  to={safeTo as "/jobs"}
                  className="flex min-h-[52px] items-center justify-between gap-4 py-3 text-sm font-semibold text-foreground hover:text-primary hover:underline underline-offset-4"
                >
                  <span>{item.label}</span>
                  <span aria-hidden="true" className="text-primary">›</span>
                </Link>
              );
            })}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
