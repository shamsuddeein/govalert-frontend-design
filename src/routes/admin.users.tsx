import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Users,
  Search,
  Filter,
  UserCheck,
  UserX,
  MessageSquare,
  Globe,
  Bell,
  RefreshCw,
  Loader2,
  Shield,
  MailPlus,
  UserPlus,
  Copy,
  Check,
  XCircle,
  Clock,
  Eye,
  Download,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  isStepUpRequiredError,
  type AdminStaffInvitationRecord,
  type AdminStaffRecord,
  type AdminUser,
  type AdminUserRecord,
  type AdminUserStats,
  type AdminWebUserDetail,
} from "../lib/adminApi";
import { parseDateValue, safeFormatDate } from "../lib/formatDate";
import { cn } from "../lib/utils";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { StepUpModal } from "../components/admin/StepUpModal";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";

export const Route = createFileRoute("/admin/users")({
  component: AdminUsersComponent,
});

const USERS_PAGE_SIZE = 20;

function stripEmojis(text?: string | null): string {
  if (!text) return "";
  return text
    .replace(/[\p{Extended_Pictographic}\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}\u{1F600}-\u{1F64F}\u{1F680}-\u{1F6FF}]/gu, "")
    .trim();
}

function timeAgo(dateStr?: string | null): string {
  if (!dateStr) return "Never";
  const date = parseDateValue(dateStr);
  if (isNaN(date.getTime())) return "Never";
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

function AdminUsersComponent() {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [stats, setStats] = useState<AdminUserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [userToDelete, setUserToDelete] = useState<AdminUserRecord | null>(null);

  // Staff RBAC, Invitations & Web-User Promotion (Super Admin only)
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  useEffect(() => {
    setCurrentAdmin(getAdminUser());
  }, []);
  const canManageRoles = Boolean(currentAdmin?.permissions?.includes("roles:manage") || currentAdmin?.role === "super_admin");
  const canInviteStaff = Boolean(currentAdmin?.permissions?.includes("staff:invite") || canManageRoles);
  const canPromoteUsers = Boolean(currentAdmin?.permissions?.includes("staff:promote") || canManageRoles);
  const canManageUsers = Boolean(currentAdmin?.permissions?.includes("users:manage") || currentAdmin?.role === "super_admin");
  const canDeleteUsers = Boolean(currentAdmin?.permissions?.includes("users:delete") || currentAdmin?.role === "super_admin");
  const [staffList, setStaffList] = useState<AdminStaffRecord[]>([]);
  const [availableRoles, setAvailableRoles] = useState<Array<{ key: string; label: string }>>([]);
  const [invitableRoles, setInvitableRoles] = useState<Array<{ key: string; label: string }>>([
    { key: "administrator", label: "Administrator" },
    { key: "editor", label: "Editor" },
    { key: "content_manager", label: "Content Manager" },
    { key: "read_only", label: "Read-only" },
  ]);
  const [updatingRoleId, setUpdatingRoleId] = useState<number | null>(null);
  const [resetMfaTarget, setResetMfaTarget] = useState<AdminStaffRecord | null>(null);
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    staff: AdminStaffRecord;
    nextRole: string;
    nextRoleLabel: string;
  } | null>(null);
  const [resettingMfaId, setResettingMfaId] = useState<number | null>(null);

  // Invitations state
  const [invitations, setInvitations] = useState<AdminStaffInvitationRecord[]>([]);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("editor");
  const [inviteHours, setInviteHours] = useState(72);
  const [inviteNote, setInviteNote] = useState("");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState("");
  const [createdInviteLink, setCreatedInviteLink] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inviteToRevoke, setInviteToRevoke] = useState<AdminStaffInvitationRecord | null>(null);

  // Promote web user state
  const [promoteTarget, setPromoteTarget] = useState<AdminUserRecord | null>(null);
  const [promoteRole, setPromoteRole] = useState("editor");
  const [detailModal, setDetailModal] = useState<AdminWebUserDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [promoteReason, setPromoteReason] = useState("");
  const [promoteSubmitting, setPromoteSubmitting] = useState(false);
  const [promoteError, setPromoteError] = useState("");

  // Step-Up re-authentication modal state
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    mfaEnabled: boolean;
    actionLabel: string;
    retry: () => Promise<void>;
  } | null>(null);

  const runWithStepUp = async (
    actionLabel: string,
    fn: () => Promise<void>,
    onError: (err: unknown) => void,
  ) => {
    try {
      await fn();
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel,
          retry: async () => {
            try {
              await fn();
            } catch (retryErr: unknown) {
              onError(retryErr);
            }
          },
        });
        return;
      }
      onError(err);
    }
  };

  const loadStaff = async () => {
    if (!canManageRoles) return;
    try {
      const [staffRes, invRes] = await Promise.all([
        adminApi.getStaff(),
        adminApi.getStaffInvitations().catch(() => ({ results: [], count: 0, invitable_roles: [] })),
      ]);
      setStaffList(staffRes.results || []);
      setAvailableRoles(staffRes.available_roles || []);
      const safeInvitable = (staffRes.invitable_roles || invRes.invitable_roles || []).filter(
        (r) => r.key !== "super_admin",
      );
      if (safeInvitable.length > 0) setInvitableRoles(safeInvitable);
      setInvitations(invRes.results || []);
    } catch {
      // ignore if unauthorized
    }
  };

  const handleResetStaffMfa = async (staff: AdminStaffRecord) => {
    setResettingMfaId(staff.id);
    await runWithStepUp(
      `Reset MFA for ${staff.username}`,
      async () => {
        const res = await adminApi.resetStaffMfa(staff.id);
        setStaffList((prev) =>
          prev.map((row) => (row.id === staff.id ? { ...row, mfa_enabled: res.mfa_enabled } : row)),
        );
        toast.success(res.detail || `MFA reset for ${staff.username}.`);
      },
      (err) => {
        const msg =
          err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "Failed to reset staff MFA.";
        toast.error(msg);
      },
    );
    setResettingMfaId(null);
  };

  const handleRoleChange = async (staff: AdminStaffRecord, nextRole: string) => {
    setUpdatingRoleId(staff.id);
    await runWithStepUp(
      `Change role for ${staff.username} to ${nextRole}`,
      async () => {
        const res = await adminApi.updateStaffRole(staff.id, nextRole);
        toast.success(res.detail || `Updated role for ${staff.username}.`);
        await loadStaff();
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        toast.error(e?.data?.error || e?.message || "Failed to update staff role.");
      },
    );
    setUpdatingRoleId(null);
  };

  const submitInviteStaff = async () => {
    setInviteError("");
    setInviteSubmitting(true);
    await runWithStepUp(
      `Invite ${inviteEmail.trim()} as ${inviteRole}`,
      async () => {
        const res = await adminApi.createStaffInvitation({
          email: inviteEmail.trim(),
          role: inviteRole,
          expires_in_hours: inviteHours,
          note: inviteNote.trim(),
        });
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        setCreatedInviteLink(`${origin}${res.invite_path}`);
        toast.success(res.detail || "Staff invitation created.");
        await loadStaff();
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        setInviteError(e?.data?.error || e?.message || "Could not create staff invitation.");
      },
    );
    setInviteSubmitting(false);
  };

  const confirmRevokeInvite = async () => {
    if (!inviteToRevoke) return;
    const target = inviteToRevoke;
    await runWithStepUp(
      `Revoke staff invitation for ${target.email}`,
      async () => {
        await adminApi.revokeStaffInvitation(target.id);
        toast.success(`Revoked invitation for ${target.email}.`);
        setInviteToRevoke(null);
        await loadStaff();
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        toast.error(e?.data?.error || e?.message || "Could not revoke invitation.");
      },
    );
  };

  const submitPromoteUser = async () => {
    if (!promoteTarget) return;
    setPromoteError("");
    setPromoteSubmitting(true);
    const target = promoteTarget;
    await runWithStepUp(
      `Promote ${target.email || target.display_name} to ${promoteRole}`,
      async () => {
        const res = await adminApi.promoteUserToStaff(target.raw_id, {
          role: promoteRole,
          reason: promoteReason.trim(),
        });
        toast.success(res.detail || `Promoted ${target.email || target.display_name} to staff.`);
        setPromoteTarget(null);
        setPromoteReason("");
        await Promise.all([loadStaff(), loadData()]);
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        setPromoteError(e?.data?.error || e?.message || "Failed to promote user to staff.");
      },
    );
    setPromoteSubmitting(false);
  };

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [userTypeFilter, setUserTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(USERS_PAGE_SIZE);
  const [staffPage, setStaffPage] = useState(1);
  const [invitationsPage, setInvitationsPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const [statsError, setStatsError] = useState("");
  const loadStats = async () => {
    try {
      const statsRes = await adminApi.getUserStats();
      setStats(statsRes);
      setStatsError("");
    } catch {
      setStats(null);
      setStatsError("User counts could not load. Refresh roster to retry.");
    }
  };

  const loadUsers = async (isManual = false) => {
    const reqId = ++reqIdRef.current;
    if (isManual) setRefreshing(true);
    try {
      const usersRes = await adminApi.getUsers({
        search: debouncedSearch || undefined,
        user_type: userTypeFilter === "all" ? undefined : userTypeFilter,
        status: statusFilter === "all" ? undefined : statusFilter,
        page,
        page_size: pageSize,
      });
      if (reqId !== reqIdRef.current) return;
      setUsers(usersRes.results || []);
      setTotalCount(usersRes.count || 0);
    } catch (err: any) {
      if (reqId !== reqIdRef.current) return;
      toast.error(err?.message || "Failed to load registered users data.");
    } finally {
      if (reqId === reqIdRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  };

  const loadData = async (isManual = false) => {
    await Promise.all([loadUsers(isManual), loadStats()]);
  };

  useEffect(() => {
    loadStats();
  }, []);

  useEffect(() => {
    if (canManageRoles) {
      void loadStaff();
    }
  }, [canManageRoles]);

  useEffect(() => {
    loadUsers();
  }, [debouncedSearch, userTypeFilter, statusFilter, page, pageSize]);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const handleToggleActive = async (user: AdminUserRecord) => {
    setTogglingId(user.id);
    await runWithStepUp(
      `${user.is_active ? "Suspend" : "Reactivate"} ${user.display_name}`,
      async () => {
        const res = await adminApi.toggleUserActive(user.user_type, user.raw_id);
        const newStatus = res.is_active ? "activated" : "suspended";
        toast.success(`User '${user.display_name}' has been ${newStatus}.`);
        loadData();
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        toast.error(e?.data?.error || e?.message || `Failed to update status for '${user.display_name}'.`);
      },
    );
    setTogglingId(null);
  };
  const handleDelete = (user: AdminUserRecord) => {
    setUserToDelete(user);
  };

  const confirmDeleteUser = async () => {
    if (!userToDelete) return;
    const user = userToDelete;
    setDeletingId(user.id);
    await runWithStepUp(
      `Permanently delete user ${user.display_name}`,
      async () => {
        await adminApi.deleteUser(user.raw_id, user.user_type);
        toast.success(`User '${user.display_name}' has been deleted.`);
        setUserToDelete(null);
        loadData();
      },
      (err: unknown) => {
        const e = err as { data?: { error?: string }; message?: string };
        toast.error(e?.data?.error || e?.message || `Failed to delete user '${user.display_name}'.`);
      },
    );
    setDeletingId(null);
  };

  return (
    <div className="space-y-8 max-w-7xl mx-auto font-sans antialiased">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2.5">
            <Users className="h-6 w-6 text-primary" />
            Registered Users & Subscribers
          </h1>
          <p className="text-xs text-muted-foreground mt-1 font-sans">
            Monitor registered web user accounts, Telegram bot subscribers, and keyword alert watchers.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => loadData(true)}
            disabled={refreshing}
            className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-xs font-sans font-semibold rounded-[6px] transition-all flex items-center gap-2 border border-border cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin text-primary")} />
            <span>Refresh Roster</span>
          </button>
        </div>
      </div>

      {statsError && <p role="alert" className="text-xs text-destructive">{statsError}</p>}
      {/* 1. Stat Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4 font-sans">
        {/* Total Web Users */}
        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Web App Users</span>
            <Globe className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold font-sans text-foreground">
            {stats ? stats.total_web_users : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">
            {stats ? `${stats.active_web_users} active accounts` : loading ? "…" : "Counts unavailable"}
          </div>
        </div>

        {/* Telegram Subscribers */}
        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Telegram Bot</span>
            <MessageSquare className="h-4 w-4 text-[#0a5c38] dark:text-[#3fb68e]" />
          </div>
          <div className="text-2xl font-bold font-sans text-[#0a5c38] dark:text-[#3fb68e]">
            {stats ? stats.total_telegram_subscribers : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">
            {stats ? `${stats.active_telegram_subscribers} active bot users` : loading ? "…" : "Counts unavailable"}
          </div>
        </div>

        {/* Keyword Subscribers */}
        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Keyword Watchers</span>
            <Bell className="h-4 w-4 text-[color:var(--warning)]" />
          </div>
          <div className="text-2xl font-bold font-sans text-[color:var(--warning)]">
            {stats ? stats.total_keyword_subscribers : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">
            {stats ? `${stats.active_keyword_subscriptions} active subscriptions` : loading ? "…" : "Counts unavailable"}
          </div>
        </div>

        {/* New Users Today */}
        <div className="bg-card border border-border rounded-[8px] p-4 space-y-1 shadow-sm">
          <div className="flex items-center justify-between text-muted-foreground text-xs font-sans font-semibold">
            <span>Registered Today</span>
            <UserCheck className="h-4 w-4 text-primary" />
          </div>
          <div className="text-2xl font-bold font-sans text-primary">
            {stats ? stats.new_web_users_today : "—"}
          </div>
          <div className="text-[11px] text-muted-foreground font-sans">New web registrations</div>
        </div>
      </div>

      {/* Staff Roles, Invitations & RBAC Management (Super Admin only) */}
      {canManageRoles && (
        <section className="bg-card border border-border rounded-[8px] p-4 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-primary" />
              <div>
                <h2 className="text-sm font-bold text-foreground">Admin Staff Roles &amp; Invitations</h2>
                <p className="text-[11px] text-muted-foreground">
                  Server-enforced RBAC with step-up re-authentication. Super Admin cannot be granted via invites or web-user promotion.
                </p>
              </div>
            </div>
            {canInviteStaff && (
              <button
                type="button"
                onClick={() => {
                  setInviteEmail("");
                  setInviteRole("editor");
                  setInviteHours(72);
                  setInviteNote("");
                  setInviteError("");
                  setCreatedInviteLink(null);
                  setCopiedInvite(false);
                  setInviteModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-[6px] bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <MailPlus className="h-3.5 w-3.5" />
                <span>Invite Staff Member</span>
              </button>
            )}
          </div>

          {staffList.length > 0 && (
            <div className="divide-y divide-border rounded-md border border-border">
              {pageSlice(staffList, staffPage, 25).map((staff) => (
                <div key={staff.id} className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-foreground">{staff.username}</span>
                      <span className="text-muted-foreground">{staff.email}</span>
                      {staff.mfa_enabled ? (
                        <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold">
                          MFA On
                        </span>
                      ) : (
                        <span className="rounded-full bg-amber-500/15 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-semibold">
                          MFA Off
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Last sign-in: {timeAgo(staff.last_login)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {canManageRoles && staff.mfa_enabled && staff.id !== currentAdmin?.id && (
                      <button
                        type="button"
                        disabled={resettingMfaId === staff.id}
                        onClick={() => setResetMfaTarget(staff)}
                        className="rounded-[6px] border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-500/20 disabled:opacity-50 dark:text-amber-300"
                      >
                        {resettingMfaId === staff.id ? "Resetting MFA..." : "Reset MFA"}
                      </button>
                    )}
                    <select
                      aria-label={`Role for ${staff.username}`}
                      value={staff.role}
                      disabled={updatingRoleId === staff.id || staff.id === currentAdmin?.id}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        if (nextRole === staff.role) return;
                        const label =
                          availableRoles.find((r) => r.key === nextRole)?.label || nextRole;
                        setPendingRoleChange({ staff, nextRole, nextRoleLabel: label });
                      }}
                      className="bg-background border border-border rounded-[6px] px-2.5 py-1.5 text-xs font-medium text-foreground disabled:opacity-50"
                    >
                      {(availableRoles.length > 0
                        ? availableRoles
                        : [
                            { key: "super_admin", label: "Super Admin" },
                            { key: "administrator", label: "Administrator" },
                            { key: "editor", label: "Editor" },
                            { key: "content_manager", label: "Content Manager" },
                            { key: "read_only", label: "Read-only" },
                          ]
                      ).map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
          <Pagination label="Staff pagination" itemLabel="staff" page={staffPage} total={staffList.length} pageSize={25} onPageChange={setStaffPage} />

          {invitations.length > 0 && (
            <div className="space-y-2 pt-1">
              <h3 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Staff Invitations ({invitations.length})
              </h3>
              <div className="divide-y divide-border rounded-md border border-border">
                {pageSlice(invitations, invitationsPage, 25).map((inv) => (
                  <div key={inv.id} className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-foreground">{inv.email}</span>
                        <span className="rounded bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-semibold">
                          {inv.roleLabel}
                        </span>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase",
                            inv.status === "pending" && "bg-amber-500/15 text-amber-800 dark:text-amber-300",
                            inv.status === "accepted" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
                            inv.status === "revoked" && "bg-destructive/15 text-destructive",
                            inv.status === "expired" && "bg-muted text-muted-foreground",
                          )}
                        >
                          {inv.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground flex items-center gap-1.5 flex-wrap">
                        <Clock className="h-3 w-3 shrink-0" />
                        <span>Invited by {inv.invitedByUsername}</span>
                        <span>· Expires {safeFormatDate(inv.expiresAt, inv.expiresAt)}</span>
                        {inv.note && <span>· {inv.note}</span>}
                      </p>
                    </div>
                    {inv.status === "pending" && canInviteStaff && (
                      <button
                        type="button"
                        onClick={() => setInviteToRevoke(inv)}
                        className="px-2.5 py-1 rounded-[6px] border border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <XCircle className="h-3 w-3" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <Pagination label="Invitations pagination" itemLabel="invitations" page={invitationsPage} total={invitations.length} pageSize={25} onPageChange={setInvitationsPage} />
            </div>
          )}
        </section>
      )}

      {/* 2. Controls & Search Filter Bar */}
      <div className="bg-card border border-border rounded-[8px] p-4 space-y-4 shadow-sm font-sans">
        <div className="flex flex-col md:flex-row items-center justify-between gap-4">
          {/* Search Box */}
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by email, username, or Telegram ID..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full pl-9 pr-4 py-2 bg-muted/50 border border-border rounded-[6px] text-xs font-sans placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
          {canManageUsers && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const { filename, blob } = await adminApi.downloadKeywordWatchersCsv();
                  const u = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = u;
                  a.download = filename;
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  URL.revokeObjectURL(u);
                } catch (err: unknown) {
                  toast.error(err instanceof Error ? err.message : "Export failed.");
                }
              }}
              className="px-3 py-2 rounded-[6px] border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Download className="h-3.5 w-3.5" /> Export Keyword Watchers CSV
            </button>
          )}

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full md:w-auto">
            {/* User Type Filter */}
            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-muted-foreground" />
              <select
                aria-label="Filter by user type"
                value={userTypeFilter}
                onChange={(e) => {
                  setUserTypeFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-muted border border-border rounded-[6px] px-2.5 py-1.5 text-xs font-sans font-medium text-foreground focus:outline-none"
              >
                <option value="all">All User Types</option>
                <option value="WEB">Web Users</option>
                <option value="TELEGRAM">Telegram Subscribers</option>
                <option value="KEYWORD_SUBSCRIBER">Keyword Watchers</option>
              </select>
            </div>

            {/* Status Filter */}
            <select
              aria-label="Filter by user status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="bg-muted border border-border rounded-[6px] px-2.5 py-1.5 text-xs font-sans font-medium text-foreground focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="inactive">Inactive / Blocked</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3. User Roster Table */}
      <div className="bg-card border border-border rounded-[8px] shadow-sm overflow-hidden font-sans">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-muted-foreground gap-2 text-xs">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span>Loading user directory...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground space-y-2">
            <UserX className="h-8 w-8 mx-auto text-muted-foreground/60" />
            <p className="text-sm font-semibold text-foreground">No registered users found</p>
            <p className="text-xs text-muted-foreground">
              Try refining your search keyword or clearing user type filters.
            </p>
          </div>
        ) : (
          <AdminTableScrollContainer>
            <table className="w-full min-w-[1080px] text-left text-xs font-sans border-collapse">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">User Info</th>
                  <th className="py-3 px-4 whitespace-nowrap">Platform</th>
                  <th className="py-3 px-4 whitespace-nowrap">Identifier / Detail</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Joined Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Last Active</th>
                  <th className={cn("py-3 px-3 md:px-4 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {users.map((u) => {
                  const isTg = u.user_type === "TELEGRAM";
                  const isKw = u.user_type === "KEYWORD_SUBSCRIBER";
                  const isWeb = u.user_type === "WEB";
                  const sanitizedName = stripEmojis(u.display_name) || u.username || "User";

                  return (
                    <tr key={u.id} className="h-[48px] hover:bg-muted/30 transition-colors">
                      {/* User Info */}
                      <td className="h-[48px] py-1.5 px-4 whitespace-nowrap overflow-hidden text-ellipsis max-w-[220px]">
                        <div className="font-semibold text-foreground whitespace-nowrap overflow-hidden text-ellipsis leading-tight" title={sanitizedName}>
                          {sanitizedName}
                        </div>
                        {u.email && (
                          <div className="text-[11px] text-muted-foreground whitespace-nowrap overflow-hidden text-ellipsis leading-tight" title={u.email}>
                            {u.email}
                          </div>
                        )}
                      </td>

                      {/* Platform */}
                      <td className="h-[48px] py-1.5 px-4 whitespace-nowrap">
                        {isWeb && (u.platform === "Google" || u.auth_provider === "google") && (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-bold uppercase">
                            <svg className="size-3 shrink-0" viewBox="0 0 24 24">
                              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22-.03-.63z" />
                              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
                            </svg>
                            Google
                          </span>
                        )}
                        {isWeb && u.platform !== "Google" && u.auth_provider !== "google" && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold uppercase">
                            <Globe className="h-3 w-3" /> Web User
                          </span>
                        )}
                        {isTg && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#0a5c38]/10 text-[#0a5c38] dark:text-[#3fb68e] border border-[#0a5c38]/20 text-[10px] font-bold uppercase">
                            <MessageSquare className="h-3 w-3" /> Telegram
                          </span>
                        )}
                        {isKw && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[color:var(--warning)]/10 text-[color:var(--warning)] border border-[color:var(--warning)]/20 text-[10px] font-bold uppercase">
                            <Bell className="h-3 w-3" /> Keyword Watcher
                          </span>
                        )}
                      </td>

                      {/* Identifier / Detail */}
                      <td className="h-[48px] py-1.5 px-4 font-mono text-[11px] whitespace-nowrap overflow-hidden text-ellipsis max-w-[180px]">
                        {isTg && u.telegram_id && (
                          <span className="text-foreground font-semibold">ID: {u.telegram_id}</span>
                        )}
                        {isKw && u.query_text && (
                          <span className="text-muted-foreground">Keyword: "{u.query_text}"</span>
                        )}
                        {isWeb && (
                          <span className="text-muted-foreground">{u.email}</span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="h-[48px] py-1.5 px-4 whitespace-nowrap">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-[#0a5c38]/10 text-[#0a5c38] dark:text-[#3fb68e] border border-[#0a5c38]/30 font-semibold text-[10px]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#0a5c38] dark:bg-[#3fb68e]" />
                            ACTIVE
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] bg-destructive/10 text-destructive border border-destructive/30 font-semibold text-[10px]">
                            <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
                            {u.state || "INACTIVE"}
                          </span>
                        )}
                      </td>

                      {/* Joined Date */}
                      <td className="h-[48px] py-1.5 px-4 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        {u.date_joined ? safeFormatDate(u.date_joined, "Unknown") : "Unknown"}
                      </td>

                      {/* Last Active */}
                      <td className="h-[48px] py-1.5 px-4 text-muted-foreground font-mono text-[11px] whitespace-nowrap">
                        {timeAgo(u.last_login)}
                      </td>

                      {/* Action */}
                      <td className={cn("h-[48px] py-1.5 text-right whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                        {canManageUsers && (
                        <button
                          onClick={() => handleToggleActive(u)}
                          disabled={togglingId === u.id}
                          className={cn(
                            "min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-[4px] text-xs sm:text-[11px] font-semibold transition-all border cursor-pointer inline-flex items-center gap-1",
                            u.is_active
                              ? "bg-destructive/10 text-destructive border-destructive/30 hover:bg-destructive/20"
                              : "bg-[#0a5c38]/10 text-[#0a5c38] dark:text-[#3fb68e] border-[#0a5c38]/30 hover:bg-[#0a5c38]/20"
                          )}
                        >
                          {togglingId === u.id ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : u.is_active ? (
                            <>
                              <UserX className="h-3 w-3" /> Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3" /> Reactivate
                            </>
                          )}
                        </button>
                        )}
                        {isWeb && canPromoteUsers && u.is_active && !u.is_staff && !u.is_superuser && (
                          <button
                            type="button"
                            onClick={() => {
                              setPromoteTarget(u);
                              setPromoteRole("editor");
                              setPromoteReason("");
                              setPromoteError("");
                            }}
                            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-[4px] text-xs sm:text-[11px] font-semibold transition-all border cursor-pointer inline-flex items-center gap-1 bg-primary/10 text-primary border-primary/30 hover:bg-primary/20"
                          >
                            <UserPlus className="h-3 w-3" /> Promote
                          </button>
                        )}
                        {isWeb && !u.is_staff && !u.is_superuser && (
                          <button
                            type="button"
                            disabled={loadingDetail}
                            onClick={async () => {
                              setLoadingDetail(true);
                              try {
                                const detail = await adminApi.getAdminUserDetail(u.raw_id);
                                if (detail) setDetailModal(detail);
                              } catch (err: unknown) {
                                toast.error(err instanceof Error ? err.message : "Could not load user detail.");
                              } finally {
                                setLoadingDetail(false);
                              }
                            }}
                            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-[4px] text-xs sm:text-[11px] font-semibold border border-border bg-background hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="h-3 w-3" /> Profile
                          </button>
                        )}
                        {isKw && canManageUsers && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminApi.toggleKeywordSubscription(u.raw_id, !u.is_active);
                                toast.success(`Keyword subscription ${u.is_active ? "disabled" : "enabled"}.`);
                                await loadData(true);
                              } catch (err: unknown) {
                                toast.error(err instanceof Error ? err.message : "Failed to toggle keyword subscription.");
                              }
                            }}
                            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-[4px] text-xs sm:text-[11px] font-semibold border border-border bg-background hover:bg-muted cursor-pointer"
                          >
                            {u.is_active ? "Disable Watcher" : "Enable Watcher"}
                          </button>
                        )}
                        {isWeb && canDeleteUsers && (
                      <button
                        onClick={() => handleDelete(u)}
                        disabled={deletingId === u.id}
                        className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded-[4px] text-xs sm:text-[11px] font-semibold transition-all border cursor-pointer inline-flex items-center gap-1 bg-destructive/10 text-destructive border-destructive/30 hover:bg-destructive/20"
                    >
                        {deletingId === u.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Delete"}
                      </button>
                      )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </AdminTableScrollContainer>
        )}

        <div className="border-t border-border px-4 py-3"><Pagination label="Users pagination" itemLabel="users" page={page} total={totalCount} pageSize={pageSize} pageSizeOptions={[20, 50, 100]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} disabled={loading} /></div>
      </div>

      {userToDelete && (
        <ConfirmDialog
          title={`Delete user '${userToDelete.display_name}'?`}
          description={`This will permanently delete the account (${userToDelete.email}) and any keyword subscriptions for this user.`}
          confirmLabel="Delete Permanently"
          onConfirm={confirmDeleteUser}
          onClose={() => setUserToDelete(null)}
        />
      )}

      {inviteToRevoke && (
        <ConfirmDialog
          title={`Revoke invitation for ${inviteToRevoke.email}?`}
          description="The invite link will stop working immediately and cannot be reused."
          confirmLabel="Revoke Invitation"
          onConfirm={confirmRevokeInvite}
          onClose={() => setInviteToRevoke(null)}
        />
      )}

      {pendingRoleChange && (
        <ConfirmDialog
          title={`Change role for ${pendingRoleChange.staff.username}?`}
          description={`This changes ${pendingRoleChange.staff.username} from ${pendingRoleChange.staff.role} to ${pendingRoleChange.nextRoleLabel} (${pendingRoleChange.nextRole}). Their admin permissions change immediately.`}
          confirmLabel="Change role"
          variant="primary"
          onClose={() => setPendingRoleChange(null)}
          onConfirm={async () => {
            const pending = pendingRoleChange;
            setPendingRoleChange(null);
            await handleRoleChange(pending.staff, pending.nextRole);
          }}
        />
      )}

      {resetMfaTarget && (
        <ConfirmDialog
          title={`Reset MFA for ${resetMfaTarget.username}?`}
          description={`This clears ${resetMfaTarget.username}'s TOTP secret and revokes all active admin sessions so they must re-enroll MFA on next sign-in.`}
          confirmLabel="Reset MFA"
          onConfirm={async () => {
            const target = resetMfaTarget;
            setResetMfaTarget(null);
            await handleResetStaffMfa(target);
          }}
          onClose={() => setResetMfaTarget(null)}
        />
      )}

      {/* Invite Staff Modal (non-super_admin roles only — Correction C) */}
      <AccessibleModal
        isOpen={inviteModalOpen}
        onClose={() => !inviteSubmitting && setInviteModalOpen(false)}
        title="Invite Staff Member"
        description="Send a single-use staff onboarding link. Super Admin access cannot be assigned via invitations."
      >
        {createdInviteLink ? (
          <div className="space-y-4">
            <div className="rounded-[8px] border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
              Invitation created for <strong>{inviteEmail}</strong>. Copy and deliver this one-time link securely — it will not be shown again.
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={createdInviteLink}
                aria-label="One-time staff invitation URL"
                className="flex-1 min-h-[38px] rounded-[8px] border border-border bg-muted px-3 py-1.5 text-xs font-mono text-foreground"
              />
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(createdInviteLink);
                    setCopiedInvite(true);
                    setTimeout(() => setCopiedInvite(false), 2000);
                  } catch {
                    // clipboard blocked
                  }
                }}
                className="min-h-[38px] px-3 rounded-[8px] border border-border bg-background hover:bg-muted text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedInvite ? "Copied" : "Copy"}</span>
              </button>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="min-h-[38px] px-4 rounded-[8px] bg-primary text-primary-foreground text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitInviteStaff();
            }}
            className="space-y-4"
          >
            {inviteError && (
              <div role="alert" className="rounded-[8px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {inviteError}
              </div>
            )}
            <div>
              <label htmlFor="invite-email" className="block text-xs font-semibold text-foreground mb-1">
                Staff Email Address
              </label>
              <input
                id="invite-email"
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="colleague@agency.gov.ng"
                required
                className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="invite-role" className="block text-xs font-semibold text-foreground mb-1">
                  Assigned Role
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                >
                  {invitableRoles.map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="invite-expiry" className="block text-xs font-semibold text-foreground mb-1">
                  Expires After
                </label>
                <select
                  id="invite-expiry"
                  value={inviteHours}
                  onChange={(e) => setInviteHours(Number(e.target.value))}
                  className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
                >
                  <option value={24}>24 hours</option>
                  <option value={72}>72 hours (3 days)</option>
                  <option value={168}>168 hours (7 days)</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="invite-note" className="block text-xs font-semibold text-foreground mb-1">
                Internal Note (optional)
              </label>
              <input
                id="invite-note"
                type="text"
                value={inviteNote}
                onChange={(e) => setInviteNote(e.target.value)}
                placeholder="e.g. Editorial desk onboarding"
                maxLength={200}
                className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                disabled={inviteSubmitting}
                className="min-h-[38px] px-4 rounded-[8px] border border-border bg-background text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={inviteSubmitting}
                className="min-h-[38px] px-4 rounded-[8px] bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {inviteSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Create Invitation</span>
              </button>
            </div>
          </form>
        )}
      </AccessibleModal>

      {/* Promote Web User to Staff Modal */}
      <AccessibleModal
        isOpen={Boolean(promoteTarget)}
        onClose={() => !promoteSubmitting && setPromoteTarget(null)}
        title={`Promote ${promoteTarget?.email || promoteTarget?.display_name || "User"} to Staff`}
        description="Grants Admin console access with a least-privilege staff role (never Super Admin). Existing web sessions are revoked."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPromoteUser();
          }}
          className="space-y-4"
        >
          {promoteError && (
            <div role="alert" className="rounded-[8px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {promoteError}
            </div>
          )}
          <div>
            <label htmlFor="promote-role" className="block text-xs font-semibold text-foreground mb-1">
              Target Staff Role
            </label>
            <select
              id="promote-role"
              value={promoteRole}
              onChange={(e) => setPromoteRole(e.target.value)}
              className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
            >
              {invitableRoles.map((r) => (
                <option key={r.key} value={r.key}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="promote-reason" className="block text-xs font-semibold text-foreground mb-1">
              Audit Reason
            </label>
            <input
              id="promote-reason"
              type="text"
              value={promoteReason}
              onChange={(e) => setPromoteReason(e.target.value)}
              placeholder="e.g. Verified editorial contributor"
              maxLength={200}
              className="w-full min-h-[38px] rounded-[8px] border border-border bg-background px-3 py-1.5 text-sm text-foreground"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPromoteTarget(null)}
              disabled={promoteSubmitting}
              className="min-h-[38px] px-4 rounded-[8px] border border-border bg-background text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={promoteSubmitting}
              className="min-h-[38px] px-4 rounded-[8px] bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {promoteSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Promote to Staff</span>
            </button>
          </div>
        </form>
      </AccessibleModal>

      {detailModal && (
        <AccessibleModal
          isOpen={Boolean(detailModal)}
          onClose={() => setDetailModal(null)}
          title={`Read-Only User Profile: ${detailModal.account.email}`}
          maxWidth="max-w-xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg border border-border bg-muted/40 p-3">
              <div><strong>Username:</strong> {detailModal.account.username}</div>
              <div><strong>Provider:</strong> {detailModal.account.auth_provider}</div>
              <div><strong>Email Alerts:</strong> {detailModal.account.email_alerts_enabled ? "On" : "Off"}</div>
              <div><strong>Notifications:</strong> {detailModal.notifications_count}</div>
            </div>
            <div>
              <div className="font-semibold mb-1">Saved Jobs ({detailModal.saved_jobs.length})</div>
              {detailModal.saved_jobs.length === 0 ? (
                <p className="text-muted-foreground">None.</p>
              ) : (
                <ul className="space-y-1 max-h-32 overflow-y-auto">
                  {detailModal.saved_jobs.map((j) => (
                    <li key={j.alert_id} className="truncate">• {j.title || `Alert #${j.alert_id}`} ({j.status})</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <div className="font-semibold mb-1">Keyword Watchers ({detailModal.keyword_subscriptions.length})</div>
              {detailModal.keyword_subscriptions.length === 0 ? (
                <p className="text-muted-foreground">None.</p>
              ) : (
                <ul className="space-y-1">
                  {detailModal.keyword_subscriptions.map((kw) => (
                    <li key={kw.id}>• &ldquo;{kw.query_text}&rdquo; ({kw.is_active ? "active" : "disabled"})</li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const { filename, blob } = await adminApi.downloadAdminUserNdpaExport(detailModal.account.id);
                    const u = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = u;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(u);
                  } catch (err: unknown) {
                    toast.error(err instanceof Error ? err.message : "Could not export user data.");
                  }
                }}
                className="px-3 py-1.5 rounded-[6px] bg-primary text-primary-foreground font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" /> NDPA Data Export (JSON)
              </button>
              <button
                type="button"
                onClick={() => setDetailModal(null)}
                className="px-3 py-1.5 rounded-[6px] border border-border bg-background font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </AccessibleModal>
      )}

      {stepUpState && (
        <StepUpModal
          isOpen={stepUpState.open}
          mfaEnabled={stepUpState.mfaEnabled}
          actionLabel={stepUpState.actionLabel}
          onClose={() => setStepUpState(null)}
          onVerified={stepUpState.retry}
        />
      )}
    </div>
  );
}

