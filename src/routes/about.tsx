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
        title="About RecruitmentAlert — Independent Civil Intelligence & Portal Verification"
        description="Learn about RecruitmentAlert — how each alert is checked by a person before it is posted, and about its founder, Shamsuddeen Yusuf."
        canonicalUrl="/about"
        jsonLd={[breadcrumbSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[760px] px-4 sm:px-6 py-12 outline-none font-sans">
        <div className="mb-6">
          <BackButton to="/" label="Back to Home" />
        </div>
        <div className="mb-10 text-left space-y-3 border-b border-border pb-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-primary md:text-[34px] leading-tight">
            About RecruitmentAlert
          </h1>
          <p className="text-[16px] text-muted-foreground leading-relaxed font-sans">
            An independent alerts service. We check Nigerian government recruitment notices against the official source, then post only the ones that are real.
          </p>
        </div>

        <article className="prose dark:prose-invert max-w-none space-y-6 text-[15px] sm:text-[16px] leading-[1.75] text-foreground font-sans">

          <p>
            RecruitmentAlert is run by a person, not a machine. When a federal ministry, department or agency announces a recruitment, we check the notice on the official government website, confirm the deadline and the real application link, and only then post the alert here.
          </p>

          <p>
            Unverified websites frequently copy official government logos, fabricate deadline dates, and charge job applicants fees for form submissions or pin access. Official federal government recruitment in Nigeria requires no payment at any stage of the application process. We compare every notice against the official agency website, so you can see whether a recruitment is real before you spend time or money on it.
          </p>

          <p>
            When we post an alert, we link straight to the official announcement so you can confirm it yourself. Nothing here is posted on a rumour.
          </p>

          <p>
            RecruitmentAlert operates independently and holds no affiliation with any federal government agency. To read more about the developer behind the platform, visit the <Link to="/shamsuddeen" className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold underline">Shamsuddeen Yusuf developer profile</Link>. For technical inquiries or portal reporting, email <a href="mailto:talktoshamsuddeen@gmail.com" className="text-[#0a5c38] dark:text-[#3fb68e] font-semibold underline">talktoshamsuddeen@gmail.com</a>.
          </p>

        </article>

        <div className="mt-12 border-t border-border pt-8 flex flex-wrap items-center justify-between gap-4 text-xs font-semibold">
          <Link to="/" className="text-[#0a5c38] dark:text-[#3fb68e] hover:underline">
            See the latest verified alerts &rarr;
          </Link>
        </div>

      </main>
      <Footer />
    </div>
  );
}
