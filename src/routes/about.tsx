import { createFileRoute, Link } from "@tanstack/react-router";
import { Nav, Footer } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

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
        title="About RecruitmentAlert — How Each Alert Is Checked"
        description="Learn about RecruitmentAlert — an independent Nigerian recruitment alerts platform tracing openings to official portals with real closing dates."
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
            An independent Nigerian recruitment alerts service. We trace federal, state, university, and selected employer recruitment notices to official sources and clearly label their verification status before posting.
          </p>
        </div>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What we do</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            When a federal or state ministry, agency, public university, or selected employer announces a recruitment, we review the notice against the organisation&apos;s official website or FCC publication, record the closing date wording and application link, and publish an easy-to-read summary.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            Want to see how we review notices and label verification statuses?{" "}
            <Link to="/verification" className="text-primary font-semibold hover:underline underline-offset-4">
              Read our verification process <span aria-hidden="true">›</span>
            </Link>
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Why it matters</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Unverified websites frequently copy official government logos, fabricate deadlines, and demand illegal payments for form submissions or screening pins. Official Nigerian government recruitment requires no payment at any stage. Every RecruitmentAlert listing links directly to the employer&apos;s official announcement so you can confirm details yourself before applying.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            Organisation logos on RecruitmentAlert are shown strictly for identification and never as proof of endorsement or affiliation.
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Who runs it</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            RecruitmentAlert was started by Shamsuddeen Yusuf, a Nigerian software developer who saw too many job seekers lose money to fake recruitment portals and wanted a calmer, clearer way to track real openings. RecruitmentAlert operates independently and holds no affiliation with any government agency. Read more on the{" "}
            <Link to="/shamsuddeen" className="font-semibold text-primary hover:underline underline-offset-4">
              Shamsuddeen Yusuf developer profile
            </Link>
            .
          </p>
          <div className="mt-6 rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Need to report a fake recruitment portal, flag a broken link, or ask a question? Reach us via our Contact &amp; Scam Desk or at <span className="font-mono text-foreground">contact@recruitmentalert.com.ng</span>.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/contact"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground transition-colors hover:bg-muted"
              >
                <span>Open Contact &amp; Scam Desk</span>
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
