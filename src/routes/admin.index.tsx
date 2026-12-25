import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  BellRing,
  Building2,
  FileText,
  Inbox,
  Loader2,
  Megaphone,
  PenLine,
  RefreshCw,
  ShieldAlert,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  AdminAlertStats,
  AdminRecentAlert,
  AdminUserStats,
} from "../lib/adminApi";
import { safeFormatDate } from "../lib/formatDate";
import { cn } from "../lib/utils";

export const Route = createFileRoute("/admin/")({
  component: AdminIndexComponent,
});

function AdminIndexComponent() {
  const [userStats, setUserStats] = useState<AdminUserStats | null>(null);
  const [alertStats, setAlertStats] = useState<AdminAlertStats | null>(null);
  const [agencyCount, setAgencyCount] = useState<number | null>(null);
  const [alerts, setAlerts] = useState<AdminRecentAlert[]>([]);
  const [contentAudit, setContentAudit] = useState<{
    checked_at: string;
    published: number;
    approved_total?: number;
    open_verified?: number;
    closed?: number;
    approved_not_public?: Array<{ id: number; ref: string; title: string; public_status: string }>;
    issues: Array<{ ref: string; risk: string; issue: string }>;
    note: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const adminUser = getAdminUser();
  const perms = new Set(adminUser?.permissions || []);
  const isSuperAdmin = adminUser?.role === "super_admin";
  const hasPerm = (p: string) => isSuperAdmin || perms.has(p);
  const canReadUsers = hasPerm("users:read");
  const canReadAlerts = hasPerm("alerts:read");
  const canCreateAlerts = hasPerm("alerts:create") || hasPerm("alerts:write");
  const canReadAgencies = hasPerm("agencies:read");
  const canReadBlog = hasPerm("blog:read");

  const loadDashboardData = async (isRefresh = false) => {
    // One bootstrap request replaces five parallel admin calls. Refresh
    // keeps the current figures on screen instead of blanking to a spinner.
    if (isRefresh) setRefreshing(true);
    try {
      const data = await adminApi.getDashboardBootstrap();
      if (!data) throw new Error("Dashboard data failed to load.");
      if (data.user_stats) setUserStats(data.user_stats);
      if (data.alert_stats) setAlertStats(data.alert_stats);
      if (data.agency_count !== null) setAgencyCount(data.agency_count);
      setAlerts(data.recent_alerts || []);
      if (data.content_audit) setContentAudit(data.content_audit);
      const failedSections = Object.keys(data.errors || {});
      if (failedSections.length) {
        toast.error(`Some dashboard sections failed to load: ${failedSections.join(", ")}.`);
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed to load dashboard statistics.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, []);

  if (loading) {
    // Skeleton in the dashboard's real shape: shell + cards paint instantly,
    // figures fill in when the single bootstrap response lands.
    return (
      <div className="space-y-6 font-sans" aria-busy="true" aria-label="Loading dashboard">
        <div className="flex items-center gap-2.5">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          <p className="text-sm font-semibold text-foreground">Admin Dashboard</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-card border border-border rounded-[10px] p-5 space-y-4 shadow-sm">
              <div className="h-4 w-2/3 rounded bg-muted animate-pulse" />
              <div className="h-3 w-full rounded bg-muted animate-pulse" />
              <div className="h-3 w-5/6 rounded bg-muted animate-pulse" />
              <div className="h-3 w-4/6 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
        <div className="bg-card border border-border rounded-[10px] p-5 shadow-sm space-y-3">
          <div className="h-4 w-40 rounded bg-muted animate-pulse" />
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 rounded-[8px] bg-muted/60 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 font-sans">
      {/* 1. HEADER */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2.5">
            <ShieldAlert className="h-6 w-6 text-primary" />
            Admin Dashboard
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Review, publish and manage verified recruitment alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => loadDashboardData(true)}
            className="px-3.5 py-1.5 bg-muted hover:bg-muted/80 text-xs font-semibold rounded-[6px] border border-border flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5 text-muted-foreground", refreshing && "animate-spin")} />
            {refreshing ? "Refreshing…" : "Refresh Overview"}
          </button>
        </div>
      </div>

      {/* 2. AUDIENCE & REVIEW METRICS — every figure below comes from the admin API */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 font-sans">
        {/* Subscribers & Audience Card */}
        <div className="bg-card border border-border rounded-[10px] p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="font-bold text-sm flex items-center gap-2 text-primary">
              <Users className="h-4 w-4 text-blue-500" />
              Subscribers & Audience
            </h3>
            <span className="text-[10px] font-mono bg-blue-500/10 text-blue-500 px-2 py-0.5 rounded font-semibold">
              Multi-Channel
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Telegram Subscribers:</span>
              <span className="font-bold text-foreground">
                {userStats
                  ? userStats.total_telegram_subscribers.toLocaleString()
                  : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Registered Web Users:</span>
              <span className="font-bold text-foreground">
                {userStats ? userStats.total_web_users.toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Keyword Watchers:</span>
              <span className="font-bold text-foreground">
                {userStats
                  ? userStats.total_keyword_subscribers.toLocaleString()
                  : loading ? "…" : "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Agencies Card */}
        <div className="bg-card border border-border rounded-[10px] p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="font-bold text-sm flex items-center gap-2 text-primary">
              <Building2 className="h-4 w-4 text-emerald-500" />
              Agencies
            </h3>
            <span className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 px-2 py-0.5 rounded font-semibold">
              Verified Sources
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Agencies:</span>
              <span className="font-bold text-foreground">
                {agencyCount !== null ? agencyCount.toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Active Web Users:</span>
              <span className="font-bold text-foreground">
                {userStats ? userStats.active_web_users.toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Active Telegram Subscribers:</span>
              <span className="font-bold text-foreground">
                {userStats
                  ? userStats.active_telegram_subscribers.toLocaleString()
                  : loading ? "…" : "-"}
              </span>
            </div>
          </div>
        </div>

        {/* Alerts & Review Card */}
        <div className="bg-card border border-border rounded-[10px] p-5 space-y-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h3 className="font-bold text-sm flex items-center gap-2 text-primary">
              <BellRing className="h-4 w-4 text-amber-500" />
              Alerts & Review
            </h3>
            <span className="text-[10px] font-mono bg-amber-500/10 text-amber-600 px-2 py-0.5 rounded font-semibold">
              Review Queue
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Pending Review:</span>
              <span className="font-bold text-foreground">
                {alertStats ? alertStats.pending_count.toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Approved Total:</span>
              <span className="font-bold text-foreground">
                {alertStats ? (alertStats.approved_total ?? alertStats.approved_today).toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Rejected Total:</span>
              <span className="font-bold text-foreground">
                {alertStats ? (alertStats.rejected_total ?? alertStats.rejected_today).toLocaleString() : loading ? "…" : "-"}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. QUICK ACTIONS */}
      <div className="bg-card border border-border rounded-[10px] p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <h3 className="font-bold text-sm text-primary">Quick Actions</h3>
          <span className="text-[10px] font-mono bg-muted text-muted-foreground px-2 py-0.5 rounded font-semibold">
            Common Tasks
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {canReadAlerts && (
          <Link
            to="/admin/alerts"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Inbox className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Review Alerts</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Review, approve or reject submitted alerts.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              Open Review Queue
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
          {canCreateAlerts && (
          <Link
            to="/admin/jobs-create"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <PenLine className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Post New Job</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Publish a new verified recruitment alert.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              Create Job
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
          {canReadAlerts && (
          <Link
            to="/admin/alerts"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Broadcast</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Send a broadcast to subscribers from the alerts page.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              Open Alerts
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
          {canReadAgencies && (
          <Link
            to="/admin/agencies"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Agencies</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              View and manage recruitment agencies.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              Manage Agencies
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
          {canReadBlog && (
          <Link
            to="/admin/blog"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Blog Posts</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Manage blog posts and guides.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              Manage Blog
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
          {canReadUsers && (
          <Link
            to="/admin/users"
            className="group flex flex-col gap-3 p-4 rounded-[10px] border border-border bg-muted/20 hover:bg-muted/40 hover:border-primary/40 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />
              <span className="text-sm font-bold text-foreground">Users</span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              View web, Telegram and keyword subscribers.
            </p>
            <span className="text-[11px] font-semibold text-primary flex items-center gap-1">
              View Users
              <ArrowRight className="h-3 w-3 group-hover:translate-x-0.5 transition-transform" />
            </span>
          </Link>
          )}
        </div>
      </div>

      {/* 4. RECENT ALERTS */}
      <div className="bg-card border border-border rounded-[10px] p-5 shadow-sm">
        <div className="flex items-center justify-between border-b border-border pb-3 mb-4">
          <h3 className="font-bold text-sm text-primary">Recent Alerts</h3>
          <span className="text-[10px] font-mono bg-muted text-muted-foreground px-2 py-0.5 rounded font-semibold">
            Latest 5
          </span>
        </div>
        {alerts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <p className="text-sm font-medium">No alerts found.</p>
            <p className="text-xs mt-1">
              Alerts you post or submit for review will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {alerts.map((alert) => (
              <Link
                key={alert.id}
                to="/admin/alerts"
                className="group flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-4 p-3 rounded-[8px] border border-border hover:bg-muted/40 transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate group-hover:text-primary transition-colors">
                    {alert.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {alert.agency_name || alert.agency?.name || "Federal Agency"}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase tracking-wide px-2 py-1 rounded-full",
                      alert.status === "APPROVED"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : alert.status === "PENDING"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          : "bg-red-500/10 text-red-600 dark:text-red-400",
                    )}
                  >
                    {alert.status}
                  </span>
                  <span className="text-[11px] text-muted-foreground hidden sm:block">
                    {safeFormatDate(alert.created_at)}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* 5. PUBLISHING QUALITY AUDIT */}
      {contentAudit && (
        <div className="bg-card border border-border rounded-[10px] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 mb-4">
            <h3 className="font-bold text-sm text-primary">Content &amp; Quality Audit</h3>
            <span
              className={cn(
                "text-[10px] font-mono px-2 py-0.5 rounded font-semibold",
                contentAudit.issues.length === 0
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
              )}
            >
              {contentAudit.issues.length === 0
                ? `${contentAudit.published} published, 0 issues`
                : `${contentAudit.issues.length} ${contentAudit.issues.length === 1 ? "issue" : "issues"} across ${contentAudit.published} published`}
            </span>
          </div>
          {contentAudit.approved_total !== undefined && (
            <p className="text-xs text-muted-foreground mb-3">
              Count check: {contentAudit.approved_total} approved = {contentAudit.open_verified ?? 0} open
              verified + {contentAudit.closed ?? 0} closed
              {(contentAudit.approved_not_public?.length ?? 0) > 0 && (
                <>
                  {" "}+ {contentAudit.approved_not_public!.length} approved not public (
                  {contentAudit.approved_not_public!.map((x) => `${x.ref} ${x.title}, evidence incomplete`).join("; ")})
                </>
              )}
              . Published count above is open verified + closed only.
            </p>
          )}
          {contentAudit.issues.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              All {contentAudit.published} published listings passed official-domain, date, and logo checks as of {safeFormatDate(contentAudit.checked_at)}.
            </p>
          ) : (
            <div className="space-y-2">
              {contentAudit.issues.slice(0, 8).map((item, idx) => (
                <div
                  key={`${item.ref}-${idx}`}
                  className="flex items-start justify-between gap-3 rounded-[6px] border border-border bg-muted/20 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono font-bold text-foreground mr-2">{item.ref}</span>
                    <span className="text-muted-foreground">{item.issue}</span>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono font-bold uppercase",
                      item.risk === "high"
                        ? "bg-red-500/10 text-red-600 dark:text-red-400"
                        : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    )}
                  >
                    {item.risk}
                  </span>
                </div>
              ))}
              {contentAudit.issues.length > 8 && (
                <p className="text-[11px] text-muted-foreground pt-1">
                  Showing first 8 of {contentAudit.issues.length} items. Review them in{" "}
                  <Link to="/admin/alerts" className="text-primary font-semibold hover:underline">
                    Alert Queue
                  </Link>{" "}
                  or{" "}
                  <Link to="/admin/agencies" className="text-primary font-semibold hover:underline">
                    Agencies
                  </Link>
                  .
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
