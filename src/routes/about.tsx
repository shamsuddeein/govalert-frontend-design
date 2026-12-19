import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";

export const Route = createFileRoute("/about")({
  component: AboutPage,
});

function AboutPage() {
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
        title="About RecruitmentAlert"
        description={SITE_SELF_DESCRIPTION}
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
            About
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            About RecruitmentAlert
          </h1>
          <p className="mt-4 text-base sm:text-lg leading-relaxed text-muted-foreground">
            {SITE_SELF_DESCRIPTION}
          </p>
        </div>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What we do</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            We find government and university jobs, check them on the employer&apos;s own website, then post them with the real closing date.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            <Link to="/verification" className="inline-flex min-h-[44px] items-center text-primary font-semibold hover:underline underline-offset-4">
              How to know a job here is real <span aria-hidden="true">›</span>
            </Link>
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Why it matters</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Fake job websites copy government logos, invent deadlines, and ask applicants to pay for forms or screening pins. Official government recruitment in Nigeria is free. Every job here links to the employer&apos;s own page so you can check it yourself before spending time or money.
          </p>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Nothing here is posted on a rumour.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            Logos only help you recognise the agency. They don&apos;t mean the agency supports us.
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Who runs it</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            RecruitmentAlert was started by Shamsuddeen Yusuf, a developer in Kaduna who saw too many job seekers lose money to fake recruitment sites. We are not part of the Federal Government, FCSC, or any agency hiring here. Read more on the{" "}
            <Link to="/shamsuddeen" className="font-semibold text-primary hover:underline underline-offset-4">
              Shamsuddeen Yusuf profile
            </Link>
            .
          </p>
          <div className="mt-6 rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Need to report a fake portal, flag a broken link, or ask a question? Use the Contact page or email <span className="font-mono text-foreground">contact@recruitmentalert.com.ng</span>.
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
            to="/jobs"
            className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
          >
            <span>Browse latest job openings</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
