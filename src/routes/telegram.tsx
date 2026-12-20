import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsTelegramContent,
} from "../lib/cmsTypes";
import { DEFAULT_TELEGRAM_PAGE } from "../lib/cms/telegramDefault";

export const Route = createFileRoute("/telegram")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "telegram" } }).catch(() => null);
    return { rawCms };
  },
  component: TelegramVerificationPage,
});

function TelegramVerificationPage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage =
    mergeCmsRecordWithBase<CmsTelegramContent>(DEFAULT_TELEGRAM_PAGE, "telegram", rawCms) ??
    DEFAULT_TELEGRAM_PAGE;
  const channelUrl = isSafeCmsLinkUrl(cmsPage.content.channelUrl, true)
    ? cmsPage.content.channelUrl
    : "https://t.me/RecruitmentAlertch";

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: "https://www.recruitmentalert.com.ng" },
      { "@type": "ListItem", position: 2, name: "Telegram Alerts", item: "https://www.recruitmentalert.com.ng/telegram" },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={cmsPage.seoTitle || "RecruitmentAlert on Telegram"}
        description={
          cmsPage.seoDescription ||
          "Join @RecruitmentAlertch for job alerts. Check the username well, fake channels copy our name and ask for money."
        }
        canonicalUrl="/telegram"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[760px] w-full px-4 sm:px-6 py-8 sm:py-12 space-y-10 outline-none">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>

        <div className="space-y-4 text-left">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            {cmsPage.eyebrow || "Telegram Alerts"}
          </span>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            {cmsPage.headline || "RecruitmentAlert on Telegram"}
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            {cmsPage.subtitle}
          </p>
          <p className="rounded-[10px] border border-border bg-muted/60 dark:bg-card px-4 py-3 text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">{cmsPage.content.independenceNoticeStrong}</strong>{" "}
            {cmsPage.content.independenceNoticeText}
          </p>
        </div>

        <section className="border-t border-border pt-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary text-primary-foreground rounded-full shrink-0">
              <svg className="size-7 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.53-1.39.51-.46-.01-1.33-.26-1.99-.47-.8-.27-1.44-.41-1.39-.87.03-.24.35-.49.97-.75 3.79-1.65 6.32-2.73 7.57-3.26 3.61-1.53 4.36-1.8 4.85-1.8.11 0 .35.03.5.15.13.12.17.27.18.39-.01.08-.01.18-.02.26z" />
              </svg>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
                {cmsPage.content.channelBadge || "Verified Channel"}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground">
                {cmsPage.content.channelHandle || "@RecruitmentAlertch"}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 max-w-xl">
            <div className="rounded-[14px] border border-border bg-card p-5 space-y-3">
              <h3 className="text-base font-bold text-foreground">
                {cmsPage.content.channelCardTitle || "Alert Broadcast Channel"}
              </h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {cmsPage.content.channelCardDescription}
              </p>
              <a
                href={channelUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center px-5 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground text-[13px] font-semibold transition-colors"
              >
                {cmsPage.content.channelCtaLabel || "Join @RecruitmentAlertch"} <span aria-hidden="true" className="ml-1">›</span>
              </a>
            </div>

          </div>

        </section>

        <section className="border-t border-border pt-8">
          <div className="rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6 space-y-3">
            <div className="flex items-center gap-2">
              <svg className="size-5 text-warning shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              </svg>
              <h2 className="text-sm font-bold text-foreground">{cmsPage.content.warningTitle || "Do not pay anybody"}</h2>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {cmsPage.content.warningBodyPrefix}{" "}
              <Link to="/contact" className="text-primary font-semibold hover:underline underline-offset-2">
                {cmsPage.content.warningContactLabel || "Contact page"}
              </Link>
              .
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
