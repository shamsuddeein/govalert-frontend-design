import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Nav, Footer } from "../components/layout";
import { Share2, CheckCircle2, AlertTriangle, ExternalLink } from "lucide-react";
import { BackButton } from "../components/BackButton";
import { SeoHead } from "../components/SeoHead";
import { toast } from "sonner";
import { api, ApiJobVerification, safeExternalUrl, validateAndSanitizeVerification } from "../lib/api";
import { fetchJobVerificationForSsr } from "../lib/ssr-data";
import { extractJobRef, jobSlug } from "../lib/jobSlug";
import { safeFormatDate } from "../lib/formatDate";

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

function Divider() {
  return <div className="my-8 h-px w-full bg-border" />;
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
    } catch (err: any) {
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
          <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-[#0a5c38] dark:border-[#3fb68e]"></div>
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
          <div className="rounded-full bg-red-100 dark:bg-red-950/50 p-4 text-red-600 dark:text-red-400">
            <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-bold text-primary">Report Not Found</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || "The verification report you are looking for is unavailable."}
            </p>
          </div>
          <Link
            to="/jobs"
            className="w-full px-4 py-2 text-sm font-semibold text-white bg-[#0a5c38] dark:bg-[#3fb68e] dark:text-[#0c1015] rounded-[6px] hover:opacity-90 cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring inline-block"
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={`Verification Report: ${report.title} (${report.ref}) | RecruitmentAlert`}
        description={`Source verification evidence for ${report.title} by ${report.agency_name} (${report.agency_acronym}).`}
        canonicalUrl={`/verification/${report.ref}`}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[720px] px-4 sm:px-6 py-12 font-sans outline-none">
        <div className="mb-4">
          <BackButton to="/jobs/$jobId" params={{ jobId: canonicalJobSlug }} label="Back to Job Details" />
        </div>
        {/* Breadcrumb */}
        <div className="mb-6 font-mono text-[11px] uppercase tracking-wide text-muted-foreground">
          <Link to="/" className="hover:text-primary">Home</Link> › <Link to="/jobs" className="hover:text-primary">Jobs</Link> › <Link to="/jobs/$jobId" params={{ jobId: canonicalJobSlug }} className="hover:text-primary">{report.agency_acronym || 'Job Details'}</Link> › Verification Report
        </div>

        {/* Verification Status Badge */}
        <div className="mb-4">
          {report.is_verified ? (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-[#0a5c38]/10 dark:bg-[#3fb68e]/10 text-[#0a5c38] dark:text-[#3fb68e] text-[12px] font-bold uppercase tracking-wide">
              <CheckCircle2 className="size-4" /> Checked against the official source
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[6px] bg-amber-100 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 text-[12px] font-bold uppercase tracking-wide">
              <AlertTriangle className="size-4" /> Not yet checked against the official source
            </span>
          )}
        </div>

        <h1 className="text-[28px] font-bold leading-tight tracking-tight text-foreground">
          Verification Report
        </h1>
        <div className="mt-1 font-mono text-[13px] text-muted-foreground">
          {report.agency_acronym} — {report.title}
        </div>

        {/* Verification Overview */}
        <div className="mt-6 rounded-[8px] border border-border bg-card p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-sans text-[13px]">
            <div>
              <span className="block text-muted-foreground text-[12px]">Agency</span>
              <span className="font-medium mt-1 block">{report.agency_name} ({report.agency_acronym})</span>
            </div>
            <div>
              <span className="block text-muted-foreground text-[12px]">Report Reference</span>
              <span className="font-mono mt-1 block text-foreground">
                VR-{report.ref}
              </span>
            </div>
          </div>
        </div>

        <Divider />

        {/* Source evidence */}
        <section>
          <h2 className="text-[17px] font-semibold text-foreground">Source evidence</h2>
          <dl className="mt-6 space-y-4 text-[14px]">
            <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
              <dt className="w-36 shrink-0 text-muted-foreground">Source URL</dt>
              <dd>{safeSource ? <a href={safeSource} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-primary hover:underline">{safeSource}<ExternalLink className="size-3.5" /></a> : "Not available"}</dd>
            </div>
            {report.verification_status && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Status</dt>
                <dd className="capitalize">{report.verification_status === "likely" ? "Likely official — not fully verified" : report.verification_status}</dd>
              </div>
            )}
            {report.deadline && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Deadline</dt>
                <dd>{report.deadline}</dd>
              </div>
            )}
            {report.closing_date && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Closing date</dt>
                <dd>{safeFormatDate(report.closing_date.slice(0, 10), report.closing_date)}</dd>
              </div>
            )}
            {report.original_published_date && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Advert published</dt>
                <dd>{safeFormatDate(report.original_published_date.slice(0, 10), report.original_published_date)}</dd>
              </div>
            )}
            {report.verified_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Last verified</dt>
                <dd>{safeFormatDate(report.verified_at)}</dd>
              </div>
            )}
            {report.last_checked_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Last checked</dt>
                <dd>{safeFormatDate(report.last_checked_at)}</dd>
              </div>
            )}
            {report.published_at && (
              <div className="flex flex-col gap-1 sm:flex-row sm:gap-3">
                <dt className="w-36 shrink-0 text-muted-foreground">Published here</dt>
                <dd>{safeFormatDate(report.published_at)}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Action Buttons */}
        <div className="mt-8 flex flex-wrap gap-4">
          <button
            onClick={handleShare}
            className="inline-flex h-[36px] items-center justify-center gap-2 rounded-[8px] border border-[#0a5c38] dark:border-[#3fb68e] bg-transparent px-[16px] text-[14px] font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:bg-[#0a5c38]/5 dark:hover:bg-[#3fb68e]/10 cursor-pointer animate-interactive"
          >
            <Share2 className="size-4" /> Share report
          </button>
        </div>
      </main>
      <Footer />
    </div>
  );
}
