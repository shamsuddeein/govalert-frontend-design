import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Cpu,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  XCircle,
  Eye,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  CalendarClock,
  Globe,
  Link2,
  ShieldAlert,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminBackgroundJobRecord,
  type AdminBackgroundJobStats,
  type AdminLinkCheckReport,
  type AdminPortal,
  type AdminScheduledTaskRecord,
  type AdminSchedulerStatus,
  type AdminSnapshot,
} from "../lib/adminApi";
import { safeFormatDateTime } from "../lib/formatDate";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { cn } from "../lib/utils";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";

export const Route = createFileRoute("/admin/operations")({
  component: AdminOperationsPage,
});

const STATUS_BADGE: Record<string, string> = {
  queued: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  running: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  succeeded: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  dead_letter: "bg-red-600/15 text-red-700 dark:text-red-300 border-red-600/30",
  cancelled: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/20",
};

function AdminOperationsPage() {
  const user = getAdminUser();
  const canManage =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("jobs:manage"));
  const canManagePortals =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("portals:write"));

  const [activeTab, setActiveTab] = useState<"queue" | "monitoring">("queue");
  const [jobs, setJobs] = useState<AdminBackgroundJobRecord[]>([]);
  const [stats, setStats] = useState<AdminBackgroundJobStats | null>(null);
  const [scheduler, setScheduler] = useState<AdminSchedulerStatus | null>(null);
  const [schedules, setSchedules] = useState<AdminScheduledTaskRecord[]>([]);
  const [supportedTypes, setSupportedTypes] = useState<string[]>([
    "email_retry_queued",
    "media_usage_reconcile",
    "expired_invites_cleanup",
    "session_rate_limit_prune",
    "portal_health_digest",
    "portal_health_checks",
    "link_check_official_urls",
    "job_scheduled_publish",
    "blog_scheduled_publish",
    "job_auto_expire",
    "job_deadline_reminders",
    "notification_queue_drain",
    "backup_snapshot_record",
    "full_backup_upload",
  ]);
  const [jobsPage, setJobsPage] = useState(1);
  const [jobsPageSize, setJobsPageSize] = useState(25);
  const [jobsTotal, setJobsTotal] = useState(0);
  const [portalsPage, setPortalsPage] = useState(1);
  const [linksPage, setLinksPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [runningWorker, setRunningWorker] = useState(false);
  const [error, setError] = useState("");

  const [inspectJob, setInspectJob] = useState<AdminBackgroundJobRecord | null>(null);
  const [enqueueOpen, setEnqueueOpen] = useState(false);
  const [newJobType, setNewJobType] = useState("portal_health_digest");
  const [newIdempotencyKey, setNewIdempotencyKey] = useState("");
  const [newPriority, setNewPriority] = useState("100");
  const [newPayloadJson, setNewPayloadJson] = useState("{}");
  const [enqueuing, setEnqueuing] = useState(false);

  const [confirmAction, setConfirmAction] = useState<{
    type: "retry" | "cancel";
    job: AdminBackgroundJobRecord;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [updatingScheduleKey, setUpdatingScheduleKey] = useState<string | null>(null);

  // Portal monitoring & report-only link checker state
  const [portalsList, setPortalsList] = useState<AdminPortal[]>([]);
  const [linkReport, setLinkReport] = useState<AdminLinkCheckReport>({
    summary: { total: 0, ok: 0, broken: 0, blocked_ssrf: 0 },
    results: [],
  });
  const [linkStatusFilter, setLinkStatusFilter] = useState<"broken" | "all" | "ok">("broken");
  const [monitoringLoading, setMonitoringLoading] = useState(false);
  const [monitoringLoaded, setMonitoringLoaded] = useState(false);
  const [checkingPortalId, setCheckingPortalId] = useState<number | null>(null);
  const [runningBatchType, setRunningBatchType] = useState<"portals" | "links" | null>(null);
  const [historyPortal, setHistoryPortal] = useState<AdminPortal | null>(null);
  const [portalSnapshots, setPortalSnapshots] = useState<AdminSnapshot[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [jobsRes, schedRes] = await Promise.all([
        adminApi.getOpsJobs({
          status: statusFilter,
          jobType: typeFilter,
          limit: jobsPageSize,
          offset: (jobsPage - 1) * jobsPageSize,
        }),
        adminApi.getOpsSchedules(),
      ]);
      setJobs(jobsRes.jobs);
      setJobsTotal(jobsRes.total ?? jobsRes.jobs.length);
      setStats(jobsRes.stats);
      setScheduler(jobsRes.scheduler ?? null);
      if (jobsRes.supported_job_types.length > 0) {
        setSupportedTypes(jobsRes.supported_job_types);
      }
      setSchedules(schedRes.schedules);
    } catch (err) {
      const msg =
        (err as { message?: string })?.message || "Failed to load background operations.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, jobsPage, jobsPageSize]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const loadMonitoring = useCallback(async () => {
    setMonitoringLoading(true);
    try {
      const [pRows, lReport] = await Promise.all([
        adminApi.getPortals(),
        adminApi.getLinkChecks({ status: linkStatusFilter, limit: 100 }),
      ]);
      setPortalsList(pRows);
      setLinkReport(lReport);
      setMonitoringLoaded(true);
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to load portal & link monitoring.");
    } finally {
      setMonitoringLoading(false);
    }
  }, [linkStatusFilter]);

  useEffect(() => {
    if (activeTab === "monitoring") {
      void loadMonitoring();
    }
  }, [activeTab, loadMonitoring]);

  const handleCheckSinglePortal = async (portal: AdminPortal) => {
    if (!canManagePortals) return;
    setCheckingPortalId(portal.id);
    try {
      const res = await adminApi.triggerPortalCheck(portal.id);
      await loadMonitoring();
      toast.success(res.detail || `Checked ${portal.name}.`);
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to check portal.");
    } finally {
      setCheckingPortalId(null);
    }
  };

  const handleCheckAllPortals = async () => {
    if (!canManagePortals) return;
    setRunningBatchType("portals");
    try {
      const res = await adminApi.triggerCheckAllPortals();
      await loadMonitoring();
      toast.success(res.detail || `Checked ${res.triggered_count} active portal(s).`);
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to run portal batch check.");
    } finally {
      setRunningBatchType(null);
    }
  };

  const handleRunLinkCheckBatch = async () => {
    if (!canManagePortals) return;
    setRunningBatchType("links");
    try {
      const res = await adminApi.runLinkChecksBatch(40);
      await loadMonitoring();
      toast.success(res.detail || `Checked ${res.urls_checked} URL(s).`);
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to run official link checker.");
    } finally {
      setRunningBatchType(null);
    }
  };

  const openPortalHistory = async (portal: AdminPortal) => {
    setHistoryPortal(portal);
    setHistoryLoading(true);
    try {
      const rows = await adminApi.getPortalHistory(portal.id);
      setPortalSnapshots(rows);
    } catch {
      setPortalSnapshots([]);
      toast.error("Failed to load portal snapshot history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleRunWorker = async () => {
    if (!canManage) return;
    setRunningWorker(true);
    try {
      const res = await adminApi.runOpsWorker({ max_jobs: 10, include_due_schedules: true });
      toast.success(
        `Worker ran ${res.processed} job(s): ${res.succeeded} succeeded, ${res.requeued} retrying, ${res.deadLettered} dead-lettered.`,
      );
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to run worker batch.");
    } finally {
      setRunningWorker(false);
    }
  };

  const handleEnqueueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    let parsedPayload: Record<string, unknown> = {};
    try {
      const trimmed = newPayloadJson.trim();
      if (trimmed) {
        const parsed: unknown = JSON.parse(trimmed);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          toast.error("Payload must be a JSON object.");
          return;
        }
        parsedPayload = parsed as Record<string, unknown>;
      }
    } catch {
      toast.error("Payload is not valid JSON.");
      return;
    }

    setEnqueuing(true);
    try {
      const res = await adminApi.enqueueOpsJob({
        job_type: newJobType,
        idempotency_key: newIdempotencyKey.trim() || undefined,
        priority: Number(newPriority) || 100,
        payload: parsedPayload,
      });
      toast.success(
        res.deduplicated
          ? `Idempotency key matched existing job #${res.job.id}.`
          : `Queued job #${res.job.id} (${res.job.jobType}).`,
      );
      setEnqueueOpen(false);
      setNewIdempotencyKey("");
      setNewPayloadJson("{}");
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to enqueue job.");
    } finally {
      setEnqueuing(false);
    }
  };

  const handleConfirmedJobAction = async () => {
    if (!confirmAction) return;
    setActionBusy(true);
    try {
      if (confirmAction.type === "retry") {
        await adminApi.retryOpsJob(confirmAction.job.id);
        toast.success(`Job #${confirmAction.job.id} re-queued.`);
      } else {
        await adminApi.cancelOpsJob(confirmAction.job.id);
        toast.success(`Job #${confirmAction.job.id} cancelled.`);
      }
      setConfirmAction(null);
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Job operation failed.");
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleSchedule = async (task: AdminScheduledTaskRecord) => {
    if (!canManage) return;
    setUpdatingScheduleKey(task.taskKey);
    try {
      await adminApi.updateOpsSchedule(task.taskKey, { enabled: !task.enabled });
      toast.success(
        `Scheduled task "${task.name}" ${!task.enabled ? "enabled" : "paused"}.`,
      );
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to update schedule.");
    } finally {
      setUpdatingScheduleKey(null);
    }
  };

  const handleChangeInterval = async (task: AdminScheduledTaskRecord, intervalMinutes: number) => {
    if (!canManage || intervalMinutes === task.intervalMinutes) return;
    setUpdatingScheduleKey(task.taskKey);
    try {
      await adminApi.updateOpsSchedule(task.taskKey, { interval_minutes: intervalMinutes });
      toast.success(`Interval for "${task.name}" updated to ${intervalMinutes}m.`);
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to update interval.");
    } finally {
      setUpdatingScheduleKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <Cpu className="w-6 h-6 text-[#0e311d] dark:text-[#d3ab56]" />
            Background Operations &amp; Schedules
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Durable database-backed job queue, lease-locked execution, retries, and cron schedules.
            Autonomous external Telegram/social publishing is disabled by policy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setActiveTab("queue")}
              className={cn(
                "px-3 py-1.5 rounded-md font-medium transition-colors",
                activeTab === "queue"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Queue &amp; Schedules
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("monitoring")}
              className={cn(
                "px-3 py-1.5 rounded-md font-medium transition-colors",
                activeTab === "monitoring"
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Portal &amp; Link Monitor
            </button>
          </div>
          <button
            type="button"
            onClick={() => void (activeTab === "queue" ? loadAll() : loadMonitoring())}
            disabled={loading || monitoringLoading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", (loading || monitoringLoading) && "animate-spin")} />
            Refresh
          </button>
          {activeTab === "queue" && canManage && (
            <>
              <button
                type="button"
                onClick={() => setEnqueueOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Enqueue Job
              </button>
              <button
                type="button"
                onClick={() => void handleRunWorker()}
                disabled={runningWorker}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] disabled:opacity-60 transition-colors"
              >
                {runningWorker ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Run Due &amp; Queued
              </button>
            </>
          )}
          {activeTab === "monitoring" && canManagePortals && (
            <>
              <button
                type="button"
                onClick={() => void handleCheckAllPortals()}
                disabled={runningBatchType !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors disabled:opacity-60"
              >
                {runningBatchType === "portals" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                Check Due Portals
              </button>
              <button
                type="button"
                onClick={() => void handleRunLinkCheckBatch()}
                disabled={runningBatchType !== null}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] disabled:opacity-60 transition-colors"
              >
                {runningBatchType === "links" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                Run Link Check Batch
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === "queue" && (
        <>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {scheduler && (() => {
        const parseTick = (v: string | null) =>
          v ? Date.parse(v.replace(" ", "T") + (v.includes("T") ? "" : "Z")) : NaN;
        const externalTickMs = parseTick(scheduler.last_external_tick_at);
        const externalFresh = Number.isFinite(externalTickMs) && Date.now() - externalTickMs <= 20 * 60 * 1000;
        // A single daily Vercel tick must not read as verified external
        // cron: green needs a fresh external-source tick, or tick volume
        // only a 15-minute caller produces (>=48 in 24h).
        const tickFresh = externalFresh || scheduler.cron_ticks_last_24h >= 48;
        return (
          <div className={tickFresh
            ? "rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-800 dark:text-emerald-300"
            : "rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-300"}>
            <p className="font-semibold flex items-center gap-2">
              <CalendarClock className="w-4 h-4 shrink-0" />
              {tickFresh ? "Scheduler ticking (external 15-minute cron verified)" : "External 15-minute cron not verified: intervals below only run when the tick endpoint is called"}
            </p>
            <p className="mt-1 text-xs leading-relaxed">
              Last cron tick: {scheduler.last_cron_tick_at ? safeFormatDateTime(scheduler.last_cron_tick_at) : "never recorded"}
              {" · "}Last external tick: {scheduler.last_external_tick_at ? safeFormatDateTime(scheduler.last_external_tick_at) : "never recorded (external cron sends X-Cron-Source: external)"}
              {" · "}Ticks in last 24 hours: {scheduler.cron_ticks_last_24h}
              {" · "}Vercel cron: {scheduler.vercel_cron}
              {" · "}External cron expected: {scheduler.external_cron_expected} to{" "}
              <code className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded">{scheduler.tick_path}</code>
              {" · "}CRON_SECRET {scheduler.cron_secret_configured ? "configured" : "NOT configured (tick endpoint disabled)"}.
              {!tickFresh && " Until external cron is verified here, a task marked Every 15m may wait for the daily tick or a manual Run Due & Queued."}
            </p>
          </div>
        );
      })()}

      {/* Queue Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {[
          { label: "Queued", value: stats?.queued, tone: "text-sky-600 dark:text-sky-300" },
          { label: "Running", value: stats?.running, tone: "text-amber-600 dark:text-amber-300" },
          { label: "Succeeded", value: stats?.succeeded, tone: "text-emerald-600 dark:text-emerald-300" },
          { label: "Failed", value: stats?.failed, tone: "text-rose-600 dark:text-rose-300" },
          { label: "Dead Letter", value: stats?.deadLetter, tone: "text-red-600 dark:text-red-300" },
          { label: "Stale Leases", value: stats?.staleLeases, tone: "text-muted-foreground" },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-border bg-card p-3.5 shadow-xs"
          >
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              {card.label}
            </p>
            <p className={cn("text-2xl font-bold mt-1", card.tone)}>{card.value ?? (loading ? "…" : "-")}</p>
          </div>
        ))}
      </div>

      {/* Scheduled Tasks */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <CalendarClock className="w-4 h-4 text-[#0e311d] dark:text-[#d3ab56]" />
            Scheduled Maintenance Tasks
          </h2>
          <span className="text-xs text-muted-foreground">
            Triggered server-side via authenticated{" "}
            <code className="font-mono text-[11px] bg-muted px-1.5 py-0.5 rounded">
              /api/v1/internal/cron/tick
            </code>{" "}
            (no browser timers)
          </span>
        </div>
        <AdminTableScrollContainer>
          <table className="w-full min-w-[1080px] text-sm text-left">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-medium">Task</th>
                <th className="px-4 py-2.5 font-medium">Job Type</th>
                <th className="px-4 py-2.5 font-medium">Target Interval</th>
                <th className="px-4 py-2.5 font-medium">Last Status</th>
                <th className="px-4 py-2.5 font-medium">Last Run</th>
                <th className="px-4 py-2.5 font-medium">Next Due</th>
                <th className={cn("px-4 py-2.5 font-medium text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {schedules.map((task) => (
                <tr key={task.taskKey} className="hover:bg-muted/20">
                  <td className="px-4 py-3">
                    <div className="font-medium text-foreground">{task.name}</div>
                    <div className="text-xs text-muted-foreground max-w-md">{task.description}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{task.jobType}</td>
                  <td className="px-4 py-3">
                    {canManage ? (
                      <select
                        aria-label={`Interval for ${task.name}`}
                        value={String(task.intervalMinutes)}
                        disabled={updatingScheduleKey === task.taskKey}
                        onChange={(e) =>
                          void handleChangeInterval(task, Number(e.target.value))
                        }
                        className="text-xs rounded-md border border-border bg-background px-2 py-1"
                      >
                        {[15, 30, 60, 180, 360, 720, 1440].map((mins) => (
                          <option key={mins} value={String(mins)}>
                            Every {mins >= 60 ? `${mins / 60}h` : `${mins}m`}
                          </option>
                        ))}
                        {![15, 30, 60, 180, 360, 720, 1440].includes(task.intervalMinutes) && (
                          <option value={String(task.intervalMinutes)}>
                            Every {task.intervalMinutes}m
                          </option>
                        )}
                      </select>
                    ) : (
                      <span className="text-xs">{task.intervalMinutes}m</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono">{task.lastStatus}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {task.lastRunAt ? safeFormatDateTime(task.lastRunAt) : "Never"}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    {task.nextRunAt ? safeFormatDateTime(task.nextRunAt) : "Pending"}
                  </td>
                  <td className={cn("px-4 py-3 whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                    {canManage ? (
                      <button
                        type="button"
                        disabled={updatingScheduleKey === task.taskKey}
                        onClick={() => void handleToggleSchedule(task)}
                        className={cn(
                          "px-2.5 py-1 rounded-md text-xs font-medium border transition-colors",
                          task.enabled
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/20"
                            : "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/30 hover:bg-zinc-500/20",
                        )}
                      >
                        {task.enabled ? "Enabled" : "Paused"}
                      </button>
                    ) : (
                      <span className="text-xs">{task.enabled ? "Enabled" : "Paused"}</span>
                    )}
                  </td>
                </tr>
              ))}
              {loading && schedules.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Loading scheduled tasks…</td></tr>
              )}
              {schedules.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">
                    No scheduled tasks configured.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </AdminTableScrollContainer>
      </section>

      {/* Job Queue */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0e311d] dark:text-[#d3ab56]" />
            Job Queue History ({jobsTotal})
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setJobsPage(1); }}
              className="text-xs rounded-lg border border-border bg-background px-2.5 py-1.5"
            >
              <option value="all">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="running">Running</option>
              <option value="succeeded">Succeeded</option>
              <option value="failed">Failed</option>
              <option value="dead_letter">Dead Letter</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              aria-label="Filter by job type"
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setJobsPage(1); }}
              className="text-xs rounded-lg border border-border bg-background px-2.5 py-1.5"
            >
              <option value="all">All Job Types</option>
              {supportedTypes.map((jt) => (
                <option key={jt} value={jt}>
                  {jt}
                </option>
              ))}
            </select>
          </div>
        </div>

        <AdminTableScrollContainer>
          <table className="w-full min-w-[1080px] text-sm text-left">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-medium">ID</th>
                <th className="px-4 py-2.5 font-medium">Type &amp; Key</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium">Attempts</th>
                <th className="px-4 py-2.5 font-medium">Run After / Lease</th>
                <th className="px-4 py-2.5 font-medium">Triggered By</th>
                <th className={cn("px-4 py-2.5 font-medium text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {jobs.map((job) => (
                <tr key={job.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono text-xs">#{job.id}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs font-semibold">{job.jobType}</div>
                    {job.idempotencyKey && (
                      <div className="text-[11px] text-muted-foreground font-mono truncate max-w-[220px]">
                        key: {job.idempotencyKey}
                      </div>
                    )}
                    {job.lastError && (
                      <div className="text-[11px] text-red-600 dark:text-red-300 truncate max-w-[260px]">
                        {job.lastError}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                        STATUS_BADGE[job.status] || STATUS_BADGE.queued,
                      )}
                    >
                      {job.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {job.attempts} / {job.maxAttempts}
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                    <div>{safeFormatDateTime(job.runAfter)}</div>
                    {job.lockedBy && (
                      <div className="text-[11px] font-mono">lock: {job.lockedBy}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs">{job.triggeredBy}</td>
                  <td className={cn("px-4 py-3 whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectJob(job)}
                        title="Inspect job details"
                        className="p-1.5 rounded-md border border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canManage &&
                        ["failed", "dead_letter", "cancelled"].includes(job.status) && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: "retry", job })}
                            title="Retry job"
                            className="p-1.5 rounded-md border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      {canManage && job.status === "queued" && (
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: "cancel", job })}
                          title="Cancel queued job"
                          className="p-1.5 rounded-md border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {loading && jobs.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground">Loading job queue…</td></tr>
              )}
              {jobs.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    <CheckCircle2 className="w-5 h-5 mx-auto mb-2 opacity-60" />
                    No background jobs match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </AdminTableScrollContainer>
        <div className="px-4 pb-4">
          <Pagination label="Job queue pagination" itemLabel="jobs" page={jobsPage} total={jobsTotal} pageSize={jobsPageSize} pageSizeOptions={[25, 50, 100]} onPageChange={setJobsPage} onPageSizeChange={(size) => { setJobsPageSize(size); setJobsPage(1); }} disabled={loading} />
        </div>
      </section>
      </>
      )}

      {activeTab === "monitoring" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Report-Only Trust Monitor:</strong> Outbound checks validate DNS &amp; manual redirects against private/internal IP SSRF blocks. Broken or unreachable official links are flagged here for editorial review and <strong>never auto-unpublish or modify live listings</strong>.
            </div>
          </div>

          {/* Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Active Portals Online</p>
              <p className="text-2xl font-bold mt-1 text-emerald-600 dark:text-emerald-300">
                {monitoringLoaded ? portalsList.filter((p) => p.status === "online").length : "…"}
                <span className="text-xs font-normal text-muted-foreground ml-1">/ {monitoringLoaded ? portalsList.length : "…"}</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Official Links Checked</p>
              <p className="text-2xl font-bold mt-1 text-foreground">{monitoringLoaded ? linkReport.summary.total : "…"}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">Broken / Degraded</p>
              <p className="text-2xl font-bold mt-1 text-rose-600 dark:text-rose-300">{monitoringLoaded ? linkReport.summary.broken : "…"}</p>
            </div>
            <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">SSRF Blocked URLs</p>
              <p className="text-2xl font-bold mt-1 text-amber-600 dark:text-amber-300">{monitoringLoaded ? linkReport.summary.blocked_ssrf : "…"}</p>
            </div>
          </div>

          {/* Report-Only Link Checker Table */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#0e311d] dark:text-[#d3ab56]" />
                Official URL Link Checks (Report-Only)
              </h2>
              <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs">
                {(["broken", "ok", "all"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => { setLinkStatusFilter(f); setLinksPage(1); }}
                    className={cn(
                      "px-2.5 py-1 rounded-md font-medium capitalize transition-colors",
                      linkStatusFilter === f ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {f === "broken" ? "Issues Only" : f}
                  </button>
                ))}
              </div>
            </div>
            <AdminTableScrollContainer>
              <table className="w-full min-w-[1080px] text-sm text-left">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Entity</th>
                    <th className="px-4 py-2.5 font-medium">Target URL</th>
                    <th className="px-4 py-2.5 font-medium">Result</th>
                    <th className="px-4 py-2.5 font-medium">Latency</th>
                    <th className="px-4 py-2.5 font-medium">Checked</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pageSlice(linkReport.results, linksPage, 25).map((row) => (
                    <tr key={row.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-foreground">
                          {row.entity_ref ? `${row.entity_ref} · ` : ""}
                          {row.entity_title || `${row.entity_type} #${row.entity_id}`}
                        </div>
                        <div className="text-muted-foreground">
                          {row.agency_acronym ? `${row.agency_acronym} · ` : ""}
                          {row.check_kind}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono max-w-xs truncate">
                        <a
                          href={row.target_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#0e311d] dark:text-[#d3ab56] hover:underline"
                        >
                          <span className="truncate max-w-[240px]">{row.target_url}</span>
                          <ExternalLink className="w-3 h-3 shrink-0" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                            row.status === "ok"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                              : row.status === "blocked_ssrf"
                                ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20"
                                : "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
                          )}
                        >
                          {row.status} {row.http_status ? `(${row.http_status})` : ""}
                        </span>
                        {row.error_message && (
                          <div className="text-[11px] text-muted-foreground mt-0.5 max-w-xs truncate">
                            {row.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">{row.response_time_ms}ms</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {safeFormatDateTime(row.checked_at)}
                      </td>
                    </tr>
                  ))}
                  {linkReport.results.length === 0 && !monitoringLoading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground text-xs">
                        No link checks recorded for this filter yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </AdminTableScrollContainer>
            <div className="px-4 pb-4">
              <Pagination label="Link checks pagination" itemLabel="link checks" page={linksPage} total={linkReport.results.length} pageSize={25} onPageChange={setLinksPage} disabled={monitoringLoading} />
              {linkReport.summary.total > linkReport.results.length && <p className="mt-2 text-xs text-muted-foreground">Showing latest {linkReport.results.length} of {linkReport.summary.total} checked links for this filter.</p>}
            </div>
          </section>

          {/* Portal Health Table */}
          <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#0e311d] dark:text-[#d3ab56]" />
                Agency Portal Health Status
              </h2>
              <span className="text-xs text-muted-foreground">{portalsList.length} portals</span>
            </div>
            <AdminTableScrollContainer>
              <table className="w-full min-w-[1080px] text-sm text-left">
                <thead className="bg-muted/40 text-xs uppercase text-muted-foreground border-b border-border">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Portal</th>
                    <th className="px-4 py-2.5 font-medium">Health</th>
                    <th className="px-4 py-2.5 font-medium">Latency / Failures</th>
                    <th className="px-4 py-2.5 font-medium">Last Checked</th>
                    <th className={cn("px-4 py-2.5 font-medium text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {pageSlice(portalsList, portalsPage, 25).map((portal) => (
                    <tr key={portal.id} className="hover:bg-muted/20">
                      <td className="px-4 py-3 text-xs">
                        <div className="font-medium text-foreground">
                          {portal.agency_acronym} · {portal.name}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground truncate max-w-xs">
                          {portal.url}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                            portal.status === "online"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                              : portal.status === "maintenance"
                                ? "bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20"
                                : portal.status === "offline"
                                  ? "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20"
                                  : "bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/20",
                          )}
                        >
                          <span className="capitalize">{portal.status}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs font-mono">
                        {portal.response_time_ms != null ? `${portal.response_time_ms}ms` : "—"} · fails:{" "}
                        {portal.consecutive_failures}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground whitespace-nowrap">
                        {portal.last_checked_at ? safeFormatDateTime(portal.last_checked_at) : "Never"}
                      </td>
                      <td className={cn("px-4 py-3 whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openPortalHistory(portal)}
                            className="px-2 py-1 text-[11px] rounded-md border border-border hover:bg-muted"
                          >
                            History
                          </button>
                          {canManagePortals && (
                            <button
                              type="button"
                              disabled={checkingPortalId === portal.id}
                              onClick={() => void handleCheckSinglePortal(portal)}
                              className="px-2 py-1 text-[11px] font-medium rounded-md border border-border bg-background hover:bg-muted disabled:opacity-60"
                            >
                              {checkingPortalId === portal.id ? "Checking..." : "Check Now"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {portalsList.length === 0 && !monitoringLoading && (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground text-xs">
                        No portals registered yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </AdminTableScrollContainer>
            <div className="px-4 pb-4">
              <Pagination label="Portals pagination" itemLabel="portals" page={portalsPage} total={portalsList.length} pageSize={25} onPageChange={setPortalsPage} disabled={monitoringLoading} />
            </div>
          </section>
        </div>
      )}

      {/* Portal Snapshot History Modal */}
      <AccessibleModal
        isOpen={Boolean(historyPortal)}
        onClose={() => setHistoryPortal(null)}
        title={historyPortal ? `Portal Snapshots — ${historyPortal.name}` : "Portal Snapshots"}
      >
        {historyLoading ? (
          <div className="py-6 flex items-center justify-center text-xs text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading snapshots...
          </div>
        ) : portalSnapshots.length === 0 ? (
          <p className="text-xs text-muted-foreground py-4">No snapshots recorded yet.</p>
        ) : (
          <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
            <p className="text-muted-foreground">Latest {portalSnapshots.length} snapshots.</p>
            {portalSnapshots.map((snap) => (
              <div
                key={snap.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border p-2.5 bg-muted/30"
              >
                <div>
                  <span className="font-mono font-semibold">HTTP {snap.status_code ?? 0}</span>
                  <span className="text-muted-foreground ml-2">{snap.response_time_ms ?? 0}ms</span>
                  {snap.has_change && (
                    <span className="ml-2 rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                      Content Changed
                    </span>
                  )}
                </div>
                <span className="text-muted-foreground font-mono text-[11px]">
                  {safeFormatDateTime(snap.created_at)}
                </span>
              </div>
            ))}
          </div>
        )}
      </AccessibleModal>

      {/* Enqueue Job Modal */}
      <AccessibleModal
        isOpen={enqueueOpen}
        onClose={() => setEnqueueOpen(false)}
        title="Enqueue Background Job"
      >
        <form onSubmit={(e) => void handleEnqueueSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Job Type</label>
            <select
              value={newJobType}
              onChange={(e) => setNewJobType(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              {supportedTypes.map((jt) => (
                <option key={jt} value={jt}>
                  {jt}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">
                Idempotency Key (optional)
              </label>
              <input
                type="text"
                value={newIdempotencyKey}
                onChange={(e) => setNewIdempotencyKey(e.target.value)}
                placeholder="e.g. manual-digest-2026-12-19"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority (1-1000)</label>
              <input
                type="number"
                min={1}
                max={1000}
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">JSON Payload</label>
            <textarea
              rows={3}
              value={newPayloadJson}
              onChange={(e) => setNewPayloadJson(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEnqueueOpen(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={enqueuing}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] disabled:opacity-60"
            >
              {enqueuing ? "Queueing..." : "Enqueue Job"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Inspect Job Modal */}
      <AccessibleModal
        isOpen={Boolean(inspectJob)}
        onClose={() => setInspectJob(null)}
        title={inspectJob ? `Background Job #${inspectJob.id}` : "Background Job"}
      >
        {inspectJob && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 bg-muted/40 p-3 rounded-lg">
              <div>
                <span className="text-muted-foreground">Type:</span>{" "}
                <span className="font-mono font-semibold">{inspectJob.jobType}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Status:</span>{" "}
                <span className="font-semibold">{inspectJob.status}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Attempts:</span>{" "}
                {inspectJob.attempts}/{inspectJob.maxAttempts}
              </div>
              <div>
                <span className="text-muted-foreground">Triggered By:</span>{" "}
                {inspectJob.triggeredBy}
              </div>
            </div>
            <div>
              <div className="font-medium mb-1">Payload</div>
              <pre className="p-2.5 rounded-lg bg-muted/50 overflow-x-auto font-mono text-[11px]">
                {JSON.stringify(inspectJob.payload, null, 2)}
              </pre>
            </div>
            {inspectJob.result && (
              <div>
                <div className="font-medium mb-1">Result</div>
                <pre className="p-2.5 rounded-lg bg-emerald-500/10 overflow-x-auto font-mono text-[11px]">
                  {JSON.stringify(inspectJob.result, null, 2)}
                </pre>
              </div>
            )}
            {inspectJob.lastError && (
              <div>
                <div className="font-medium mb-1 text-red-600 dark:text-red-300">Last Error</div>
                <pre className="p-2.5 rounded-lg bg-red-500/10 text-red-700 dark:text-red-300 overflow-x-auto font-mono text-[11px]">
                  {inspectJob.lastError}
                </pre>
              </div>
            )}
          </div>
        )}
      </AccessibleModal>

      {/* Retry / Cancel Confirmation */}
      {confirmAction && (
        <ConfirmDialog
          title={
            confirmAction.type === "retry"
              ? `Retry Background Job #${confirmAction.job.id}?`
              : `Cancel Queued Job #${confirmAction.job.id}?`
          }
          description={
            confirmAction.type === "retry"
              ? `This resets attempts to 0 and schedules ${confirmAction.job.jobType} to run immediately.`
              : `This cancels queued job ${confirmAction.job.jobType} so workers will skip it.`
          }
          confirmLabel={confirmAction.type === "retry" ? "Retry Job" : "Cancel Job"}
          variant={confirmAction.type === "cancel" ? "destructive" : "primary"}
          onConfirm={handleConfirmedJobAction}
          onClose={() => {
            if (!actionBusy) setConfirmAction(null);
          }}
        />
      )}
    </div>
  );
}
