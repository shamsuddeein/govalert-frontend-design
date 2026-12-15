import React, { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { api, type ApiJob } from "../../lib/api";
import { safeFormatDate, closingLabel, isJobClosed, daysLeftLabel } from "../../lib/formatDate";
import { jobSlug } from "../../lib/jobSlug";
import { AgencyLogo } from "../AgencyLogo";
import { OfficialSourceLink } from "../OfficialSourceLink";

export type Status = "verified" | "likely" | "urgent" | "new" | "closed" | "warning" | "unknown";

export interface Job {
  id: string;
  agency: string;
  agencyShort: string;
  agencyLogoUrl?: string;
  title: string;
  deadline: string;
  status: Status;
  detected: string;
  category: string;
  state: string;
  createdAt: string;
  positions?: string;
  closingDate?: string | null;
  officialUrl?: string;
  locationState?: string;
}

export function mapApiJobToJob(j: ApiJob): Job {
  return {
    id: j.ref || (j as any).id,
    agency: j.agency_name,
    agencyShort: j.agency_acronym,
    agencyLogoUrl: j.agency_logo_url || "",
    title: j.title,
    deadline: j.deadline || "Not available",
    status: (j.status === "new_opening" ? "new" : j.status) as Status,
    detected: safeFormatDate(j.published_at),
    category: j.category || "General",
    state: j.location_state || "Active",
    createdAt: j.published_at || "",
    positions: j.positions || "Multiple",
    closingDate: j.closing_date || null,
    officialUrl: j.official_url || j.source_url,
    locationState: j.location_state || "",
  };
}

/** Single-column row skeleton matching the loaded divide-y editorial job list. */
export function JobCardSkeleton() {
  return (
    <div className="py-6 border-b border-border animate-pulse font-sans">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10">
        <div className="space-y-3 min-w-0">
          <div className="flex items-center gap-3">
            <div className="size-11 rounded-[8px] bg-muted shrink-0" />
            <div className="h-3.5 w-44 bg-muted rounded" />
            <div className="h-4 w-16 bg-muted rounded-full" />
          </div>
          <div className="h-6 w-3/4 bg-muted rounded" />
          <div className="h-3.5 w-36 bg-muted rounded" />
        </div>
        <div className="space-y-2 sm:text-right">
          <div className="h-3 w-20 bg-muted rounded sm:ml-auto" />
          <div className="h-5 w-32 bg-muted rounded sm:ml-auto" />
          <div className="h-3.5 w-24 bg-muted rounded sm:ml-auto" />
        </div>
      </div>
    </div>
  );
}

export function KeywordSubscriptionForm({
  queryText,
  headline,
  description,
  className = "",
}: {
  queryText: string;
  headline?: string;
  description?: string;
  className?: string;
}) {
  const inputId = useId();
  const errorId = useId();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmedMessage, setConfirmedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isSpecificQuery = Boolean(queryText.trim() && queryText.trim().toLowerCase() !== "all openings");
  const resolvedHeadline =
    headline ??
    (isSpecificQuery
      ? `Get an email when a "${queryText.trim()}" opening is published.`
      : "Get new recruitment openings by email.");
  const resolvedDescription =
    description ??
    "One email per confirmed opening with the closing date and official source. Every alert email includes a one-click unsubscribe link.";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!email.trim()) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    setSubmitting(true);
    try {
      await api.subscribeKeyword(email.trim(), queryText.trim() || "all openings");
      setConfirmedMessage(
        "You are subscribed. When a matching opening is published, we will email you the closing date and official source.",
      );
      toast.success("Subscribed to email alerts.");
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create subscription. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`w-full max-w-md p-4 bg-primary/10 border border-primary/30 rounded-[12px] text-center space-y-1 font-sans ${className}`}
      >
        <div className="flex items-center justify-center gap-2 text-primary font-bold text-xs sm:text-sm">
          <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z" />
          </svg>
          <span>Email saved</span>
        </div>
        <p className="text-xs text-foreground font-medium leading-relaxed">{confirmedMessage}</p>
      </div>
    );
  }

  return (
    <div className={`w-full max-w-md space-y-2.5 font-sans text-left bg-card border border-border p-4 rounded-[12px] ${className}`}>
      <p className="text-xs font-semibold text-foreground text-center sm:text-left">
        {resolvedHeadline}
      </p>
      <p className="text-xs text-muted-foreground text-center sm:text-left leading-relaxed">
        {resolvedDescription}
      </p>

      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row items-stretch gap-2" noValidate>
        <label htmlFor={inputId} className="sr-only">
          Email address for recruitment alerts
        </label>
        <input
          id={inputId}
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="enter.your.email@example.com"
          required
          aria-invalid={Boolean(errorMsg)}
          aria-describedby={errorMsg ? errorId : undefined}
          className="flex-1 min-h-[44px] px-3.5 py-2.5 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary font-sans min-w-0"
        />
        <button
          type="submit"
          disabled={submitting}
          className="min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-[8px] transition-colors cursor-pointer disabled:opacity-50 shrink-0 font-sans flex items-center justify-center gap-1.5"
        >
          {submitting ? (
            <span>Subscribing...</span>
          ) : (
            <>
              <span>Notify Me</span>
              <svg className="size-3.5 fill-none stroke-current shrink-0" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 5.25l7.5 7.5-7.5 7.5M21 12H3" />
              </svg>
            </>
          )}
        </button>
      </form>

      {errorMsg && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-destructive font-sans text-center sm:text-left">
          {errorMsg}
        </p>
      )}
    </div>
  );
}

