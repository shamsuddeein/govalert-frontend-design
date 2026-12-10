import { createFileRoute, Link } from '@tanstack/react-router';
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
        "name": "About",
        "item": "https://www.recruitmentalert.com.ng/about"
      }
    ]
  };


  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="About RecruitmentAlert — How Each Alert Is Checked"
        description="Learn about RecruitmentAlert — how each alert is traced to its official source and closing date before it is posted, and about its founder, Shamsuddeen Yusuf."
        canonicalUrl="/about"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-3xl px-5 pb-24 sm:px-6 outline-none">
        <div className="mb-8">
          <BackButton to="/" label="Back to Home" />
        </div>

        <header>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
            About
          </p>
          <h1 className="mt-3 text-[clamp(2rem,6vw,2.75rem)] font-bold tracking-tight text-foreground leading-[1.08]">
            About RecruitmentAlert
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted-foreground">
            An independent alerts service. Each Nigerian government recruitment notice is traced to its official source, and only the ones that are real are posted.
          </p>
        </header>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">What we do</h2>
          <p className="mt-4 text-base leading-relaxed">
            When a federal ministry, department or agency announces a recruitment, the notice is traced to the official government website, the closing date and the real application link are confirmed, and only then is the alert posted here.
          </p>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">Why it matters</h2>
          <p className="mt-4 text-base leading-relaxed">
            Unverified websites frequently copy official government logos, fabricate deadline dates, and charge job applicants fees for form submissions or pin access. Official federal government recruitment in Nigeria requires no payment at any stage of the application process. Every notice is compared against the official agency website, so you can see whether a recruitment is real before you spend time or money on it.
          </p>
          <p className="mt-4 text-base leading-relaxed">
            Each alert links straight to the official announcement so you can confirm it yourself. Nothing here is posted on a rumour.
          </p>
        </section>

        <section className="mt-12 border-t pt-10">
          <h2 className="text-2xl font-bold tracking-tight">Who runs it</h2>
          <p className="mt-4 text-base leading-relaxed">
            It was started by Shamsuddeen Yusuf, a Nigerian software developer who saw too many job seekers lose money to fake recruitment portals and wanted a cleaner, safer way to find federal government jobs. RecruitmentAlert operates independently and holds no affiliation with any federal government agency. To read more about the developer behind the platform, visit the <Link to="/shamsuddeen" className="font-medium text-foreground underline decoration-muted-foreground underline-offset-4 hover:text-muted-foreground">Shamsuddeen Yusuf developer profile</Link>.
          </p>
          <div className="mt-6 rounded-[18px] bg-muted/50 p-6">
            <p className="text-sm leading-relaxed text-muted-foreground">
              For technical inquiries or portal reporting, email us at contact@recruitmentalert.com.ng.
            </p>
            <a href="mailto:contact@recruitmentalert.com.ng" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38] mt-4">
              <span>Email us</span>
              <span aria-hidden="true">›</span>
            </a>
          </div>
        </section>

        <div className="mt-12 border-t pt-8">
          <Link to="/jobs" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
            <span>See the latest verified alerts</span>
            <span aria-hidden="true">›</span>
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
