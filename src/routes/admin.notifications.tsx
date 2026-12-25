import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  Share2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminAlert,
  type AdminNotificationDeliveryRecord,
  type AdminNotificationQueueStats,
  type AdminNotificationTemplateRecord,
  type AdminSocialDraftRecord,
  type AdminSocialDraftStats,
  type AdminTelegramQueueRecord,
  type AdminTelegramQueueStats,
} from "../lib/adminApi";
import { safeFormatDateTime } from "../lib/formatDate";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { cn } from "../lib/utils";

export const Route = createFileRoute("/admin/notifications")({
  component: AdminNotificationsSocialPage,
});

type ActiveTab = "notifications" | "telegram" | "social" | "templates";

const STATUS_BADGE: Record<string, string> = {
  queued: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  paused: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  sending: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  draft: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/20",
  approved: "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20",
  sent: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  posted: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  failed: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  dead_letter: "bg-red-600/15 text-red-700 dark:text-red-300 border-red-600/30",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  cancelled: "bg-zinc-500/10 text-zinc-500 dark:text-zinc-400 border-zinc-500/20",
  skipped_opt_out: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
};

const EMPTY_NOTIF_STATS: AdminNotificationQueueStats = {
  total: 0,
  queued: 0,
  paused: 0,
  sent: 0,
  failed: 0,
  deadLetter: 0,
  optedOut: 0,
};

const EMPTY_TG_STATS: AdminTelegramQueueStats = {
  draft: 0,
  approved: 0,
  sent: 0,
  failed: 0,
  cancelled: 0,
};

const EMPTY_SOCIAL_STATS: AdminSocialDraftStats = {
  draft: 0,
  approved: 0,
  posted: 0,
  rejected: 0,
};

