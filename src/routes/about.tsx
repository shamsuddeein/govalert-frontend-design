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
        description="An independent alerts service. Each Nigerian government recruitment notice is checked against its official source, and only real openings are posted."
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
            An independent alerts service. Each Nigerian government recruitment notice is checked against its official source, and only the ones that are real are posted.
          </p>
        </div>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">What we do</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            When a federal or state ministry, department, agency, or public institution announces a recruitment, the notice is checked against its official website. We confirm the closing date and the real application link, and only then is the alert posted here.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            <Link to="/verification" className="text-primary font-semibold hover:underline underline-offset-4">
              How notices are checked <span aria-hidden="true">›</span>
            </Link>
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Why it matters</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Unverified websites frequently copy official government logos, fabricate deadline dates, and charge applicants fees for form submissions or screening pins. Official government recruitment in Nigeria requires no payment at any stage. Every notice is compared against the official site so you can see whether a recruitment is real before you spend time or money on it.
          </p>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            Each alert links straight to the official announcement so you can confirm it yourself. Nothing here is posted on a rumour.
          </p>
          <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
            Agency logos are shown for identification only and never as proof of endorsement.
          </p>
        </section>

        <section className="mt-12 border-t border-border pt-10">
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Who runs it</h2>
          <p className="mt-4 text-base leading-relaxed text-foreground">
            It was started by Shamsuddeen Yusuf, a Nigerian software developer who saw too many job seekers lose money to fake recruitment portals and wanted a cleaner, safer way to find government jobs. RecruitmentAlert operates independently and holds no affiliation with any government agency. To read more about the developer behind the site, visit the{" "}
            <Link to="/shamsuddeen" className="font-semibold text-primary hover:underline underline-offset-4">
              Shamsuddeen Yusuf developer profile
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
