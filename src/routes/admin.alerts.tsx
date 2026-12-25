import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Clock,
  ExternalLink,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Pencil,
  Trash2,
  Send,
  Radio,
  PlusCircle,
  History,
  Link2,
  ClipboardCheck,
  Copy,
  CalendarClock,
  Upload,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  AdminAlert,
  AdminAlertStats,
  type AdminPublishChecklist,
  type AdminReviewerGateResult,
} from "../lib/adminApi";
import { safeExternalUrl } from "../lib/api";
import { parseDateValue } from "../lib/formatDate";
import { cn } from "../lib/utils";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { FormSteps, FormStepFooter } from "../components/FormSteps";
import { ImageUpload } from "../components/admin/ImageUpload";
import { ContentHistoryModal } from "../components/admin/ContentHistoryModal";
import { SharePreviewModal } from "../components/admin/SharePreviewModal";

export const Route = createFileRoute("/admin/alerts")({
  component: AdminAlertsComponent,
});

type TabStatus = "PENDING" | "APPROVED" | "REJECTED" | "HELD" | "SUPERSEDED";

function timeAgo(dateString: string): string {
  if (!dateString) return "unknown";
  const date = parseDateValue(dateString);
  if (isNaN(date.getTime())) return "unknown";
  const now = new Date();
  const seconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));

  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function AdminAlertsComponent() {
  const currentStaffUser = getAdminUser();
  const perms = new Set(currentStaffUser?.permissions || []);
  const isSuper = currentStaffUser?.role === "super_admin";
  const hasPerm = (p: string) => isSuper || perms.has(p);
  const canExportAlerts = hasPerm("alerts:export");
  const canCreateAlerts = hasPerm("alerts:create");
  const canEditAlerts = hasPerm("alerts:edit");
  const canReviewAlerts = hasPerm("alerts:review");
  const canPublishAlerts = hasPerm("alerts:publish");
  const canDeleteAlerts = hasPerm("alerts:delete");
  const canBroadcast = hasPerm("broadcast:send");
  const [activeTab, setActiveTab] = useState<TabStatus>("PENDING");
  const [stats, setStats] = useState<AdminAlertStats | null>(null);
  const [alerts, setAlerts] = useState<AdminAlert[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [editingAlert, setEditingAlert] = useState<AdminAlert | null>(null);
  const [deletingAlert, setDeletingAlert] = useState<AdminAlert | null>(null);
  const [historyAlert, setHistoryAlert] = useState<AdminAlert | null>(null);
  const [previewAlert, setPreviewAlert] = useState<AdminAlert | null>(null);
  const [scheduleAlertTarget, setScheduleAlertTarget] = useState<AdminAlert | null>(null);
  const [scheduleAlertDt, setScheduleAlertDt] = useState("");
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState<boolean>(false);

  const handleCloneAlert = async (alert: AdminAlert) => {
    try {
      const res = await adminApi.cloneAlert(alert.id);
      toast.success(res.detail || `Cloned alert #${alert.id} as a new PENDING draft.`);
      if (activeTab !== "PENDING") {
        setActiveTab("PENDING");
      } else {
        handleRefresh();
      }
    } catch (err: any) {
      toast.error(err?.message || "Failed to clone alert.");
    }
  };

  const handleExportCsv = async () => {
    setExportingCsv(true);
    try {
      const csvText = await adminApi.exportAlertsCsv(activeTab);
      const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `recruitmentalert-jobs-${activeTab.toLowerCase()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success(`Exported ${activeTab} alerts CSV.`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to export alerts.");
    } finally {
      setExportingCsv(false);
    }
  };

  // Load stats & queue alerts
  const loadStats = async () => {
    try {
      const res = await adminApi.getAlertStats();
      setStats(res);
    } catch (err) {
      // Silently handle stats error
    }
  };

  const loadAlerts = async (status: TabStatus, nextPage = page, nextPageSize = pageSize) => {
    setLoading(true);
    try {
      const res = await adminApi.getAlerts({ status, page: nextPage, page_size: nextPageSize });
      setAlerts((res.results || []).filter((a) => a.status === status));
      setTotalCount(res.count ?? res.results?.length ?? 0);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load alerts.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
    loadAlerts(activeTab, page, pageSize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, page, pageSize]);

  const handleRefresh = () => {
    loadStats();
    loadAlerts(activeTab);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      {/* Page Title & Broadcast Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2.5">
            <ShieldAlert className="h-5 w-5 text-[color:var(--warning)]" />
            Alert Review & Post Management
          </h1>
          <p className="text-xs text-muted-foreground mt-1 font-sans">
            Review, edit, publish, or delete recruitment notice posts across all statuses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {canCreateAlerts && (
          <Link
            to="/admin/jobs-create"
            className="px-4 py-2.5 bg-[#0e311d] dark:bg-[#d3ab56] text-white dark:text-zinc-950 font-semibold rounded-[8px] text-xs flex items-center gap-2 shadow-sm hover:opacity-90 transition-all cursor-pointer border border-transparent hover:border-[#d3ab56]"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Post New Job</span>
          </Link>
          )}

          {canCreateAlerts && (
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="px-3.5 py-2.5 bg-card text-foreground font-semibold rounded-[8px] text-xs flex items-center gap-1.5 shadow-sm hover:bg-muted transition-all cursor-pointer border border-border"
          >
            <Upload className="h-4 w-4 text-primary" />
            <span>Import Drafts</span>
          </button>
          )}

          {canExportAlerts && (
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exportingCsv}
              className="px-3.5 py-2.5 bg-card text-foreground font-semibold rounded-[8px] text-xs flex items-center gap-1.5 shadow-sm hover:bg-muted transition-all cursor-pointer border border-border disabled:opacity-50"
            >
              {exportingCsv ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 text-primary" />}
              <span>Export CSV</span>
            </button>
          )}

          {canBroadcast && (
          <button
            type="button"
            onClick={() => setShowBroadcastModal(true)}
            className="px-4 py-2.5 bg-[#0e311d] dark:bg-[#d3ab56]/15 text-white dark:text-[#d3ab56] font-semibold rounded-[8px] text-xs flex items-center gap-2 shadow-sm hover:bg-[#0e311d]/90 dark:hover:bg-[#d3ab56]/25 transition-all cursor-pointer border border-transparent dark:border-[#d3ab56]/40 hover:border-[#d3ab56]"
          >
            <Radio className="h-4 w-4 animate-pulse text-amber-300 dark:text-[#d3ab56]" />
            <span>Broadcast</span>
          </button>
          )}
        </div>
      </div>

      {/* 1. Stat Cards Header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Pending Review</span>
            <Clock className="h-4 w-4 text-[color:var(--warning)]" />
          </div>
          <div className="text-2xl font-bold font-sans text-foreground">
            {stats ? stats.pending_count : "-"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">Awaiting human decision</div>
        </div>

        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Approved Total</span>
            <CheckCircle2 className="h-4 w-4 text-[#0e311d] dark:text-[#d3ab56]" />
          </div>
          <div className="text-2xl font-bold font-sans text-[#0e311d] dark:text-[#d3ab56]">
            {stats ? (stats.approved_total ?? stats.approved_today) : "-"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">Includes unconfirmed, see dashboard audit</div>
        </div>

        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Rejected Total</span>
            <XCircle className="h-4 w-4 text-destructive" />
          </div>
          <div className="text-2xl font-bold font-sans text-destructive">
            {stats ? (stats.rejected_total ?? stats.rejected_today) : "-"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">Flagged false / fake</div>
        </div>

        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Held Total</span>
            <AlertTriangle className="h-4 w-4 text-[color:var(--warning)]" />
          </div>
          <div className="text-2xl font-bold font-sans text-foreground">{stats ? (stats.held_count ?? 0) : "-"}</div>
          <div className="text-[11px] text-muted-foreground font-sans">Waiting for official evidence</div>
        </div>

      </div>

      {/* 2. Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        {(["PENDING", "APPROVED", "REJECTED", "HELD", "SUPERSEDED"] as TabStatus[]).map((tab) => {
          const isActive = activeTab === tab;
          return (
            <button
              key={tab}
              onClick={() => { setActiveTab(tab); setPage(1); }}
              className={cn(
                "px-4 py-2 rounded-[6px] font-sans text-xs font-semibold tracking-wider transition-all flex items-center gap-2 cursor-pointer",
                isActive
                  ? "bg-[#0e311d] text-white border border-[#0e311d] font-bold dark:bg-white/10 dark:border-white/20"
                  : "text-muted-foreground hover:text-[#0e311d] hover:bg-[#0e311d]/5 dark:hover:text-white dark:hover:bg-white/10"
              )}
            >
              <span>{tab}</span>
              {tab === "PENDING" && stats && stats.pending_count > 0 && (
                <span className="bg-[#d3ab56]/20 text-[#8a6d1f] dark:text-[#d3ab56] border border-[#d3ab56]/30 px-2 py-0.5 rounded-[6px] text-[10px] font-mono font-bold">
                  {stats.pending_count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-[#0e311d] dark:text-[#d3ab56]" />
          <span className="text-xs font-sans">Fetching alerts from review queue...</span>
        </div>
      ) : activeTab === "PENDING" ? (
        /* 3. Pending Queue Full Cards View */
        alerts.length === 0 ? (
          <div className="bg-card border border-border rounded-[8px] p-12 text-center space-y-3 my-8 shadow-sm">
            <div className="inline-flex items-center justify-center h-12 w-12 rounded-full bg-[#0e311d]/10 border border-[#0e311d]/20 text-[#0e311d] dark:text-[#d3ab56]">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <h3 className="text-lg font-semibold text-foreground font-sans">Queue is clear</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto font-sans">
              No alerts waiting for review right now. Alerts you post or submit for review will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {alerts.map((alert) => (
              <PendingAlertCard
                key={alert.id}
                alert={alert}
                canEdit={canEditAlerts}
                canCreate={canCreateAlerts}
                canReview={canReviewAlerts}
                canPublish={canPublishAlerts}
                canDelete={canDeleteAlerts}
                onActionSuccess={() => handleRefresh()}
                onEdit={(a) => setEditingAlert(a)}
                onDelete={(a) => setDeletingAlert(a)}
                onHistory={(a) => setHistoryAlert(a)}
                onPreview={(a) => setPreviewAlert(a)}
                onClone={handleCloneAlert}
                onSchedule={(a) => {
                  setScheduleAlertTarget(a);
                  setScheduleAlertDt(a.scheduled_publish_at ? String(a.scheduled_publish_at).slice(0, 16) : "");
                }}
              />
            ))}
          </div>
        )
      ) : (
        /* 4. Compact Table View for Approved/Rejected/Held/Superseded */
        <CompactAlertsTable
          alerts={alerts}
          status={activeTab}
          canEdit={canEditAlerts}
          canCreate={canCreateAlerts}
          canPublish={canPublishAlerts}
          canDelete={canDeleteAlerts}
          onEdit={(a) => setEditingAlert(a)}
          onDelete={(a) => setDeletingAlert(a)}
          onHistory={(a) => setHistoryAlert(a)}
          onPreview={(a) => setPreviewAlert(a)}
          onClone={handleCloneAlert}
          onSchedule={(a) => {
            setScheduleAlertTarget(a);
            setScheduleAlertDt(a.scheduled_publish_at ? String(a.scheduled_publish_at).slice(0, 16) : "");
          }}
        />
      )}

      <Pagination label="Alerts pagination" itemLabel="alerts" page={page} total={totalCount} pageSize={pageSize} pageSizeOptions={[25, 50, 100]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} disabled={loading} />

      {/* Edit Modal */}
      {editingAlert && (
        <EditAlertModal
          alert={editingAlert}
          onClose={() => setEditingAlert(null)}
          onSaved={() => handleRefresh()}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deletingAlert && (
        <DeleteAlertConfirmModal
          alert={deletingAlert}
          onClose={() => setDeletingAlert(null)}
          onDeleted={() => handleRefresh()}
        />
      )}

      {/* Broadcast Announcement Modal */}
      {showBroadcastModal && (
        <BroadcastModal onClose={() => setShowBroadcastModal(false)} />
      )}

      {historyAlert && (
        <ContentHistoryModal
          isOpen={Boolean(historyAlert)}
          entityType="alert"
          entityId={historyAlert.id}
          entityLabel={historyAlert.title}
          onClose={() => setHistoryAlert(null)}
          onRestored={() => void handleRefresh()}
        />
      )}

      {previewAlert && (
        <SharePreviewModal
          isOpen={Boolean(previewAlert)}
          entityType="alert"
          entityId={previewAlert.id}
          entityLabel={previewAlert.title}
          onClose={() => setPreviewAlert(null)}
        />
      )}

      {scheduleAlertTarget && (
        <AccessibleModal
          isOpen={Boolean(scheduleAlertTarget)}
          onClose={() => setScheduleAlertTarget(null)}
          title={`Schedule Publish — #${scheduleAlertTarget.id}`}
          description={scheduleAlertTarget.title}
        >
          <div className="space-y-4 text-xs">
            <p className="text-muted-foreground">
              The scheduled publication worker re-runs trust score, official domain, date, em-dash, and independent reviewer gates before marking the notice APPROVED. Scheduled publishes never send automatic Telegram broadcasts.
            </p>
            <div className="space-y-1">
              <label htmlFor="alert-schedule-dt" className="font-semibold text-foreground block">
                Publish Date &amp; Time (Local Browser Time)
              </label>
              <input
                id="alert-schedule-dt"
                type="datetime-local"
                value={scheduleAlertDt}
                onChange={(e) => setScheduleAlertDt(e.target.value)}
                className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
              {scheduleAlertTarget.workflow_status === "scheduled" && (
                <button
                  type="button"
                  disabled={scheduleBusy}
                  onClick={async () => {
                    setScheduleBusy(true);
                    try {
                      await adminApi.scheduleAlert(scheduleAlertTarget.id, { cancel: true });
                      toast.success("Alert schedule cancelled.");
                      setScheduleAlertTarget(null);
                      handleRefresh();
                    } catch (err: any) {
                      toast.error(err?.message || "Failed to cancel schedule.");
                    } finally {
                      setScheduleBusy(false);
                    }
                  }}
                  className="px-3 py-2 rounded-[6px] border border-destructive/40 text-destructive font-semibold hover:bg-destructive/10 cursor-pointer"
                >
                  Cancel Schedule
                </button>
              )}
              <button
                type="button"
                onClick={() => setScheduleAlertTarget(null)}
                className="px-3 py-2 rounded-[6px] border border-border bg-card font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={scheduleBusy || !scheduleAlertDt}
                onClick={async () => {
                  setScheduleBusy(true);
                  try {
                    const iso = new Date(scheduleAlertDt).toISOString();
                    const res = await adminApi.scheduleAlert(scheduleAlertTarget.id, { scheduled_publish_at: iso });
                    toast.success(res.detail || `Scheduled for ${iso}.`);
                    setScheduleAlertTarget(null);
                    handleRefresh();
                  } catch (err: any) {
                    toast.error(err?.message || "Failed to schedule alert.");
                  } finally {
                    setScheduleBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0e311d] text-white font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {scheduleBusy ? "Scheduling..." : "Save Schedule"}
              </button>
            </div>
          </div>
        </AccessibleModal>
      )}

      {importOpen && (
        <BulkImportAlertsModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            setImportOpen(false);
            if (activeTab !== "PENDING") setActiveTab("PENDING");
            else handleRefresh();
          }}
        />
      )}
    </div>
  );
}

