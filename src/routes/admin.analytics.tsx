import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Download, Database, ShieldCheck, RefreshCw, Plus, Trash2, TrendingUp, TrendingDown } from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminBackupDryRunResult,
  type AdminBackupsSummary,
  type AdminFullBackupStatus,
  type AdminCeoScorecard,
  type AdminWeeklyDelta,
} from "../lib/adminApi";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";

export const Route = createFileRoute("/admin/analytics")({ component: Page });

const ranges = [
  ["24h", "24 hours"],
  ["7d", "7 days"],
  ["30d", "30 days"],
] as const;

type AdminAnalyticsTab = "traffic" | "scorecard" | "backups";

interface AnalyticsReportData {
  range_days?: number;
  retention_days?: number;
  totals?: {
    visitors?: number;
    sessions?: number;
    pageviews?: number;
    returning_visitors?: number;
    job_views?: number;
    apply_clicks?: number;
    searches?: number;
    signups?: number;
    alerts?: number;
    telegram_clicks?: number;
  };
  daily?: Array<{ day: string; visitors?: number; sessions?: number; pageviews?: number }>;
  sources?: Array<{ source: string; sessions: number; events?: number }>;
  pages?: Array<{ path: string; views: number; visitors?: number }>;
  jobs?: Array<{ job_slug: string; views: number; apply_clicks: number; telegram_clicks?: number }>;
  search_terms?: Array<{ term: string; searches: number; sessions: number }>;
  ga4?: { api_configured?: boolean; realtime_url?: string };
}