function AdminNotificationsSocialPage() {
  const user = getAdminUser();
  const isElevatedAdmin = user?.role === "super_admin" || user?.role === "administrator";
  const hasPerm = (perm: string, fallback: boolean) =>
    user?.permissions ? user.permissions.includes(perm) : fallback;

  const canReadNotifs = hasPerm("notifications:read", user?.role !== "read_only");
  const canManageNotifs = hasPerm("notifications:manage", isElevatedAdmin);
  const canReadTelegram = hasPerm("telegram_queue:read", user?.role !== "read_only");
  const canDraftTelegram = hasPerm("telegram_queue:draft", user?.role !== "read_only");
  const canApproveTelegram = hasPerm("telegram_queue:approve", isElevatedAdmin);
  const canReadSocial = hasPerm("social_drafts:read", user?.role !== "read_only");
  const canDraftSocial = hasPerm("social_drafts:draft", user?.role !== "read_only");
  const canApproveSocial = hasPerm("social_drafts:approve", isElevatedAdmin);

  const [tab, setTab] = useState<ActiveTab>(
    canReadNotifs ? "notifications" : canReadTelegram ? "telegram" : "social",
  );
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState("");

  // Notifications state
  const [notifStats, setNotifStats] = useState<AdminNotificationQueueStats>(EMPTY_NOTIF_STATS);
  const [deliveries, setDeliveries] = useState<AdminNotificationDeliveryRecord[]>([]);
  const [posture, setPosture] = useState({
    resend_configured: false,
    email_digest_enabled: true,
    telegram_configured: false,
  });
  const [notifPage, setNotifPage] = useState(1);
  const [notifTotal, setNotifTotal] = useState(0);
  const [tgPage, setTgPage] = useState(1);
  const [tgTotal, setTgTotal] = useState(0);
  const [socialPage, setSocialPage] = useState(1);
  const [socialTotal, setSocialTotal] = useState(0);
  const [notifStatusFilter, setNotifStatusFilter] = useState("all");
  const [notifChannelFilter, setNotifChannelFilter] = useState("all");
  const [draining, setDraining] = useState(false);

  // Telegram Queue state
  const [tgStats, setTgStats] = useState<AdminTelegramQueueStats>(EMPTY_TG_STATS);
  const [tgItems, setTgItems] = useState<AdminTelegramQueueRecord[]>([]);
  const [tgStatusFilter, setTgStatusFilter] = useState("all");
  const [tgCreateAlertId, setTgCreateAlertId] = useState("");
  const [editingTg, setEditingTg] = useState<AdminTelegramQueueRecord | null>(null);
  const [editingTgText, setEditingTgText] = useState("");

  // Social Drafts state
  const [socialStats, setSocialStats] = useState<AdminSocialDraftStats>(EMPTY_SOCIAL_STATS);
  const [socialDrafts, setSocialDrafts] = useState<AdminSocialDraftRecord[]>([]);
  const [socialPlatformFilter, setSocialPlatformFilter] = useState("all");
  const [socialStatusFilter, setSocialStatusFilter] = useState("all");
  const [socialGenAlertId, setSocialGenAlertId] = useState("");
  const [editingSocial, setEditingSocial] = useState<AdminSocialDraftRecord | null>(null);
  const [editingSocialText, setEditingSocialText] = useState("");
  const [markingPosted, setMarkingPosted] = useState<AdminSocialDraftRecord | null>(null);
  const [postedUrlInput, setPostedUrlInput] = useState("");

  // Notification Templates state
  const [templates, setTemplates] = useState<AdminNotificationTemplateRecord[]>([]);
  const [editingTpl, setEditingTpl] = useState<AdminNotificationTemplateRecord | null>(null);
  const [tplSubject, setTplSubject] = useState("");
  const [tplBody, setTplBody] = useState("");
  const [tplPreviewOut, setTplPreviewOut] = useState<{ subject: string; body: string } | null>(null);

  // Approved alerts selector helper
  const [approvedAlerts, setApprovedAlerts] = useState<AdminAlert[]>([]);

  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    description: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [notifRes, tgRes, socialRes, alertsRes, tplRes] = await Promise.all([
        canReadNotifs
          ? adminApi.getNotificationQueue({
              status: notifStatusFilter,
              channel: notifChannelFilter,
              limit: 25,
              offset: (notifPage - 1) * 25,
            })
          : Promise.resolve({
              stats: EMPTY_NOTIF_STATS,
              deliveries: [] as AdminNotificationDeliveryRecord[],
              count: 0,
              limit: 25,
              offset: 0,
              posture: {
                resend_configured: false,
                email_digest_enabled: true,
                telegram_configured: false,
              },
            }),
        canReadTelegram
          ? adminApi.getTelegramQueue({ status: tgStatusFilter, limit: 25, offset: (tgPage - 1) * 25 })
          : Promise.resolve({
              stats: EMPTY_TG_STATS,
              items: [] as AdminTelegramQueueRecord[],
              count: 0,
              limit: 25,
              offset: 0,
              telegram_configured: false,
            }),
        canReadSocial
          ? adminApi.getSocialDrafts({
              platform: socialPlatformFilter,
              status: socialStatusFilter,
              limit: 25,
              offset: (socialPage - 1) * 25,
            })
          : Promise.resolve({
              stats: EMPTY_SOCIAL_STATS,
              drafts: [] as AdminSocialDraftRecord[],
              count: 0,
              limit: 25,
              offset: 0,
            }),
        adminApi.getAlerts({ status: "APPROVED", page: 1, page_size: 50 }).catch(() => ({ results: [] as AdminAlert[] })),
        canReadNotifs
          ? adminApi.getNotificationTemplates().catch(() => null)
          : Promise.resolve(null),
      ]);
      setNotifStats(notifRes.stats);
      setDeliveries(notifRes.deliveries);
      setNotifTotal(notifRes.count ?? notifRes.deliveries.length);
      setPosture(notifRes.posture);
      setTgStats(tgRes.stats);
      setTgItems(tgRes.items);
      setTgTotal(tgRes.count ?? tgRes.items.length);
      setSocialStats(socialRes.stats);
      setSocialDrafts(socialRes.drafts);
      setSocialTotal(socialRes.count ?? socialRes.drafts.length);
      setApprovedAlerts(alertsRes.results || []);
      if (tplRes) setTemplates(tplRes.templates);
      setLoadedOnce(true);
    } catch (err) {
      setError((err as { message?: string })?.message || "Failed to load notifications & social queues.");
    } finally {
      setLoading(false);
    }
  }, [canReadNotifs, canReadTelegram, canReadSocial, notifStatusFilter, notifChannelFilter, tgStatusFilter, socialPlatformFilter, socialStatusFilter, notifPage, tgPage, socialPage]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleDrainNotifications = async () => {
    if (!canManageNotifs) return;
    setDraining(true);
    try {
      const res = await adminApi.drainNotificationQueue({ limit: 50 });
      toast.success(res.detail);
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Drain failed.");
    } finally {
      setDraining(false);
    }
  };

  const handleCreateTgDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    const alertId = Number(tgCreateAlertId);
    if (!alertId) {
      toast.error("Select an approved alert first.");
      return;
    }
    try {
      const res = await adminApi.createTelegramDraft({ alert_id: alertId });
      toast.success(res.detail);
      setTgCreateAlertId("");
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Could not create Telegram draft.");
    }
  };

  const handleSaveTgDraftEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTg) return;
    try {
      await adminApi.updateTelegramDraft(editingTg.id, { message_text: editingTgText });
      toast.success("Telegram draft updated.");
      setEditingTg(null);
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Update failed.");
    }
  };

  const handleGenerateSocial = async (e: React.FormEvent) => {
    e.preventDefault();
    const alertId = Number(socialGenAlertId);
    if (!alertId) {
      toast.error("Select a verified alert first.");
      return;
    }
    try {
      const res = await adminApi.generateSocialDrafts({ alert_id: alertId });
      toast.success(res.detail);
      setSocialGenAlertId("");
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to generate social drafts.");
    }
  };

  const handleSaveSocialEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSocial) return;
    try {
      await adminApi.updateSocialDraft(editingSocial.id, { copy_text: editingSocialText });
      toast.success("Social draft updated.");
      setEditingSocial(null);
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Update failed.");
    }
  };

  const handleSubmitPostedUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!markingPosted) return;
    try {
      const res = await adminApi.markSocialDraftPosted(markingPosted.id, {
        posted_url: postedUrlInput,
      });
      toast.success(res.detail);
      setMarkingPosted(null);
      setPostedUrlInput("");
      await loadAll();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Could not record posted URL.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0e311d] dark:text-[#d3ab56] flex items-center gap-2">
            <Bell className="h-6 w-6" />
            Notifications &amp; Social Publishing
          </h1>
          <p className="text-sm text-muted-foreground font-sans">
            Subscriber delivery queue (with backoff &amp; dead-letter), moderated @RecruitmentAlertch queue, and human-approved social drafts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="px-3 py-2 bg-card border border-border rounded-[8px] text-xs font-semibold flex items-center gap-1.5 hover:bg-muted cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Refresh
          </button>
          {canManageNotifs && tab === "notifications" && (
            <button
              type="button"
              onClick={() => void handleDrainNotifications()}
              disabled={draining}
              className="px-3.5 py-2 bg-[#0e311d] text-white rounded-[8px] text-xs font-semibold flex items-center gap-1.5 hover:bg-[#0e311d]/90 cursor-pointer disabled:opacity-50"
            >
              {draining ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Drain Email Queue
            </button>
          )}
        </div>
      </div>

      {/* Environment Provider Posture (no secrets exposed) */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span
          className={cn(
            "px-2.5 py-1 rounded-full border font-semibold",
            posture.resend_configured
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
          )}
        >
          Resend Email: {!loadedOnce ? "Checking…" : posture.resend_configured ? "Configured (env)" : "Paused (RESEND_API_KEY unset)"}
        </span>
        <span
          className={cn(
            "px-2.5 py-1 rounded-full border font-semibold",
            posture.telegram_configured
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
              : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
          )}
        >
          Telegram Bot: {!loadedOnce ? "Checking…" : posture.telegram_configured ? "Configured (@RecruitmentAlertch)" : "Unconfigured (env)"}
        </span>
        <span className="px-2.5 py-1 rounded-full border border-border bg-card font-semibold text-muted-foreground">
          No Auto-Send / No Auto-Post Enforced
        </span>
      </div>

      {error && (
        <div className="p-3 rounded-[8px] border border-destructive/30 bg-destructive/10 text-xs text-destructive font-medium">
          {error}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        {canReadNotifs && (
          <button
            type="button"
            onClick={() => setTab("notifications")}
            className={cn(
              "min-h-[44px] sm:min-h-[36px] shrink-0 whitespace-nowrap px-4 py-2 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer",
              tab === "notifications" ? "bg-[#0e311d] text-white" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Bell className="h-3.5 w-3.5" />
            Notification Queue ({loadedOnce ? notifStats.total : "…"})
          </button>
        )}
        {canReadNotifs && (
          <button
            type="button"
            onClick={() => setTab("templates")}
            className={cn(
              "min-h-[44px] sm:min-h-[36px] shrink-0 whitespace-nowrap px-4 py-2 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer",
              tab === "templates" ? "bg-[#0e311d] text-white" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Edit3 className="h-3.5 w-3.5" />
            Templates ({loadedOnce ? templates.length : "…"})
          </button>
        )}
        {canReadTelegram && (
          <button
            type="button"
            onClick={() => setTab("telegram")}
            className={cn(
              "min-h-[44px] sm:min-h-[36px] shrink-0 whitespace-nowrap px-4 py-2 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer",
              tab === "telegram" ? "bg-[#0e311d] text-white" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Send className="h-3.5 w-3.5" />
            Telegram Queue ({loadedOnce ? tgStats.draft + tgStats.approved + tgStats.failed + tgStats.sent : "…"})
          </button>
        )}
        {canReadSocial && (
          <button
            type="button"
            onClick={() => setTab("social")}
            className={cn(
              "min-h-[44px] sm:min-h-[36px] shrink-0 whitespace-nowrap px-4 py-2 rounded-[6px] text-xs font-semibold flex items-center gap-1.5 cursor-pointer",
              tab === "social" ? "bg-[#0e311d] text-white" : "text-muted-foreground hover:bg-muted",
            )}
          >
            <Share2 className="h-3.5 w-3.5" />
            Social Drafts ({loadedOnce ? socialStats.draft + socialStats.approved + socialStats.posted : "…"})
          </button>
        )}
      </div>

      {!canReadNotifs && !canReadTelegram && !canReadSocial && (
        <div className="p-6 rounded-[8px] border border-border bg-card text-center text-xs text-muted-foreground">
          You do not have permission to view notification queues, Telegram queues, or social drafts.
        </div>
      )}

      {/* TAB 1: NOTIFICATIONS QUEUE */}
      {canReadNotifs && tab === "notifications" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              ["Queued", notifStats.queued, "text-sky-600 dark:text-sky-400"],
              ["Paused (No Key)", notifStats.paused, "text-amber-600 dark:text-amber-400"],
              ["Sent", notifStats.sent, "text-emerald-600 dark:text-emerald-400"],
              ["Failed (Retry)", notifStats.failed, "text-rose-600 dark:text-rose-400"],
              ["Dead-Letter", notifStats.deadLetter, "text-red-700 dark:text-red-400"],
              ["Opted Out", notifStats.optedOut, "text-muted-foreground"],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="bg-card border border-border rounded-[8px] p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
                <div className={cn("text-xl font-bold mt-0.5", cls)}>{loadedOnce ? val : "…"}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={notifChannelFilter}
              onChange={(e) => { setNotifChannelFilter(e.target.value); setNotifPage(1); }}
              className="px-3 py-1.5 bg-card border border-border rounded-[6px] text-xs"
            >
              <option value="all">All Channels</option>
              <option value="in_app">In-App</option>
              <option value="email">Email (Resend)</option>
            </select>
            <select
              value={notifStatusFilter}
              onChange={(e) => { setNotifStatusFilter(e.target.value); setNotifPage(1); }}
              className="px-3 py-1.5 bg-card border border-border rounded-[6px] text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="queued">Queued</option>
              <option value="paused">Paused</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="dead_letter">Dead-Letter</option>
              <option value="skipped_opt_out">Opted Out</option>
            </select>
          </div>

          <AdminTableScrollContainer>
            <table className="w-full min-w-[1024px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[11px]">
                  <th className="p-3">ID</th>
                  <th className="p-3">Channel</th>
                  <th className="p-3">Recipient</th>
                  <th className="p-3">Alert / Match</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Attempts</th>
                  <th className="p-3">Next Retry / Detail</th>
                  <th className={cn("p-3 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {deliveries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-muted-foreground">
                      No notification deliveries match the selected filters.
                    </td>
                  </tr>
                ) : (
                  deliveries.map((d) => (
                    <tr key={d.id} className="hover:bg-muted/20">
                      <td className="p-3 font-mono text-muted-foreground">#{d.id}</td>
                      <td className="p-3 font-semibold uppercase">{d.channel}</td>
                      <td className="p-3 font-mono">{d.email || d.recipient_key}</td>
                      <td className="p-3 max-w-[240px]">
                        <div className="font-semibold truncate">{d.alert_title || `Alert #${d.alert_id}`}</div>
                        <div className="text-[11px] text-muted-foreground truncate">{d.match_reasons_json}</div>
                      </td>
                      <td className="p-3">
                        <span className={cn("px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase", STATUS_BADGE[d.status] || "")}>
                          {d.status}
                        </span>
                      </td>
                      <td className="p-3 font-mono">
                        {d.attempts}/{d.max_attempts}
                      </td>
                      <td className="p-3 max-w-[260px] text-[11px] text-muted-foreground">
                        {d.last_error || d.detail || "-"}
                        {d.next_retry_at ? <div className="font-mono mt-0.5">Retry: {safeFormatDateTime(d.next_retry_at)}</div> : null}
                      </td>
                      <td className={cn("whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                        {canManageNotifs && (d.status === "failed" || d.status === "dead_letter" || d.status === "paused") ? (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDialog({
                                title: `Re-queue delivery #${d.id}?`,
                                description: `Reset delivery #${d.id} (${d.recipient_key}) to queued so the worker can retry sending.`,
                                onConfirm: async () => {
                                  await adminApi.retryNotificationDelivery(d.id);
                                  toast.success(`Delivery #${d.id} queued for retry.`);
                                  await loadAll();
                                },
                              })
                            }
                            className="min-h-[44px] sm:min-h-[32px] px-2.5 py-1 rounded border border-border bg-card hover:bg-muted text-xs sm:text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" />
                            Retry
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">-</span>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </AdminTableScrollContainer>
          <Pagination label="Notification queue pagination" itemLabel="deliveries" page={notifPage} total={notifTotal} pageSize={25} onPageChange={setNotifPage} disabled={loading} />
        </div>
      )}

      {/* TAB 2: TELEGRAM QUEUE */}
      {canReadTelegram && tab === "telegram" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
            {[
              ["Drafts", tgStats.draft, "text-foreground"],
              ["Approved", tgStats.approved, "text-sky-600 dark:text-sky-400"],
              ["Sent", tgStats.sent, "text-emerald-600 dark:text-emerald-400"],
              ["Failed (Retry)", tgStats.failed, "text-rose-600 dark:text-rose-400"],
              ["Cancelled", tgStats.cancelled, "text-muted-foreground"],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="bg-card border border-border rounded-[8px] p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
                <div className={cn("text-xl font-bold mt-0.5", cls)}>{val}</div>
              </div>
            ))}
          </div>

          {canDraftTelegram && (
            <form onSubmit={handleCreateTgDraft} className="bg-card border border-border rounded-[8px] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1 space-y-1">
                <label className="text-xs font-semibold text-foreground block">
                  Create @RecruitmentAlertch Draft (requires approved alert with live cover)
                </label>
                <select
                  value={tgCreateAlertId}
                  onChange={(e) => setTgCreateAlertId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-xs"
                >
                  <option value="">Select approved alert…</option>
                  {approvedAlerts.map((a) => (
                    <option key={a.id} value={a.id}>
                      #{a.id} - {a.title} ({a.cover_image ? "Cover OK" : "No Cover"})
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0e311d] text-white rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Telegram Draft
              </button>
            </form>
          )}

          <div className="flex items-center gap-2">
            <select
              value={tgStatusFilter}
              onChange={(e) => { setTgStatusFilter(e.target.value); setTgPage(1); }}
              className="px-3 py-1.5 bg-card border border-border rounded-[6px] text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Drafts</option>
              <option value="approved">Approved</option>
              <option value="sent">Sent</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <AdminTableScrollContainer>
            <table className="w-full min-w-[1024px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[11px]">
                  <th className="p-3">ID</th>
                  <th className="p-3">Alert &amp; Link</th>
                  <th className="p-3">Cover Gate</th>
                  <th className="p-3">Message Preview</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Audit</th>
                  <th className={cn("p-3 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tgItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      No Telegram queue items yet.
                    </td>
                  </tr>
                ) : (
                  tgItems.map((item) => (
                    <tr key={item.id} className="hover:bg-muted/20">
                      <td className="p-3 font-mono text-muted-foreground">#{item.id}</td>
                      <td className="p-3 max-w-[210px]">
                        <div className="font-semibold truncate">{item.alert_title || `Alert #${item.alert_id}`}</div>
                        <div className="text-[11px] text-primary font-mono truncate">{item.target_url}</div>
                      </td>
                      <td className="p-3">
                        {item.cover_image_url ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">Cover attached</span>
                        ) : (
                          <span className="text-destructive font-semibold">Missing cover</span>
                        )}
                      </td>
                      <td className="p-3 max-w-[260px]">
                        <p className="line-clamp-3 whitespace-pre-wrap text-[11px] text-muted-foreground">{item.message_text}</p>
                      </td>
                      <td className="p-3">
                        <span className={cn("px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase", STATUS_BADGE[item.status] || "")}>
                          {item.status}
                        </span>
                        {item.last_error ? <div className="text-[10px] text-destructive mt-1">{item.last_error}</div> : null}
                      </td>
                      <td className="p-3 text-[11px] text-muted-foreground">
                        <div>Draft: {item.created_by || "-"}</div>
                        {item.approved_by ? <div>Approved: {item.approved_by}</div> : null}
                        {item.telegram_message_id ? <div>Msg #{item.telegram_message_id}</div> : null}
                      </td>
                      <td className={cn("p-3 whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                        <div className="flex flex-wrap gap-1.5">
                          {canDraftTelegram && item.status !== "sent" && item.status !== "cancelled" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTg(item);
                                setEditingTgText(item.message_text);
                              }}
                              className="px-2 py-1 rounded border border-border bg-card hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          {canApproveTelegram && item.status === "draft" && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `Approve Telegram draft #${item.id}?`,
                                  description: `Approves this @RecruitmentAlertch message after verifying cover-live & job-page link rules. It will NOT auto-send until you click Send.`,
                                  onConfirm: async () => {
                                    await adminApi.approveTelegramDraft(item.id);
                                    toast.success(`Telegram draft #${item.id} approved.`);
                                    await loadAll();
                                  },
                                })
                              }
                              className="px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ShieldCheck className="h-3 w-3" />
                              Approve
                            </button>
                          )}
                          {canApproveTelegram && (item.status === "approved" || item.status === "failed") && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDialog({
                                  title: `${item.status === "failed" ? "Retry" : "Send"} Telegram broadcast #${item.id}?`,
                                  description: `Posts this approved alert message to @RecruitmentAlertch with idempotency key ${item.idempotency_key}.`,
                                  onConfirm: async () => {
                                    const res =
                                      item.status === "failed"
                                        ? await adminApi.retryTelegramQueueItem(item.id)
                                        : await adminApi.sendTelegramQueueItem(item.id);
                                    toast.success(res.detail);
                                    await loadAll();
                                  },
                                })
                              }
                              className="px-2 py-1 rounded bg-[#0e311d] text-white hover:bg-[#0e311d]/90 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Send className="h-3 w-3" />
                              {item.status === "failed" ? "Retry Send" : "Send Now"}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </AdminTableScrollContainer>
          <Pagination label="Telegram queue pagination" itemLabel="Telegram items" page={tgPage} total={tgTotal} pageSize={25} onPageChange={setTgPage} disabled={loading} />
        </div>
      )}

      {/* TAB 3: SOCIAL DRAFTS */}
      {canReadSocial && tab === "social" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ["Drafts", socialStats.draft, "text-foreground"],
              ["Approved", socialStats.approved, "text-sky-600 dark:text-sky-400"],
              ["Posted (Recorded)", socialStats.posted, "text-emerald-600 dark:text-emerald-400"],
              ["Rejected", socialStats.rejected, "text-rose-600 dark:text-rose-400"],
            ].map(([label, val, cls]) => (
              <div key={String(label)} className="bg-card border border-border rounded-[8px] p-3">
                <div className="text-[11px] font-semibold text-muted-foreground">{label}</div>
                <div className={cn("text-xl font-bold mt-0.5", cls)}>{val}</div>
              </div>
            ))}
          </div>

          {canDraftSocial && (
            <form onSubmit={handleGenerateSocial} className="bg-card border border-border rounded-[8px] p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
              <div className="flex-1 space-y-1">
                <label className="text-xs font-semibold text-foreground block">
                  Generate Facebook / LinkedIn / X Drafts (verified alerts only; never auto-posts)
                </label>
                <select
                  value={socialGenAlertId}
                  onChange={(e) => setSocialGenAlertId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-xs"
                >
                  <option value="">Select verified alert…</option>
                  {approvedAlerts.map((a) => (
                    <option key={a.id} value={a.id}>
                      #{a.id} - {a.title} (Trust {a.trust_score}%)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 bg-[#0e311d] text-white rounded-[6px] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Generate FB / LI / X Drafts
              </button>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={socialPlatformFilter}
              onChange={(e) => { setSocialPlatformFilter(e.target.value); setSocialPage(1); }}
              className="px-3 py-1.5 bg-card border border-border rounded-[6px] text-xs"
            >
              <option value="all">All Platforms</option>
              <option value="facebook">Facebook</option>
              <option value="linkedin">LinkedIn</option>
              <option value="x">X (No Clickable Domain)</option>
            </select>
            <select
              value={socialStatusFilter}
              onChange={(e) => { setSocialStatusFilter(e.target.value); setSocialPage(1); }}
              className="px-3 py-1.5 bg-card border border-border rounded-[6px] text-xs"
            >
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="approved">Approved</option>
              <option value="posted">Posted</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <AdminTableScrollContainer>
            <table className="w-full min-w-[1024px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground uppercase text-[11px]">
                  <th className="p-3">ID</th>
                  <th className="p-3">Platform</th>
                  <th className="p-3">Alert</th>
                  <th className="p-3">Draft Copy</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Posted URL / Review</th>
                  <th className={cn("p-3 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {socialDrafts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      No social drafts match the filters.
                    </td>
                  </tr>
                ) : (
                  socialDrafts.map((d) => (
                    <tr key={d.id} className="hover:bg-muted/20">
                      <td className="p-3 font-mono text-muted-foreground">#{d.id}</td>
                      <td className="p-3 font-bold uppercase">{d.platform}</td>
                      <td className="p-3 max-w-[180px] font-semibold truncate">{d.alert_title || `Alert #${d.alert_id}`}</td>
                      <td className="p-3 max-w-[300px]">
                        <p className="whitespace-pre-wrap line-clamp-4 text-[11px] text-foreground">{d.copy_text}</p>
                      </td>
                      <td className="p-3">
                        <span className={cn("px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase", STATUS_BADGE[d.status] || "")}>
                          {d.status}
                        </span>
                      </td>
                      <td className="p-3 max-w-[200px] text-[11px]">
                        {d.posted_url ? (
                          <a
                            href={d.posted_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary hover:underline inline-flex items-center gap-1 break-all"
                          >
                            <span>View live post</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                          </a>
                        ) : d.rejection_reason ? (
                          <span className="text-destructive">{d.rejection_reason}</span>
                        ) : d.approved_by ? (
                          <span className="text-muted-foreground">Approved by {d.approved_by}</span>
                        ) : (
                          <span className="text-muted-foreground">Draft by {d.created_by || "-"}</span>
                        )}
                      </td>
                      <td className={cn("p-3 whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                        <div className="flex flex-wrap gap-1.5">
                          {canDraftSocial && d.status !== "posted" && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSocial(d);
                                setEditingSocialText(d.copy_text);
                              }}
                              className="px-2 py-1 rounded border border-border bg-card hover:bg-muted text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Edit
                            </button>
                          )}
                          {canApproveSocial && d.status === "draft" && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Approve ${d.platform.toUpperCase()} draft #${d.id}?`,
                                    description: "Confirms verified copy rules (no em dash, no X clickable domains) and unlocks manual posting.",
                                    onConfirm: async () => {
                                      await adminApi.approveSocialDraft(d.id);
                                      toast.success(`Social draft #${d.id} approved.`);
                                      await loadAll();
                                    },
                                  })
                                }
                                className="px-2 py-1 rounded bg-sky-600 text-white hover:bg-sky-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDialog({
                                    title: `Reject social draft #${d.id}?`,
                                    description: "Marks this draft as rejected for revision.",
                                    onConfirm: async () => {
                                      await adminApi.rejectSocialDraft(d.id, { reason: "Needs editorial revision" });
                                      toast.success(`Social draft #${d.id} rejected.`);
                                      await loadAll();
                                    },
                                  })
                                }
                                className="px-2 py-1 rounded border border-destructive/30 text-destructive hover:bg-destructive/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="h-3 w-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {canApproveSocial && d.status === "approved" && (
                            <button
                              type="button"
                              onClick={() => {
                                setMarkingPosted(d);
                                setPostedUrlInput("");
                              }}
                              className="px-2 py-1 rounded bg-[#0e311d] text-white hover:bg-[#0e311d]/90 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <ExternalLink className="h-3 w-3" />
                              Record Posted URL
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </AdminTableScrollContainer>
          <Pagination label="Social drafts pagination" itemLabel="social drafts" page={socialPage} total={socialTotal} pageSize={25} onPageChange={setSocialPage} disabled={loading} />
        </div>
      )}

      {/* Edit Telegram Draft Modal */}
      <AccessibleModal
        isOpen={Boolean(editingTg)}
        onClose={() => setEditingTg(null)}
        title={`Edit Telegram Draft #${editingTg?.id ?? ""}`}
      >
        <form onSubmit={handleSaveTgDraftEdit} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Channel locked to <strong>@RecruitmentAlertch</strong>. Must link to{" "}
            <code className="text-foreground">{editingTg?.target_url}</code> and contain no external URLs or em dashes.
          </p>
          <textarea
            rows={7}
            value={editingTgText}
            onChange={(e) => setEditingTgText(e.target.value)}
            className="w-full p-3 bg-background border border-border rounded-[6px] text-xs font-sans"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingTg(null)}
              className="px-3 py-1.5 border border-border rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-[#0e311d] text-white rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Save Draft
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Edit Social Draft Modal */}
      <AccessibleModal
        isOpen={Boolean(editingSocial)}
        onClose={() => setEditingSocial(null)}
        title={`Edit ${editingSocial?.platform?.toUpperCase() ?? ""} Draft #${editingSocial?.id ?? ""}`}
      >
        <form onSubmit={handleSaveSocialEdit} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            {editingSocial?.platform === "x"
              ? `X rules: max 280 chars (${editingSocialText.length}/280), NO clickable links/domains, NO em dashes.`
              : "Rules: verified job copy only, NO em dashes, links only to recruitmentalert.com.ng."}
          </p>
          <textarea
            rows={6}
            value={editingSocialText}
            onChange={(e) => setEditingSocialText(e.target.value)}
            className="w-full p-3 bg-background border border-border rounded-[6px] text-xs font-sans"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingSocial(null)}
              className="px-3 py-1.5 border border-border rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-[#0e311d] text-white rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Save Draft
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Mark Social Draft Posted Modal */}
      <AccessibleModal
        isOpen={Boolean(markingPosted)}
        onClose={() => setMarkingPosted(null)}
        title={`Record Live ${markingPosted?.platform?.toUpperCase() ?? ""} Post URL`}
      >
        <form onSubmit={handleSubmitPostedUrl} className="space-y-4">
          <p className="text-xs text-muted-foreground">
            Paste the live https:// URL after publishing manually on {markingPosted?.platform}.
          </p>
          <input
            type="url"
            required
            placeholder={`https://${markingPosted?.platform === "x" ? "x.com" : `${markingPosted?.platform}.com`}/...`}
            value={postedUrlInput}
            onChange={(e) => setPostedUrlInput(e.target.value)}
            className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setMarkingPosted(null)}
              className="px-3 py-1.5 border border-border rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-[#0e311d] text-white rounded-[6px] text-xs font-semibold cursor-pointer"
            >
              Save Posted URL
            </button>
          </div>
        </form>
      </AccessibleModal>

      {tab === "templates" && canReadNotifs && (
        <div className="grid gap-4 md:grid-cols-2">
          {templates.map((tpl) => (
            <div key={tpl.template_key} className="rounded-xl border border-border bg-card p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{tpl.name}</div>
                  <div className="font-mono text-[11px] text-muted-foreground">
                    {tpl.channel} · {tpl.template_key}
                  </div>
                </div>
                {canManageNotifs && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTpl(tpl);
                      setTplSubject(tpl.subject_template);
                      setTplBody(tpl.body_template);
                      setTplPreviewOut(null);
                    }}
                    className="px-2.5 py-1 rounded border border-border hover:bg-muted font-semibold cursor-pointer"
                  >
                    Edit &amp; Preview
                  </button>
                )}
              </div>
              {tpl.subject_template && (
                <div className="font-medium text-foreground">Subject: {tpl.subject_template}</div>
              )}
              <pre className="whitespace-pre-wrap rounded-lg bg-muted/60 p-2.5 font-sans text-[11px] text-muted-foreground">
                {tpl.body_template}
              </pre>
            </div>
          ))}
        </div>
      )}

      {/* Edit Notification Template Modal */}
      <AccessibleModal
        isOpen={Boolean(editingTpl)}
        onClose={() => setEditingTpl(null)}
        title={`Edit Template: ${editingTpl?.name || ""}`}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editingTpl) return;
            try {
              await adminApi.updateNotificationTemplate(editingTpl.template_key, {
                subject_template: tplSubject,
                body_template: tplBody,
              });
              toast.success("Notification template saved.");
              setEditingTpl(null);
              await loadAll();
            } catch (err) {
              toast.error((err as { message?: string })?.message || "Save failed.");
            }
          }}
          className="space-y-3 text-xs"
        >
          <p className="text-muted-foreground">
            Available variables: <code>{"{{job_title}}"}</code>, <code>{"{{agency_name}}"}</code>, <code>{"{{closing_date}}"}</code>, <code>{"{{job_url}}"}</code>
          </p>
          <div>
            <label className="block font-semibold mb-1">Subject Template</label>
            <input
              type="text"
              value={tplSubject}
              onChange={(e) => setTplSubject(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Body Template</label>
            <textarea
              rows={5}
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
            />
          </div>
          {tplPreviewOut && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-1">
              <div className="font-semibold">Dry-Run Rendered Preview</div>
              {tplPreviewOut.subject && <div><strong>Subject:</strong> {tplPreviewOut.subject}</div>}
              <pre className="whitespace-pre-wrap font-sans">{tplPreviewOut.body}</pre>
            </div>
          )}
          <div className="flex flex-wrap justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                if (!editingTpl) return;
                try {
                  const p = await adminApi.testSendNotificationTemplate({
                    template_key: editingTpl.template_key,
                    dry_run: true,
                    subject_template: tplSubject,
                    body_template: tplBody,
                  });
                  if (p) setTplPreviewOut({ subject: p.subject, body: p.body });
                } catch (err) {
                  toast.error((err as { message?: string })?.message || "Preview failed.");
                }
              }}
              className="px-3 py-1.5 border border-border rounded-[6px] font-semibold cursor-pointer"
            >
              Dry-Run Preview (unsaved edits)
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEditingTpl(null)}
                className="px-3 py-1.5 border border-border rounded-[6px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-[#0e311d] text-white rounded-[6px] font-semibold cursor-pointer"
              >
                Save Template
              </button>
            </div>
          </div>
        </form>
      </AccessibleModal>

      {confirmDialog && (
        <ConfirmDialog
          title={confirmDialog.title}
          description={confirmDialog.description}
          confirmLabel="Confirm"
          onClose={() => setConfirmDialog(null)}
          onConfirm={async () => {
            try {
              await confirmDialog.onConfirm();
              setConfirmDialog(null);
            } catch (err) {
              toast.error((err as { message?: string })?.message || "Action failed.");
            }
          }}
        />
      )}
    </div>
  );
}
