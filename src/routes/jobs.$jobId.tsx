import { createFileRoute, Link, notFound, redirect, useRouter } from "@tanstack/react-router";
import React, { useState, useEffect } from "react";
import { Nav, Footer, Divider } from "../components/layout";
import { KeywordSubscriptionForm, StatusBadge, type Status } from "../components/jobs/JobShared";
import { Breadcrumb } from "../components/Breadcrumb";
import { BackButton } from "../components/BackButton";
import { safeFormatDate, closingLabel, daysLeftLabel, isJobClosed, unconfirmedApplyBefore , urgencyClass } from "../lib/formatDate";
import { api, ApiJobDetail, isAuthenticated, safeExternalUrl, validateAndSanitizeJob } from "../lib/api";
import { fetchJobDetailForSsr, fetchJobsListForSsr } from "../lib/ssr-data";
import { toast } from "sonner";
import { AgencyCrest } from "../components/AgencyCrest";
import { SeoHead, toAbsoluteSiteUrl } from "../components/SeoHead";
import { jobCover } from "../lib/jobCovers";
import { ShareButtons } from "../components/ShareButtons";
import { linkifyText } from "../components/linkifyText";
import { structuredJobDescriptions, jobPositionSummaries } from "../lib/jobStructuredContent";
import { sanitizeEarlyOfficialLinks } from "../lib/jobBodySanitize";
import { jobSlug, extractJobRef } from "../lib/jobSlug";
import { advertStatesApplicationFree, classifyInstitution, detectApplicationMethod } from "../lib/jobTruth";
import { isNationwideScope, jobPostalAddress, normalizeDatePosted, normalizeValidThrough } from "../lib/jobPostingSchema";
import { matchesSeoHub } from "../lib/seoHubs";
import { trackEvent } from "../lib/analytics";
import { extractFinalApplicationLinks } from "../lib/finalApplicationLinks";
import { isRegistrationPaused } from "../lib/pausedRegistration";
import { getJobSeoOverride, PREFERRED_RELATED_JOB_REFS } from "../lib/jobSeoOverrides";

// Inline **bold** plus linkify (labelled form links stay labelled).
function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const parts = text.split(/\*\*([^*]+)\*\*/g);
  parts.forEach((part, idx) => {
    if (!part) return;
    if (idx % 2 === 1) {
      nodes.push(
        <strong key={`${keyPrefix}-b${idx}`} className="font-semibold text-foreground">
          {linkifyText(part, `${keyPrefix}-b${idx}`)}
        </strong>,
      );
    } else {
      nodes.push(...linkifyText(part, `${keyPrefix}-${idx}`));
    }
  });
  return nodes;
}

// Job descriptions are written structured — short intro, clear
// headings, numbered steps, bullet checklists, calm grey callouts —
// never a wall of extracted advert text (his order 2026-12-10).
// Supported lines: "## " / "### " headings, "- " bullets,
// "1. " steps, "> " callout/address blocks, **bold**, bare links
// (linkified with labels). Plain paragraphs still render as before.
function renderFormattedDescription(rawText: string | undefined | null) {
  if (!rawText || !rawText.trim()) {
    return null;
  }

  const cleanText = rawText.replace(/\\n/g, "\n").replace(/\r\n/g, "\n").trim();
  const lines = cleanText.split("\n").map((line) => line.trim());

  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];
  let listOrdered = false;
  let calloutLines: string[] = [];
  let key = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const items = listItems.map((item, idx) => (
      <li key={idx}>{renderInline(item, `desc-li-${key}-${idx}`)}</li>
    ));
    elements.push(
      listOrdered ? (
        <ol key={`ol-${key++}`} className="list-decimal pl-6 space-y-2">
          {items}
        </ol>
      ) : (
        <ul key={`ul-${key++}`} className="list-disc pl-6 space-y-2">
          {items}
        </ul>
      ),
    );
    listItems = [];
  };

  const flushCallout = () => {
    if (calloutLines.length === 0) return;
    elements.push(
      <div
        key={`callout-${key++}`}
        className="rounded-2xl bg-[#f5f5f7] dark:bg-white/5 px-5 py-4 text-[14px] leading-relaxed"
      >
        {calloutLines.map((line, idx) => (
          <p key={idx}>{renderInline(line, `desc-callout-${key}-${idx}`)}</p>
        ))}
      </div>,
    );
    calloutLines = [];
  };

  for (const line of lines) {
    if (!line) {
      flushList();
      flushCallout();
      continue;
    }
    if (line.startsWith("### ")) {
      flushList();
      flushCallout();
      elements.push(
        <h4 key={`h4-${key++}`} className="pt-3 text-[16px] font-bold tracking-tight text-foreground">
          {renderInline(line.slice(4), `desc-h4-${key}`)}
        </h4>,
      );
    } else if (line.startsWith("## ")) {
      flushList();
      flushCallout();
      elements.push(
        <h3 key={`h3-${key++}`} className="pt-4 text-[20px] font-bold tracking-tight text-foreground">
          {renderInline(line.slice(3), `desc-h3-${key}`)}
        </h3>,
      );
    } else if (line.startsWith("> ")) {
      flushList();
      calloutLines.push(line.slice(2));
    } else if (line.startsWith("- ") || /^\d+\.\s+/.test(line)) {
      flushCallout();
      const ordered = /^\d+\.\s+/.test(line);
      if (listItems.length > 0 && ordered !== listOrdered) flushList();
      listOrdered = ordered;
      listItems.push(line.replace(/^(-|\d+\.)\s+/, ""));
    } else {
      flushList();
      flushCallout();
      elements.push(<p key={`p-${key++}`}>{renderInline(line, `desc-p-${key}`)}</p>);
    }
  }
  flushList();
  flushCallout();

  return (
    <div className="mt-4 space-y-4 text-[15px] leading-[1.7] text-foreground/90 font-sans">
      {elements}
    </div>
  );
}

