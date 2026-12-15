import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Nav, Footer, Divider } from "../components/layout";
import { Share2, CheckCircle2, AlertTriangle, ExternalLink, Clock } from "lucide-react";
import { BackButton } from "../components/BackButton";
import { Breadcrumb } from "../components/Breadcrumb";
import { SeoHead } from "../components/SeoHead";
import { toast } from "sonner";
import { api, ApiJobVerification, safeExternalUrl, validateAndSanitizeVerification } from "../lib/api";
import { fetchJobVerificationForSsr } from "../lib/ssr-data";
import { extractJobRef, jobSlug } from "../lib/jobSlug";
import { safeFormatDate, isJobClosed } from "../lib/formatDate";

export const Route = createFileRoute("/verification/$jobId")({
  loader: async ({ params }) => {
    const ref = extractJobRef(params.jobId);
    const raw = await fetchJobVerificationForSsr({ data: { ref } });
    const initialReport = raw ? validateAndSanitizeVerification(raw, ref) : null;
    if (!initialReport) throw notFound();
    return { initialReport };
  },
  component: VerificationReportPage,
});

function formatAgencyDisplay(name: string, acronym: string): string {
  const cleanName = (name || "").trim();
  const cleanAcronym = (acronym || "").trim();
  if (!cleanAcronym) return cleanName;
  if (cleanName.toLowerCase().includes(`(${cleanAcronym.toLowerCase()})`)) {
    return cleanName;
  }
  return `${cleanName} (${cleanAcronym})`;
}