export function JobsEmptyState({
  searchQuery,
  onClear,
  showResetButton = true,
}: {
  searchQuery?: string;
  onClear?: () => void;
  showResetButton?: boolean;
}) {
  const queryText = searchQuery && searchQuery.trim() ? searchQuery.trim() : "";

  return (
    <div className="flex flex-col items-center justify-center p-6 sm:p-10 text-center bg-card border border-border rounded-[16px] space-y-5 my-6 font-sans">
      <div className="p-3.5 bg-primary/10 text-primary rounded-[12px]">
        <svg className="size-8 stroke-current fill-none" strokeWidth="1.5" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
        </svg>
      </div>

      <div className="max-w-md space-y-1.5">
        <h3 className="text-base sm:text-lg font-bold text-foreground font-sans leading-snug">
          {queryText ? `No open matches for "${queryText}" right now.` : "No matching recruitment alerts right now."}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed">
          We only publish openings traced to an official notice. Subscribe below and we will email you when a matching opening is confirmed, or browse the{" "}
          <Link to="/agencies" className="text-primary font-medium hover:underline underline-offset-2">
            agency directory
          </Link>{" "}
          to check official portals directly.
        </p>
      </div>

      <KeywordSubscriptionForm queryText={queryText} />

      {showResetButton && onClear && (
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-border/60 w-full max-w-md">
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-[44px] items-center px-5 py-2 bg-card border border-border text-foreground hover:bg-muted text-xs font-semibold rounded-full transition-colors cursor-pointer font-sans"
          >
            Reset Search &amp; Filters
          </button>
        </div>
      )}
    </div>
  );
}

export function JobsErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center p-10 text-center bg-destructive/5 border border-destructive/20 rounded-[16px] space-y-4 my-6 font-sans">
      <div className="p-3 bg-destructive/10 rounded-[12px] text-destructive">
        <svg className="size-8 stroke-current fill-none" strokeWidth="1.5" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
        </svg>
      </div>
      <div className="max-w-md space-y-1">
        <h3 className="text-base font-semibold text-foreground font-sans">Unable to Load Recruitment Data</h3>
        <p className="text-xs text-muted-foreground font-sans">{message}</p>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 inline-flex min-h-[44px] items-center gap-2 px-5 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-full hover:bg-primary/90 transition-colors cursor-pointer font-sans"
      >
        <svg className="size-3.5 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
        </svg>
        <span>Retry Connection</span>
      </button>
    </div>
  );
}

export function StatusBadge({ status, warningNote }: { status: Status; warningNote?: string }) {
  const map: Record<Status, { label: string; cls: string; dotCls: string }> = {
    verified: {
      label: "Verified Open",
      cls: "text-[#0a5c38] dark:text-[#3fb68e]",
      dotCls: "bg-[#0a5c38] dark:bg-[#3fb68e]",
    },
    likely: {
      label: "Likely official",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      dotCls: "bg-[#92400E] dark:bg-[#fcd34d]",
    },
    urgent: {
      label: "Closing Soon",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      dotCls: "bg-[#92400E] dark:bg-[#fcd34d]",
    },
    new: {
      label: "New",
      cls: "text-[#0e6b8a] dark:text-[#7dd3fc]",
      dotCls: "bg-[#0e6b8a] dark:bg-[#7dd3fc]",
    },
    warning: {
      label: "Notice",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      dotCls: "bg-[#92400E] dark:bg-[#fcd34d]",
    },
    closed: {
      label: "Closed",
      cls: "text-muted-foreground",
      dotCls: "bg-muted-foreground",
    },
    unknown: {
      // Neutral slate — visually distinct from emerald "Verified Open".
      label: "Checking",
      cls: "text-slate-600 dark:text-slate-300",
      dotCls: "bg-slate-500 dark:bg-slate-400",
    },
  };

  let effectiveStatus: Status =
    (status as string) === "updating" || (status as string) === "no-change" ? "unknown" : status;
  if (effectiveStatus === "warning" && !warningNote) {
    effectiveStatus = "unknown";
  }
  const s = map[effectiveStatus] || map.unknown;

  return (
    <div className="inline-flex flex-col gap-1 shrink-0">
      <span
        className={`inline-flex items-center gap-1.5 text-[11px] font-semibold font-sans uppercase tracking-[0.08em] shrink-0 ${s.cls}`}
        title={s.label}
      >
        <span aria-hidden="true" className={`size-1.5 rounded-full shrink-0 ${s.dotCls}`} />
        <span className="whitespace-nowrap">{s.label}</span>
      </span>
      {effectiveStatus === "warning" && warningNote && (
        <p className="text-[11px] text-[#92400E] dark:text-[#fcd34d] font-normal leading-tight">
          {warningNote}
        </p>
      )}
    </div>
  );
}