// Positions are stored as one long string (comma/semicolon separated,
// sometimes prose). Split it into individual entries — commas and
// semicolons inside parentheses stay intact — so the page can render a
// calm list instead of a wall of text.
function splitPositions(rawText: string | undefined | null): string[] {
  if (!rawText || !rawText.trim()) return [];
  const cleanText = rawText.replace(/\\n/g, "\n").trim();
  // Prose positions (posts spread across faculties/schools, with a
  // non-teaching tail) read as one paragraph — splitting them turned
  // faculty and school names into fake position bullets.
  if (/across the (faculties|schools)/i.test(cleanText) && cleanText.length > 200) {
    return [cleanText];
  }
  // When top-level semicolons separate the groups, commas inside a
  // group belong to that group ("Director, Physical Planning
  // (CONTEDISS 15)", "Lecturer I — PHE, Business Education") and must
  // not split it into fragments.
  let semiDepth = 0;
  let hasTopSemicolon = false;
  for (const ch of cleanText) {
    if (ch === "(") semiDepth += 1;
    if (ch === ")") semiDepth = Math.max(0, semiDepth - 1);
    if (ch === ";" && semiDepth === 0) hasTopSemicolon = true;
  }
  const items: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of cleanText) {
    if (ch === "(") depth += 1;
    if (ch === ")") depth = Math.max(0, depth - 1);
    if ((ch === ";" || ch === "\n" || (ch === "," && !hasTopSemicolon)) && depth === 0) {
      if (current.trim()) items.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) items.push(current.trim());
  return items.map((item) => item.replace(/\.$/, "").trim()).filter(Boolean);
}

function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch !== "." && ch !== "!" && ch !== "?") continue;
    // Not a sentence end if it follows a single capital letter
    // (initials and degrees such as "MBCh.B" stay together).
    const prev = text.slice(start, i).trimEnd();
    if (/(^|[\s.])[A-Z]$/.test(prev)) continue; // initials/abbreviations: "P.M.B.", "Ph.D."
    let j = i + 1;
    while (j < text.length && /\s/.test(text[j])) j++;
    if (j >= text.length) break;
    if (j === i + 1) continue; // no whitespace, part of the same token
    if (!/[A-Z0-9"\u201C(]/.test(text[j])) continue;
    sentences.push(text.slice(start, i + 1).trim());
    start = j;
    i = j - 1;
  }
  const tail = text.slice(start).trim();
  if (tail) sentences.push(tail);
  return sentences.filter(Boolean);
}

// Requirements arrive as a few long paragraph strings. Break each one
// into single lines (newlines, semicolons and sentence ends) so every
// requirement reads on its own line.
function splitRequirementLines(requirements: string[] | undefined | null): string[] {
  if (!requirements || requirements.length === 0) return [];
  const lines: string[] = [];
  for (const req of requirements) {
    const parts = String(req)
      .replace(/\\n/g, "\n")
      .split(/\n|;\s+/)
      .flatMap((part) => splitSentences(part.trim()))
      .map((part) => part.trim())
      .filter(Boolean);
    for (const part of parts) {
      // A part starting lowercase is a continuation fragment split
      // from the previous requirement — merge it back, never bullet it.
      if (lines.length > 0 && /^[a-z]/.test(part)) {
        lines[lines.length - 1] = `${lines[lines.length - 1].replace(/[.;]$/, "")}; ${part}`;
      } else {
        lines.push(part);
      }
    }
  }
  return lines;
}

interface RelatedJob {
  ref: string;
  title: string;
  agency_name: string;
  deadline: string;
  closing_date: string | null;
}

// Other currently-open alerts for the foot of the page: everything in
// the listings except this job and anything closed (the same closed
// signals the page itself uses — status, or "closed" in the title or
// deadline wording).
function deriveRelatedJobs(rows: any[], currentRef: string, currentJob?: ApiJobDetail | null): RelatedJob[] {
  const open = rows
    .map((raw) => validateAndSanitizeJob(raw))
    .filter((j) => j !== null)
    .filter(
      (j) =>
        j!.ref !== currentRef &&
        j!.status !== "closed" &&
        !(j!.closing_date && j!.closing_date < new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date())) &&
        !j!.title.toLowerCase().includes("closed") &&
        !j!.deadline.toLowerCase().includes("closed"),
    );
  // Same-topic jobs first, so a university advert links to other
  // university adverts and a hospital advert links to healthcare
  // adverts. This strengthens the pages Google already sends
  // visitors to instead of showing four unrelated listings.
  const score = (j: NonNullable<(typeof open)[number]>) => {
    if (!currentJob) return 0;
    let value = 0;
    if (j.category && j.category === currentJob.category) value += 2;
    if (matchesSeoHub("university", currentJob) && matchesSeoHub("university", j)) value += 3;
    if (matchesSeoHub("healthcare", currentJob) && matchesSeoHub("healthcare", j)) value += 3;
    const preferred = PREFERRED_RELATED_JOB_REFS[currentJob.ref] ?? [];
    const preferredIndex = preferred.indexOf(j.ref);
    if (preferredIndex >= 0) value += 20 - preferredIndex;
    return value;
  };
  return open
    .sort((a, b) => score(b!) - score(a!) || String(a!.closing_date || "9999").localeCompare(String(b!.closing_date || "9999")))
    .map((j) => ({
      ref: j!.ref,
      title: j!.title,
      agency_name: j!.agency_name,
      deadline: j!.deadline,
      closing_date: j!.closing_date || null,
    }));
}

export const Route = createFileRoute("/jobs/$jobId")({
  validateSearch: (search: Record<string, unknown>): { preview?: 1 | "1"; preview_token?: string } => {
    const out: { preview?: 1 | "1"; preview_token?: string } = {};
    if (search?.preview === 1 || search?.preview === "1" || search?.preview === true) {
      // Return numeric 1 so TanStack Router's default JSON search parser (?preview=1 -> 1)
      // does not emit a 307 canonicalizing redirect to ?preview=%221%22.
      out.preview = 1;
    }
    if (typeof search?.preview_token === "string" && search.preview_token.trim()) {
      out.preview_token = search.preview_token.trim();
    }
    return out;
  },
  loaderDeps: ({ search }) => ({ preview: search.preview, previewToken: search.preview_token }),
  // Load the alert on the server so the first HTML already carries the
  // page content, the SeoHead tags and the JobPosting JSON-LD. A loader
  // miss is a real 404 — the page used to serve a 200 shell and only
  // show "Listing Not Found" after the client fetch failed.
  loader: async ({ params, deps }) => {
    const previewToken = deps.previewToken || "";
    const previewRequested = deps.preview === 1 || deps.preview === "1" || Boolean(previewToken);
    const raw = await fetchJobDetailForSsr({
      data: { ref: extractJobRef(params.jobId), previewToken: previewToken || undefined },
    });
    const initialJob = raw ? validateAndSanitizeJob(raw) : null;
    if (!initialJob && !previewRequested) throw notFound();
    if (initialJob) {
      const canonicalSlug = jobSlug(initialJob.title, initialJob.ref);
      if (params.jobId !== canonicalSlug && !previewRequested) {
        throw redirect({ to: "/jobs/$jobId", params: { jobId: canonicalSlug }, statusCode: 301 });
      }
    }
    // The "More alerts" rows ride the same loader so they are in the
    // first HTML too. null means the list load missed and the client
    // derives them instead; an empty array means none are open.
    let initialRelated: RelatedJob[] | null = null;
    if (initialJob) {
      try {
        const list = await fetchJobsListForSsr();
        if (list && Array.isArray(list.results)) {
          initialRelated = deriveRelatedJobs(list.results, initialJob.ref, initialJob);
        }
      } catch {
        // Related alerts are a nicety; never block the page on them.
      }
    }
    return { initialJob, initialRelated, previewRequested };
  },
  component: JobDetailPage,
});