// ─── Pending Alert Review Card Component ────────────────────────────────────────

function PendingAlertCard({
  alert,
  canEdit,
  canCreate,
  canReview,
  canPublish,
  canDelete,
  onActionSuccess,
  onEdit,
  onDelete,
  onHistory,
  onPreview,
  onClone,
  onSchedule,
}: {
  alert: AdminAlert;
  canEdit: boolean;
  canCreate: boolean;
  canReview: boolean;
  canPublish: boolean;
  canDelete: boolean;
  onActionSuccess: (action: "approve" | "reject" | "hold", id: number) => void;
  onEdit: (alert: AdminAlert) => void;
  onDelete: (alert: AdminAlert) => void;
  onHistory: (alert: AdminAlert) => void;
  onPreview: (alert: AdminAlert) => void;
  onClone: (alert: AdminAlert) => void;
  onSchedule: (alert: AdminAlert) => void;
}) {
  const [notes, setNotes] = useState(alert.admin_notes || "");
  const [showMoreExcerpt, setShowMoreExcerpt] = useState(false);
  const [actionInFlight, setActionInFlight] = useState<"approve" | "reject" | "hold" | null>(null);
  const [isFadingOut, setIsFadingOut] = useState(false);

  const aiClass = alert.ai_classification || "UNCERTAIN";
  const confidence = alert.ai_confidence;
  const trustScore = alert.trust_score || 0;
  const safeSourceHref = safeExternalUrl(alert.source_url);

  // Action Handlers
  const handleApprove = async () => {
    setActionInFlight("approve");
    try {
      await adminApi.approveAlert(alert.id, notes.trim());
      toast.success(`Alert #${alert.id} approved & queued for public dispatch.`);
      setIsFadingOut(true);
      setTimeout(() => onActionSuccess("approve", alert.id), 300);
    } catch (err: any) {
      toast.error(err?.message || "Failed to approve alert.");
    } finally {
      setActionInFlight(null);
    }
  };

  const handleHold = async () => {
    setActionInFlight("hold");
    try {
      await adminApi.holdAlert(alert.id, notes.trim());
      toast.info(`Alert #${alert.id} placed on hold.`);
      setIsFadingOut(true);
      setTimeout(() => onActionSuccess("hold", alert.id), 300);
    } catch (err: any) {
      toast.error(err?.message || "Failed to hold alert.");
    } finally {
      setActionInFlight(null);
    }
  };

  const handleReject = async () => {
    if (!notes.trim()) {
      toast.error("Please add a note in the Admin Audit Notes field explaining why this alert is being rejected.");
      return;
    }
    setActionInFlight("reject");
    try {
      await adminApi.rejectAlert(alert.id, notes.trim());
      toast.warning(`Alert #${alert.id} rejected.`);
      setIsFadingOut(true);
      setTimeout(() => onActionSuccess("reject", alert.id), 300);
    } catch (err: any) {
      toast.error(err?.message || "Failed to reject alert.");
    } finally {
      setActionInFlight(null);
    }
  };

  return (
    <div
      className={cn(
        "bg-card border border-border rounded-lg p-6 space-y-6 shadow-sm transition-all duration-300 font-sans",
        isFadingOut ? "opacity-0 scale-95" : "opacity-100 scale-100"
      )}
    >
      {/* Card Header */}
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-1.5 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-muted-foreground bg-muted px-2 py-0.5 rounded-[4px]">
              #{alert.id}
            </span>
            <span className="font-mono text-xs font-bold text-[#0e311d] dark:text-[#d3ab56] bg-[#0e311d]/10 border border-[#0e311d]/20 px-2 py-0.5 rounded-[4px]">
              {alert.agency_acronym || alert.agency?.acronym || "GOV"}
            </span>
            {alert.workflow_status ? (
              <span className="font-mono text-[11px] uppercase font-semibold px-2 py-0.5 rounded-[4px] bg-muted text-foreground border border-border">
                {alert.workflow_status.replace("_", " ")}
              </span>
            ) : null}
            <span className="text-xs text-muted-foreground font-sans">
              Detected {timeAgo(alert.created_at)}{alert.created_by ? ` · By ${alert.created_by}` : ""}
            </span>
          </div>

          <h2 className="text-lg font-bold text-foreground font-sans tracking-tight">
            {alert.title}
          </h2>

          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground flex-wrap">
            <span>Portal: {alert.portal_name || alert.portal?.name || alert.agency_name || "Official Portal"}</span>
            <span>•</span>
            {safeSourceHref ? (
              <a
                href={safeSourceHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#0e311d] dark:text-[#d3ab56] hover:underline flex items-center gap-1 inline-flex break-all"
              >
                <span>{safeSourceHref}</span>
                <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            ) : (
              <span className="text-muted-foreground">No valid source URL</span>
            )}
          </div>
        </div>

        {/* AI & Trust Badges */}
        <div className="flex flex-row md:flex-col items-end justify-between md:justify-start gap-2">
          {/* AI Classification */}
          <div className="text-xs font-medium font-sans text-[#4B5563] dark:text-muted-foreground">
            AI Class: {confidence != null ? `${aiClass} (${confidence}%)` : aiClass}
          </div>

          {/* Trust Score Indicator */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground font-sans font-medium">Trust Score:</span>
            <span
              className={cn(
                "font-mono text-sm font-bold px-2 py-0.5 rounded-[4px]",
                trustScore >= 70
                  ? "text-[#0e311d] dark:text-[#d3ab56] bg-[#0e311d]/10"
                  : trustScore >= 50
                  ? "text-[color:var(--warning)] bg-[color:var(--warning)]/10"
                  : "text-destructive bg-destructive/10"
              )}
            >
              {trustScore}/100
            </span>
          </div>
        </div>
      </div>

      {/* Extracted Details Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-muted/30 border border-border rounded-[8px] p-4 font-sans text-xs">
        <div>
          <span className="font-semibold text-muted-foreground block mb-1">Extracted Positions:</span>
          <p className="text-foreground font-medium font-sans">{alert.positions || "Not specified"}</p>
        </div>
        <div>
          <span className="font-semibold text-muted-foreground block mb-1">Application Deadline:</span>
          <p className="text-foreground font-mono font-medium">{alert.deadline || "Not specified"}</p>
        </div>
        <div className="md:col-span-2 border-t border-border/60 pt-3 mt-1">
          <span className="font-semibold text-muted-foreground block mb-1">Requirements Extracted:</span>
          <p className="text-foreground whitespace-pre-wrap font-sans">{alert.requirements || "Check portal website for details"}</p>
        </div>
      </div>

      {/* Content Excerpt Accordion */}
      {alert.content_excerpt && (
        <div className="border border-border/70 rounded-[6px] overflow-hidden bg-background font-sans text-xs">
          <button
            onClick={() => setShowMoreExcerpt(!showMoreExcerpt)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-left font-sans font-semibold text-muted-foreground hover:bg-muted/40 transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <span>Raw Scraped Content Excerpt</span>
              <span className="font-mono text-[11px] text-muted-foreground">({alert.content_excerpt.length} chars)</span>
            </span>
            {showMoreExcerpt ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {showMoreExcerpt && (
            <div className="px-4 py-3 border-t border-border bg-muted/20 font-mono text-[11px] leading-relaxed text-muted-foreground whitespace-pre-wrap max-h-60 overflow-y-auto">
              {alert.content_excerpt}
            </div>
          )}
        </div>
      )}

      {/* Admin Review Notes & Action Toolbar */}
      <div className="space-y-4 pt-2">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground font-sans block">
            Admin Audit Notes (Optional for Approve/Hold, Mandatory for Reject):
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add internal notes or reasoning for audit log..."
            rows={2}
            className="w-full bg-background border border-border rounded-[6px] p-3 text-xs font-sans text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-[#0e311d]"
          />
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-sans">
          {/* Edit & Delete Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
            <button
              onClick={() => onEdit(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-border text-foreground hover:bg-muted text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-[#0e311d] dark:text-[#d3ab56]" />
              <span>Edit Post</span>
            </button>
            )}
            <button
              type="button"
              onClick={() => onHistory(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-border text-foreground hover:bg-muted text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <History className="h-3.5 w-3.5 text-primary" />
              <span>History</span>
            </button>
            <button
              type="button"
              onClick={() => onPreview(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-border text-foreground hover:bg-muted text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Link2 className="h-3.5 w-3.5 text-primary" />
              <span>Preview Link</span>
            </button>
            {canCreate && (
            <button
              type="button"
              onClick={() => onClone(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-border text-foreground hover:bg-muted text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5 text-primary" />
              <span>Clone</span>
            </button>
            )}
            {canPublish && (
            <button
              type="button"
              onClick={() => onSchedule(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-border text-foreground hover:bg-muted text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <CalendarClock className="h-3.5 w-3.5 text-primary" />
              <span>{alert.workflow_status === "scheduled" ? "Reschedule" : "Schedule"}</span>
            </button>
            )}
            {canDelete && (
            <button
              onClick={() => onDelete(alert)}
              className="min-h-[44px] sm:min-h-[34px] px-3 py-1.5 border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
            )}
          </div>

          {/* Workflow Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Reject */}
            {canReview && (
            <button
              onClick={handleReject}
              disabled={actionInFlight !== null || !notes.trim()}
              title={!notes.trim() ? "Notes field required before rejecting" : "Reject alert"}
              className="min-h-[44px] sm:min-h-[34px] px-4 py-2 border border-red-600/80 text-destructive hover:bg-destructive/10 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {actionInFlight === "reject" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <XCircle className="h-3.5 w-3.5" />
              )}
              <span>Reject</span>
            </button>
            )}

            {/* Hold */}
            {canReview && (
            <button
              onClick={handleHold}
              disabled={actionInFlight !== null}
              className="min-h-[44px] sm:min-h-[34px] px-4 py-2 border border-amber-600/80 text-[color:var(--warning)] hover:bg-[color:var(--warning)]/10 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 cursor-pointer"
            >
              {actionInFlight === "hold" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Clock className="h-3.5 w-3.5" />
              )}
              <span>Hold</span>
            </button>
            )}

            {/* Approve */}
            {canPublish && (
            <button
              onClick={handleApprove}
              disabled={actionInFlight !== null}
              className="min-h-[44px] sm:min-h-[34px] px-5 py-2 bg-[#0e311d] hover:bg-[#0f7a4a] dark:bg-[#d3ab56] dark:hover:bg-[#d3ab56]/90 text-white dark:text-[#0c1015] text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              {actionInFlight === "approve" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" />
              )}
              <span>Approve ✓</span>
            </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Compact Table View for Approved/Rejected/Held/Superseded ─────────────────────

function CompactAlertsTable({
  alerts,
  status,
  canEdit,
  canCreate,
  canPublish,
  canDelete,
  onEdit,
  onDelete,
  onHistory,
  onPreview,
  onClone,
  onSchedule,
}: {
  alerts: AdminAlert[];
  status: TabStatus;
  canEdit: boolean;
  canCreate: boolean;
  canPublish: boolean;
  canDelete: boolean;
  onEdit: (alert: AdminAlert) => void;
  onDelete: (alert: AdminAlert) => void;
  onHistory: (alert: AdminAlert) => void;
  onPreview: (alert: AdminAlert) => void;
  onClone: (alert: AdminAlert) => void;
  onSchedule: (alert: AdminAlert) => void;
}) {
  const [expandedId, setExpandedId] = useState<number | null>(null);

  if (alerts.length === 0) {
    return (
      <div className="bg-card border border-border rounded-[8px] p-12 text-center text-muted-foreground text-xs font-sans">
        No alerts found for status "{status}".
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-[8px] overflow-hidden shadow-sm font-sans">
      <AdminTableScrollContainer>
        <table className="w-full min-w-[1080px] text-left text-xs">
          <thead className="bg-muted border-b border-border text-muted-foreground font-sans font-semibold uppercase tracking-wider">
            <tr>
              <th className="p-3.5 whitespace-nowrap">Ref / ID</th>
              <th className="p-3.5">Title</th>
              <th className="p-3.5 whitespace-nowrap">Agency</th>
              <th className="p-3.5 whitespace-nowrap">AI Class</th>
              <th className="p-3.5 whitespace-nowrap">Trust</th>
              <th className="p-3.5 whitespace-nowrap">Verified By</th>
              <th className="p-3.5 whitespace-nowrap">Verified At</th>
              <th className={cn("p-3 md:p-3.5 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border text-foreground">
            {alerts.map((alert) => {
              const isExpanded = expandedId === alert.id;
              return (
                <tr key={alert.id} className="hover:bg-muted/40 transition-colors">
                  <td className="p-3.5 font-mono text-muted-foreground whitespace-nowrap">#{alert.id}</td>
                  <td className="p-3.5 font-medium text-foreground max-w-[170px] sm:max-w-xs truncate font-sans">{alert.title}</td>
                  <td className="p-3.5 font-mono font-bold text-[#0e311d] dark:text-[#d3ab56] whitespace-nowrap">
                    {alert.agency_acronym || (alert.agency ? alert.agency.acronym : "-")}
                  </td>
                  <td className="p-3.5 font-sans font-medium text-[12px] text-[#4B5563] dark:text-muted-foreground whitespace-nowrap">
                    {alert.ai_confidence != null
                      ? `${alert.ai_classification || "MANUAL"} (${alert.ai_confidence}%)`
                      : alert.ai_classification || "MANUAL"}
                  </td>
                  <td className="p-3.5 font-mono font-bold whitespace-nowrap">{alert.trust_score}/100</td>
                  <td className="p-3.5 font-sans text-muted-foreground whitespace-nowrap">{alert.verified_by || "N/A"}</td>
                  <td className="p-3.5 font-mono text-muted-foreground whitespace-nowrap">
                    {alert.verified_at ? timeAgo(alert.verified_at) : "-"}
                  </td>
                  <td className={cn("text-right whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                    <div className="flex items-center justify-end gap-1.5">
                      {canEdit && (
                      <button
                        type="button"
                        onClick={() => onEdit(alert)}
                        title="Edit Alert Post"
                        aria-label={`Edit alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-[#0e311d] dark:hover:text-[#d3ab56] rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPreview(alert)}
                        title="Signed Expiring Preview Link"
                        aria-label={`Share preview link for alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-primary rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                      </button>
                      {canCreate && (
                      <button
                        type="button"
                        onClick={() => onClone(alert)}
                        title="Clone Alert to New Draft"
                        aria-label={`Clone alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-primary rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      )}
                      {canPublish && status !== "APPROVED" && (
                        <button
                          type="button"
                          onClick={() => onSchedule(alert)}
                          title="Schedule Publication"
                          aria-label={`Schedule alert ${alert.id}`}
                          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-primary rounded bg-background border border-border cursor-pointer transition-colors"
                        >
                          <CalendarClock className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onHistory(alert)}
                        title="Version History & Restore"
                        aria-label={`Version history for alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-primary rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      {canDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(alert)}
                        title="Delete Alert Post"
                        aria-label={`Delete alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-destructive rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : alert.id)}
                        aria-label={isExpanded ? `Collapse alert ${alert.id}` : `Expand alert ${alert.id}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 text-muted-foreground hover:text-foreground rounded bg-background border border-border cursor-pointer transition-colors"
                      >
                        {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </AdminTableScrollContainer>

      {/* Expanded Detail View */}
      {expandedId !== null && (
        <div className="p-4 bg-muted/30 border-t border-border text-xs space-y-2 font-sans">
          {(() => {
            const a = alerts.find((item) => item.id === expandedId);
            if (!a) return null;
            const expandedSourceHref = safeExternalUrl(a.source_url);
            return (
              <div className="space-y-2">
                <div className="font-sans text-[#0e311d] dark:text-[#d3ab56] font-bold">Detail View for Alert #{a.id}:</div>
                {a.admin_notes && (
                  <div className="bg-card p-3 rounded-[6px] border border-border">
                    <span className="font-sans font-semibold text-muted-foreground block mb-1">Admin Notes:</span>
                    <p className="whitespace-pre-wrap font-sans text-foreground">{a.admin_notes}</p>
                  </div>
                )}
                <div className="text-muted-foreground font-sans">
                  <span className="font-semibold">Source:</span>{" "}
                  {expandedSourceHref ? (
                    <a href={expandedSourceHref} target="_blank" rel="noopener noreferrer" className="text-[#0e311d] dark:text-[#d3ab56] hover:underline font-mono break-all">
                      {expandedSourceHref}
                    </a>
                  ) : (
                    <span className="font-mono">Invalid or missing source URL</span>
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}

// ─── Edit Alert Post Modal ───────────────────────────────────────────────────────

function EditAlertModal({
  alert,
  onClose,
  onSaved,
}: {
  alert: AdminAlert;
  onClose: () => void;
  onSaved: () => void;
}) {
  const currentUser = getAdminUser();
  const isSuperAdmin = currentUser?.role === "super_admin";
  const [formData, setFormData] = useState({
    title: alert.title || "",
    positions: alert.positions || "",
    deadline: alert.deadline || "",
    location_state: alert.location_state || "",
    location: alert.location || "",
    description: alert.description || "",
    requirements: alert.requirements || "",
    source_url: alert.source_url || "",
    status: alert.status || "PENDING",
    event_type: alert.event_type || "RECRUITMENT_OPEN",
    trust_score: alert.trust_score ?? 70,
    admin_notes: alert.admin_notes || "",
    evidence_notes: alert.evidence_notes || "",
    evidence_snapshot: alert.evidence_snapshot || "",
    intro: alert.intro || "",
    positions_summary: alert.positions_summary || "",
    apply_url: alert.apply_url || "",
    seo_title: alert.seo_title || "",
    seo_description: alert.seo_description || "",
    original_published_date: (alert.original_published_date || "").slice(0, 10),
    closing_date: (alert.closing_date || "").slice(0, 10),
  });
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [submittingReview, setSubmittingReview] = useState(false);
  const [checklist, setChecklist] = useState<AdminPublishChecklist | null>(null);
  const [reviewerGate, setReviewerGate] = useState<AdminReviewerGateResult | null>(null);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [coverExceptionChecked, setCoverExceptionChecked] = useState(false);
  const [exceptionReason, setExceptionReason] = useState(alert.exception_reason || "");
  const [formStep, setFormStep] = useState(0);
  const [formStepError, setFormStepError] = useState("");
  const ALERT_EDIT_STEPS = [
    { id: "basics", label: "Basics" },
    { id: "source", label: "Source and dates" },
    { id: "review", label: "Cover and review" },
  ];
  const validateAlertStep = (target: number): string => {
    if (target === 0 && !formData.title.trim()) return "Title is required.";
    if (target === 1) {
      if (!formData.source_url.trim()) return "Official source URL is required.";
      try {
        const url = new URL(formData.source_url.trim());
        if ((url.pathname === "/" || url.pathname === "") && !url.search) return "That is an agency homepage, not the exact announcement page.";
      } catch { return "Official source URL is not a valid URL."; }
      if (formData.apply_url.trim()) {
        try { new URL(formData.apply_url.trim()); } catch { return "Apply URL is not a valid URL."; }
      }
      if (Number(formData.trust_score) < 0 || Number(formData.trust_score) > 100) return "Trust score must be between 0 and 100.";
    }
    return "";
  };
  const goNextAlertStep = () => {
    const error = validateAlertStep(formStep);
    if (error) { setFormStepError(error); toast.error(error); return; }
    setFormStepError("");
    setFormStep((value) => Math.min(2, value + 1));
  };

  const loadChecklist = async () => {
    setLoadingChecklist(true);
    try {
      const res = await adminApi.getAlertChecklist(alert.id);
      setChecklist(res.checklist);
      setReviewerGate(res.reviewer_gate);
    } catch {
      // Non-fatal in edit modal
    } finally {
      setLoadingChecklist(false);
    }
  };

  useEffect(() => {
    void loadChecklist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alert.id]);

  const handleSubmitForReview = async () => {
    setSubmittingReview(true);
    try {
      await adminApi.updateAlert(alert.id, { ...formData, cover_data_url: coverDataUrl || undefined });
      await adminApi.submitAlertForReview(alert.id, {
        evidence_notes: formData.evidence_notes,
        evidence_snapshot: formData.evidence_snapshot,
      });
      toast.success(`Alert #${alert.id} submitted for review.`);
      onSaved();
      await loadChecklist();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to submit for review.";
      toast.error(msg);
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleDryRunPublish = async () => {
    setPublishing(true);
    try {
      await adminApi.updateAlert(alert.id, { ...formData, cover_data_url: coverDataUrl || undefined });
      const res = await adminApi.publishAlert(alert.id, {
        broadcast: true,
        dry_run: true,
        cover_exception: coverExceptionChecked,
        exception_reason: coverExceptionChecked ? exceptionReason : undefined,
      });
      if (res.checklist) setChecklist(res.checklist);
      if (res.reviewer_gate) setReviewerGate(res.reviewer_gate);
      toast.success(
        res.would_publish
          ? "Dry-run check PASSED. Ready for confirmation."
          : "Dry-run finished with publish blockers — review checklist.",
      );
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Dry-run check failed.";
      toast.error(msg);
    } finally {
      setPublishing(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      await adminApi.updateAlert(alert.id, {
        ...formData,
        cover_data_url: coverDataUrl || undefined,
      });
      const res = await adminApi.publishAlert(alert.id, {
        broadcast: true,
        cover_exception: coverExceptionChecked,
        exception_reason: coverExceptionChecked ? exceptionReason : undefined,
      });
      toast.success(
        res.telegram.sent
          ? `Published live. Telegram broadcast sent. ${res.url}`
          : `Published live. Telegram: ${res.telegram.detail}`,
      );
      setConfirmPublishOpen(false);
      onSaved();
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to publish alert.";
      toast.error(msg);
    } finally {
      setPublishing(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formStep < 2) { goNextAlertStep(); return; }
    const firstError = [0, 1].map((target) => ({ target, error: validateAlertStep(target) })).find((item) => item.error);
    if (firstError) {
      setFormStep(firstError.target);
      setFormStepError(firstError.error);
      toast.error(firstError.error);
      return;
    }
    setSaving(true);
    try {
      await adminApi.updateAlert(alert.id, { ...formData, cover_data_url: coverDataUrl || undefined });
      toast.success(`Alert #${alert.id} updated successfully.`);
      onSaved();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update alert.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title={`Edit Alert Post #${alert.id}`}
      description="Update alert fields, dates, or cover image, then save or publish live."
      maxWidth="max-w-2xl"
    >
        <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs font-sans pt-1">
          <FormSteps steps={ALERT_EDIT_STEPS} currentStep={formStep} onStepChange={(next) => { setFormStep(next); setFormStepError(""); }} />
          {formStepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{formStepError}</p>}
          {formStep === 0 && (<>
          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Title / Headline</label>
            <input
              type="text"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-sm focus:outline-none focus:border-[#0e311d]"
              required
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Positions / Roles</label>
              <input
                type="text"
                value={formData.positions}
                onChange={(e) => setFormData({ ...formData, positions: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Deadline</label>
              <input
                type="text"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Location State</label>
              <select
                value={formData.location_state}
                onChange={(e) => setFormData({ ...formData, location_state: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d] cursor-pointer"
              >
                <option value="">Not set</option>
                <option value="Federal">Federal</option>
                <option value="Abia">Abia</option>
                <option value="Adamawa">Adamawa</option>
                <option value="Akwa Ibom">Akwa Ibom</option>
                <option value="Anambra">Anambra</option>
                <option value="Bauchi">Bauchi</option>
                <option value="Bayelsa">Bayelsa</option>
                <option value="Benue">Benue</option>
                <option value="Borno">Borno</option>
                <option value="Cross River">Cross River</option>
                <option value="Delta">Delta</option>
                <option value="Ebonyi">Ebonyi</option>
                <option value="Edo">Edo</option>
                <option value="Ekiti">Ekiti</option>
                <option value="Enugu">Enugu</option>
                <option value="Federal Capital Territory">Federal Capital Territory</option>
                <option value="Gombe">Gombe</option>
                <option value="Imo">Imo</option>
                <option value="Jigawa">Jigawa</option>
                <option value="Kaduna">Kaduna</option>
                <option value="Kano">Kano</option>
                <option value="Katsina">Katsina</option>
                <option value="Kebbi">Kebbi</option>
                <option value="Kogi">Kogi</option>
                <option value="Kwara">Kwara</option>
                <option value="Lagos">Lagos</option>
                <option value="Nasarawa">Nasarawa</option>
                <option value="Niger">Niger</option>
                <option value="Ogun">Ogun</option>
                <option value="Ondo">Ondo</option>
                <option value="Osun">Osun</option>
                <option value="Oyo">Oyo</option>
                <option value="Plateau">Plateau</option>
                <option value="Rivers">Rivers</option>
                <option value="Sokoto">Sokoto</option>
                <option value="Taraba">Taraba</option>
                <option value="Yobe">Yobe</option>
                <option value="Zamfara">Zamfara</option>
              </select>
              <p className="text-[11px] text-muted-foreground">
                Where the job is based. "Federal" only when the advert truly has no state.
              </p>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Location</label>
              <input
                type="text"
                value={formData.location}
                onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                placeholder="e.g. Arochukwu, Abia State"
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Structured description (## headings, - bullets, 1. steps, &gt; warning)</label>
            <textarea
              rows={10}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="Two or three sentences about this recruitment, written from the official advert."
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
            />
          </div>

          </>)}
          {formStep === 1 && (<>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d] cursor-pointer"
              >
                <option value="PENDING">PENDING</option>
                <option value="APPROVED">APPROVED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="HELD">HELD</option>
                <option value="SUPERSEDED">SUPERSEDED</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Trust Score (0 - 100)</label>
              <input
                type="number"
                min="0"
                max="100"
                value={formData.trust_score}
                onChange={(e) => setFormData({ ...formData, trust_score: parseInt(e.target.value) || 0 })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-mono text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Event Category</label>
            <select
              value={formData.event_type}
              onChange={(e) => setFormData({ ...formData, event_type: e.target.value })}
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d] cursor-pointer"
            >
              <option value="RECRUITMENT_OPEN">Recruitment Open</option>
              <option value="DEADLINE_EXTENDED">Deadline Extended</option>
              <option value="SHORTLIST_PUBLISHED">Shortlist Published</option>
              <option value="RECRUITMENT_CLOSED">Recruitment Closed</option>
              <option value="BROADCAST">Official Broadcast</option>
              <option value="OTHER">General Update</option>
            </select>
            <p className="text-[11px] text-muted-foreground">
              Choose "Recruitment Closed" to show the CLOSED badge on the public job page and listings.
              The alert stays published, its workflow Status above does not change.
            </p>
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Official Source URL</label>
            <input
              type="url"
              value={formData.source_url}
              onChange={(e) => setFormData({ ...formData, source_url: e.target.value })}
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-mono text-xs focus:outline-none focus:border-[#0e311d]"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Requirements Extracted</label>
            <textarea
              rows={3}
              value={formData.requirements}
              onChange={(e) => setFormData({ ...formData, requirements: e.target.value })}
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Positions summary (short)</label>
              <input type="text" value={formData.positions_summary}
                onChange={(e) => setFormData({ ...formData, positions_summary: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Apply URL (if different)</label>
              <input type="url" value={formData.apply_url}
                onChange={(e) => setFormData({ ...formData, apply_url: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-mono text-xs focus:outline-none focus:border-[#0e311d]" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Advert published date</label>
              <input type="date" value={formData.original_published_date}
                onChange={(e) => setFormData({ ...formData, original_published_date: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]" />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Real closing date</label>
              <input type="date" value={formData.closing_date}
                onChange={(e) => setFormData({ ...formData, closing_date: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]" />
              <p className="text-[11px] text-muted-foreground">
                From the advert itself. Leave blank when no exact date is stated.
              </p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="edit-alert-seo-title" className="font-semibold text-muted-foreground block">
                SEO Title (optional)
              </label>
              <input
                id="edit-alert-seo-title"
                type="text"
                maxLength={180}
                value={formData.seo_title}
                onChange={(e) => setFormData({ ...formData, seo_title: e.target.value })}
                placeholder="Overrides <title> / og:title on the public job page (max 180 chars)"
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label htmlFor="edit-alert-seo-description" className="font-semibold text-muted-foreground block">
                SEO Description (optional)
              </label>
              <textarea
                id="edit-alert-seo-description"
                rows={2}
                maxLength={320}
                value={formData.seo_description}
                onChange={(e) => setFormData({ ...formData, seo_description: e.target.value })}
                placeholder="Overrides meta description / og:description (max 320 chars; em dashes disallowed)"
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
              />
            </div>
          </div>

          </>)}
          {formStep === 2 && (<>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Title</dt><dd>{formData.title || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Status</dt><dd>{formData.status}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Closing date</dt><dd>{formData.closing_date || formData.deadline || "Not entered"}</dd></div>
            <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Official source</dt><dd className="break-all">{formData.source_url || "Not entered"}</dd></div>
          </dl>
          <ImageUpload
            kind="cover"
            label="Cover image"
            currentUrl={alert.cover_image}
            onChange={setCoverDataUrl}
            hint="Clean flat illustration, Nigerian people, white background, emerald accent, no text or logos."
          />

          <div className="space-y-1">
            <label className="font-semibold text-muted-foreground block">Admin Audit Notes</label>
            <textarea
              rows={2}
              value={formData.admin_notes}
              onChange={(e) => setFormData({ ...formData, admin_notes: e.target.value })}
              className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d] font-mono"
              placeholder="Notes detailing edits or verification rationale..."
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Verification Evidence Notes</label>
              <textarea
                rows={2}
                value={formData.evidence_notes}
                onChange={(e) => setFormData({ ...formData, evidence_notes: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
                placeholder="Official gazette reference, portal link check..."
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-muted-foreground block">Source Evidence Snapshot / Reference</label>
              <textarea
                rows={2}
                value={formData.evidence_snapshot}
                onChange={(e) => setFormData({ ...formData, evidence_snapshot: e.target.value })}
                className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-mono text-[11px] focus:outline-none focus:border-[#0e311d]"
                placeholder="Verbatim notice quote or archive snapshot..."
              />
            </div>
          </div>

          {/* Trust Score Breakdown & Publication Checklist */}
          <div className="rounded-[8px] border border-border bg-muted/20 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-foreground flex items-center gap-1.5">
                <ClipboardCheck className="size-4 text-primary" />
                Trust Breakdown &amp; Publication Checklist
              </span>
              {loadingChecklist ? (
                <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                  <Loader2 className="size-3 animate-spin" /> Checking…
                </span>
              ) : checklist ? (
                <span
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-bold border",
                    checklist.canPublish
                      ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
                  )}
                >
                  {checklist.canPublish ? "Ready to Publish" : `${checklist.blockers.length} Blocker(s)`}
                </span>
              ) : null}
            </div>

            {reviewerGate && !reviewerGate.allowed ? (
              <div className="rounded bg-destructive/10 border border-destructive/30 px-2.5 py-2 text-[11px] text-destructive">
                {reviewerGate.reason}
              </div>
            ) : null}

            {checklist ? (
              <div className="space-y-2">
                <div className="text-[11px] text-muted-foreground">
                  Trust Breakdown: <strong className="text-foreground">{checklist.trustBreakdown.computedScore}/100</strong> computed vs{" "}
                  <strong className="text-foreground">{checklist.trustBreakdown.storedScore}/100</strong> stored (Verified badge floor: {checklist.trustBreakdown.verifiedThreshold}).
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                  {checklist.items.map((item) => (
                    <li
                      key={item.key}
                      title={item.detail}
                      className={cn(
                        "flex items-start gap-1.5 px-2 py-1 rounded border",
                        item.passed
                          ? "bg-emerald-500/5 border-emerald-500/20 text-foreground"
                          : item.severity === "blocker"
                            ? "bg-destructive/5 border-destructive/20 text-destructive"
                            : "bg-amber-500/5 border-amber-500/20 text-amber-800 dark:text-amber-300",
                      )}
                    >
                      <span>{item.passed ? "✓" : item.severity === "blocker" ? "✕" : "!"}</span>
                      <span className="truncate">{item.label}</span>
                    </li>
                  ))}
                </ul>
                {isSuperAdmin && checklist.coverMissingWithExceptionAllowed && (
                  <div className="rounded border border-amber-500/30 bg-amber-500/5 p-2.5 space-y-2">
                    <label className="flex items-center gap-2 font-semibold text-foreground cursor-pointer">
                      <input
                        type="checkbox"
                        checked={coverExceptionChecked}
                        onChange={(e) => setCoverExceptionChecked(e.target.checked)}
                        className="rounded accent-[#0a5c38]"
                      />
                      <span>Log Super Admin Cover Exception (requires reason &ge; 10 chars)</span>
                    </label>
                    {coverExceptionChecked && (
                      <input
                        type="text"
                        value={exceptionReason}
                        onChange={(e) => setExceptionReason(e.target.value)}
                        placeholder="Why a cover image exception is permitted for this emergency notice..."
                        className="w-full bg-background border border-border rounded px-2.5 py-1.5 text-xs text-foreground"
                      />
                    )}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          </>)}
          <div className={`flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-border ${formStep === 2 ? "" : "hidden"}`}>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-border rounded-[6px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSubmitForReview()}
              disabled={submittingReview || saving || publishing}
              className="px-3.5 py-2 border border-border rounded-[6px] hover:bg-muted text-foreground text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {submittingReview ? "Submitting…" : "Submit for Review"}
            </button>
            <button
              type="button"
              onClick={() => void handleDryRunPublish()}
              disabled={publishing || saving}
              className="px-3.5 py-2 border border-border rounded-[6px] hover:bg-muted text-foreground text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Dry Run
            </button>
            <button
              type="button"
              onClick={() => setConfirmPublishOpen(true)}
              disabled={publishing || saving || Boolean(reviewerGate && !reviewerGate.allowed)}
              className="px-4 py-2 bg-[#0a5c38] hover:opacity-90 text-white dark:bg-[#3fb68e] dark:text-[#0c1015] font-semibold rounded-[6px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Publish + Telegram
            </button>
          </div>
          <FormStepFooter currentStep={formStep} totalSteps={ALERT_EDIT_STEPS.length} onBack={() => { setFormStep((value) => Math.max(0, value - 1)); setFormStepError(""); }} onNext={goNextAlertStep} submitLabel="Save Changes" submitting={saving} />
        </form>
        {confirmPublishOpen && (
          <ConfirmDialog
            title={`Publish Alert #${alert.id} Live?`}
            variant="primary"
            confirmLabel="Confirm Publish + Telegram"
            subtitle="Saves edits, verifies publication gates, notifies matching subscribers, and sends @RecruitmentAlertch broadcast"
            description={
              checklist && !checklist.canPublish
                ? `Warning: ${checklist.blockers.length} publish blocker(s) currently reported (${checklist.blockers[0]}). Saving changes before confirming may be required.`
                : "All required publication gates passed. Proceed to publish live and broadcast to @RecruitmentAlertch?"
            }
            onConfirm={handlePublish}
            onClose={() => setConfirmPublishOpen(false)}
          />
        )}
    </AccessibleModal>
  );
}

// ─── Delete Alert Post Confirm Modal ─────────────────────────────────────────────

function DeleteAlertConfirmModal({
  alert,
  onClose,
  onDeleted,
}: {
  alert: AdminAlert;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await adminApi.deleteAlert(alert.id);
      toast.success(`Alert #${alert.id} permanently deleted.`);
      onDeleted();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete alert.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title={`Delete Alert Post #${alert.id}?`}
      description="This action cannot be undone."
      maxWidth="max-w-md"
    >
      <div className="space-y-4 text-foreground font-sans pt-1">
        <div className="flex items-center gap-3 text-destructive">
          <div className="p-2 bg-destructive/10 rounded-full border border-destructive/20">
            <Trash2 className="h-5 w-5" />
          </div>
          <p className="text-xs text-muted-foreground">
            Permanently removes this alert and its associated notifications and cover media.
          </p>
        </div>

        <div className="bg-muted/50 p-3 rounded-[6px] border border-border text-xs space-y-1">
          <div className="font-semibold text-foreground">{alert.title}</div>
          <div className="text-muted-foreground font-mono">
            Agency: {alert.agency_acronym || alert.agency?.acronym || "N/A"}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-border rounded-[6px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="px-5 py-2 bg-destructive hover:bg-destructive/90 text-white font-semibold rounded-[6px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Delete Permanently"}
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
}

// ─── Broadcast Announcement Modal ────────────────────────────────────────────────

function BroadcastModal({ onClose }: { onClose: () => void }) {
  const [subject, setSubject] = useState("📢 RecruitmentAlert Announcement");
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      toast.error("Please enter a message text before sending.");
      return;
    }
    setSending(true);
    try {
      await adminApi.sendBroadcast(text.trim(), subject.trim());
      toast.success("Broadcast posted to the Telegram channel.");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to send broadcast.");
    } finally {
      setSending(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title="Send Telegram Channel Broadcast"
      description="Post a verified announcement directly to the official RecruitmentAlert Telegram channel."
      maxWidth="max-w-4xl"
    >
      <div className="space-y-4 text-foreground font-sans pt-1">
        <p className="text-xs text-muted-foreground font-sans">
          This message will be posted immediately to the official <span className="text-foreground font-medium">RecruitmentAlert Telegram channel</span>.
        </p>

        <form onSubmit={handleSend} className="space-y-4 text-xs font-sans">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Left Column: Input Form */}
            <div className="space-y-4">
              <div className="space-y-1">
                <label htmlFor="broadcast-subject" className="font-semibold text-muted-foreground block">Subject / Heading (optional)</label>
                <input
                  id="broadcast-subject"
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="w-full bg-background border border-border rounded-[6px] p-2.5 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d]"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="broadcast-message" className="font-semibold text-muted-foreground block">Broadcast Message Content</label>
                <textarea
                  id="broadcast-message"
                  rows={8}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write your recruitment alert announcement or update here..."
                  className="w-full bg-background border border-border rounded-[6px] p-3 text-foreground font-sans text-xs focus:outline-none focus:border-[#0e311d] leading-relaxed"
                  required
                />
              </div>
            </div>

            {/* Right Column: Live Chat & Message Preview */}
            <div className="space-y-3 bg-muted/40 border border-border rounded-[8px] p-4 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-border pb-2 mb-3">
                  <span className="font-bold text-xs uppercase tracking-wider text-muted-foreground">Live Message Preview</span>
                  <span className="px-2.5 py-1 rounded-[4px] bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0c1015] text-[11px] font-semibold">
                    Telegram Channel
                  </span>
                </div>

                <div className="bg-[#17212b] border border-[#242f3d] text-[#f5f5f5] rounded-lg p-4 space-y-3 font-sans shadow-inner text-xs">
                  <div className="flex items-center gap-2 border-b border-[#242f3d] pb-2 text-[11px] text-[#6c7883]">
                    <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                    <span className="font-semibold text-[#8799a7]">RecruitmentAlert</span>
                    <span className="bg-blue-500/20 text-blue-400 text-[10px] px-1.5 py-0.5 rounded font-mono">channel</span>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-[#64b5f6] flex items-center gap-1">
                      {subject.trim() || "📢 Broadcast Preview"}
                    </div>
                    <div className="border-l-2 border-[#64b5f6] pl-3 py-1 bg-[#202b36]/60 rounded-r text-[#e1e1e1] whitespace-pre-wrap leading-relaxed text-xs">
                      {text.trim() || "Type your message on the left to see a live Telegram channel preview..."}
                    </div>
                    <div className="text-[11px] text-[#6c7883] pt-1">
                      ───────────────<br />
                      This broadcast will be posted to the RecruitmentAlert Telegram channel.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-border rounded-[6px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="px-5 py-2 bg-[#0e311d] hover:bg-[#0e311d]/90 text-white dark:bg-[#d3ab56] dark:hover:bg-[#d3ab56]/90 dark:text-[#0c1015] font-semibold rounded-[6px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Send className="h-3.5 w-3.5" /> Send Broadcast Now</>}
            </button>
          </div>
        </form>
      </div>
    </AccessibleModal>
  );
}

function BulkImportAlertsModal({
  onClose,
  onImported,
}: {
  onClose: () => void;
  onImported: () => void;
}) {
  const [format, setFormat] = useState<"csv" | "json">("csv");
  const [rawText, setRawText] = useState(
    "title,agency_id,source_url,closing_date,original_published_date,location_state,positions\n",
  );
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    total?: number;
    valid_count?: number;
    invalid_count?: number;
    rows?: Array<{
      index: number;
      valid: boolean;
      errors: string[];
      warnings: string[];
      normalized: Record<string, unknown>;
    }>;
  } | null>(null);

  const runDryRun = async () => {
    setBusy(true);
    try {
      const payload =
        format === "csv"
          ? { dry_run: true, format: "csv" as const, csv: rawText }
          : { dry_run: true, format: "json" as const, items: JSON.parse(rawText) };
      const res = await adminApi.importAlerts(payload);
      setPreview(res);
      toast.success(`Dry-run checked ${res.total ?? 0} row(s): ${res.valid_count ?? 0} valid, ${res.invalid_count ?? 0} invalid.`);
    } catch (err: any) {
      toast.error(err?.message || "Dry-run validation failed.");
    } finally {
      setBusy(false);
    }
  };

  const runApply = async () => {
    setBusy(true);
    try {
      const payload =
        format === "csv"
          ? { dry_run: false, format: "csv" as const, csv: rawText }
          : { dry_run: false, format: "json" as const, items: JSON.parse(rawText) };
      const res = await adminApi.importAlerts(payload);
      toast.success(`Imported ${res.imported_count ?? 0} job draft(s) as PENDING.`);
      onImported();
    } catch (err: any) {
      toast.error(err?.message || "Bulk import failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title="Bulk Import Job Drafts (Dry-Run First)"
      description="All imported rows enter as PENDING drafts for editorial verification and are never auto-published."
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setFormat("csv");
              setPreview(null);
            }}
            className={cn(
              "px-3 py-1.5 rounded-[6px] border font-semibold cursor-pointer",
              format === "csv" ? "bg-[#0e311d] text-white border-[#0e311d]" : "bg-background border-border text-muted-foreground",
            )}
          >
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setFormat("json");
              setPreview(null);
              if (rawText.startsWith("title,")) {
                setRawText('[\n  {\n    "title": "",\n    "agency_id": 1,\n    "source_url": "",\n    "closing_date": "2027-02-15",\n    "original_published_date": "2026-12-21"\n  }\n]');
              }
            }}
            className={cn(
              "px-3 py-1.5 rounded-[6px] border font-semibold cursor-pointer",
              format === "json" ? "bg-[#0e311d] text-white border-[#0e311d]" : "bg-background border-border text-muted-foreground",
            )}
          >
            JSON Array
          </button>
        </div>

        <textarea
          rows={8}
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setPreview(null);
          }}
          className="w-full p-3 rounded-[6px] border border-border bg-background font-mono text-[11px] text-foreground"
        />

        {preview && Array.isArray(preview.rows) && (
          <div className="rounded-[6px] border border-border bg-muted/20 p-3 space-y-2 max-h-56 overflow-y-auto">
            <div className="font-semibold text-foreground">
              Preview: {preview.valid_count}/{preview.total} valid row(s)
            </div>
            {preview.rows.map((r) => (
              <div
                key={r.index}
                className={cn(
                  "rounded border px-2.5 py-2 text-[11px]",
                  r.valid ? "border-emerald-500/30 bg-emerald-500/5" : "border-destructive/30 bg-destructive/5",
                )}
              >
                <div className="font-semibold">
                  Row #{r.index + 1}: {String(r.normalized.title || "(missing title)")} —{" "}
                  {r.valid ? "VALID (draft)" : "INVALID"}
                </div>
                {r.errors.length > 0 && (
                  <div className="text-destructive mt-0.5">Errors: {r.errors.join("; ")}</div>
                )}
                {r.warnings.length > 0 && (
                  <div className="text-amber-700 dark:text-amber-300 mt-0.5">Warnings: {r.warnings.join("; ")}</div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-2 rounded-[6px] border border-border bg-card font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={runDryRun}
            className="px-4 py-2 rounded-[6px] border border-primary text-primary font-semibold hover:bg-primary/5 disabled:opacity-50 cursor-pointer"
          >
            {busy ? "Validating..." : "Dry-Run Validate"}
          </button>
          <button
            type="button"
            disabled={busy || !preview || (preview.invalid_count ?? 1) > 0 || (preview.valid_count ?? 0) === 0}
            onClick={runApply}
            className="px-4 py-2 rounded-[6px] bg-[#0e311d] text-white font-semibold hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            Import Valid Rows as Drafts
          </button>
        </div>
      </div>
    </AccessibleModal>
  );
}
