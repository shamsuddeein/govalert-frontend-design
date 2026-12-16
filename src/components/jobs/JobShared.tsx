import React, { useEffect, useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { api, isAuthenticated, type ApiJob } from "../../lib/api";
import { safeFormatDate, closingLabel, isJobClosed, daysLeftLabel , urgencyClass } from "../../lib/formatDate";
import { jobSlug } from "../../lib/jobSlug";
import { AgencyLogo } from "../AgencyLogo";
import { OfficialSourceLink } from "../OfficialSourceLink";
import { extractHost } from "../../lib/jobTruth";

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
  const nameId = useId();
  const emailId = useId();
  const passwordId = useId();
  const agreeId = useId();
  const keywordId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agree, setAgree] = useState(false);
  const [keyword, setKeyword] = useState(queryText.trim() || "all openings");
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [checkingAccount, setCheckingAccount] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedMessage, setConfirmedMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const alertKeyword = keyword.trim().replace(/\s+/g, " ") || "all openings";
  const isSpecificQuery = alertKeyword.toLowerCase() !== "all openings";
  const resolvedHeadline =
    headline ??
    (isSpecificQuery
      ? `Sign up for "${alertKeyword}" job alerts.`
      : "Sign up for new job alerts.");
  const resolvedDescription =
    description ??
    "Create a free account and save your keyword. Email sending has not started yet; dashboard and Telegram alerts continue.";

  useEffect(() => {
    let cancelled = false;
    if (!isAuthenticated()) return;
    setCheckingAccount(true);
    api
      .getMe()
      .then((profile) => {
        if (!cancelled && profile?.email) setSignedInEmail(profile.email);
      })
      .finally(() => {
        if (!cancelled) setCheckingAccount(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const saveAlert = async (alertEmail: string) => {
    await api.subscribeKeyword(alertEmail, alertKeyword);
    setConfirmedMessage(
      isSpecificQuery
        ? `Your account is ready and "${alertKeyword}" is saved. Email sending has not started yet, so use your dashboard and Telegram for alerts now.`
        : "Your account is ready and all-openings alerts are saved. Email sending has not started yet, so use your dashboard and Telegram for alerts now.",
    );
    toast.success("Account and keyword alert saved.");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (alertKeyword.length > 100) {
      setErrorMsg("Keyword must be 100 characters or less.");
      return;
    }

    if (signedInEmail) {
      setSubmitting(true);
      try {
        await saveAlert(signedInEmail);
      } catch (err: any) {
        setErrorMsg(err.message || "Could not turn on alerts. Please try again.");
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!name.trim()) {
      setErrorMsg("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg("Please enter a valid email address.");
      return;
    }
    if (password.length < 8 || !/\d/.test(password)) {
      setErrorMsg("Password must be at least 8 characters and include at least 1 number.");
      return;
    }
    if (!agree) {
      setErrorMsg("Please agree to the Terms of Service and Privacy Policy.");
      return;
    }

    setSubmitting(true);
    const registration = await api.register(name.trim(), email.trim(), password);
    if (!registration.tokens) {
      setSubmitting(false);
      setErrorMsg(
        registration.error ||
          "Could not create your account. If you already have one, sign in and turn on alerts from your dashboard.",
      );
      return;
    }

    try {
      await saveAlert(email.trim());
    } catch {
      setErrorMsg(
        "Your account was created, but we could not turn on this alert. Open your dashboard and add it under Alerts.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`w-full max-w-md p-4 bg-primary/10 border border-primary/30 rounded-[12px] text-center space-y-2 font-sans ${className}`}
      >
        <div className="flex items-center justify-center gap-2 text-primary font-bold text-xs sm:text-sm">
          <svg className="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 4.97-4.03 9-9 9s-9-4.03-9-9 4.03-9 9-9 9 4.03 9 9z" />
          </svg>
          <span>Account and keyword saved</span>
        </div>
        <p className="text-xs text-foreground font-medium leading-relaxed">{confirmedMessage}</p>
        <Link
          to="/dashboard"
          search={{ tab: "alerts" } as any}
          className="inline-flex min-h-[36px] items-center text-xs font-semibold text-primary hover:underline underline-offset-4"
        >
          Manage alerts in your dashboard ›
        </Link>
        <a
          href="https://t.me/RecruitmentAlertch"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[36px] items-center text-xs font-semibold text-primary hover:underline underline-offset-4"
        >
          Join Telegram for alerts now ›
        </a>
      </div>
    );
  }

  const inputClassName =
    "w-full min-h-[44px] px-3.5 py-2.5 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary font-sans min-w-0";

  return (
    <div className={`w-full max-w-md space-y-3 font-sans text-left bg-card border border-border p-4 rounded-[12px] ${className}`}>
      <div className="space-y-1">
        <p className="text-sm font-bold text-foreground text-center sm:text-left">{resolvedHeadline}</p>
        <p className="text-xs text-muted-foreground text-center sm:text-left leading-relaxed">
          {signedInEmail
            ? `You are signed in as ${signedInEmail}. Turn on this alert for your account.`
            : resolvedDescription}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
        {!signedInEmail && (
          <>
            <div>
              <label htmlFor={nameId} className="sr-only">Full name</label>
              <input
                id={nameId}
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Your name"
                required
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? errorId : undefined}
                className={inputClassName}
              />
            </div>
            <div>
              <label htmlFor={emailId} className="sr-only">Email address for your account and recruitment alerts</label>
              <input
                id={emailId}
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
                className={inputClassName}
              />
            </div>
            <div>
              <label htmlFor={passwordId} className="sr-only">Create a password</label>
              <input
                id={passwordId}
                name="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Create password (8+ characters, 1 number)"
                required
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? errorId : undefined}
                className={inputClassName}
              />
            </div>
            <label htmlFor={agreeId} className="flex min-h-[36px] items-start gap-2 text-[11px] leading-relaxed text-muted-foreground cursor-pointer">
              <input
                id={agreeId}
                name="agree"
                type="checkbox"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span>
                I agree to the <Link to="/terms" className="font-medium text-primary hover:underline">Terms</Link> and{" "}
                <Link to="/privacy" className="font-medium text-primary hover:underline">Privacy Policy</Link>.
              </span>
            </label>
          </>
        )}

        <div>
          <label htmlFor={keywordId} className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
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
            placeholder="e.g. Customs, nursing, Kaduna, all openings"
            aria-invalid={Boolean(errorMsg)}
            aria-describedby={errorMsg ? errorId : undefined}
            className={inputClassName}
          />
        </div>

        <button
          type="submit"
          disabled={submitting || checkingAccount}
          className="w-full min-h-[44px] px-5 py-2.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-[8px] transition-colors cursor-pointer disabled:opacity-50 font-sans flex items-center justify-center gap-1.5"
        >
          {checkingAccount
            ? "Checking your account..."
            : submitting
              ? signedInEmail
                ? "Turning on alerts..."
                : "Creating your account..."
              : signedInEmail
                ? "Turn on alerts"
                : "Sign up and get alerts"}
          {!submitting && !checkingAccount && (
            <svg className="size-3.5 fill-none stroke-current shrink-0" strokeWidth="2.5" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M14.25 5.25l7.5 7.5-7.5 7.5M21 12H3" />
            </svg>
          )}
        </button>
      </form>

      {errorMsg && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-destructive font-sans text-center sm:text-left">
          {errorMsg}
        </p>
      )}

      {!signedInEmail && (
        <p className="text-center text-[11px] text-muted-foreground sm:text-left">
          Already have an account?{" "}
          <Link
            to="/sign-in"
            search={{ redirect: "/dashboard?tab=alerts" } as any}
            className="font-semibold text-primary hover:underline underline-offset-2"
          >
            Sign in
          </Link>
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
          {queryText ? `No open jobs for "${queryText}" right now.` : "No open jobs right now."}
        </h3>
        <p className="text-xs sm:text-sm text-muted-foreground font-sans leading-relaxed">
          We only post jobs checked on the employer&apos;s own site. Sign up below to save this keyword; email sending has not started yet, and Telegram alerts continue, or check the{" "}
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
              <span className={`ml-2 text-[13px] font-bold ${urgencyClass(job.closingDate)}`}>· {daysLeft}</span>
            ) : null}
          </p>
          <div className="mt-1 sm:flex sm:justify-end">
            <OfficialSourceLink
              url={job.officialUrl}
              agencyShort={job.agencyShort || job.agency}
              label={extractHost(job.officialUrl) || "Official source"}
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
          aria-label={`${isClosed ? "See closed advert" : "See how to apply"} for ${job.title} (${job.agencyShort})`}
          className="inline-flex items-center min-h-[36px] py-1.5 text-sm font-semibold text-primary hover:underline underline-offset-4"
        >
          {isClosed ? "See closed advert" : "See how to apply"} <span aria-hidden="true" className="ml-1">›</span>
        </Link>
      </div>
    </article>
  );
}
