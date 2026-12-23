import React, { useEffect, useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { api, hasSessionHint, isAuthenticated, restoreSession, type ApiJob } from "../../lib/api";
import { safeFormatDate, closingLabel, isJobClosed, daysLeftLabel , urgencyClass } from "../../lib/formatDate";
import { jobSlug } from "../../lib/jobSlug";
import { AgencyLogo } from "../AgencyLogo";
import { trackEvent } from "../../lib/analytics";
import { telegramJobSegment, TELEGRAM_WEBSITE_INVITE_URL } from "../../lib/telegramJobButton";

export type Status = "verified" | "likely" | "urgent" | "new" | "closed" | "warning" | "unknown";

export interface Job {
  id: string;
  agency: string;
  agencyShort: string;
  agencyLogoUrl?: string;
  agencyLogoNeedsDarkChip?: boolean;
  agencyLogoIsWide?: boolean;
  title: string;
  deadline: string;
  status: Status;
  detected: string;
  category: string;
  state: string;
  createdAt: string;
  positions?: string;
  closingDate?: string | null;
  locationState?: string;
}

export function mapApiJobToJob(j: ApiJob): Job {
  return {
    id: j.ref || (j as any).id,
    agency: j.agency_name,
    agencyShort: j.agency_acronym,
    agencyLogoUrl: j.agency_logo_url || "",
    agencyLogoNeedsDarkChip: j.agency_logo_needs_dark_chip,
    agencyLogoIsWide: j.agency_logo_is_wide,
    title: j.title,
    deadline: j.deadline || "Not available",
    status: (j.status === "new_opening" ? "new" : j.status) as Status,
    detected: safeFormatDate(j.published_at),
    category: !j.category || /^other$/i.test(j.category) ? "General" : j.category,
    state: j.location_state || "Active",
    createdAt: j.published_at || "",
    positions: j.positions || "Multiple",
    closingDate: j.closing_date || null,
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

export function TelegramJobButton({
  title,
  agencyName,
  agencyAcronym,
  category,
  jobSlug,
}: {
  title: string;
  agencyName?: string | null;
  agencyAcronym?: string | null;
  category?: string | null;
  jobSlug: string;
}) {
  const segment = telegramJobSegment({ title, agencyName, agencyAcronym, category });
  return (
    <a
      href={TELEGRAM_WEBSITE_INVITE_URL}
      target="_blank"
      rel="noopener noreferrer"
      data-analytics-event="telegram_click"
      data-job-slug={jobSlug}
      data-job-category={segment.key}
      data-placement="job_page_top"
      className="mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-full bg-[#229ed9] px-6 text-[15px] font-bold text-white shadow-sm transition-colors hover:bg-[#1b8ac2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#229ed9] focus-visible:ring-offset-2 sm:w-auto"
    >
      <svg className="size-5 shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M21.9 4.6 18.8 19.3c-.23 1.03-.85 1.28-1.72.8l-4.76-3.51-2.3 2.21c-.25.26-.47.47-.96.47l.35-4.96 9.03-8.16c.39-.35-.09-.54-.61-.2L6.66 12.18 1.85 10.68c-1.05-.33-1.07-1.05.22-1.55l18.8-7.25c.87-.32 1.63.2 1.35 1.55Z" />
      </svg>
      <span>{segment.label}</span>
      <span aria-hidden="true">›</span>
    </a>
  );
}

export function KeywordSubscriptionForm({
  queryText,
  headline,
  description,
  className = "",
  showTelegramLink = true,
}: {
  queryText: string;
  headline?: string;
  description?: string;
  className?: string;
  showTelegramLink?: boolean;
}) {
  const keywordId = useId();
  const errorId = useId();
  const initialKeyword = queryText.trim().replace(/\s+/g, " ").slice(0, 100) || "all openings";
  const [keyword, setKeyword] = useState(initialKeyword);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  // Start in checking state when a session may exist, so a signed-in user
  // never sees the guest sign-up prompt while auth is still restoring.
  const [checkingAccount, setCheckingAccount] = useState(
    () => typeof window !== "undefined" && (isAuthenticated() || hasSessionHint()),
  );
  const [submitting, setSubmitting] = useState(false);
  const [confirmedMessage, setConfirmedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setKeyword(initialKeyword);
    setConfirmedMessage(null);
    setErrorMsg(null);
  }, [initialKeyword]);

  const alertKeyword = keyword.trim().replace(/\s+/g, " ") || "all openings";
  const isSpecificQuery = alertKeyword.toLowerCase() !== "all openings";
  const resolvedHeadline =
    headline ??
    (isSpecificQuery ? `Get "${alertKeyword}" job alerts.` : "Get new job alerts.");
  const resolvedDescription =
    description ??
    (showTelegramLink
      ? "Join Telegram for alerts now. Create a free account to save this keyword too."
      : "Create a free account to save this keyword.");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!isAuthenticated()) await restoreSession();
      if (cancelled) return;
      if (!isAuthenticated()) {
        setCheckingAccount(false);
        return;
      }
      setCheckingAccount(true);
      try {
        const profile = await api.getMe();
        if (!cancelled && profile?.email) setSignedInEmail(profile.email);
      } catch {
        if (!cancelled) setSignedInEmail(null);
      } finally {
        if (!cancelled) setCheckingAccount(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleTurnOnAlerts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signedInEmail) return;
    setErrorMsg(null);
    if (alertKeyword.length > 100) {
      setErrorMsg("Keyword must be 100 characters or less.");
      return;
    }
    setSubmitting(true);
    try {
      await api.subscribeKeyword(signedInEmail, alertKeyword);
      trackEvent("alert_created",{source:"alert_form"});
      setConfirmedMessage(
        isSpecificQuery
          ? `"${alertKeyword}" is saved to your account.${showTelegramLink ? " Use Telegram for alerts now." : ""}`
          : `All-openings alerts are saved to your account.${showTelegramLink ? " Use Telegram for alerts now." : ""}`,
      );
      toast.success("Keyword alert saved.");
    } catch (err: any) {
      setErrorMsg(err.message || "Could not turn on alerts. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`w-full max-w-md rounded-[16px] bg-primary/10 px-5 py-4 text-center font-sans ${className}`}
      >
        <p className="text-sm font-bold text-primary">Alert saved</p>
        <p className="mt-1 text-sm leading-relaxed text-foreground">{confirmedMessage}</p>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5">
          <Link
            to="/dashboard"
            search={{ tab: "alerts" } as any}
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
          >
            Manage alerts <span aria-hidden="true" className="ml-1">›</span>
          </Link>
          {showTelegramLink ? (
            <a
              href={TELEGRAM_WEBSITE_INVITE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
            >
              Join Telegram <span aria-hidden="true" className="ml-1">›</span>
            </a>
          ) : null}
        </div>
      </div>
    );
  }

  if (signedInEmail) {
    return (
      <form
        onSubmit={handleTurnOnAlerts}
        noValidate
        className={`w-full max-w-md space-y-3 font-sans ${className}`}
      >
        {resolvedHeadline ? (
          <div className="space-y-1 text-center sm:text-left">
            <p className="text-base font-bold text-foreground">{resolvedHeadline}</p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Signed in as {signedInEmail}.{showTelegramLink ? " Join Telegram for alerts now." : ""}
            </p>
          </div>
        ) : null}
        <div>
          <label
            htmlFor={keywordId}
            className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
          >
            Keyword or agency
          </label>
          <input
            id={keywordId}
            name="keyword"
            type="text"
            value={keyword}
            maxLength={100}
            onChange={(e) => {
              setKeyword(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="e.g. Customs, nursing, Kaduna"
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? errorId : undefined}
            className="min-h-[48px] w-full min-w-0 rounded-full border border-border bg-background px-5 py-3 text-base text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary sm:text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 sm:w-auto"
        >
          {submitting ? "Turning on alerts..." : "Turn on alerts"}
        </button>
        {errorMsg && (
          <p id={errorId} role="alert" className="text-sm font-semibold text-destructive">
            {errorMsg}
          </p>
        )}
      </form>
    );
  }

  return (
    <div className={`w-full max-w-md font-sans ${className}`}>
      {resolvedHeadline ? (
        <div className="space-y-1 text-center sm:text-left">
          <p className="text-base font-bold text-foreground">{resolvedHeadline}</p>
          {resolvedDescription ? (
            <p className="text-sm leading-relaxed text-muted-foreground">{resolvedDescription}</p>
          ) : null}
        </div>
      ) : null}

      {checkingAccount ? (
        <button
          type="button"
          disabled
          className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground opacity-50 sm:w-auto"
        >
          Checking your account...
        </button>
      ) : (
        <Link
          to="/register"
          search={{ keyword: alertKeyword, redirect: "/dashboard?tab=alerts" } as any}
          className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto"
        >
          Sign up for alerts
        </Link>
      )}

      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-5 sm:justify-start">
        {showTelegramLink ? (
          <a
            href={TELEGRAM_WEBSITE_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center text-sm font-semibold text-primary hover:underline underline-offset-4"
          >
            Or follow on Telegram <span aria-hidden="true" className="ml-1">›</span>
          </a>
        ) : null}
        <Link
          to="/sign-in"
          search={{ redirect: "/dashboard?tab=alerts" } as any}
          className="inline-flex min-h-[44px] items-center text-sm font-semibold text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
        >
          Already have an account? Sign in <span aria-hidden="true" className="ml-1">›</span>
        </Link>
      </div>
    </div>
  );
}

export function JobsEmptyState({
  searchQuery,
  onClear,
  showResetButton = true,
  hasOtherResults = false,
  scope = "jobs",
}: {
  searchQuery?: string;
  onClear?: () => void;
  showResetButton?: boolean;
  // Unified search found agency portals/guides for the keyword even
  // though no job matched: say so instead of implying nothing exists.
  hasOtherResults?: boolean;
  // "all" when the keyword searched jobs, agency portals and guides.
  scope?: "jobs" | "all";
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
          {queryText
            ? scope === "all" && !hasOtherResults
              ? `No jobs, agency portals or guides for "${queryText}".`
              : `No open jobs for "${queryText}" right now.`
            : "No open jobs right now."}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed">
          {hasOtherResults
            ? "The agency portal and guides above may help. We only post jobs checked on the employer's own site, so sign up to save this keyword, or check the "
            : "We only post jobs checked on the employer's own site. Sign up to save this keyword, or check the "}
          <Link to="/agencies" className="text-primary font-medium hover:underline underline-offset-2">
            agency directory
          </Link>{" "}
          for official portal addresses.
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
      label: "Open",
      cls: "text-[#0a5c38] dark:text-[#3fb68e]",
      dotCls: "bg-[#0a5c38] dark:bg-[#3fb68e]",
    },
    likely: {
      label: "Source unconfirmed",
      cls: "text-[#92400E] dark:text-[#fcd34d]",
      dotCls: "bg-[#92400E] dark:bg-[#fcd34d]",
    },
    urgent: {
      label: "Closing soon",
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
      // Neutral slate — visually distinct from emerald "Open".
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
              logoNeedsDarkChip={job.agencyLogoNeedsDarkChip}
              logoIsWide={job.agencyLogoIsWide}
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
              className="inline-flex min-h-[44px] items-center hover:text-primary hover:underline underline-offset-4 transition-colors"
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
              <span className={`ml-2 text-[13px] font-bold ${urgencyClass(job.closingDate)}`}>· {daysLeft}</span>
            ) : null}
          </p>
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
          aria-label={`${isClosed ? "See closed advert" : "See how to apply"} for ${job.title} (${job.agencyShort})`}
          className="inline-flex items-center min-h-[44px] py-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4"
        >
          {isClosed ? "See closed advert" : "See how to apply"} <span aria-hidden="true" className="ml-1">›</span>
        </Link>
      </div>
    </article>
  );
}