function formatSourceHost(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname && u.pathname !== "/" ? u.pathname : ""}`;
  } catch {
    return url;
  }
}

function VerificationReportPage() {
  const { jobId } = Route.useParams();
  const { initialReport } = Route.useLoaderData();

  const [report, setReport] = useState<ApiJobVerification | null>(initialReport);
  const [loading, setLoading] = useState(!initialReport);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getJobVerification(extractJobRef(jobId));
      if (res) {
        setReport(res);
      } else {
        setError("Verification report not found or unavailable.");
      }
    } catch {
      setError("Failed to fetch verification report from RecruitmentAlert API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setReport(initialReport);
    setError(null);
    setLoading(!initialReport);
    if (initialReport) return;
    fetchReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, initialReport]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Report link copied to clipboard");
    } catch {
      toast.error("Could not copy the link — copy it from the address bar.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center py-20 space-y-4 outline-none">
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-primary" aria-hidden="true" />
          <p className="text-sm font-medium text-muted-foreground">Loading verification report...</p>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center py-20 px-6 max-w-md mx-auto text-center space-y-6 outline-none">
          <div className="rounded-full bg-destructive/10 p-4 text-destructive">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Report Not Found</h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || "The verification report you are looking for is unavailable."}
            </p>
          </div>
          <Link
            to="/jobs"
            className="w-full min-h-[44px] inline-flex items-center justify-center px-5 py-2 text-sm font-semibold text-primary-foreground bg-primary rounded-full hover:bg-primary/90 cursor-pointer"
          >
            Back to Jobs
          </Link>
        </main>
        <Footer />
      </div>
    );
  }

  const canonicalJobSlug = jobSlug(report.title, report.ref);
  const safeSource = safeExternalUrl(report.source_url);
  const isClosed = isJobClosed(report.verification_status, report.closing_date);
  const agencyDisplay = formatAgencyDisplay(report.agency_name, report.agency_acronym);
  const formattedClosingDate = report.closing_date
    ? safeFormatDate(report.closing_date.slice(0, 10), report.closing_date)
    : "";
  const showSeparateDeadlineWording =
    Boolean(report.deadline) &&
    report.deadline!.trim().toLowerCase() !== formattedClosingDate.trim().toLowerCase();

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={`Verification Report: ${report.title} (${report.ref}) | RecruitmentAlert`}
        description={`Source verification evidence for ${report.title} by ${agencyDisplay}.`}
        canonicalUrl={`/verification/${report.ref}`}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[760px] px-4 sm:px-6 py-8 sm:py-12 font-sans outline-none">
        <div className="mb-3">
          <BackButton to="/jobs/$jobId" params={{ jobId: canonicalJobSlug }} label="Back to Job Details" />
        </div>

        <Breadcrumb
          items={[
            { label: "Home", to: "/" },
            { label: "Jobs", to: "/jobs" },
            { label: report.agency_acronym || "Job Details", to: "/jobs/$jobId", params: { jobId: canonicalJobSlug } },
            { label: "Verification Report" },
          ]}
        />

        {/* Verification & Closed Status Badges */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {isClosed ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-muted text-muted-foreground border border-border text-[12px] font-bold uppercase tracking-wide">
              <Clock className="size-4" aria-hidden="true" /> Closed / Archived Notice
            </span>
          ) : report.is_verified ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-primary/10 text-primary text-[12px] font-bold uppercase tracking-wide">
              <CheckCircle2 className="size-4" aria-hidden="true" /> Checked against the official source
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[8px] bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[12px] font-bold uppercase tracking-wide">
              <AlertTriangle className="size-4" aria-hidden="true" /> Not yet fully verified against official source
            </span>
          )}
        </div>

        <h1 className="text-[clamp(1.75rem,5vw,2.25rem)] font-bold leading-tight tracking-tight text-foreground">
          Verification Report
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          {report.agency_acronym} — {report.title}
        </p>

        {/* Verification Overview — clean 2-column grid */}
        <div className="mt-6 rounded-[12px] border border-border bg-card p-5 sm:p-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 font-sans text-[13px]">
            <div>
              <span className="block text-muted-foreground text-[11px] font-bold uppercase tracking-wider">Organisation</span>
              <span className="font-semibold text-foreground mt-1 block">{agencyDisplay}</span>
            </div>
            <div>
              <span className="block text-muted-foreground text-[11px] font-bold uppercase tracking-wider">Report Reference</span>
              <span className="font-mono mt-1 block text-foreground">VR-{report.ref}</span>
            </div>
          </div>
        </div>

        <Divider />

        {/* Source evidence */}
        <section>
          <h2 className="text-lg font-bold text-foreground">Source evidence</h2>
          <dl className="mt-5 space-y-4 text-[14px]">
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
              <dt className="w-40 shrink-0 text-muted-foreground">Official source</dt>
              <dd className="min-w-0">
                {safeSource ? (
                  <a
                    href={safeSource}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Open official source for ${agencyDisplay} (opens in new tab)`}
                    className="inline-flex items-center gap-1.5 break-all font-medium text-primary hover:underline underline-offset-2"
                  >
                    <span>{formatSourceHost(safeSource)}</span>
                    <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
                  </a>
                ) : (
                  "Not available"
                )}
              </dd>
            </div>
            {report.verification_status && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Status</dt>
                <dd className="capitalize">
                  {isClosed
                    ? "Closed (deadline passed)"
                    : report.verification_status === "likely"
                      ? "Likely official — not fully verified"
                      : report.verification_status}
                </dd>
              </div>
            )}
            {formattedClosingDate && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">{isClosed ? "Closed on" : "Closing date"}</dt>
                <dd className="font-medium text-foreground">{formattedClosingDate}</dd>
              </div>
            )}
            {showSeparateDeadlineWording && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Advert deadline wording</dt>
                <dd>{report.deadline}</dd>
              </div>
            )}
            {report.original_published_date && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Advert published</dt>
                <dd>{safeFormatDate(report.original_published_date.slice(0, 10), report.original_published_date)}</dd>
              </div>
            )}
            {report.verified_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Last verified</dt>
                <dd>{safeFormatDate(report.verified_at)}</dd>
              </div>
            )}
            {report.last_checked_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Last checked</dt>
                <dd>{safeFormatDate(report.last_checked_at)}</dd>
              </div>
            )}
            {report.published_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
                <dt className="w-40 shrink-0 text-muted-foreground">Published here</dt>
                <dd>{safeFormatDate(report.published_at)}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Action Buttons */}
        <div className="mt-8 pt-6 border-t border-border flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-primary bg-transparent px-5 text-[14px] font-semibold text-primary hover:bg-primary/10 cursor-pointer transition-colors"
          >
            <Share2 className="size-4" aria-hidden="true" /> Share report
          </button>
          <Link
            to="/verification"
            className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 text-[14px] font-semibold text-foreground hover:bg-muted transition-colors"
          >
            How we check alerts <span aria-hidden="true" className="ml-1">›</span>
          </Link>
          <Link
            to="/contact"
            className="inline-flex min-h-[44px] items-center px-2 text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-2"
          >
            Report an error or fake link
          </Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
