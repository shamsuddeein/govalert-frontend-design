import { createFileRoute, Link } from '@tanstack/react-router';
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Mail, Github, Linkedin, Instagram } from "lucide-react";

export const Route = createFileRoute("/shamsuddeen")({
  component: ShamsuddeenProfilePage,
});

function ShamsuddeenProfilePage() {
  const profileSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    "name": "Shamsuddeen Yusuf",
    "jobTitle": "Full Stack Developer",
    "address": {
      "@type": "PostalAddress",
      "addressLocality": "Kaduna",
      "addressCountry": "Nigeria"
    },
    "almaMater": "Kaduna Polytechnic",
    "url": "https://www.recruitmentalert.com.ng/shamsuddeen",
    "sameAs": [
      "https://github.com/shamsuddeein",
      "https://x.com/shamsuddeein",
      "https://linkedin.com/in/shamsuddeiin",
      "https://instagram.com/devdeein"
    ]
  };

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Shamsuddeen Yusuf — Founder, RecruitmentAlert"
        description="Software Engineer and founder of RecruitmentAlert. Nigerian government recruitment alerts, each linked to its official source."
        canonicalUrl="/shamsuddeen"
        jsonLd={[profileSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[760px] px-4 sm:px-6 py-12 space-y-10 outline-none font-sans">
        <div>
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="space-y-4 text-left">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            Founder, RecruitmentAlert
          </span>
          <h1 className="text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            Shamsuddeen Yusuf
          </h1>
          <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-2xl">
            Full stack developer based in Kaduna, Nigeria.
          </p>
        </div>
        <section className="border-t border-border pt-8">
          <article className="space-y-6 text-[15px] sm:text-[16px] leading-[1.75] text-foreground font-sans">
            <p>
              Shamsuddeen Yusuf is a full stack developer based in Kaduna, Nigeria. He is currently completing an HND in Software & Web Development at Kaduna Polytechnic and has experience building web applications, backend services, and Telegram bots.
            </p>
            <p>
              He built RecruitmentAlert, an independent service that posts Nigerian federal government recruitment alerts, each linked to its official source. He built GovAlerts, the Telegram bot behind the RecruitmentAlert channel (@RecruitmentAlertch), which launched in December 2026.
            </p>
            <p>
              His stack is Python, Django, Django REST Framework, PostgreSQL, React, TanStack Router, and Telegram bot development. He works primarily with Python and Django for backend services, React for frontend interfaces, and PostgreSQL for data storage.
            </p>
            <p>
              I am available for remote full stack roles, freelance work, and technical collaboration. You can reach me through any of the channels below.
            </p>
          </article>
        </section>
        <section className="border-t border-border pt-8 space-y-3.5">
          <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground font-sans">
            Connect
          </span>
          <div className="flex items-center gap-2">
            <a href="mailto:contact@recruitmentalert.com.ng" aria-label="Email" className="flex size-11 items-center justify-center rounded-full text-[#0a5c38] dark:text-[#3fb68e] transition hover:bg-[#0a5c38]/10 dark:hover:bg-[#3fb68e]/10">
              <Mail className="size-6" />
            </a>
            <a href="https://github.com/shamsuddeein" target="_blank" rel="noopener noreferrer" aria-label="GitHub" className="flex size-11 items-center justify-center rounded-full text-[#0a5c38] dark:text-[#3fb68e] transition hover:bg-[#0a5c38]/10 dark:hover:bg-[#3fb68e]/10">
              <Github className="size-6" />
            </a>
            <a href="https://x.com/shamsuddeein" target="_blank" rel="noopener noreferrer" aria-label="X" className="flex size-11 items-center justify-center rounded-full text-[#0a5c38] dark:text-[#3fb68e] transition hover:bg-[#0a5c38]/10 dark:hover:bg-[#3fb68e]/10">
              <svg className="size-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
              </svg>
            </a>
            <a href="https://linkedin.com/in/shamsuddeiin" target="_blank" rel="noopener noreferrer" aria-label="LinkedIn" className="flex size-11 items-center justify-center rounded-full text-[#0a5c38] dark:text-[#3fb68e] transition hover:bg-[#0a5c38]/10 dark:hover:bg-[#3fb68e]/10">
              <Linkedin className="size-6" />
            </a>
            <a href="https://instagram.com/devdeein" target="_blank" rel="noopener noreferrer" aria-label="Instagram" className="flex size-11 items-center justify-center rounded-full text-[#0a5c38] dark:text-[#3fb68e] transition hover:bg-[#0a5c38]/10 dark:hover:bg-[#3fb68e]/10">
              <Instagram className="size-6" />
            </a>
          </div>
        </section>
        <section className="border-t border-border pt-8">
          <Link to="/about" className="text-[#0a5c38] dark:text-[#3fb68e] hover:underline font-semibold">
            ‹ About RecruitmentAlert
          </Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
