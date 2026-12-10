import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/verification/")({
  component: VerificationPage,
});

const faqList = [
  {
    q: "What is RecruitmentAlert Verification?",
    a: "RecruitmentAlert is an independent alerts service. Every recruitment is traced to the official source and its closing date before it is posted here, to protect job seekers from recruitment scams.",
  },
  {
    q: "How do you verify a portal is authentic?",
    a: "Each notice is traced to the official source, and the address is confirmed as the agency's real official domain — not a look-alike. The positions, the closing date and the application link are taken from that official announcement. If a notice cannot be confirmed against the official source, it is not published.",
  },
  {
    q: "Is RecruitmentAlert affiliated with the Federal Government?",
    a: "No. RecruitmentAlert is completely independent. We are not government employees, and we do not sell employment slots. We function solely as a public utility to assure safety and security in recruitment processes.",
  },
  {
    q: "Do I pay to apply for listed jobs?",
    a: "Absolutely not. Official government recruitments are free of charge. If any portal or recruiter demands payment for registration or medical checks, it is a scam.",
  },
  {
    q: "How do I get alerts on Telegram?",
    a: "Join the RecruitmentAlert channel on Telegram — t.me/RecruitmentAlertch. Every verified alert is posted there and on this website.",
  },
];

const stages = [
  {
    n: 1,
    label: "Stage 1",
    title: "Notice Found",
    body: "Each alert starts from the agency's own official announcement.",
  },
  {
    n: 2,
    label: "Stage 2",
    title: "Details Checked",
    body: "The official portal is checked for the positions, the closing date, and the real application link.",
  },
  {
    n: 3,
    label: "Stage 3",
    title: "Official Source Verified",
    body: "The address matches the agency's official source, not a look-alike built to collect fees.",
  },
  {
    n: 4,
    label: "Stage 4",
    title: "Published",
    body: "The alert is posted here and on the Telegram channel, with a link straight to the official announcement.",
  },
];

function VerificationPage() {
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqList.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.a,
      },
    })),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: "https://www.recruitmentalert.com.ng",
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Verification Methodology",
        item: "https://www.recruitmentalert.com.ng/verification",
      },
    ],
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="How RecruitmentAlert Verifies Nigerian Government Recruitment — Trust and Methodology"
        description="How RecruitmentAlert checks every recruitment notice against the official source before posting it, and how to spot recruitment scams."
        canonicalUrl="/verification"
        jsonLd={[faqSchema, breadcrumbSchema]}
      />
      <Nav />
      <main className="mx-auto w-full max-w-3xl px-5 pb-24 sm:px-6">
        <div className="mb-8">
          <BackButton to="/" label="Back to Home" />
        </div>

        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            Verification
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            How Every Alert Is Verified
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            How RecruitmentAlert checks every recruitment against the official source before it is posted, and how to spot recruitment scams.
          </p>
        </header>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">How it works</h2>
          <ol className="mt-8 divide-y">
            {stages.map((s) => (
              <li key={s.n} className="flex gap-6 py-8 first:pt-0">
                <span className="text-sm font-medium text-muted-foreground">
                  {String(s.n).padStart(2, "0")}
                </span>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {s.label}
                  </p>
                  <h3 className="mt-2 text-lg font-bold tracking-tight">{s.title}</h3>
                  <p className="mt-2 text-base leading-relaxed text-muted-foreground">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-12 border-t pt-8">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Get every verified alert on Telegram, or read the frequently asked questions.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
              <span>Join Telegram channel</span>
              <span aria-hidden="true">›</span>
            </a>
            <Link to="/faq" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
              <span>Frequently Asked Questions</span>
              <span aria-hidden="true">›</span>
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
