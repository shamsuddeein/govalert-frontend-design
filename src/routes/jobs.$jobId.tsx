import { createFileRoute, Link, notFound, redirect, useRouter } from "@tanstack/react-router";
import React, { useState, useEffect } from "react";
import { Nav, Footer, Divider } from "../components/layout";
import { StatusBadge, type Status } from "./index";
import { safeFormatDate, closingLabel, daysLeftLabel, isJobClosed, unconfirmedApplyBefore } from "../lib/formatDate";
import { api, ApiJobDetail, isAuthenticated, safeExternalUrl, validateAndSanitizeJob } from "../lib/api";
import { fetchJobDetailForSsr, fetchJobsListForSsr } from "../lib/ssr-data";
import { toast } from "sonner";
import { OfficialSourceLink } from "../components/OfficialSourceLink";
import { AgencyCrest } from "../components/AgencyCrest";
import { SeoHead, toAbsoluteSiteUrl } from "../components/SeoHead";
import { jobCover } from "../lib/jobCovers";
import { ShareButtons } from "../components/ShareButtons";
import { linkifyText } from "../components/linkifyText";
import { structuredJobDescriptions, jobPositionSummaries } from "../lib/jobStructuredContent";
import { jobSlug, extractJobRef } from "../lib/jobSlug";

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
    if (j === i + 1) continue; // no whitespace — part of the same token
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
function deriveRelatedJobs(rows: any[], currentRef: string): RelatedJob[] {
  return rows
    .map((raw) => validateAndSanitizeJob(raw))
    .filter((j) => j !== null)
    .filter(
      (j) =>
        j!.ref !== currentRef &&
        j!.status !== "closed" &&
        !(j!.closing_date && j!.closing_date < new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date())) &&
        !j!.title.toLowerCase().includes("closed") &&
        !j!.deadline.toLowerCase().includes("closed"),
    )
    .map((j) => ({
      ref: j!.ref,
      title: j!.title,
      agency_name: j!.agency_name,
      deadline: j!.deadline,
      closing_date: j!.closing_date || null,
    }));
}

export const Route = createFileRoute("/jobs/$jobId")({
  // Load the alert on the server so the first HTML already carries the
  // page content, the SeoHead tags and the JobPosting JSON-LD. A loader
  // miss is a real 404 — the page used to serve a 200 shell and only
  // show "Listing Not Found" after the client fetch failed.
  loader: async ({ params }) => {
    const raw = await fetchJobDetailForSsr({ data: { ref: extractJobRef(params.jobId) } });
    const initialJob = raw ? validateAndSanitizeJob(raw) : null;
    if (!initialJob) throw notFound();
    const canonicalSlug = jobSlug(initialJob.title, initialJob.ref);
    if (params.jobId !== canonicalSlug) {
      throw redirect({ to: "/jobs/$jobId", params: { jobId: canonicalSlug }, statusCode: 301 });
    }
    // The "More alerts" rows ride the same loader so they are in the
    // first HTML too. null means the list load missed and the client
    // derives them instead; an empty array means none are open.
    let initialRelated: RelatedJob[] | null = null;
    try {
      const list = await fetchJobsListForSsr();
      if (list && Array.isArray(list.results)) {
        initialRelated = deriveRelatedJobs(list.results, initialJob.ref);
      }
    } catch {
      // Related alerts are a nicety; never block the page on them.
    }
    return { initialJob, initialRelated };
  },
  component: JobDetailPage,
});

