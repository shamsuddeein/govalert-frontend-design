import { createFileRoute } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/telegram")({
  component: TelegramVerificationPage,
});

function TelegramVerificationPage() {
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://www.recruitmentalert.com.ng"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Telegram Bot Verification",
        "item": "https://www.recruitmentalert.com.ng/telegram"
      }
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title="Get Nigerian Government Recruitment Alerts on Telegram — RecruitmentAlert"
        description="Join the RecruitmentAlert Telegram channel and get Nigerian government recruitment alerts, each linking to its RecruitmentAlert page with the verified official source."
        canonicalUrl="/telegram"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[760px] w-full px-4 sm:px-6 py-12 space-y-10 outline-none">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="space-y-4 text-left">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            Telegram
          </span>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Official Telegram Bot Verification
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            Scammers frequently create clone bots on Telegram to impersonate recruitment platforms and demand payments for jobs. Use the official bot details below to confirm that you are interacting with RecruitmentAlert's genuine bot, and never pay anyone for a government job.
          </p>
        </div>

        <section className="border-t border-border pt-8 space-y-6">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-[#0a5c38] text-white rounded-full shrink-0">
              <svg className="size-8 fill-current" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.53-1.39.51-.46-.01-1.33-.26-1.99-.47-.8-.27-1.44-.41-1.39-.87.03-.24.35-.49.97-.75 3.79-1.65 6.32-2.73 7.57-3.26 3.61-1.53 4.36-1.8 4.85-1.8.11 0 .35.03.5.15.13.12.17.27.18.39-.01.08-.01.18-.02.26z" />
              </svg>
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
                Official Bot Username
              </span>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground">@govalerts_bot</h2>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-base font-bold text-foreground">How to Verify the Official Bot</h3>
            <ol className="space-y-4 text-sm leading-relaxed text-foreground">
              <li>
                <strong>Check the Bot Username:</strong> The official bot username is @govalerts_bot. Compare it exactly with the bot you are chatting with. Look out for misspellings, underscores, or extra letters in the username, as fake bots often use similar names to deceive you.
              </li>
              <li>
                <strong>Use the Direct Official Link to the Bot:</strong> Always launch the bot from this official website:
                <div className="pt-3">
                  <a href="https://t.me/govalerts_bot" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center h-[44px] px-5 rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] text-[13px] font-semibold transition-colors">
                    Open @govalerts_bot{"\u00A0›"}
                  </a>
                </div>
              </li>
              <li>
                <strong>Join the Official Channel:</strong> Join the channel. That is where every alert is posted, each linking to its RecruitmentAlert page with the verified official source and closing date. The channel only posts alerts and does not reply to messages. For questions, use the Contact page on this website. RecruitmentAlert will never ask you for money.
                <div className="pt-3">
                  <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center h-[44px] px-5 rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] text-[13px] font-semibold transition-colors">
                    Join @RecruitmentAlertch{"\u00A0›"}
                  </a>
                </div>
              </li>
            </ol>
          </div>
        </section>

        <section className="border-t border-border pt-8">
          <div className="rounded-[18px] bg-muted/50 p-6 space-y-2">
            <div className="flex items-center gap-2">
              <svg className="size-5 text-muted-foreground shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              </svg>
              <h3 className="text-xs font-bold text-foreground">Important Fraud Notice</h3>
            </div>
            <p className="text-sm text-muted-foreground leading-relaxed">
              RecruitmentAlert will NEVER send you private direct messages asking for money, recharge cards, or bank transfers. Every alert in the channel links to its RecruitmentAlert page, where you can review the official agency announcement and source URL before applying.
            </p>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
