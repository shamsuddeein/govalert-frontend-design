import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { linkifyText } from "../components/linkifyText";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";
import { fetchCmsPageForSsr } from "../lib/ssr-data";
import {
  isSafeCmsLinkUrl,
  mergeCmsRecordWithBase,
  type CmsFaqContent,
} from "../lib/cmsTypes";
import { DEFAULT_FAQ_PAGE } from "../lib/cms/faqDefault";

export const Route = createFileRoute("/faq")({
  loader: async () => {
    const rawCms = await fetchCmsPageForSsr({ data: { pageKey: "faq" } }).catch(() => null);
    return { rawCms };
  },
  component: FaqPage,
});

interface FaqItem {
  q: string;
  a: string;
  hasContactLink?: boolean;
}

const faqList: FaqItem[] = [
  {
    q: "What is RecruitmentAlert?",
    a: SITE_SELF_DESCRIPTION,
  },
  {
    q: "How do you check that a portal is real?",
    a: "We match each advert against the employer's real domain (like .gov.ng or .edu.ng), not a look-alike site. The application link must lead to the employer's own page and never to a site asking for money.",
  },
  {
    q: "Is RecruitmentAlert part of the Federal Government?",
    a: "No. We are not part of the Federal Government, FCSC, or any agency hiring here. We just share job information. That is all.",
  },
  {
    q: "Do I pay to apply for listed jobs?",
    a: "No. Government recruitment is free. If anybody asks you to pay for a form, CBT slot, medical check, or appointment letter, it is a scam. Walk away.",
  },
  {
    q: "How do I get alerts on Telegram?",
    a: "Join the RecruitmentAlert channel on Telegram at t.me/RecruitmentAlertch. Every new job is posted there and on this site.",
  },
  {
    q: "Where do I actually apply?",
    a: "On the employer's own site, email, or office linked from the job page. We do not collect applications ourselves. If a job is email-only or paper-only, the job page says so plainly.",
  },
  {
    q: "How do closing dates work on this site?",
    a: "Each job shows the real closing date from the employer's advert, counted from the date the advert was published in Nigeria time (Africa/Lagos), never from the day we posted it. When an advert is not clear about its closing date, we say so.",
  },
  {
    q: "What does a closed listing mean?",
    a: "The closing date has passed. We leave it up so you can still see it. You cannot apply.",
  },
  {
    q: "Someone asked me to pay for a form or a slot. What should I do?",
    a: "Do not pay anybody. Government recruitment is free. Report the fake link on our contact page so we can warn others.",
    hasContactLink: true,
  },
  {
    q: "How do I contact RecruitmentAlert or report a fake site?",
    a: "Use the contact page, or email contact@recruitmentalert.com.ng. Send the link and tell us what it asked you to do.",
    hasContactLink: true,
  },
];

function FaqPage() {
  const { rawCms } = Route.useLoaderData();
  const cmsPage = mergeCmsRecordWithBase<CmsFaqContent>(DEFAULT_FAQ_PAGE, "faq", rawCms) ?? DEFAULT_FAQ_PAGE;
  const activeFaqs = useMemo(
    () => (Array.isArray(cmsPage.content.faqs) && cmsPage.content.faqs.length > 0 ? cmsPage.content.faqs : faqList),
    [cmsPage.content.faqs],
  );
  const [openIndices, setOpenIndices] = useState<Set<number>>(() => new Set([0]));
  const [query, setQuery] = useState("");

  const filteredFaq = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeFaqs.map((item, idx) => ({ item, idx }));
    return activeFaqs
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q));
  }, [activeFaqs, query]);

  const toggleIndex = (idx: number) => {
    setOpenIndices((prev) => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  const allExpanded = filteredFaq.length > 0 && filteredFaq.every(({ idx }) => openIndices.has(idx));
  const handleToggleAll = () => {
    if (allExpanded) {
      setOpenIndices(new Set());
    } else {
      setOpenIndices(new Set(filteredFaq.map(({ idx }) => idx)));
    }
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: activeFaqs.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  const telegramUrl = isSafeCmsLinkUrl(cmsPage.content.telegramCtaUrl, true)
    ? cmsPage.content.telegramCtaUrl
    : "https://t.me/RecruitmentAlertch";
  const jobsTo = isSafeCmsLinkUrl(cmsPage.content.jobsCtaTo, false)
    ? cmsPage.content.jobsCtaTo
    : "/jobs";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title={cmsPage.seoTitle || "Frequently Asked Questions | RecruitmentAlert"}
        description={
          cmsPage.seoDescription ||
          "Answers about RecruitmentAlert | official sources, closing dates, and how to spot recruitment scams."
        }
        canonicalUrl="/faq"
        jsonLd={[faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1040px] w-full px-4 sm:px-6 py-8 sm:py-12 space-y-8 outline-none font-sans">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>

        <div className="space-y-4 text-left">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
              {cmsPage.eyebrow || "FAQ"}
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              {cmsPage.headline || "Frequently Asked Questions"}
            </h1>
            {cmsPage.subtitle?.trim() ? (
              <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
                {cmsPage.subtitle}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
            <div className="flex-1 max-w-md">
              <label htmlFor="faq-search" className="sr-only">
                Filter frequently asked questions
              </label>
              <input
                id="faq-search"
                name="faq_search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  cmsPage.content.searchPlaceholder ||
                  "Search questions (e.g., fees, closing dates, Telegram)..."
                }
                className="min-h-[44px] w-full rounded-full border border-border bg-card px-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
              />
            </div>
            <button
              type="button"
              onClick={handleToggleAll}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer self-start"
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </button>
          </div>
        </div>

        <div className="border-t border-border">
          {filteredFaq.length === 0 ? (
            <p className="py-10 text-sm text-muted-foreground">No questions match &ldquo;{query}&rdquo;.</p>
          ) : (
            filteredFaq.map(({ item, idx }) => {
              const isOpen = openIndices.has(idx);
              const panelId = `faq-panel-${idx}`;
              const btnId = `faq-btn-${idx}`;
              return (
                <div key={idx} className="border-b border-border">
                  <h2 className="m-0">
                    <button
                      id={btnId}
                      type="button"
                      onClick={() => toggleIndex(idx)}
                      className="group flex w-full items-center justify-between gap-4 py-5 text-left cursor-pointer"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                    >
                      <span className="text-base sm:text-lg font-bold tracking-tight text-foreground group-hover:text-primary transition-colors">
                        {item.q}
                      </span>
                      <span className="shrink-0 text-muted-foreground" aria-hidden="true">
                        {isOpen ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
                      </span>
                    </button>
                  </h2>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={btnId}
                    hidden={!isOpen}
                    className="pb-6 text-[15px] sm:text-base text-muted-foreground leading-relaxed max-w-3xl space-y-2"
                  >
                    <p>{linkifyText(item.a, `faq-${idx}`)}</p>
                    {item.hasContactLink && (
                      <p>
                        <Link
                          to="/contact"
                          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
                        >
                          Go to Contact page <span aria-hidden="true" className="ml-1">›</span>
                        </Link>
                      </p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>{cmsPage.content.telegramCtaLabel || "Join Telegram channel"}</span>
            <span aria-hidden="true">›</span>
          </a>
          <Link
            to={jobsTo as "/jobs"}
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>{cmsPage.content.jobsCtaLabel || "Browse job openings"}</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