function JobDetailPage() {
  const { jobId } = Route.useParams();
  const { initialJob, initialRelated } = Route.useLoaderData();
  const router = useRouter();
  const [job, setJob] = useState<ApiJobDetail | null>(initialJob);
  const [loading, setLoading] = useState(!initialJob);
  const [error, setError] = useState<string | null>(null);
  const [relatedJobs, setRelatedJobs] = useState<RelatedJob[]>(initialRelated ?? []);
  const [isSaved, setIsSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleGoBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.history.back();
    } else {
      router.navigate({ to: "/jobs" });
    }
  };

  const fetchJobDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getJobDetail(extractJobRef(jobId));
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
      toast.error("Please sign in to save job listings to your dashboard.");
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
            setRelatedJobs(deriveRelatedJobs(list.results, extractJobRef(jobId)));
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
        <main id="main-content" tabIndex={-1} className="flex-1 mx-auto max-w-[1184px] w-full px-4 sm:px-6 py-10 space-y-8 outline-none">
          <div className="h-4 w-48 bg-muted rounded animate-pulse" />
          <div className="rounded-[18px] bg-muted/50 dark:bg-muted/20 p-8 animate-pulse space-y-6">
            <div className="flex justify-between items-start">
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-full bg-muted" />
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
            <svg className="size-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <div>
            <h3 className="text-[22px] font-bold tracking-tight text-foreground">Listing Not Found</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              {error || "The recruitment notice you are looking for is unavailable or has been removed."}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={fetchJobDetails}
              className="flex-1 px-4 py-2 text-xs font-semibold text-white bg-[#0a5c38] dark:bg-[#3fb68e] dark:text-[#0c1015] rounded-full hover:opacity-90 transition-opacity cursor-pointer font-sans shadow-sm"
            >
              Try Again
            </button>
            <Link
              to="/jobs"
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:underline font-sans"
            >
              <span aria-hidden="true">‹</span> Back to All Jobs
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const isClosed = isJobClosed(job.status, job.closing_date);
  const safeApplyHref = safeExternalUrl(job.apply_url || job.official_url);
  const safeSourceHref = safeExternalUrl(job.source_url || job.official_url);

  const displayStatus = (isClosed ? "closed" : job.status === "new_opening" ? "new" : job.status) as Status;

  // Breadcrumb: short agency name only — never a mid-word title slice.
  const breadcrumbText = job.agency_acronym || job.agency_name || "MDA";

  const canonicalSlug = jobSlug(job.title, job.ref);
  const daysLeft = daysLeftLabel(job.closing_date);
  const pageTitle = `${job.title} — Closing Date & How to Apply | RecruitmentAlert`;
  const applyBefore = unconfirmedApplyBefore(job.closing_date, job.deadline);
  const pageDescription = applyBefore
    ? `${job.title} by ${job.agency_name} (${job.agency_acronym}): exact closing date unconfirmed — apply well before ${applyBefore}. Who can apply, positions and the official application link. Government recruitment is free.`
    : `${job.title} by ${job.agency_name} (${job.agency_acronym}): closing date ${closingLabel(job.closing_date, job.deadline)}${daysLeft && !isClosed ? ` (${daysLeft})` : ""}, who can apply, positions and the official application link. ${/private/i.test(job.category||"") ? "Application is free on the official company careers page." : "Government recruitment is free."}`;

  // Cover from the database (uploaded/migrated in admin) wins; the
  // legacy registry file is only a fallback.
  const registryCover = jobCover(job.ref);
  const cover = job.cover_image
    ? { url: job.cover_image, width: registryCover?.width ?? 1200, height: registryCover?.height ?? 600 }
    : registryCover;

  // Paper-only recruitments have no online application: the button
  // must not say "Apply on official site" when the official link is
  // only the announcement (e.g. FUE Kontagora, 15 hard copies).
  const paperOnly = /paper application only|paper application\)|no online portal/i.test(
    `${job.title} ${job.positions || ""} ${job.description || ""} ${(job.requirements || []).join(" ")}`,
  );
  const applyLabel = paperOnly ? "Open official announcement" : "Apply on official site";
  const sourceHost = (() => {
    try {
      return new URL(job.official_url || job.source_url || "").hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const sourceLabel = paperOnly && sourceHost ? `Announcement on ${sourceHost}` : `${job.agency_acronym} Portal`;

  // Structured description: database text wins once it carries its
  // own headings; until then the structured version in
  // jobStructuredContent.ts replaces the empty/wall-of-text original.
  const dbDescription = job.description || "";
  const structuredDescription = dbDescription.includes("## ")
    ? dbDescription
    : structuredJobDescriptions[job.ref] || dbDescription;
  const usingStructuredContent = structuredDescription !== dbDescription;
  const descriptionHasSections = /##\s+(positions|requirements|who can apply|how to apply|what to submit)/i.test(structuredDescription || "");
  const showSeparatePositionsRequirements = !usingStructuredContent && !descriptionHasSections;
  const positionItems = splitPositions(job.positions);
  const requirementLines = splitRequirementLines(job.requirements);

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

  const jobPostingSchema = {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    "title": job.title,
    "description": plainJobSchemaDescription,
    ...(job.published_at ? { datePosted: job.published_at } : {}),
    ...(job.closing_date ? { validThrough: job.closing_date } : {}),
    "employmentType": "FULL_TIME",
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
      "address": {
        "@type": "PostalAddress",
        "addressCountry": "NG",
        // "Federal"/"Nationwide" are scopes, not regions — omit rather
        // than claim a region the advert never stated.
        ...(job.location_state && !/^(federal|nationwide)$/i.test(job.location_state)
          ? { addressRegion: job.location_state }
          : {}),
        ...(job.location ? { addressLocality: job.location } : {}),
      }
    }
  };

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

  const quickAnswers = [
    {
      q: `When does ${job.title} close?`,
      a: isClosed
        ? `Applications are closed. The closing date was ${closingLabel(job.closing_date, job.deadline)}.`
        : applyBefore
          ? `The exact closing date is unconfirmed. Apply well before ${applyBefore} and confirm the closing date on the official portal. Advert wording: ${job.deadline}`
          : `It closes ${closingLabel(job.closing_date, job.deadline)}${daysLeft ? ` — ${daysLeft.toLowerCase()}` : ""}. ${job.deadline && job.closing_date ? `Advert wording: ${job.deadline}` : "Confirm the date on the official announcement before applying."}`,
    },
    {
      q: `Is ${job.agency_acronym} recruitment free?`,
      a: /private/i.test(job.category || "")
        ? `Yes. Application is free on the official ${job.agency_name} careers page. This is a private company programme, not a government job. Never pay anyone for a form, shortlist or application slot.`
        : "Yes. Government recruitment is free. Never pay anyone for a form, shortlist or application slot.",
    },
    {
      q: `Who can apply for ${job.title}?`,
      a: requirementLines.length > 0
        ? requirementLines.slice(0, 2).join(" ")
        : `See the positions and requirements in the recruitment details below, then confirm your eligibility on the official ${job.agency_acronym} announcement.`,
    },
    {
      q: `How do I apply?`,
      a: isClosed
        ? "Applications are closed, so there is no application link for this opening. Watch RecruitmentAlert and Telegram for the next verified opening."
        : paperOnly
          ? "This is a paper application. Open the official announcement above and follow its submission instructions exactly — there is no online portal for this one."
          : `Use the official application link on this page (${sourceHost || job.agency_acronym + " portal"}). Do not apply through look-alike sites or anyone asking for payment.`,
    },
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

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SeoHead
        title={pageTitle}
        description={pageDescription}
        canonicalUrl={`/jobs/${canonicalSlug}`}
        {...(cover
          ? { ogImage: toAbsoluteSiteUrl(cover.url) }
          : {})}
        jsonLd={[jobPostingSchema, breadcrumbSchema, faqSchema]}
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[720px] px-4 sm:px-6 py-8 sm:py-12 outline-none font-sans">
        
        {/* Mobile Full Width & Desktop Back Link */}
        <div className="mb-3 w-full sm:w-auto flex justify-start">
          <button
            type="button"
            onClick={handleGoBack}
            className="w-full sm:w-auto inline-flex items-center justify-start gap-1.5 py-1 text-xs text-muted-foreground hover:text-foreground font-semibold font-sans hover:underline cursor-pointer group transition-colors select-none"
          >
            <span aria-hidden="true">‹</span>
            <span>Back to Jobs</span>
          </button>
        </div>

        {/* Improved Breadcrumb: HOME -> JOBS -> Agency - Short Title */}
        <div className="mb-6 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground break-words leading-relaxed">
          <Link to="/" className="hover:text-primary">HOME</Link> › <Link to="/jobs" className="hover:text-primary">JOBS</Link> › <span className="text-foreground font-semibold">{breadcrumbText}</span>
        </div>

        {/* Status Badge */}
        <div className="mb-4 inline-flex">
          <StatusBadge status={displayStatus} />
        </div>

        {/* Heading & Agency */}
        <h1 className="text-[clamp(1.625rem,6vw,2.5rem)] font-bold leading-[1.12] tracking-tight text-foreground break-words">
          {job.title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 min-w-0">
          <AgencyCrest name={job.agency_name} acronym={job.agency_acronym} logoUrl={job.agency_logo_url} size={64} />
          <Link
            to="/agencies/$agencyShort"
            params={{ agencyShort: job.agency_slug || job.agency_acronym.toLowerCase() || "" }}
            className="min-w-0 max-w-full break-words text-[11px] font-bold uppercase tracking-[0.08em] sm:tracking-[0.14em] text-[#0a5c38] dark:text-[#3fb68e] hover:underline"
          >
            {job.agency_name}
          </Link>
          
        </div>

        <div className="mt-5">
          <ShareButtons title={job.title} path={`/jobs/${canonicalSlug}`} />
        </div>

        {cover && (
          <img
            src={cover.url}
            alt={`Illustration for the ${job.agency_name} recruitment`}
            width={cover.width}
            height={cover.height}
            className="mt-6 h-auto w-full rounded-[18px] border border-border bg-[#f5f5f7] dark:bg-white/[0.06] object-cover"
          />
        )}

        {/* Top Metadata Row */}
        <div className="mt-6 sm:mt-8 grid grid-cols-1 xs:grid-cols-2 gap-y-4 sm:gap-y-6 gap-x-4 text-[13px] sm:grid-cols-3">
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Deadline</div>
            <div className="mt-1 font-medium">{closingLabel(job.closing_date, job.deadline)}{daysLeft && !isClosed ? <span className="ml-2 font-bold text-[#0a5c38] dark:text-[#3fb68e]">· {daysLeft}</span> : null}</div>
          </div>
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Official source</div>
            <OfficialSourceLink url={job.official_url} label={sourceLabel} />
          </div>
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Category</div>
            <div className="mt-1 font-medium">{job.category}</div>
          </div>
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Location</div>
            <div className="mt-1 font-medium">{job.location || job.location_state}</div>
          </div>
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Positions</div>
            <div className="mt-1 font-medium">{job.positions_summary || jobPositionSummaries[job.ref] || (positionItems.length >= 2 ? `${positionItems.length} roles listed below` : (job.positions && job.positions.length <= 60 ? job.positions : "See positions below"))}</div>
          </div>
          <div>
            <div className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">Published</div>
            <div className="mt-1 font-medium">{safeFormatDate(job.published_at)}</div>
          </div>
        </div>

        {/* Primary action near the deadline — repeated after the details below */}
        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          {isClosed ? (
            <button disabled className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-full bg-muted px-6 text-[15px] font-semibold text-muted-foreground border border-border cursor-not-allowed select-none opacity-75">
              <span>Applications closed</span>
            </button>
          ) : !safeApplyHref ? (
            <button disabled title="Official direct portal URL is not provided in source notice" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center rounded-full bg-muted px-6 text-[15px] font-semibold text-muted-foreground border border-border cursor-not-allowed opacity-70">
              <span>No Direct Application Link Available</span>
            </button>
          ) : (
            <a href={safeApplyHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-6 text-[15px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
              <span>{applyLabel}</span>
             {" "}<span aria-hidden="true">›</span>
            </a>
          )}
          <a href="https://t.me/RecruitmentAlertch" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[48px] w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-border bg-muted/50 px-6 text-[15px] font-semibold text-foreground transition-colors hover:bg-muted dark:bg-muted/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
            <span>Get Alerts on Telegram</span>
           {" "}<span aria-hidden="true">›</span>
          </a>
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

        {/* VERIFICATION RECORD — truth-first: the evidence itself, in a
            calm grey callout. Every row comes from the listing record;
            unknown fields are omitted, never filled in. There is no
            original-publication-date column yet, so that date is shown
            only when the advert deadline wording itself states it. */}
        <section>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">Verification</h2>
          <div className="mt-6 rounded-[18px] bg-muted/50 dark:bg-muted/20 px-5 py-5 sm:px-6">
            <dl className="grid grid-cols-1 gap-x-8 gap-y-4 text-[13px] sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Official employer</dt>
                <dd className="mt-1 font-medium break-words">{job.agency_name}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Status</dt>
                <dd className="mt-1 font-medium">{isClosed ? "Closed" : "Open"}</dd>
              </div>
              {job.closing_date && (
                <div className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Confirmed closing date</dt>
                  <dd className="mt-1 font-medium">{closingLabel(job.closing_date, job.deadline)}</dd>
                </div>
              )}
              {job.deadline && (
                <div className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Advert deadline wording</dt>
                  <dd className="mt-1 font-medium break-words">{job.deadline}</dd>
                </div>
              )}
              {(() => {
                const m = (job.deadline || "").match(/(?:advert published|advert posted|posted)\s+(\d{1,2}\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4})/i);
                return m ? (
                  <div className="min-w-0">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Original advert published</dt>
                    <dd className="mt-1 font-medium">{m[1]}</dd>
                  </div>
                ) : null;
              })()}
              <div className="min-w-0">
                <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Published on RecruitmentAlert</dt>
                <dd className="mt-1 font-medium">{safeFormatDate(job.published_at)}</dd>
              </div>
              {job.verified_at && (
                <div className="min-w-0">
                  <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">Last verified</dt>
                  <dd className="mt-1 font-medium">{safeFormatDate(job.verified_at)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              {safeSourceHref && (
                <a href={safeSourceHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-border bg-background px-5 text-[13px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
                  <span>Open official source</span>
                 {" "}<span aria-hidden="true">›</span>
                </a>
              )}
              {!isClosed && safeApplyHref && (
                <a href={safeApplyHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#0a5c38] px-5 text-[13px] font-semibold text-white transition-colors hover:bg-[#084d2f] dark:bg-[#3fb68e] dark:text-[#06231a] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0a5c38]">
                  <span>{applyLabel}</span>
                 {" "}<span aria-hidden="true">›</span>
                </a>
              )}
            </div>
            <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
              RecruitmentAlert is an independent summary. The official announcement above is the authority — always confirm the deadline there before applying.
            </p>
          </div>
        </section>

        <Divider />

        {/* RECRUITMENT DETAILS SECTION */}
        <section>
          <h2 className="text-[22px] font-bold tracking-tight text-foreground">Recruitment Details</h2>
          {renderFormattedDescription(structuredDescription)}

          {showSeparatePositionsRequirements && positionItems.length >= 2 ? (
            <>
              <h3 className="mt-6 text-[13px] font-semibold text-foreground">Positions</h3>
              <ul className="mt-3 list-disc pl-5 space-y-2 text-[14px] text-muted-foreground">
                {positionItems.map((pos, idx) => (
                  <li key={idx}>{linkifyText(pos, `pos-${idx}`)}</li>
                ))}
              </ul>
            </>
          ) : showSeparatePositionsRequirements && positionItems.length === 1 ? (
            <>
              <h3 className="mt-6 text-[13px] font-semibold text-foreground">Positions</h3>
              <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">{linkifyText(job.positions, "positions")}</p>
            </>
          ) : null}

          {showSeparatePositionsRequirements && requirementLines.length > 0 && (
            <>
              <h3 className="mt-6 text-[13px] font-semibold text-foreground">Requirements</h3>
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
          
          {/* Action Buttons Row */}
          <div className="mt-8 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {/* Task 1: Closed Recruitment Handling */}
              {isClosed ? (
                <button
                  disabled
                  className="inline-flex h-[44px] w-full sm:w-auto items-center justify-center rounded-full bg-muted text-muted-foreground px-[20px] text-[14px] font-semibold border border-border cursor-not-allowed pointer-events-none select-none opacity-75"
                >
                  <span>Applications closed</span>
                </button>
              ) : !safeApplyHref ? (
                <button
                  disabled
                  title="Official direct portal URL is not provided in source notice"
                  className="inline-flex h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-muted text-muted-foreground px-[20px] text-[14px] font-semibold opacity-70 cursor-not-allowed border border-border font-sans"
                >
                  <span>No Direct Application Link Available</span>
                </button>
              ) : (
                <a
                  href={safeApplyHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-[44px] w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#0a5c38] hover:bg-[#084d2f] text-white dark:bg-[#3fb68e] dark:text-[#06231a] dark:hover:bg-[#359e7c] px-[20px] text-[14px] font-semibold transition-colors cursor-pointer"
                >
                  <span>{applyLabel}</span>
                  <svg className="size-4 shrink-0" fill="none" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 13 L13 3" />
                    <path d="M6 3h7v7" />
                  </svg>
                </a>
              )}

              {/* Get Alerts (Remains active) */}
              <a
                href="https://t.me/RecruitmentAlertch"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:underline transition-colors cursor-pointer font-sans"
              >
                <svg className="size-[16px] fill-current shrink-0" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69.01-.03.01-.14-.07-.2-.08-.06-.19-.04-.27-.02-.11.02-1.93 1.23-5.46 3.62-.51.35-.98.53-1.39.51-.46-.01-1.33-.26-1.99-.47-.8-.27-1.44-.41-1.39-.87.03-.24.35-.49.97-.75 3.79-1.65 6.32-2.73 7.57-3.26 3.61-1.53 4.36-1.8 4.85-1.8.11 0 .35.03.5.15.13.12.17.27.18.39-.01.08-.01.18-.02.26z" />
                </svg>
                <span>Get Alerts on Telegram</span>{" "}<span aria-hidden="true">›</span>
              </a>

              {/* Save Job (Remains active) */}
              <button
                onClick={handleToggleSave}
                disabled={saving}
                className={`inline-flex items-center gap-2 text-[14px] font-semibold transition-colors cursor-pointer ${
                  isSaved
                    ? "text-[#0a5c38] dark:text-[#3fb68e]"
                    : "text-foreground hover:text-[#0a5c38] dark:hover:text-[#3fb68e]"
                }`}
              >
                {isSaved ? (
                  <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                    <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                    <path d="M5.5 7.5l1.5 1.5 3-3" stroke="white" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                  </svg>
                ) : (
                  <svg className="size-4 shrink-0" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M3 2a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v12.5l-5-3.5-5 3.5V2z" />
                  </svg>
                )}
                <span>{saving ? "Updating..." : isSaved ? "Bookmarked" : "Save Job"}</span>
              </button>
            </div>

            {/* Note below button for closed recruitments */}
            {isClosed && (
              <p className="mt-2 text-xs text-muted-foreground font-sans italic">
                This recruitment window has closed. Check back here for future openings.
              </p>
            )}
          </div>
        </section>

        {/* MORE ALERTS — other currently-open listings, server-rendered
            with the page. Renders nothing when none are open. */}
        {relatedJobs.length > 0 && (
          <>
            <Divider />
            <section>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">More alerts</p>
              <h2 className="mt-1 text-[22px] font-bold tracking-tight text-foreground">Other open alerts</h2>
              <div className="mt-4 flex flex-col divide-y divide-border border-t border-b border-border">
                {relatedJobs.map((related) => (
                  <Link
                    key={related.ref}
                    to="/jobs/$jobId"
                    params={{ jobId: jobSlug(related.title, related.ref) }}
                    className="group py-5 block"
                  >
                    <h3 className="text-[17px] font-bold text-foreground leading-snug group-hover:underline underline-offset-4">
                      {related.title}
                    </h3>
                    <p className="mt-1.5 text-[13px] text-muted-foreground font-sans">
                      {related.agency_name}
                      {" · "}
                      {related.closing_date ? "Closes " : ""}<span className="font-semibold text-foreground">{closingLabel(related.closing_date, related.deadline)}</span>
                    </p>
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