function JobDetailPage() {
  const { jobId } = Route.useParams();
  const { preview, preview_token: previewToken } = Route.useSearch();
  const { initialJob, initialRelated, previewRequested } = Route.useLoaderData();
  const isStaffPreview = preview === 1 || preview === "1";
  const isPreviewMode = isStaffPreview || Boolean(previewToken) || previewRequested;
  const router = useRouter();
  const [job, setJob] = useState<ApiJobDetail | null>(initialJob);
  const [loading, setLoading] = useState(!initialJob);
  const [error, setError] = useState<string | null>(null);
  const [relatedJobs, setRelatedJobs] = useState<RelatedJob[]>(initialRelated ?? []);
  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const fetchJobDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getJobDetail(extractJobRef(jobId), {
        preview: isStaffPreview,
        previewToken: previewToken || undefined,
      });
      if (data) {
        setJob(data);
        if (isAuthenticated()) {
          const savedJobs = await api.getSavedJobs();
          if (savedJobs && savedJobs.some((j) => j.ref === data.ref)) {
            setIsSaved(true);
          }
        }
      } else {
        setError("The requested recruitment listing could not be found or has been removed.");
      }
    } catch (err: any) {
      console.warn("Error fetching job detail:", err);
      setError("Failed to load recruitment details. Please check your network connection.");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSave = async () => {
    if (!job) return;
    if (!isAuthenticated()) {
      const currentPath =
        typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : `/jobs/${jobId}`;
      toast("Sign in to save job listings to your dashboard.", {
        action: {
          label: "Sign In",
          onClick: () => {
            router.navigate({ to: "/sign-in", search: { redirect: currentPath } as any });
          },
        },
      });
      return;
    }

    setSaving(true);
    if (isSaved) {
      const success = await api.removeSavedJob(job.ref);
      if (success) {
        setIsSaved(false);
        toast.success("Job removed from saved listings.");
      } else {
        toast.error("Failed to remove saved job.");
      }
    } else {
      const success = await api.saveJob(job.ref);
      if (success) {
        setIsSaved(true);
        toast.success("Job saved to your dashboard!");
      } else {
        toast.error("Failed to save job.");
      }
    }
    setSaving(false);
  };

  // When the loader already supplied the job, the only thing left to
  // resolve on the client is the signed-in saved state.
  const checkSavedState = async (target: ApiJobDetail, isCancelled: () => boolean) => {
    if (!isAuthenticated()) return;
    try {
      const savedJobs = await api.getSavedJobs();
      if (!isCancelled() && savedJobs && savedJobs.some((j) => j.ref === target.ref)) {
        setIsSaved(true);
      }
    } catch {
      // Saved state is a nicety; never block the page on it.
    }
  };

  useEffect(() => {
    let cancelled = false;
    setJob(initialJob);
    setRelatedJobs(initialRelated ?? []);
    setIsSaved(false);
    setError(null);
    setLoading(!initialJob);

    if (typeof window !== "undefined") {
      try {
        const currentViews = parseInt(sessionStorage.getItem("listing_views_count") || "0", 10);
        sessionStorage.setItem("listing_views_count", (currentViews + 1).toString());
      } catch {
        // ignore storage errors
      }
    }
    if (initialJob) {
      void checkSavedState(initialJob, () => cancelled);
    } else {
      fetchJobDetails();
    }
    if (initialRelated === null) {
      // Loader list missed; derive the related rows on the client.
      void (async () => {
        try {
          const list = await api.getJobs({ page_size: 100 });
          if (!cancelled && list && Array.isArray(list.results)) {
            setRelatedJobs(deriveRelatedJobs(list.results, extractJobRef(jobId), initialJob));
          }
        } catch {
          // Related alerts are a nicety; never block the page on them.
        }
      })();
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId, initialJob, initialRelated]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[760px] w-full px-4 sm:px-6 py-10 space-y-8 outline-none">
          <div className="h-4 w-48 bg-muted rounded animate-pulse" />
          <div className="rounded-[16px] bg-muted/60 dark:bg-card border border-border/60 p-8 animate-pulse space-y-6">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-[10px] bg-muted" />
                <div className="space-y-2">
                  <div className="h-6 w-64 bg-muted rounded" />
                  <div className="h-4 w-32 bg-muted rounded" />
                </div>
              </div>
              <div className="h-6 w-20 bg-muted rounded" />
            </div>
            <div className="h-20 bg-muted rounded" />
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col justify-between font-sans">
        <Nav />
        <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[500px] w-full px-4 sm:px-6 py-16 text-center space-y-6 outline-none">
          <div className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
            <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-foreground">Listing Not Found</h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || "The recruitment notice you are looking for is unavailable or has been removed."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2 justify-center">
            <button
              type="button"
              onClick={fetchJobDetails}
              className="min-h-[44px] px-5 py-2 text-xs font-semibold text-primary-foreground bg-primary rounded-full hover:bg-primary/90 transition-colors cursor-pointer font-sans"
            >
              Try Again
            </button>
            <Link
              to="/jobs"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 px-5 py-2 text-xs font-semibold text-primary border border-border rounded-full hover:bg-muted font-sans"
            >
              <span aria-hidden="true">‹</span> Back to All Jobs
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  useEffect(()=>{trackEvent("job_view",{job_slug:jobSlug(job.title,job.ref),category:job.category||"",status:job.status||""});},[job.ref]);
  const isClosed = isJobClosed(job.status, job.closing_date);
  const safeApplyHref = safeExternalUrl(job.apply_url || job.official_url);
  const safeSourceHref = safeExternalUrl(job.source_url || job.official_url);

  // Structured description: database text wins once it carries its
  // own headings; until then the structured version in
  // jobStructuredContent.ts replaces the empty/wall-of-text original.
  const dbDescription = job.description || "";
  const structuredDescription = dbDescription.includes("## ")
    ? dbDescription
    : structuredJobDescriptions[job.ref] || dbDescription;
  const usingStructuredContent = structuredDescription !== dbDescription;
  const registrationPaused = !isClosed && isRegistrationPaused(structuredDescription);
  const descriptionHasSections = /##\s+(positions|requirements|who can apply|how to apply|what to submit)/i.test(structuredDescription || "");
  const showSeparatePositionsRequirements = !usingStructuredContent && !descriptionHasSections;
  // Visible early copy never names the official domain/link — that
  // lives only in the final Ready to apply section (2026-12-16).
  const displayDescription = sanitizeEarlyOfficialLinks(structuredDescription);
  const displayDeadline = sanitizeEarlyOfficialLinks(job.deadline);
  const positionItems = splitPositions(sanitizeEarlyOfficialLinks(job.positions));
  const requirementLines = splitRequirementLines(job.requirements).map((line) =>
    sanitizeEarlyOfficialLinks(line),
  );

  // Truth-first classifiers: derive institution type and application channel
  // directly from the verified listing content so Quick Answers, meta tags,
  // and CTAs never contradict the body.
  const institution = classifyInstitution({
    name: job.agency_name,
    acronym: job.agency_acronym,
    slug: job.agency_slug,
    category: job.category,
    description: structuredDescription,
  });

  const appMethod = detectApplicationMethod({
    title: job.title,
    positions: job.positions,
    description: structuredDescription,
    requirements: job.requirements,
    applyUrl: job.apply_url,
    sourceUrl: job.source_url || job.official_url,
    agencyAcronym: job.agency_acronym,
  });

  const isUnbackedExternalForm = appMethod.usesExternalForm && !appMethod.hasDistinctOfficialSource;
  const primaryActionHref =
    appMethod.method === "paper" || appMethod.method === "email" || appMethod.method === "online-and-paper"
      ? safeSourceHref || safeApplyHref
      : isUnbackedExternalForm
        ? null
        : safeApplyHref;
  const applyLabel = appMethod.ctaLabel;
  const sourceHost = appMethod.sourceHost;
  const isFccSource = sourceHost === "fcc.gov.ng" || sourceHost?.endsWith(".fcc.gov.ng");

  const displayStatus = (isClosed ? "closed" : job.status === "new_opening" ? "new" : job.status) as Status;
  const breadcrumbText = job.agency_acronym || job.agency_name || "Agency";
  const canonicalSlug = jobSlug(job.title, job.ref);
  const daysLeft = daysLeftLabel(job.closing_date);
  const seoOverride = getJobSeoOverride(job.ref);
  const pageTitle = seoOverride?.title ?? (isClosed
    ? `${job.title} (Closed) | RecruitmentAlert`
    : registrationPaused
      ? `${job.title} | Registration Not Yet Open | RecruitmentAlert`
      : `${job.title} | Closing Date & How to Apply | RecruitmentAlert`);
  const applyBefore = unconfirmedApplyBefore(job.closing_date, job.deadline);
  const statesFree = advertStatesApplicationFree(structuredDescription);
  const freeMetaSuffix =
    institution.kind === "private-university"
      ? statesFree
        ? `${job.agency_name} is a private university. The university says applying is free.`
        : `${job.agency_name} is a private university, not a government job.`
      : institution.kind === "private-company"
        ? statesFree
          ? `${job.agency_name} is a private company, not a government job. Application is free on the official careers page.`
          : `${job.agency_name} is a private company, not a government job.`
        : institution.kind === "international"
          ? `${job.agency_name} is an international organisation, not a Nigerian government agency. Applying on its official careers page is free.`
          : "Government recruitment is free.";
  const pageDescription = seoOverride?.description ?? (isClosed
    ? `${job.title} by ${job.agency_name} (${job.agency_acronym}) closed on ${closingLabel(job.closing_date, job.deadline)}. We leave it up so you can still see it.`
    : registrationPaused
      ? `${job.title} by ${job.agency_name} (${job.agency_acronym}): roles are listed, but registration is not yet open. Prepare your documents and get an alert. Listed deadline ${closingLabel(job.closing_date, job.deadline)}. ${freeMetaSuffix}`
    : applyBefore
      ? `${job.title} by ${job.agency_name} (${job.agency_acronym}): exact closing date unconfirmed, apply well before ${applyBefore}. Who can apply, positions and how to apply. ${freeMetaSuffix}`
      : `${job.title} by ${job.agency_name} (${job.agency_acronym}): closing date ${closingLabel(job.closing_date, job.deadline)}${daysLeft && !isClosed ? ` (${daysLeft})` : ""}, who can apply, positions and how to apply. ${freeMetaSuffix}`);

  // Cover from the database (uploaded/migrated in admin) wins; the
  // legacy registry file is only a fallback.
  const registryCover = jobCover(job.ref);
  const cover = job.cover_image
    ? { url: job.cover_image, width: registryCover?.width ?? 1200, height: registryCover?.height ?? 600 }
    : registryCover;

  // validThrough is emitted ONLY from the hand-entered ISO closing_date.
  // The free-text deadline ("six (6) weeks from the date of this
  // advertisement") is not an ISO date and made the postings ineligible
  // for Google Jobs — it is never converted, only omitted until a real
  // closing date is entered in the admin console.
  const plainJobSchemaDescription = (structuredDescription || pageDescription)
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/^>\s*/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .trim();

  // Google Jobs eligibility: only an open job with a confirmed ISO
  // closing date carries JobPosting markup. Closed jobs drop out of
  // eligibility (page stays up for readers), and an unconfirmed
  // deadline is never dressed up as a firm validThrough.
  const validThrough = isClosed ? undefined : normalizeValidThrough(job.closing_date);
  const advertPublishedDate = job.original_published_date || job.published_at;
  const datePosted = normalizeDatePosted(advertPublishedDate);
  const jobPostingSchema = validThrough ? {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    "title": job.title,
    "description": plainJobSchemaDescription,
    ...(datePosted ? { datePosted } : {}),
    validThrough,
    "employmentType": /\bintern(ship)?\b/i.test(`${job.title} ${job.positions || ""}`) ? "INTERN" : "FULL_TIME",
    "directApply": registrationPaused ? false : Boolean(primaryActionHref),
    ...(cover ? { image: toAbsoluteSiteUrl(cover.url) } : {}),
    "url": `https://www.recruitmentalert.com.ng/jobs/${canonicalSlug}`,
    "identifier": {
      "@type": "PropertyValue",
      "name": "RecruitmentAlert",
      "value": job.ref
    },
    "hiringOrganization": {
      "@type": "Organization",
      "name": job.agency_name,
      "alternateName": job.agency_acronym,
      // The organisation's own official portal identifies it; the source
      // URL (often a specific advert page) is the weaker fallback.
      "url": safeSourceHref || "https://www.recruitmentalert.com.ng",
      "sameAs": safeSourceHref || "https://www.recruitmentalert.com.ng",
      ...(job.agency_logo_url ? { logo: toAbsoluteSiteUrl(job.agency_logo_url) } : {}),
    },
    "jobLocation": {
      "@type": "Place",
      "address": jobPostalAddress(job.location_state, job.location),
    },
    ...(isNationwideScope(job.location_state)
      ? { "applicantLocationRequirements": { "@type": "Country", "name": "Nigeria" } }
      : {}),
  } : null;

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
        "name": "Jobs",
        "item": "https://www.recruitmentalert.com.ng/jobs"
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": breadcrumbText,
        "item": `https://www.recruitmentalert.com.ng/jobs/${canonicalSlug}`
      }
    ]
  };

  const positionsCountMatch = (structuredDescription || "").match(/there are\s+(\d[\d,]*)\s+open\s+roles/i);
  // An explicit open-roles count in the advert text (e.g. UNIZIK's
  // 381) wins over a generic summary, so the Ready card never hides
  // the real number behind "5 position groups".
  const positionsDisplay = sanitizeEarlyOfficialLinks(
    (positionsCountMatch
      ? `${positionsCountMatch[1]} open roles`
      : null) ||
    job.positions_summary ||
    jobPositionSummaries[job.ref] ||
    (positionItems.length >= 2
      ? `${positionItems.length} position groups listed below`
      : job.positions && job.positions.length <= 60
        ? job.positions
        : "See positions below"),
  );

  const freeQuickAnswer =
    institution.kind === "private-university"
      ? statesFree
        ? `${job.agency_name} is a private university, not a government agency. The university says applying is free. Never pay anyone for a form, shortlist or application slot.`
        : `${job.agency_name} is a private university, not a government agency. Check the employer's advert before you apply, and never pay any agent or third party for a form, shortlist or application slot.`
      : institution.kind === "private-company"
        ? statesFree
          ? `${job.agency_name} is a private company, not a government job. Application is free on the official careers page. Never pay anyone for a form, shortlist or application slot.`
          : `${job.agency_name} is a private company, not a government job. Apply only on the official careers page and never pay anyone for a form, shortlist or application slot.`
        : institution.kind === "international"
          ? `Yes. ${job.agency_name} is an international organisation, not a Nigerian government agency. Applying on its official careers page is free. Never pay anyone for a form, shortlist or application slot.`
          : "Yes. Government recruitment is free. Never pay anyone for a form, shortlist or application slot.";

  const howToApplyQuickAnswer = isClosed
    ? "No. Applications have closed. We leave this page up so you can still see it."
    : registrationPaused
      ? "Not yet. Registration is not yet open on the official portal. Prepare your documents now, join Telegram or sign up for an alert below, and apply only on the official portal when registration opens. Do not pay anybody to register for you."
    : appMethod.method === "online-and-paper"
      ? `Two steps, both required: complete the online application form linked at the end of this page, then submit your hard copies as described above. Check the employer's advert, also linked at the end of this page.`
      : appMethod.method === "paper"
      ? `This is a paper application. There is no online portal. Follow the physical submission steps above and check the employer's advert, linked at the end of this page.`
      : appMethod.method === "email"
        ? `${appMethod.singlePdfRequired ? "Send one PDF by email" : "Apply by email"} to the email address at the end of this page. Follow the steps above and check the employer's advert, linked at the end of this page.`
        : appMethod.method === "google-form"
          ? appMethod.hasDistinctOfficialSource
            ? `${job.agency_name} uses an external form, linked from its own advert at the end of this page. Check that link before you enter your details.`
            : `This job points to an external form without a separate link on the employer's own site. Check ${job.agency_name}'s website directly before you enter your details.`
          : isFccSource
            ? `This advert was published through the Federal Character Commission board, which carries federal vacancy notices. Apply only through the official link at the end of this page and never pay anybody.`
            : `Apply on the employer's own page linked at the end of this page. Do not apply through look-alike sites or anybody asking for money.`;

  const quickAnswers = [
    {
      q: `When ${isClosed ? "did" : "does"} ${job.title} close?`,
      a: isClosed
        ? `Applications are closed. The closing date was ${closingLabel(job.closing_date, job.deadline)}.`
        : registrationPaused
          ? `The roles are listed with a deadline of ${closingLabel(job.closing_date, job.deadline)}, but registration is not yet open. Prepare now so you can apply as soon as it opens.`
          : applyBefore
          ? `The exact closing date is unconfirmed. Apply well before ${applyBefore} and check the employer's advert. The advert says: ${displayDeadline}`
          : `It closes ${closingLabel(job.closing_date, job.deadline)}${daysLeft ? ` (${daysLeft.toLowerCase()})` : ""}. ${job.deadline && job.closing_date ? `The advert says: ${displayDeadline}` : "Check the date on the employer's advert before you apply."}`,
    },
    {
      q: `Is ${job.agency_acronym} recruitment free?`,
      a: freeQuickAnswer,
    },
    {
      q: isClosed ? `Who could apply for ${job.title}?` : registrationPaused ? `Who should prepare for ${job.title}?` : `Who can apply for ${job.title}?`,
      a: isClosed
        ? `Applications have closed. The requirements are still listed above so you can see them.`
        : registrationPaused
          ? `Qualified candidates for the exact role they choose. Registration is not yet open, so prepare your documents and Primary CV now.`
        : requirementLines.length > 0
          ? requirementLines.slice(0, 2).join(" ")
          : `See the positions and requirements above, then check them on the employer's own advert.`,
    },
    {
      q: isClosed ? `Are applications still open?` : registrationPaused ? `Can I apply now?` : `How do I apply?`,
      a: howToApplyQuickAnswer,
    },
    ...(seoOverride?.faqs ?? []),
  ];
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": quickAnswers.map((item) => ({
      "@type": "Question",
      "name": item.q,
      "acceptedAnswer": { "@type": "Answer", "text": item.a },
    })),
  };

  const distinctRouteLinks = isClosed || registrationPaused ? [] : extractFinalApplicationLinks(structuredDescription || "", [primaryActionHref, safeSourceHref]);
  const finalBodyEmails = [
    ...new Set(
      [...[structuredDescription, structuredJobDescriptions[job.ref], job.requirements].filter(Boolean).join("\n").matchAll(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g)]
        .map((m) => m[0])
        .filter((e) => !/recruitmentalert\.com\.ng$/i.test(e)),
    ),
  ];

  const visibleRelatedJobs = relatedJobs.slice(0, 4);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={pageTitle}
        description={pageDescription}
        canonicalUrl={`/jobs/${canonicalSlug}`}
        noindex={isPreviewMode}
        {...(cover
          ? { ogImage: toAbsoluteSiteUrl(cover.url), preloadImage: cover.url }
          : {})}
        jsonLd={[...(jobPostingSchema ? [jobPostingSchema] : []), breadcrumbSchema, faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[760px] px-4 sm:px-6 py-8 sm:py-12 outline-none font-sans">
        {isPreviewMode ? (
          <div className="mb-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
            Draft Preview Mode (non-indexed{previewToken ? " signed preview link" : " staff session"}). Not publicly live until published.
          </div>
        ) : null}
        <div className="mb-3 flex justify-start">
          <BackButton fallbackTo="/jobs" label="Back to Jobs" />
        </div>

        <Breadcrumb
          items={[
            { label: "Home", to: "/" },
            { label: "Jobs", to: "/jobs" },
            { label: breadcrumbText },
          ]}
        />

        {/* Status & Institution Label */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <StatusBadge status={displayStatus} />
          {institution.isPrivate && (
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
              · {institution.label} (not government)
            </span>
          )}
        </div>

        {/* Heading & Agency */}
        <h1 className="text-[clamp(1.625rem,5.5vw,2.5rem)] font-bold leading-[1.12] tracking-tight text-foreground break-words">
          {job.title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 min-w-0">
          <AgencyCrest
            name={job.agency_name}
            acronym={job.agency_acronym}
            logoUrl={job.agency_logo_url}
            logoNeedsDarkChip={job.agency_logo_needs_dark_chip}
            logoIsWide={job.agency_logo_is_wide}
            size={56}
          />
          <Link
            to="/agencies/$agencyShort"
            params={{ agencyShort: job.agency_slug || job.agency_acronym.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "agencies" }}
            className="min-w-0 max-w-full break-words text-xs font-bold uppercase tracking-[0.08em] text-primary hover:underline underline-offset-4 py-1"
          >
            {job.agency_name}
          </Link>
        </div>

        {!isClosed && (
          <p className="mt-3 text-[14px] text-muted-foreground">
            <span className="font-bold text-foreground">{registrationPaused ? "Listed deadline:" : "Closing date:"}</span>{" "}
            {applyBefore ? `unconfirmed, apply well before ${applyBefore}` : closingLabel(job.closing_date, job.deadline)}
            {daysLeft && !registrationPaused ? <span className={`ml-2 font-bold ${urgencyClass(job.closing_date)}`}>· {daysLeft}</span> : null}
          </p>
        )}

        {cover && (
          <img
            src={cover.url}
            alt=""
            aria-hidden="true"
            width={712}
            height={239}
            className="mt-6 aspect-[712/239] max-h-[239px] w-full rounded-[16px] border border-border bg-muted/60 dark:bg-card object-cover object-center"
            loading="eager"
            fetchPriority="high"
            decoding="async"
          />
        )}

        {seoOverride?.notice ? (
          <section aria-label="Candidate update" className="mt-6 rounded-[16px] border border-border bg-muted/60 px-5 py-5">
            <h2 className="text-[18px] font-bold tracking-tight text-foreground">{seoOverride.notice.heading}</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">{seoOverride.notice.text}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
              {seoOverride.notice.links.map((link) => (
                <a key={link.href} href={link.href} className="inline-flex min-h-[44px] items-center text-[14px] font-semibold text-primary hover:underline underline-offset-4">
                  {link.label} <span aria-hidden="true" className="ml-1">›</span>
                </a>
              ))}
            </div>
          </section>
        ) : null}

        <Divider />

        {/* RECRUITMENT DETAILS SECTION */}
        <section>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">Recruitment Details</h2>
          {renderFormattedDescription(displayDescription)}

          {showSeparatePositionsRequirements && positionItems.length >= 2 ? (
            <>
              <h3 className="mt-6 text-[14px] font-semibold text-foreground">Positions</h3>
              <ul className="mt-3 list-disc pl-5 space-y-2 text-[14px] text-muted-foreground">
                {positionItems.map((pos, idx) => (
                  <li key={idx}>{linkifyText(pos, `pos-${idx}`)}</li>
                ))}
              </ul>
            </>
          ) : showSeparatePositionsRequirements && positionItems.length === 1 ? (
            <>
              <h3 className="mt-6 text-[14px] font-semibold text-foreground">Positions</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{linkifyText(sanitizeEarlyOfficialLinks(job.positions), "positions")}</p>
            </>
          ) : null}

          {showSeparatePositionsRequirements && requirementLines.length > 0 && (
            <>
              <h3 className="mt-6 text-[14px] font-semibold text-foreground">Requirements</h3>
              <ul className="mt-3 list-disc pl-5 space-y-2 text-[14px] text-muted-foreground">
                {requirementLines.map((req, idx) => (
                  <li key={idx}>{linkifyText(req, `req-${idx}`)}</li>
                ))}
              </ul>
            </>
          )}

          {!structuredDescription?.trim() && positionItems.length === 0 && requirementLines.length === 0 && (
            <p className="mt-4 text-sm text-muted-foreground leading-relaxed">No detailed description provided for this recruitment notice.</p>
          )}

        </section>

        <div className="mt-7 pt-6 border-t border-border">
          <ShareButtons title={job.title} path={`/jobs/${canonicalSlug}`} />
        </div>

        <Divider />

        <section aria-label="Quick answers">
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">Quick answers</h2>
          <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
            {quickAnswers.map((item) => (
              <div key={item.q} className="py-4">
                <h3 className="text-[15px] font-bold text-foreground">{item.q}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-muted-foreground">{item.a}</p>
              </div>
            ))}
          </div>
        </section>


        <Divider />

        <section aria-label={registrationPaused ? "Registration not yet open" : "Apply"}>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">{isClosed ? "Applications closed" : registrationPaused ? "Registration not yet open" : "Ready to apply?"}</h2>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            {isClosed
              ? "Applications have closed. We leave this page up so you can still see it."
              : registrationPaused
                ? "You cannot apply yet. Prepare your documents now and get an alert below so you know when registration opens. Do not pay anybody to register for you."
              : appMethod.method === "email"
                ? "You have read the full advert. Apply by email. The address is below. The official link is the advert source, not an application portal."
                : appMethod.method === "online-and-paper"
                  ? "You have read the full advert. Complete the online form below, then submit your hard copies as described above. Both steps are required."
                  : appMethod.method === "paper"
                    ? "You have read the full advert. Follow the physical submission steps above; the official link below is the employer's announcement."
                    : "You have read the full advert. Apply only on the employer’s official site below."}
          </p>
        {/* Final summary & actions — after the visitor has read the full advert (his order 2026-12-16, all job pages) */}
        <div className="mt-6 rounded-[16px] border border-border bg-card p-5 sm:p-6">
          <div className="grid grid-cols-1 xs:grid-cols-2 gap-y-4 sm:gap-y-5 gap-x-4 text-[13px] sm:grid-cols-3">
            <div>
              <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {isClosed ? "Closed" : "Deadline"}
              </div>
              <div className="mt-1 font-semibold text-foreground">
                {closingLabel(job.closing_date, job.deadline)}
                {daysLeft && !isClosed ? (
                  <span className={`ml-2 font-bold ${urgencyClass(job.closing_date)}`}>· {daysLeft}</span>
                ) : null}
              </div>
            </div>
            <div>
              <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Category</div>
              <div className="mt-1 font-medium text-foreground">{!job.category || /^other$/i.test(job.category) ? (institution.kind === "international" ? "International organisation" : "General") : job.category}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Location</div>
              <div className="mt-1 font-medium text-foreground">{job.location || job.location_state}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Positions</div>
              <div className="mt-1 font-medium text-foreground">{positionsDisplay}</div>
            </div>
            <div>
              <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Advert published</div>
              <div className="mt-1 font-medium text-foreground">{safeFormatDate(advertPublishedDate)}</div>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-border space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {isClosed ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-full bg-muted px-6 text-[15px] font-semibold text-muted-foreground border border-border cursor-not-allowed select-none"
                >
                  <span>Applications closed</span>
                </button>
              ) : registrationPaused ? (
                <a
                  href="https://t.me/RecruitmentAlertch"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
                >
                  <span>Get alert on Telegram</span>
                  <span aria-hidden="true">›</span>
                </a>
              ) : isUnbackedExternalForm ? (
                <Link
                  to="/agencies/$agencyShort"
                  params={{ agencyShort: job.agency_slug || job.agency_acronym.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "agencies" }}
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
                >
                  <span>Check {job.agency_acronym} official portal</span>
                  <span aria-hidden="true">›</span>
                </Link>
              ) : !primaryActionHref ? (
                <button
                  type="button"
                  disabled
                  title="Official direct portal URL is not provided in source notice"
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-full bg-muted px-6 text-[15px] font-semibold text-muted-foreground border border-border cursor-not-allowed"
                >
                  <span>No Direct Application Link Available</span>
                </button>
              ) : (
                <a
                  data-analytics-event="apply_click" data-job-slug={canonicalSlug} data-job-category={job.category || ""}
                  href={primaryActionHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
                >
                  <span>{applyLabel}</span>
                  <svg className="size-4 shrink-0" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 13 L13 3" />
                    <path d="M6 3h7v7" />
                  </svg>
                </a>
              )}

              <button
                type="button"
                onClick={handleToggleSave}
                disabled={saving}
                className={`inline-flex min-h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full px-4 text-[14px] font-semibold transition-colors cursor-pointer ${
                  isSaved
                    ? "bg-primary/10 text-primary"
                    : "text-foreground hover:bg-muted"
                }`}
              >
                {isSaved ? (
                  <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                  </svg>
                ) : (
                  <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                  </svg>
                )}
                <span>{saving ? "Updating..." : isSaved ? "Saved" : "Save Job"}</span>
              </button>
            </div>

            {registrationPaused && (
              <div className="rounded-[12px] border border-border bg-muted/60 px-4 py-4">
                <KeywordSubscriptionForm
                  queryText={job.agency_acronym}
                  headline={`Get a ${job.agency_acronym} alert when registration opens.`}
                  description="Join Telegram above for alerts now. Sign up free to save this keyword too."
                />
                {primaryActionHref && (
                  <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                    You can also check the official portal yourself:{" "}
                    <a href={primaryActionHref} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline underline-offset-2">
                      official {job.agency_acronym} portal
                    </a>
                    . Registration was not yet open when last checked.
                  </p>
                )}
              </div>
            )}

            {distinctRouteLinks.length > 1 && (
              <div className="space-y-2">
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                  {distinctRouteLinks.map((link) => (
                    <a key={link.href} data-analytics-event="apply_click" data-job-slug={canonicalSlug} href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-primary px-5 text-[14px] font-semibold text-primary hover:bg-primary/5">
                      {link.label} <span aria-hidden="true">›</span>
                    </a>
                  ))}
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">Choose the one route that fits you. Do not submit more than one application unless the advert says to.</p>
              </div>
            )}
            {!isClosed && !registrationPaused && appMethod.method === "paper" && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">Paper application:</strong> No online application portal. Follow the physical submission steps in Recruitment Details above.
              </p>
            )}
            {!isClosed && !registrationPaused && appMethod.method === "online-and-paper" && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">Online form + hard copies:</strong>{" "}
                Complete the official form for your staff group below, then submit your hard copies to the address in Recruitment Details above. Both steps are required.
              </p>
            )}
            {!isClosed && !registrationPaused && appMethod.method === "email" && (
              <div className="rounded-[12px] border border-border bg-muted/60 px-4 py-3">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <strong className="font-semibold text-foreground">Email application:</strong>{" "}
                  {appMethod.singlePdfRequired ? "Send one PDF" : "Send your application"} to
                </p>
                {appMethod.emailAddress && (
                  <a
                    href={`mailto:${appMethod.emailAddress}`}
                    className="mt-1 block break-all text-[16px] font-bold text-primary hover:underline underline-offset-2"
                  >
                    {appMethod.emailAddress}
                  </a>
                )}
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Follow the steps above. The official link is the advert source, not an application portal.
                </p>
              </div>
            )}
            {!isClosed && !registrationPaused && appMethod.method === "google-form" && (
              <div className="rounded-[12px] border border-border bg-muted/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                {appMethod.hasDistinctOfficialSource && safeSourceHref ? (
                  <>
                    <strong className="font-semibold text-foreground">Why this links to a form ({appMethod.applyHost}):</strong>{" "}
                    {job.agency_name} put this form inside its own advert on{" "}
                    <a
                      href={safeSourceHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-primary hover:underline underline-offset-2"
                    >
                      {sourceHost}
                    </a>
                    . Check the link on {sourceHost} before you enter your details.
                  </>
                ) : (
                  <>
                    <strong className="font-semibold text-foreground">External form notice:</strong>{" "}
                    We do not link straight to a standalone {appMethod.applyHost} form without a link on the employer&apos;s own site. Check {job.agency_name}&apos;s website directly before you enter your details.
                  </>
                )}
              </div>
            )}
            {!isClosed && !registrationPaused && Array.isArray(job.application_tracks) && job.application_tracks.length > 0 && (
              <div className="space-y-2 rounded-[12px] border border-border bg-muted/40 p-4">
                <p className="text-xs font-bold uppercase tracking-[0.08em] text-foreground">Application tracks</p>
                <div className="space-y-2">
                  {job.application_tracks.map((track, idx) => {
                    const safeTrackUrl = safeExternalUrl(track.url);
                    return (
                      <div key={`${track.label}-${idx}`} className="flex flex-col gap-1 border-t border-border/60 pt-2 first:border-t-0 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-foreground">{track.label}</p>
                          {track.steps ? <p className="text-xs text-muted-foreground">{track.steps}</p> : null}
                        </div>
                        {safeTrackUrl ? (
                          <a
                            data-analytics-event="apply_click"
                            data-job-slug={canonicalSlug}
                            href={safeTrackUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] shrink-0 items-center text-xs font-semibold text-primary hover:underline underline-offset-4"
                          >
                            Open {track.label} <span aria-hidden="true" className="ml-1">›</span>
                          </a>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {!isClosed && !registrationPaused && finalBodyEmails.length > 0 && appMethod.method !== "email" && (
              <p className="text-xs leading-relaxed text-muted-foreground">
                <strong className="font-semibold text-foreground">Email application:</strong>{" "}
                Send your application to{" "}
                {finalBodyEmails.map((email, i) => (
                  <span key={email}>
                    {i > 0 ? ", " : ""}
                    <a href={`mailto:${email}`} className="font-semibold text-primary hover:underline underline-offset-2">{email}</a>
                  </span>
                ))}
                . Follow the steps above.
              </p>
            )}
          </div>
        </div>

          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
            <a
              href="https://t.me/RecruitmentAlertch"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
            >
              <span>Get alerts on Telegram</span>
              <span aria-hidden="true">›</span>
            </a>
            <Link
              to="/agencies/$agencyShort"
              params={{ agencyShort: job.agency_slug || job.agency_acronym.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "agencies" }}
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
            >
              <span>{job.agency_acronym} recruitment status</span>
              <span aria-hidden="true">›</span>
            </Link>
            {matchesSeoHub("university", job) ? (
              <Link
                to="/university-jobs"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
              >
                <span>University jobs</span>
                <span aria-hidden="true">›</span>
              </Link>
            ) : null}
            <Link
              to="/institutions"
              className="inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-semibold text-primary hover:underline underline-offset-4 cursor-pointer font-sans"
            >
              <span>Browse institutions</span>
              <span aria-hidden="true">›</span>
            </Link>
          </div>

        </section>

        {seoOverride?.guideLinks?.length ? (
          <>
            <Divider />
            <section aria-label="Candidate guides">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">Candidate guides</p>
              <h2 className="mt-1 text-[22px] font-bold tracking-tight text-foreground">Portal, closing date and shortlist help</h2>
              <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
                {seoOverride.guideLinks.map((link) => (
                  <a key={link.href} href={link.href} className="group flex min-h-[52px] items-center justify-between gap-4 py-3 text-[15px] font-semibold text-foreground hover:text-primary">
                    <span>{link.label}</span>
                    <span aria-hidden="true" className="text-primary">›</span>
                  </a>
                ))}
              </div>
            </section>
          </>
        ) : null}

        {visibleRelatedJobs.length > 0 && (
          <>
            <Divider />
            <section>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">More alerts</p>
                  <h2 className="mt-1 text-[22px] font-bold tracking-tight text-foreground">Other open alerts</h2>
                </div>
                <div className="flex flex-wrap gap-x-5">
                  {matchesSeoHub("university", job) ? (
                    <Link to="/university-jobs" className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4">
                      University jobs <span aria-hidden="true" className="ml-1">›</span>
                    </Link>
                  ) : null}
                  {matchesSeoHub("healthcare", job) ? (
                    <Link to="/healthcare-jobs" className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4">
                      Healthcare jobs <span aria-hidden="true" className="ml-1">›</span>
                    </Link>
                  ) : null}
                  <Link
                    to="/jobs"
                    className="inline-flex min-h-[44px] items-center py-1 text-sm font-semibold text-primary hover:underline underline-offset-4"
                  >
                    View all open listings <span aria-hidden="true" className="ml-1">›</span>
                  </Link>
                </div>
              </div>
              <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
                {visibleRelatedJobs.map((related) => (
                  <Link
                    key={related.ref}
                    to="/jobs/$jobId"
                    params={{ jobId: jobSlug(related.title, related.ref) }}
                    className="group py-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <h3 className="text-[16px] font-bold text-foreground leading-snug group-hover:text-primary group-hover:underline underline-offset-4">
                        {related.title}
                      </h3>
                      <p className="mt-1 text-[13px] text-muted-foreground font-sans">
                        {related.agency_name}
                        {" · "}
                        {related.closing_date ? "Closes " : ""}
                        <span className="font-semibold text-foreground">
                          {closingLabel(related.closing_date, related.deadline)}
                        </span>
                      </p>
                    </div>
                    <span aria-hidden="true" className="text-primary font-semibold shrink-0">›</span>
                  </Link>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

