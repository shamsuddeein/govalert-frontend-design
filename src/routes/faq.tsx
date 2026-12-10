import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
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
}

const faqList: FaqItem[] = [
  {
    q: "What is RecruitmentAlert?",
    a: "RecruitmentAlert is an independent alerts service. Every recruitment is listed only when it is traced to the official source, with its real closing date, to protect job seekers from recruitment scams.",
  },
  {
    q: "How do you verify a portal is authentic?",
    a: "The notice must be traced to the official source: the address must be confirmed as the agency's real official domain — not a look-alike — and the application link must lead to that official source, never to a page that asks for payment.",
  },
  {
    q: "Is RecruitmentAlert affiliated with the Federal Government?",
    a: "No. RecruitmentAlert is completely independent. We are not government employees, and we do not influence, represent, or sell employment slots. We function solely as a public utility to assure safer access to jobs.",
  },
  {
    q: "Do I pay to apply for listed jobs?",
    a: "Absolutely not. Official government recruitments are free of charge. If any agency portal, recruiter, or third party demands payment for registration, exams, medical checks, or training kits, it is a scam.",
  },
  {
    q: "How do I get alerts on Telegram?",
    a: "Join the RecruitmentAlert channel on Telegram — t.me/RecruitmentAlertch. Every alert is posted there and on this website.",
  },
];

function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const toggleIndex = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };
  // FAQPage schema built from the same Q&A rendered on the page, so the
  // structured data and the visible text can never drift apart.
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": faqList.map((item) => ({
      "@type": "Question",
      "name": item.q,
      "acceptedAnswer": { "@type": "Answer", "text": item.a },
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
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1040px] w-full px-4 sm:px-6 py-12 space-y-10 outline-none font-sans">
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
            Get answers on official sources, closing dates, and how to spot recruitment scams.
          </p>
        </div>
        <div className="border-t border-border">
          {faqList.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="border-b border-border">
                <button
                  onClick={() => toggleIndex(idx)}
                  className="group flex w-full items-center justify-between gap-4 py-6 text-left"
                  aria-expanded={isOpen}
                >
                  <span className="text-base sm:text-lg font-bold tracking-tight text-foreground group-hover:text-[#0a5c38] dark:group-hover:text-[#3fb68e]">
                    {item.q}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {isOpen ? <ChevronUp className="size-5" /> : <ChevronDown className="size-5" />}
                  </span>
                </button>
                <p hidden={!isOpen} className="pb-6 text-[15px] sm:text-base text-muted-foreground leading-relaxed max-w-3xl">{linkifyText(item.a, `faq-${idx}`)}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-10 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
            <span>Join Telegram channel</span>
            <span aria-hidden="true">›</span>
          </a>
          <Link to="/jobs" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
            <span>Browse job openings</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