export function JobListRow({
  job,
  headingLevel = "h2",
  showSave = false,
  isSaved = false,
  onToggleSave,
  showLocation = false,
}: {
  job: Job;
  headingLevel?: "h2" | "h3";
  showSave?: boolean;
  isSaved?: boolean;
  onToggleSave?: (ref: string, e: React.MouseEvent) => void;
  showLocation?: boolean;
}) {
  const isClosed = isJobClosed(job.status, job.closingDate);
  const daysLeft = !isClosed ? daysLeftLabel(job.closingDate) : null;
  const slug = jobSlug(job.title, job.id);
  const HeadingTag = headingLevel;

  return (
    <article
      className={`group py-6 transition-colors ${
        isClosed ? "bg-muted/40 dark:bg-muted/40 px-4 -mx-4 rounded-[12px]" : ""
      }`}
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-10">
        <div className="min-w-0">
          <div className="flex items-start gap-3 min-w-0">
            <AgencyLogo
              short={job.agencyShort || job.agency}
              name={job.agency}
              url={job.agencyLogoUrl}
              size={44}
              compact
            />
            <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-muted-foreground leading-snug line-clamp-2 min-w-0">
                {job.agency}
              </span>
              <StatusBadge status={isClosed ? "closed" : job.status} />
            </div>
          </div>

          <HeadingTag className="mt-3 text-lg sm:text-[21px] font-bold leading-snug text-foreground">
            <Link
              to="/jobs/$jobId"
              params={{ jobId: slug }}
              className="hover:text-primary hover:underline underline-offset-4 transition-colors"
            >
              {job.title}
            </Link>
          </HeadingTag>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted-foreground font-sans">
            <span>Published {job.detected}</span>
            {showLocation && job.locationState && (
              <>
                <span aria-hidden="true">·</span>
                <span>{job.locationState}</span>
              </>
            )}
            {job.category && (
              <>
                <span aria-hidden="true">·</span>
                <span>{job.category}</span>
              </>
            )}
          </div>
        </div>

        <div className="shrink-0 sm:text-right">
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
            {isClosed ? "Closed" : "Closing date"}
          </p>
          <p className="mt-1 text-[16px] sm:text-[17px] font-bold tracking-tight text-foreground">
            {closingLabel(job.closingDate, job.deadline)}
            {daysLeft ? (
              <span className="ml-2 text-[13px] font-bold text-primary">· {daysLeft}</span>
            ) : null}
          </p>
          <div className="mt-1 sm:flex sm:justify-end">
            <OfficialSourceLink
              url={job.officialUrl}
              agencyShort={job.agencyShort || job.agency}
              label="Official source"
            />
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        {showSave && onToggleSave ? (
          <button
            type="button"
            onClick={(e) => onToggleSave(job.id, e)}
            aria-label={`${isSaved ? "Remove saved" : "Save"} ${job.title}`}
            className={`inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-full text-[13px] font-semibold transition-colors cursor-pointer font-sans shrink-0 ${
              isSaved
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:text-foreground hover:bg-muted"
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
            <span>{isSaved ? "Saved" : "Save"}</span>
          </button>
        ) : (
          <span />
        )}

        <Link
          to="/jobs/$jobId"
          params={{ jobId: slug }}
          aria-label={`View details for ${job.title} (${job.agencyShort})`}
          className={
            showSave
              ? "inline-flex items-center justify-center min-h-[44px] px-4 rounded-full border border-primary text-primary hover:bg-primary hover:text-primary-foreground text-[13px] font-semibold transition-colors font-sans"
              : "inline-flex items-center min-h-[36px] py-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4"
          }
        >
          View details <span aria-hidden="true" className="ml-1">›</span>
        </Link>
      </div>
    </article>
  );
}
