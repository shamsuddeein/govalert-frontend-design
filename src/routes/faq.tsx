import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Nav, Footer } from "../components/layout";
import { ChevronDown, ChevronUp } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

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
    a: "RecruitmentAlert is an independent alerts service. A person checks every recruitment against the official government website before it is posted here, to protect job seekers from recruitment scams.",
  },
  {
    q: "How do you verify a portal is authentic?",
    a: "A person checks the notice against the agency's official website: the domain must be the agency's real official address, the announcement must appear on the official site, and the application link must lead to that official site — never to a page that asks for payment.",
  },
  {
    q: "Is RecruitmentAlert affiliated with the Federal Government?",
    a: "No. RecruitmentAlert is completely independent. We are not government employees, and we do not influence, represent, or sell employment slots. We function solely as a public utility to assure safety and security in recruitment.",
  },
  {
    q: "Do I pay to apply for listed jobs?",
    a: "Absolutely not. Official government recruitments are free of charge. If any agency portal, recruiter, or third party demands payment for registration, exams, medical checks, or training kits, it is a scam.",
  },
  {
    q: "How do I get alerts on Telegram?",
    a: "Join the RecruitmentAlert channel on Telegram — t.me/RecruitmentAlertch. Every verified alert is posted there and on this website.",
  },
];

function FaqPage() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const toggleIndex = (idx: number) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title="Frequently Asked Questions — RecruitmentAlert"
        description="Answers about RecruitmentAlert — how each alert is checked, and how to spot recruitment scams."
        canonicalUrl="/faq"
      />
      <Nav />
      <main className="mx-auto max-w-[720px] px-6 py-12 font-sans">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="mb-10 text-left space-y-2">
          <h1 className="text-[28px] font-bold tracking-tight text-foreground">
            Frequently Asked Questions
          </h1>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Get answers on how we check recruitment notices, verify sources, and prevent scams.
          </p>
        </div>

        <div className="border-t border-border">
          {faqList.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={idx} className="border-b border-border">
                <button
                  onClick={() => toggleIndex(idx)}
                  className="flex w-full items-center justify-between py-5 text-left cursor-pointer group"
                >
                  <span className="text-[15px] font-semibold text-foreground group-hover:text-[#0a5c38] dark:group-hover:text-[#3fb68e] transition-colors">
                    {item.q}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="size-4 text-muted-foreground shrink-0" />
                  ) : (
                    <ChevronDown className="size-4 text-muted-foreground shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="pb-6 text-[15px] text-muted-foreground leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
