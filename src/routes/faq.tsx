import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useMemo } from "react";
import { Nav, Footer } from "../components/layout";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { linkifyText } from "../components/linkifyText";

export const Route = createFileRoute("/faq")({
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
    a: "RecruitmentAlert is an independent Nigerian recruitment alerts platform. We trace openings to official agency portals, institutional websites, and FCC notices, clearly labelling verification status and closing dates to help job seekers avoid recruitment scams.",
  },
  {
    q: "How do you verify a portal is authentic?",
    a: "We compare each notice against the organisation's genuine official domain (such as .gov.ng, .edu.ng, or confirmed corporate careers portal) and verify that the application link leads to that official source rather than a fee-collecting look-alike.",
  },
  {
    q: "Is RecruitmentAlert affiliated with the Federal Government?",
    a: "No. RecruitmentAlert is completely independent. We are not government employees, and we do not influence, represent, or sell employment slots. We operate solely as an independent public-interest information service.",
  },
  {
    q: "Do I pay to apply for listed jobs?",
    a: "No. Official Nigerian government recruitments are free of charge. If any portal, recruiter, or third party demands payment for forms, CBT slots, medical checks, or appointment letters, treat it as a scam.",
  },
  {
    q: "How do I get alerts on Telegram?",
    a: "Join the RecruitmentAlert channel on Telegram — t.me/RecruitmentAlertch. Every new alert is posted there and on this website.",
  },
  {
    q: "Where do I actually apply?",
    a: "Directly on the official source linked from each listing. RecruitmentAlert summarises the opening and links to the official announcement or portal — we do not collect job applications ourselves. Paper-only recruitments state so clearly.",
  },
  {
    q: "How do closing dates work on this site?",
    a: "Each listing shows the closing date from the official advert (counted from the advert's own publication date in Africa/Lagos time, never from when we republished it). When an advert gives an ambiguous period, we state plainly that the exact closing date is unconfirmed.",
  },
  {
    q: "What does a closed listing mean?",
    a: "The application window has ended. Closed listings remain visible for reference, clearly marked Closed with no active apply button, so expired openings are never confused with active vacancies.",
  },
  {
    q: "Someone asked me to pay for a form or a slot. What should I do?",
    a: "Do not pay. Official government recruitment is free — never pay for a job form, a shortlist, or an application. Report the suspicious link to our Scam Desk so others can be warned.",
    hasContactLink: true,
  },
  {
    q: "How do I contact RecruitmentAlert or report a scam link?",
    a: "Submit the suspicious link and details through our Contact & Scam Desk or email contact@recruitmentalert.com.ng.",
    hasContactLink: true,
  },
];

function FaqPage() {
  const [openIndices, setOpenIndices] = useState<Set<number>>(() => new Set([0]));
  const [query, setQuery] = useState("");

  const filteredFaq = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faqList.map((item, idx) => ({ item, idx }));
    return faqList
      .map((item, idx) => ({ item, idx }))
      .filter(({ item }) => item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q));
  }, [query]);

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
    mainEntity: faqList.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans selection:bg-secondary/25">
      <SeoHead
        title="Frequently Asked Questions — RecruitmentAlert"
        description="Answers about RecruitmentAlert — official sources, closing dates, and how to spot recruitment scams."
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
              FAQ
            </span>
            <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08] mt-1">
              Frequently Asked Questions
            </h1>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
            Answers on official sources, closing dates, verification labels, and how to spot recruitment scams.
          </p>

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
                placeholder="Search questions (e.g., fees, closing dates, Telegram)..."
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
                          className="inline-flex min-h-[36px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
                        >
                          Open Contact &amp; Scam Desk <span aria-hidden="true" className="ml-1">›</span>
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
            href="https://t.me/RecruitmentAlertch"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>Join Telegram channel</span>
            <span aria-hidden="true">›</span>
          </a>
          <Link
            to="/jobs"
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-card px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>Browse job openings</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