function formatNgn(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString("en-NG", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function WeeklyDeltaPill({ delta, label = "vs prev 7d" }: { delta?: AdminWeeklyDelta; label?: string }) {
  if (!delta) return null;
  const up = delta.delta > 0;
  const down = delta.delta < 0;
  return (
    <span
      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
        up
          ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300"
          : down
            ? "bg-rose-500/15 text-rose-800 dark:text-rose-300"
            : "bg-muted text-muted-foreground"
      }`}
    >
      {up ? <TrendingUp className="size-3" /> : down ? <TrendingDown className="size-3" /> : null}
      {delta.delta >= 0 ? `+${delta.delta.toLocaleString()}` : delta.delta.toLocaleString()} (
      {delta.pct_change >= 0 ? `+${delta.pct_change}%` : `${delta.pct_change}%`}) {label}
    </span>
  );
}

function Page() {
  const user = getAdminUser();
  const canReadRevenue =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("revenue:read"));
  const canEditScorecard =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("scorecard:write"));
  const canManageBackups =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("backups:manage"));

  const [tab, setTab] = useState<AdminAnalyticsTab>("traffic");
  const [range, setRange] = useState("7d");
  const [data, setData] = useState<AnalyticsReportData | null>(null);
  const [err, setErr] = useState("");

  const [scorecard, setScorecard] = useState<AdminCeoScorecard | null>(null);
  const [scorecardErr, setScorecardErr] = useState("");
  const [revDate, setRevDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date()),
  );
  const [revSource, setRevSource] = useState("");
  const [revAmount, setRevAmount] = useState("");
  const [revNotes, setRevNotes] = useState("");
  const [savingRev, setSavingRev] = useState(false);
  const [deleteRevId, setDeleteRevId] = useState<number | null>(null);

  const [backups, setBackups] = useState<AdminBackupsSummary | null>(null);
  const [backupsErr, setBackupsErr] = useState("");
  const [dryRunResult, setDryRunResult] = useState<AdminBackupDryRunResult | null>(null);
  const [fullBackupStatus, setFullBackupStatus] = useState<AdminFullBackupStatus | null>(null);
  const [backupBusy, setBackupBusy] = useState<"export" | "snapshot" | "dry-run" | "full" | null>(null);

  useEffect(() => {
    let live = true;
    setErr("");
    adminApi
      .getAnalytics(range)
      .then((d) => {
        if (live) setData(d);
      })
      .catch(() => {
        if (live) setErr("Could not load analytics. Sign in to admin first.");
      });
    return () => {
      live = false;
    };
  }, [range]);

  const loadScorecard = useCallback(async () => {
    setScorecardErr("");
    try {
      const res = await adminApi.getScorecard();
      setScorecard(res);
    } catch {
      setScorecardErr("Could not load CEO scorecard.");
    }
  }, []);

  const loadBackups = useCallback(async () => {
    if (!canManageBackups) return;
    setBackupsErr("");
    try {
      const [res, fullStatus] = await Promise.all([
        adminApi.getBackups(),
        adminApi.getFullBackupStatus().catch(() => null),
      ]);
      setBackups(res);
      setFullBackupStatus(fullStatus);
    } catch {
      setBackupsErr("Could not load database backup snapshots.");
    }
  }, [canManageBackups]);

  useEffect(() => {
    if (tab === "scorecard") void loadScorecard();
    if (tab === "backups") void loadBackups();
  }, [tab, loadScorecard, loadBackups]);

  const handleAddRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditScorecard) return;
    const amountNum = Number(revAmount);
    if (!Number.isFinite(amountNum) || amountNum < 0) {
      toast.error("Enter a valid non-negative revenue amount in NGN.");
      return;
    }
    setSavingRev(true);
    try {
      await adminApi.createRevenueEntry({
        period_date: revDate,
        source_label: revSource.trim(),
        amount_ngn: amountNum,
        notes: revNotes.trim(),
      });
      toast.success("Revenue entry recorded.");
      setRevSource("");
      setRevAmount("");
      setRevNotes("");
      await loadScorecard();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Could not record revenue entry.");
    } finally {
      setSavingRev(false);
    }
  };

  const handleConfirmDeleteRevenue = async () => {
    if (deleteRevId === null) return;
    try {
      await adminApi.deleteRevenueEntry(deleteRevId);
      toast.success("Revenue entry removed.");
      setDeleteRevId(null);
      await loadScorecard();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Failed to delete revenue entry.");
    }
  };

  const handleDownloadBackup = async () => {
    setBackupBusy("export");
    try {
      const { filename, blob, sha256 } = await adminApi.downloadBackupExport();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Backup exported (${sha256 ? sha256.slice(0, 12) : "redacted JSON"}).`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Backup export failed.");
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRecordSnapshot = async () => {
    setBackupBusy("snapshot");
    try {
      const snap = await adminApi.recordBackupSnapshot();
      toast.success(`Snapshot recorded (${snap?.total_rows ?? 0} rows).`);
      await loadBackups();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Snapshot failed.");
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRunFullBackup = async () => {
    setBackupBusy("full");
    try {
      const res = await adminApi.runFullBackup();
      toast.success(
        `Full encrypted backup uploaded (${res?.total_rows ?? 0} rows, ${res?.object_key ?? ""}).`,
      );
      await loadBackups();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Full backup failed.");
    } finally {
      setBackupBusy(null);
    }
  };

  const handleDryRunRestore = async (snapshotId?: number) => {
    setBackupBusy("dry-run");
    try {
      const res = await adminApi.runBackupDryRun(snapshotId);
      setDryRunResult(res);
      if (res?.ok) {
        toast.success(`Restore dry-run passed (${res.restored_tables} tables, ${res.restored_rows} rows).`);
      } else {
        toast.error(res?.detail || "Restore dry-run reported validation errors.");
      }
      await loadBackups();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Restore dry-run failed.");
    } finally {
      setBackupBusy(null);
    }
  };

  const t = data?.totals || {};
  const daily = data?.daily || [];
  const max = Math.max(1, ...daily.map((d) => Number(d.pageviews || 0)));
  const dayCount = range === "24h" ? 1 : range === "30d" ? 30 : 7;
  const byDay = new Map(daily.map((d) => [String(d.day), d]));
  const endDay = daily.length
    ? String(daily[daily.length - 1].day)
    : new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const series = Array.from({ length: dayCount }, (_, i) => {
    const date = new Date(`${endDay}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (dayCount - 1 - i));
    const day = date.toISOString().slice(0, 10);
    const row = byDay.get(day);
    return { day, pageviews: Number(row?.pageviews || 0), visitors: Number(row?.visitors || 0) };
  });
  const cards = [
    ["Visitors", t.visitors],
    ["Sessions", t.sessions],
    ["Page views", t.pageviews],
    ["Returning visitors", t.returning_visitors],
    ["Job views", t.job_views],
    ["Apply clicks", t.apply_clicks],
    ["Search queries", t.searches],
    ["Sign-ups", t.signups],
    ["Alerts created", t.alerts],
    ["Telegram clicks", t.telegram_clicks],
  ];
  const jobs = (data?.jobs || []).filter((s) => String(s.job_slug || "").trim());
  const searchTerms = data?.search_terms || [];

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl overflow-x-hidden px-0 py-1 sm:py-2">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">RecruitmentAlert</p>
      <h1 className="mt-2 text-2xl sm:text-3xl xl:text-4xl font-semibold tracking-tight">
        Analytics, CEO Scorecard &amp; Backups
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
        Privacy-first first-party metrics (aggregate only, zero raw IP storage), weekly CEO scorecard with manual
        revenue tracking, and admin-only redacted database backups.
      </p>

      <div className="mt-6 flex flex-wrap items-center gap-2 border-b border-border pb-3" role="tablist" aria-label="Analytics sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "traffic"}
          onClick={() => setTab("traffic")}
          className={`rounded-full px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
            tab === "traffic" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
          }`}
        >
          Traffic & Search Terms
        </button>
        {canReadRevenue ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "scorecard"}
            onClick={() => setTab("scorecard")}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "scorecard" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
            }`}
          >
            CEO Scorecard
          </button>
        ) : null}
        {canManageBackups ? (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "backups"}
            onClick={() => setTab("backups")}
            className={`rounded-full px-4 py-2 text-sm font-medium transition-colors cursor-pointer ${
              tab === "backups" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
            }`}
          >
            Backups & Recovery
          </button>
        ) : null}
      </div>

      {tab === "traffic" && (
        <>
          <div className="mt-6 min-w-0">
            <div
              className="grid w-full max-w-sm grid-cols-3 items-center gap-1 rounded-full bg-muted p-1"
              role="tablist"
              aria-label="Analytics range"
            >
              {ranges.map(([v, l]) => (
                <button
                  key={v}
                  onClick={() => setRange(v)}
                  className={`h-9 min-w-0 whitespace-nowrap rounded-full px-2 text-[13px] leading-none sm:px-4 sm:text-sm cursor-pointer ${
                    range === v ? "bg-emerald-700 text-white" : "text-foreground"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
            <a
              className="mt-3 block text-sm font-medium text-emerald-700 dark:text-emerald-400"
              href={
                data?.ga4?.realtime_url ||
                "https://analytics.google.com/analytics/web/#/a421223262p570562438/realtime/overview"
              }
              target="_blank"
              rel="noreferrer"
            >
              Open GA4 Realtime ›
            </a>
          </div>

          {err && <p className="mt-8 text-red-700 dark:text-red-300">{err}</p>}
          {!data && !err && <p className="mt-8 text-muted-foreground">Loading…</p>}

          {data && (
            <>
              <section className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-5">
                {cards.map(([l, v]) => (
                  <div key={String(l)} className="min-w-0 rounded-2xl bg-muted/50 p-3.5 sm:rounded-3xl sm:p-5">
                    <p className="text-[13px] leading-snug text-muted-foreground sm:text-sm">{l}</p>
                    <p className="mt-1.5 break-words text-2xl font-semibold tabular-nums sm:mt-2 sm:text-3xl">
                      {Number(v || 0).toLocaleString()}
                    </p>
                  </div>
                ))}
              </section>

              <section className="mt-8 min-w-0 sm:mt-10">
                <h2 className="text-xl font-semibold sm:text-2xl">Daily page views</h2>
                {daily.length > 0 ? (
                  <div className="mt-5 overflow-x-auto pb-1">
                    <div className="flex min-w-full items-end justify-start gap-1 border-b px-1 sm:gap-2">
                      {series.map((d) => (
                        <div
                          key={d.day}
                          className="flex min-w-9 flex-1 flex-col items-center justify-end sm:min-w-11"
                          title={`${d.day}: ${d.pageviews} views, ${d.visitors} visitors`}
                        >
                          <span
                            className={`mb-1 text-[11px] font-medium tabular-nums ${
                              d.pageviews ? "text-foreground" : "text-muted-foreground"
                            }`}
                          >
                            {d.pageviews}
                          </span>
                          <div
                            className={`w-[18px] rounded-t-md sm:w-5 ${
                              d.pageviews ? "bg-emerald-600" : "bg-muted-foreground/25"
                            }`}
                            style={{
                              height: `${d.pageviews ? Math.max(6, (d.pageviews / max) * 120) : 2}px`,
                            }}
                          />
                          <p className="mt-2 whitespace-nowrap text-center text-[10px] text-muted-foreground">
                            {d.day.slice(5)}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-muted-foreground">No events yet in this range. New visits will appear here.</p>
                )}
              </section>

              <div className="mt-8 grid min-w-0 gap-8 sm:mt-10 md:grid-cols-3 md:gap-8">
                <section className="min-w-0">
                  <h2 className="text-xl font-semibold sm:text-2xl">Top 10 sources</h2>
                  {(data.sources || []).map((s) => (
                    <div
                      key={s.source}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-3"
                    >
                      <span className="min-w-0 break-words text-sm sm:text-base">{s.source}</span>
                      <strong className="shrink-0 whitespace-nowrap text-sm tabular-nums sm:text-base">
                        {s.sessions} sessions
                      </strong>
                    </div>
                  ))}
                </section>

                <section className="min-w-0">
                  <h2 className="text-xl font-semibold sm:text-2xl">Top 15 pages</h2>
                  {(data.pages || []).map((s) => (
                    <div
                      key={s.path}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-3"
                    >
                      <span className="min-w-0 break-all text-sm leading-5 sm:text-base">{s.path}</span>
                      <strong className="shrink-0 whitespace-nowrap tabular-nums">{s.views}</strong>
                    </div>
                  ))}
                </section>

                <section className="min-w-0">
                  <h2 className="text-xl font-semibold sm:text-2xl">Top 20 search terms</h2>
                  {searchTerms.length === 0 ? (
                    <p className="mt-3 text-sm text-muted-foreground">No sanitized search terms recorded in this range.</p>
                  ) : (
                    searchTerms.map((row) => (
                      <div
                        key={row.term}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 border-b py-3"
                      >
                        <span className="min-w-0 break-words text-sm sm:text-base">{row.term}</span>
                        <strong className="shrink-0 whitespace-nowrap text-sm tabular-nums">
                          {row.searches} ({row.sessions} sess)
                        </strong>
                      </div>
                    ))
                  )}
                </section>
              </div>

              <section className="mt-8 min-w-0 sm:mt-10">
                <h2 className="text-xl font-semibold sm:text-2xl">Jobs</h2>
                {jobs.map((s) => (
                  <div
                    key={s.job_slug}
                    className="flex min-w-0 flex-col gap-1 border-b py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="min-w-0 break-all text-sm leading-5 sm:text-base">{s.job_slug}</span>
                    <span className="shrink-0 whitespace-nowrap text-sm tabular-nums text-muted-foreground sm:text-base sm:text-foreground">
                      {s.views} views · {s.apply_clicks} apply clicks · {s.telegram_clicks || 0} Telegram clicks
                    </span>
                  </div>
                ))}
              </section>

              <p className="mt-8 break-words text-sm leading-6 text-muted-foreground sm:mt-10">
                Anonymous visitor and session IDs are stored only as hashes. Raw IP addresses and personal details are
                not stored. Events are kept for {data.retention_days} days. GA4 API in admin:{" "}
                {data.ga4?.api_configured ? "configured" : "not configured, first-party data shown"}.
              </p>
            </>
          )}
        </>
      )}

      {tab === "scorecard" && canReadRevenue && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">CEO Weekly Scorecard</h2>
              {scorecard && (
                <p className="text-xs text-muted-foreground">
                  Current 7d ({scorecard.windows.current_week.from} to {scorecard.windows.current_week.to}) vs previous 7d (
                  {scorecard.windows.previous_week.from} to {scorecard.windows.previous_week.to})
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadScorecard()}
              className="inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-xs font-medium hover:bg-muted cursor-pointer"
            >
              <RefreshCw className="size-3.5" /> Refresh
            </button>
          </div>

          {scorecardErr && <p className="text-sm text-red-700 dark:text-red-300">{scorecardErr}</p>}
          {!scorecard && !scorecardErr && <p className="text-sm text-muted-foreground">Loading scorecard…</p>}

          {scorecard && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Listings (Open / Closed / Unconfirmed)</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {scorecard.listings.open.toLocaleString()} / {scorecard.listings.closed.toLocaleString()} / {(scorecard.listings.unconfirmed ?? 0).toLocaleString()}
                  </p>
                  <p className="mt-1 text-[11px] text-muted-foreground">Unconfirmed approved listings are held from public open jobs until evidence is complete.</p>
                  <WeeklyDeltaPill delta={scorecard.listings.new_weekly} label="new listings vs prev 7d" />
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Apply Clicks (7d)</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {scorecard.clicks.apply_clicks_weekly.current.toLocaleString()}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.clicks.apply_clicks_weekly} />
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Telegram (7d Clicks / Subs)</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {scorecard.telegram.clicks_weekly.current.toLocaleString()} /{" "}
                    {scorecard.telegram.active_subscribers.toLocaleString()}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.telegram.clicks_weekly} />
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Users (Total / New 7d)</p>
                  <p className="mt-2 text-2xl font-bold tabular-nums">
                    {scorecard.users.total_web_users.toLocaleString()} /{" "}
                    {scorecard.users.new_users_weekly.current.toLocaleString()}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.users.new_users_weekly} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl bg-muted/50 p-4">
                  <p className="text-xs text-muted-foreground">Page Views (7d)</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {scorecard.clicks.pageviews_weekly.current.toLocaleString()}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.clicks.pageviews_weekly} />
                </div>
                <div className="rounded-2xl bg-muted/50 p-4">
                  <p className="text-xs text-muted-foreground">Job Views (7d)</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {scorecard.clicks.job_views_weekly.current.toLocaleString()}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.clicks.job_views_weekly} />
                </div>
                <div className="rounded-2xl bg-muted/50 p-4">
                  <p className="text-xs text-muted-foreground">Manual Revenue (7d / All-Time)</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums">
                    {formatNgn(scorecard.revenue.weekly.current)} / {formatNgn(scorecard.revenue.total_ngn)}
                  </p>
                  <WeeklyDeltaPill delta={scorecard.revenue.weekly} />
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold">Manual Revenue Entries (NGN)</h3>
                    <p className="text-xs text-muted-foreground">
                      Featured jobs remain free & editorial-only; track AdSense or approved sponsor entries manually.
                    </p>
                  </div>
                </div>

                {canEditScorecard && (
                  <form onSubmit={handleAddRevenue} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5 items-end">
                    <div>
                      <label htmlFor="rev-date" className="block text-xs font-medium text-muted-foreground mb-1">
                        Period date
                      </label>
                      <input
                        id="rev-date"
                        type="date"
                        required
                        value={revDate}
                        onChange={(e) => setRevDate(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="rev-source" className="block text-xs font-medium text-muted-foreground mb-1">
                        Revenue source
                      </label>
                      <input
                        id="rev-source"
                        type="text"
                        required
                        maxLength={100}
                        placeholder="e.g. AdSense, Newsletter Sponsor"
                        value={revSource}
                        onChange={(e) => setRevSource(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="rev-amount" className="block text-xs font-medium text-muted-foreground mb-1">
                        Amount (NGN)
                      </label>
                      <input
                        id="rev-amount"
                        type="number"
                        step="0.01"
                        min="0"
                        required
                        placeholder="0.00"
                        value={revAmount}
                        onChange={(e) => setRevAmount(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingRev}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                    >
                      <Plus className="size-4" /> {savingRev ? "Saving…" : "Add Entry"}
                    </button>
                    <div className="sm:col-span-2 xl:col-span-5">
                      <label htmlFor="rev-notes" className="block text-xs font-medium text-muted-foreground mb-1">
                        Notes (optional)
                      </label>
                      <input
                        id="rev-notes"
                        type="text"
                        maxLength={300}
                        placeholder="Optional reference note"
                        value={revNotes}
                        onChange={(e) => setRevNotes(e.target.value)}
                        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                      />
                    </div>
                  </form>
                )}

                {scorecard.revenue.entries.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No manual revenue entries recorded yet.</p>
                ) : (
                  <AdminTableScrollContainer>
                    <table className="w-full min-w-[900px] text-left text-sm">
                      <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Source</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Notes</th>
                          <th className="py-2 pr-3">Recorded by</th>
                          {canEditScorecard && (
                            <th className={`py-2 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Action</th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {scorecard.revenue.entries.map((entry) => (
                          <tr key={entry.id}>
                            <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums">{entry.period_date}</td>
                            <td className="py-2.5 pr-3 font-medium">{entry.source_label}</td>
                            <td className="py-2.5 pr-3 whitespace-nowrap font-semibold tabular-nums">
                              {formatNgn(entry.amount_ngn)}
                            </td>
                            <td className="py-2.5 pr-3 text-muted-foreground">{entry.notes || "-"}</td>
                            <td className="py-2.5 pr-3 text-muted-foreground">{entry.created_by}</td>
                            {canEditScorecard && (
                              <td className={`py-2.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                                <div className="inline-flex items-center justify-end">
                                  <button
                                    type="button"
                                    onClick={() => setDeleteRevId(entry.id)}
                                    className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 rounded px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-500/10 dark:text-red-300 cursor-pointer"
                                  >
                                    <Trash2 className="size-3.5" /> Remove
                                  </button>
                                </div>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </AdminTableScrollContainer>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {tab === "backups" && canManageBackups && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold">Admin Database Backups & Restore Verification</h2>
              <p className="text-xs text-muted-foreground">
                Secrets, credentials, sessions, MFA keys, tokens, and subscriber private contact tables are automatically excluded from exports.
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Full encrypted backup:{" "}
                {fullBackupStatus === null
                  ? "checking configuration…"
                  : fullBackupStatus.ready
                    ? "configured, private bucket separate from media, daily scheduled."
                    : "not configured yet. Set private backup bucket, backup R2 credentials and BACKUP_ENCRYPTION_KEY in server env."}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={() => void handleDownloadBackup()}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
              >
                <Download className="size-3.5" />
                {backupBusy === "export" ? "Exporting…" : "Export Redacted JSON"}
              </button>
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={() => void handleRecordSnapshot()}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <Database className="size-3.5" />
                {backupBusy === "snapshot" ? "Recording…" : "Record Snapshot"}
              </button>
              <button
                type="button"
                disabled={backupBusy !== null}
                onClick={() => void handleDryRunRestore()}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="size-3.5" />
                {backupBusy === "dry-run" ? "Checking…" : "Run Restore Dry-Run"}
              </button>
              <button
                type="button"
                disabled={backupBusy !== null || !fullBackupStatus?.ready}
                onClick={() => void handleRunFullBackup()}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <ShieldCheck className="size-3.5" />
                {backupBusy === "full" ? "Uploading…" : fullBackupStatus === null ? "Checking backup config…" : "Run Full Encrypted Backup"}
              </button>
            </div>
          </div>

          {backupsErr && <p className="text-sm text-red-700 dark:text-red-300">{backupsErr}</p>}

          {dryRunResult && (
            <div
              className={`rounded-2xl border p-4 text-sm ${
                dryRunResult.ok
                  ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200"
                  : "border-red-600/30 bg-red-500/10 text-red-900 dark:text-red-200"
              }`}
            >
              <p className="font-semibold">
                Restore Dry-Run {dryRunResult.ok ? "PASSED" : "FAILED"} ({dryRunResult.restored_tables} tables,{" "}
                {dryRunResult.restored_rows} rows)
              </p>
              <p className="mt-1 text-xs opacity-90">{dryRunResult.detail}</p>
              <p className="mt-1 font-mono text-[11px]">SHA-256: {dryRunResult.sha256}</p>
            </div>
          )}

          {backups && (
            <>
              <div className="rounded-2xl border border-border bg-card p-4 text-xs text-muted-foreground">
                <p className="font-semibold text-foreground">
                  Excluded Secret / Auth / PII Tables ({backups.excluded_tables.length}):
                </p>
                <p className="mt-1 font-mono leading-relaxed">{backups.excluded_tables.join(", ")}</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-4">
                <h3 className="text-base font-semibold mb-3">Snapshot Records</h3>
                {backups.snapshots.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No backup snapshots recorded yet. Click "Record Snapshot" or wait for the scheduled daily task.
                  </p>
                ) : (
                  <AdminTableScrollContainer>
                    <table className="w-full min-w-[900px] text-left text-xs sm:text-sm">
                      <thead className="border-b border-border text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="py-2 pr-3">Snapshot Key</th>
                          <th className="py-2 pr-3">Mode</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Snapshot Size</th>
                          <th className="py-2 pr-3">SHA-256</th>
                          <th className="py-2 pr-3">Dry-Run</th>
                          <th className={`py-2 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Verify</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {backups.snapshots.map((snap) => (
                          <tr key={snap.id}>
                            <td className="py-2.5 pr-3 font-mono text-xs">{snap.snapshot_key}</td>
                            <td className="py-2.5 pr-3 capitalize">{snap.trigger_mode}</td>
                            <td className="py-2.5 pr-3">{snap.status}</td>
                            <td className="py-2.5 pr-3 tabular-nums">
                              <div>{snap.table_count} tables · {snap.total_rows.toLocaleString()} total rows</div>
                              <div className="text-[11px] text-muted-foreground">
                                Raw table rows at snapshot time
                                {snap.row_counts?.alerts !== undefined && <> · alerts {snap.row_counts.alerts.toLocaleString()}</>}
                                {snap.row_counts?.institutions !== undefined && <> · institutions {snap.row_counts.institutions.toLocaleString()}</>}
                                {snap.row_counts?.agencies !== undefined && <> · agencies {snap.row_counts.agencies.toLocaleString()}</>}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-xs">{snap.sha256.slice(0, 12)}…</td>
                            <td className="py-2.5 pr-3">
                              {snap.last_dry_run_ok === null
                                ? "Not checked"
                                : snap.last_dry_run_ok
                                  ? "Verified"
                                  : "Failed"}
                            </td>
                            <td className={`py-2.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                              <div className="inline-flex items-center justify-end">
                                <button
                                  type="button"
                                  disabled={backupBusy !== null}
                                  onClick={() => void handleDryRunRestore(snap.id)}
                                  className="inline-flex min-h-[44px] sm:min-h-[32px] items-center rounded border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-muted cursor-pointer"
                                >
                                  Dry-Run
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </AdminTableScrollContainer>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {deleteRevId !== null ? (
        <ConfirmDialog
          title="Delete revenue entry?"
          description="This removes the manual revenue entry from the CEO scorecard and records the deletion in the audit log."
          confirmLabel="Delete Entry"
          variant="destructive"
          onClose={() => setDeleteRevId(null)}
          onConfirm={handleConfirmDeleteRevenue}
        />
      ) : null}
    </main>
  );
}
