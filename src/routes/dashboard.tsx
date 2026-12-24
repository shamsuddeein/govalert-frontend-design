import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { Eye, EyeOff, Bell, Download, Trash2 } from "lucide-react";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer, USER_NOTIF_SYNC_EVENT } from "../components/layout";
import { AccessibleModal } from "../components/AccessibleModal";
import { StatusBadge, type Status } from "../components/jobs/JobShared";
import { toast } from "sonner";
import { safeFormatDate, isJobClosed, closingLabel } from "../lib/formatDate";
import { jobSlug } from "../lib/jobSlug";
import { isAuthenticated, restoreSession, api, type ApiWebNotification, type ApiKeywordWatcher } from "../lib/api";
import { requestAndSubscribeWebPush } from "../lib/pushManager";
import { trackEvent } from "../lib/analytics";

type DashboardTab = "saved" | "notifications" | "alerts" | "profile" | "settings";

function parseTab(raw: unknown): DashboardTab | null {
  const tab = String(raw || "").trim();
  if (tab === "saved" || tab === "notifications" || tab === "alerts" || tab === "profile" || tab === "settings") {
    return tab;
  }
  return null;
}

import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";

export const Route = createFileRoute("/dashboard")({
  validateSearch: (search: Record<string, unknown>): { tab?: DashboardTab } => {
    const tab = parseTab(search.tab);
    return tab ? { tab } : {};
  },
  component: DashboardPage,
});

function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { tab: searchTab } = Route.useSearch();
  const [isStaff, setIsStaff] = useState(false);

  const [activeTab, setActiveTab] = useState<DashboardTab>(() => searchTab || "saved");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem("recruitmentalert_admin_user");
      if (!raw) return;
      const adminUser = JSON.parse(raw) as { is_staff?: boolean; is_superuser?: boolean } | null;
      setIsStaff(Boolean(adminUser?.is_staff || adminUser?.is_superuser));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const tabFromUrl = searchTab || parseTab(new URLSearchParams(location.searchStr || "").get("tab"));
    if (tabFromUrl) {
      setActiveTab(tabFromUrl);
    }
  }, [searchTab, location.searchStr]);

  const selectTab = (next: DashboardTab) => {
    setActiveTab(next);
    navigate({
      to: "/dashboard",
      search: { tab: next === "saved" ? undefined : next },
      replace: true,
    });
  };

  const [newKeyword, setNewKeyword] = useState("");
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [savedJobs, setSavedJobs] = useState<any[]>([]);
  const [keywordWatchers, setKeywordWatchers] = useState<ApiKeywordWatcher[]>([]);
  const [removingWatcherId, setRemovingWatcherId] = useState<number | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [notifications, setNotifications] = useState<ApiWebNotification[]>([]);
  const [savedPage, setSavedPage] = useState(1);
  const [watchersPage, setWatchersPage] = useState(1);
  const [notificationsPage, setNotificationsPage] = useState(1);
  const [notificationsTotal, setNotificationsTotal] = useState(0);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Profile Form State
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
    authProvider: "email",
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Password Form State
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  // Push & NDPA Data State
  const [pushStatus, setPushStatus] = useState<"unsupported" | "default" | "granted" | "denied">("default");
  const [enablingPush, setEnablingPush] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushStatus("unsupported");
      return;
    }
    setPushStatus(Notification.permission as "default" | "granted" | "denied");
  }, []);

  const loadUserData = async () => {
    const returnTarget = activeTab !== "saved" ? `/dashboard?tab=${activeTab}` : "/dashboard";
    // Fresh tab: no tab-scoped access token yet. Try one cookie refresh
    // before sending the user to sign in.
    if (!isAuthenticated() && !(await restoreSession())) {
      navigate({ to: "/sign-in", search: { redirect: returnTarget } });
      return;
    }

    setAuthChecked(true);
    setLoadingJobs(true);

    try {
      const [profileRes, jobsRes, notifRes, watchersRes] = await Promise.all([
        api.getMe(),
        api.getSavedJobs(),
        api.getNotifications({ page: 1, page_size: 100 }),
        api.getMyKeywordWatchers(),
      ]);

      if (profileRes) {
        setProfileForm({
          firstName: profileRes.first_name || "",
          lastName: profileRes.last_name || "",
          email: profileRes.email || "",
          phone: profileRes.phone || "",
          authProvider: profileRes.auth_provider || "email",
        });
      } else if (!isAuthenticated()) {
        toast.error("Your session has expired. Please sign in again.");
        navigate({ to: "/sign-in", search: { redirect: returnTarget } });
        return;
      }

      if (jobsRes) setSavedJobs(jobsRes);
      if (watchersRes) setKeywordWatchers(watchersRes);
      if (notifRes) {
        setNotifications(notifRes.results || []);
        setNotificationsTotal(typeof (notifRes as { count?: number }).count === "number" ? (notifRes as { count: number }).count : (notifRes.results || []).length);
        setUnreadNotifCount(
          typeof notifRes.unread_count === "number"
            ? notifRes.unread_count
            : (notifRes.results || []).filter((n) => !n.is_read).length,
        );
        if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(USER_NOTIF_SYNC_EVENT));
      }
    } catch (e) {
      console.warn("Failed to load user dashboard data:", e);
    } finally {
      setLoadingJobs(false);
    }
  };

  useEffect(() => {
    loadUserData();
  }, []);

  const handleSignOut = async () => {
    await api.logout();
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(USER_NOTIF_SYNC_EVENT));
    toast.success("Signed out successfully.");
    navigate({ to: "/sign-in", search: { redirect: "" } });
  };

  const handleRemoveSaved = async (ref: string) => {
    const success = await api.unsaveJob(ref);
    if (success) {
      setSavedJobs((prev) => prev.filter((j) => j.ref !== ref));
      toast.success("Job removed from saved list");
    } else {
      toast.error("Failed to remove saved job.");
    }
  };

  const handleRemoveWatcher = async (id: number) => {
    setRemovingWatcherId(id);
    const ok = await api.deleteMyKeywordWatcher(id);
    setRemovingWatcherId(null);
    if (ok) {
      setKeywordWatchers((prev) => prev.filter((w) => w.id !== id));
      toast.success("Keyword alert removed.");
    } else {
      toast.error("Could not remove that keyword alert. Please try again.");
    }
  };

  const handleMarkAllRead = async () => {
    const res = await api.markAllNotificationsRead();
    if (res) {
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadNotifCount(0);
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(USER_NOTIF_SYNC_EVENT));
      toast.success("All notifications marked as read");
    }
  };

  const handleNotificationClick = async (notif: ApiWebNotification) => {
    if (!notif.is_read) {
      await api.markNotificationRead(notif.id);
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n)));
      setUnreadNotifCount((prev) => Math.max(0, prev - 1));
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(USER_NOTIF_SYNC_EVENT));
    }
    if (notif.target_url) {
      const [pathname, query = ""] = notif.target_url.split("?");
      const searchObj = query ? Object.fromEntries(new URLSearchParams(query)) : undefined;
      navigate({ to: pathname as any, ...(searchObj ? { search: searchObj as any } : {}) });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const res = await api.updateMe({
      first_name: profileForm.firstName.trim(),
      last_name: profileForm.lastName.trim(),
      phone: profileForm.phone.trim(),
    });
    setSavingProfile(false);
    if (res) {
      toast.success("Profile updated successfully!");
    } else {
      toast.error("Failed to update profile.");
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    if (passwordForm.newPassword.length < 8 || !/\d/.test(passwordForm.newPassword)) {
      const msg = "New password must be at least 8 characters and include at least 1 number.";
      setPasswordError(msg);
      toast.error(msg);
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      const msg = "New passwords do not match.";
      setPasswordError(msg);
      toast.error(msg);
      return;
    }
    setChangingPassword(true);
    const res = await api.changePassword(passwordForm.oldPassword, passwordForm.newPassword);
    setChangingPassword(false);
    if (res.ok) {
      toast.success("Password changed successfully!");
      setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } else {
      const msg = res.error || "Failed to change password. Check your current password.";
      setPasswordError(msg);
      toast.error(msg);
    }
  };

  const handleEnablePush = async () => {
    setEnablingPush(true);
    const ok = await requestAndSubscribeWebPush();
    setEnablingPush(false);
    if (typeof window !== "undefined" && "Notification" in window) {
      setPushStatus(Notification.permission as "default" | "granted" | "denied");
    }
    if (ok) {
      toast.success("Browser push notifications enabled for this device.");
    } else {
      toast.error("Could not enable push alerts. Check browser notification permissions.");
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    const data = await api.exportMyData();
    setExportingData(false);
    if (!data) {
      toast.error("Could not export your data right now. Please try again.");
      return;
    }
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `recruitmentalert-account-data-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Account data downloaded.");
    } catch {
      toast.error("Browser blocked the file download.");
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") return;
    setDeletingAccount(true);
    const res = await api.deleteMyAccount();
    setDeletingAccount(false);
    if (res.ok) {
      setDeleteOpen(false);
      toast.success("Your account and data have been permanently deleted.");
      navigate({ to: "/" });
    } else {
      toast.error(res.detail || "Could not delete account.");
    }
  };

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
        <SeoHead
          title="Applicant Dashboard | RecruitmentAlert"
          description="Manage your saved jobs, keyword alerts, notifications, and account details."
          canonicalUrl="/dashboard"
          noindex
        />
        <Nav />
        <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1184px] flex-1 px-4 sm:px-6 py-10 outline-none">
          <div className="space-y-4 animate-pulse" aria-busy="true">
            <div className="h-8 w-56 rounded-md bg-muted" />
            <div className="h-4 w-80 max-w-full rounded bg-muted" />
            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[240px_1fr]">
              <div className="h-44 rounded-[16px] bg-muted" />
              <div className="h-56 rounded-[16px] bg-muted" />
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const tabButtonClass = (tab: DashboardTab) =>
    `flex min-h-[44px] items-center justify-between gap-2 rounded-[14px] px-4 py-2.5 text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
      activeTab === tab
        ? "bg-card border-primary/40 text-primary font-bold border-l-[3px] border-l-primary shadow-xs"
        : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
    }`;

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans flex flex-col">
      <SeoHead
        title="Applicant Dashboard | RecruitmentAlert"
        description="Manage your saved jobs, keyword alerts, notifications, and account details."
        canonicalUrl="/dashboard"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto w-full max-w-[1184px] flex-1 px-4 sm:px-6 py-8 sm:py-12 outline-none font-sans">
        <div className="mb-4">
          <BackButton to="/" label="Back to Home" />
        </div>

        {/* Banner/Header */}
        <div className="mb-8 sm:mb-10 flex flex-col gap-4 sm:gap-6 md:flex-row md:items-center md:justify-between border-b border-border pb-6 sm:pb-8">
          <div>
            <h1 className="flex flex-wrap items-center gap-3 text-3xl sm:text-4xl font-bold tracking-tight text-foreground">
              Applicant Dashboard
              {isStaff && (
                <Link
                  to="/admin"
                  className="inline-flex min-h-[44px] items-center rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90"
                >
                  Admin
                </Link>
              )}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">
              Your saved jobs, keyword alerts, notifications, and account details.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-destructive/50 hover:text-destructive cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Outer Shell Grid (240px wide sidebar) */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Navigation Sidebar */}
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="flex flex-row gap-2 overflow-x-auto pb-4 lg:flex-col lg:overflow-visible lg:pb-0 border-b border-border lg:border-b-0 lg:border-r lg:pr-6 no-scrollbar max-w-full min-w-0"
          >
            <button
              type="button"
              id="tab-saved"
              role="tab"
              aria-selected={activeTab === "saved"}
              aria-controls="panel-saved"
              onClick={() => selectTab("saved")}
              className={tabButtonClass("saved")}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
                Saved Jobs
              </span>
              {savedJobs.length > 0 && (
                <span className="rounded-full bg-muted border border-border px-1.5 py-0.5 text-[10px] font-bold">
                  {savedJobs.length}
                </span>
              )}
            </button>

            <button
              type="button"
              id="tab-notifications"
              role="tab"
              aria-selected={activeTab === "notifications"}
              aria-controls="panel-notifications"
              onClick={() => selectTab("notifications")}
              className={tabButtonClass("notifications")}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                Notifications
              </span>
              {unreadNotifCount > 0 && (
                <span className="rounded-full bg-amber-700 dark:bg-amber-400 text-white dark:text-[#0c1015] px-1.5 py-0.5 text-[10px] font-bold">
                  {unreadNotifCount}
                </span>
              )}
            </button>

            <button
              type="button"
              id="tab-alerts"
              role="tab"
              aria-selected={activeTab === "alerts"}
              aria-controls="panel-alerts"
              onClick={() => selectTab("alerts")}
              className={tabButtonClass("alerts")}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                Keyword Alerts
              </span>
              {keywordWatchers.length > 0 && (
                <span className="rounded-full bg-muted border border-border px-1.5 py-0.5 text-[10px] font-bold">
                  {keywordWatchers.length}
                </span>
              )}
            </button>

            <button
              type="button"
              id="tab-profile"
              role="tab"
              aria-selected={activeTab === "profile"}
              aria-controls="panel-profile"
              onClick={() => selectTab("profile")}
              className={tabButtonClass("profile")}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                My Profile
              </span>
            </button>

            <button
              type="button"
              id="tab-settings"
              role="tab"
              aria-selected={activeTab === "settings"}
              aria-controls="panel-settings"
              onClick={() => selectTab("settings")}
              className={tabButtonClass("settings")}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Settings
              </span>
            </button>
          </div>

          {/* Active Screen Area */}
          <div className="space-y-6 min-w-0">
            {/* SAVED JOBS SCREEN */}
            {activeTab === "saved" && (
              <section id="panel-saved" role="tabpanel" aria-labelledby="tab-saved" className="space-y-6 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <h2 className="text-lg font-bold text-foreground">Saved Recruitments</h2>
                  <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                    {savedJobs.length} {savedJobs.length === 1 ? "job" : "jobs"} bookmarked
                  </span>
                </div>

                {loadingJobs ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2" aria-busy="true">
                    {[1, 2].map((idx) => (
                      <div key={idx} className="h-48 animate-pulse rounded-[16px] border border-border bg-muted/70 p-6" />
                    ))}
                  </div>
                ) : savedJobs.length > 0 ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2">
                    {pageSlice(savedJobs, savedPage, 20).map((job) => {
                      const ref = job.ref || job.id;
                      const agency = job.agency_name || job.agency;
                      const badgeStatus: Status = isJobClosed(job.status, job.closing_date)
                        ? "closed"
                        : job.status === "new_opening"
                          ? "new"
                          : ((job.status || "verified") as Status);
                      const deadlineText = closingLabel(job.closing_date, job.deadline) || "See official notice";
                      const positionsText = job.positions_summary || job.positions || "See official notice";
                      return (
                        <article
                          key={ref}
                          className="group flex flex-col justify-between rounded-[16px] border border-border bg-card p-5 sm:p-6 interactive-card"
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-muted-foreground truncate min-w-0">REF: {ref}</span>
                              <StatusBadge status={badgeStatus} />
                            </div>

                            <div>
                              <h3 className="text-[17px] font-semibold leading-snug text-foreground">
                                <Link
                                  to="/jobs/$jobId"
                                  params={{ jobId: jobSlug(job.title || "", ref) }}
                                  className="hover:text-primary hover:underline"
                                >
                                  {job.title}
                                </Link>
                              </h3>
                              <p className="mt-1 text-[13px] font-medium text-primary">
                                {agency}
                              </p>
                            </div>

                            <div className="border-t border-border pt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                              <div>
                                <span className="block text-muted-foreground text-[12px]">Deadline</span>
                                <span className="font-medium text-foreground">{deadlineText}</span>
                              </div>
                              <div>
                                <span className="block text-muted-foreground text-[12px]">Positions</span>
                                <span className="font-medium text-foreground">{positionsText}</span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-5 pt-3 flex items-center justify-between gap-2 border-t border-border">
                            <button
                              type="button"
                              aria-label={`Remove ${job.title} from saved jobs`}
                              onClick={() => handleRemoveSaved(ref)}
                              className="inline-flex min-h-[44px] items-center justify-center rounded-[10px] border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:text-destructive hover:border-destructive/50 cursor-pointer"
                            >
                              Remove
                            </button>
                            <Link
                              to="/jobs/$jobId"
                              params={{ jobId: jobSlug(job.title || "", ref) }}
                              aria-label={`See how to apply for ${job.title}`}
                              className="inline-flex min-h-[44px] items-center text-[13px] text-primary hover:underline font-semibold"
                            >
                              See how to apply ›
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-14 px-5 border border-dashed border-border rounded-[16px] bg-card">
                    <h3 className="text-base font-semibold text-foreground">No saved jobs yet</h3>
                    <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
                      Bookmark openings on the Jobs Directory to keep them here with their deadlines.
                    </p>
                    <Link
                      to="/jobs"
                      className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      Browse Recruitments
                    </Link>
                  </div>
                )}
                <Pagination label="Saved jobs pagination" itemLabel="saved jobs" page={savedPage} total={savedJobs.length} pageSize={20} onPageChange={setSavedPage} />
              </section>
            )}

            {/* KEYWORD ALERTS SCREEN */}
            {activeTab === "alerts" && (
              <section id="panel-alerts" role="tabpanel" aria-labelledby="tab-alerts" className="space-y-6 text-left">
                <div className="flex items-center justify-between border-b border-border pb-3">
                  <h2 className="text-lg font-bold text-foreground">
                    Keyword Alerts{" "}
                    {keywordWatchers.length > 0 && (
                      <span className="ml-2 text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                        {keywordWatchers.length} {keywordWatchers.length === 1 ? "keyword" : "keywords"}
                      </span>
                    )}
                  </h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  When a new opening matches your keyword, it is added to your Notifications tab. Email sending has not started yet; your saved keyword is ready for when it does. Use &ldquo;all openings&rdquo; to follow every new alert.
                </p>
                <div className="flex flex-col gap-2 rounded-[16px] bg-muted/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-sm text-foreground">Get new jobs on Telegram now. No account needed there.</p>
                  <a
                    href="https://t.me/RecruitmentAlertch"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    Join Telegram
                  </a>
                </div>
                <form
                  className="flex flex-col gap-2 sm:flex-row"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const keyword = newKeyword.trim();
                    if (!keyword || !profileForm.email) return;
                    setAddingKeyword(true);
                    try {
                      await api.subscribeKeyword(profileForm.email, keyword);
                      trackEvent("alert_created",{source:"dashboard"});
                      setKeywordWatchers(await api.getMyKeywordWatchers());
                      setNewKeyword("");
                      toast.success("Keyword alert added.");
                    } catch (err: any) {
                      toast.error(err?.message || "Could not add that keyword alert.");
                    } finally {
                      setAddingKeyword(false);
                    }
                  }}
                >
                  <label htmlFor="dashboard-new-keyword" className="sr-only">
                    Add keyword alert
                  </label>
                  <input
                    id="dashboard-new-keyword"
                    name="keyword"
                    value={newKeyword}
                    onChange={(e) => setNewKeyword(e.target.value)}
                    placeholder="e.g. customs, nursing, Kaduna, all openings"
                    maxLength={100}
                    className="flex-1 min-h-[44px] rounded-full border border-border bg-background px-4 py-2.5 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                  <button
                    type="submit"
                    disabled={addingKeyword || loadingJobs || !authChecked || !newKeyword.trim() || !profileForm.email}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                  >
                    {addingKeyword ? "Adding…" : loadingJobs || !authChecked || !profileForm.email ? "Checking account…" : "Add alert"}
                  </button>
                </form>

                {keywordWatchers.length > 0 ? (
                  <div className="space-y-3">
                    {pageSlice(keywordWatchers, watchersPage, 20).map((w) => (
                      <div
                        key={w.id}
                        className="flex items-center justify-between gap-4 rounded-[16px] border border-border bg-card p-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="text-sm font-bold text-foreground break-words">{w.keyword}</p>
                          <p className="text-xs text-muted-foreground">
                            {w.is_active ? "Active" : "Inactive"}
                            {w.created_at ? " · Since " + safeFormatDate(w.created_at) : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove keyword alert for ${w.keyword}`}
                          onClick={() => handleRemoveWatcher(w.id)}
                          disabled={removingWatcherId === w.id}
                          className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:text-destructive hover:border-destructive/50 disabled:opacity-50 cursor-pointer"
                        >
                          {removingWatcherId === w.id ? "Removing…" : "Remove"}
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-14 px-5 border border-dashed border-border rounded-[16px] bg-card">
                    <h3 className="text-base font-semibold text-foreground">No keyword alerts yet</h3>
                    <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
                      Add a keyword above to save it to your account. Email sending has not started yet; join Telegram for alerts now.
                    </p>
                    <Link
                      to="/search"
                      search={{ q: "" }}
                      className="mt-6 inline-flex min-h-[42px] items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
                    >
                      Search Recruitments
                    </Link>
                  </div>
                )}
                <Pagination label="Keyword alerts pagination" itemLabel="keyword alerts" page={watchersPage} total={keywordWatchers.length} pageSize={20} onPageChange={setWatchersPage} />
              </section>
            )}

            {/* NOTIFICATIONS SCREEN */}
            {activeTab === "notifications" && (
              <section id="panel-notifications" role="tabpanel" aria-labelledby="tab-notifications" className="space-y-6 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <h2 className="text-lg font-bold text-foreground">
                    Recent Alerts{" "}
                    {unreadNotifCount > 0 && (
                      <span className="ml-2 text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">
                        {unreadNotifCount} unread
                      </span>
                    )}
                  </h2>
                  {unreadNotifCount > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="inline-flex min-h-[44px] items-center text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {notifications.length > 0 ? (
                  <div className="space-y-3">
                    {pageSlice(notifications, notificationsPage, 20).map((notif) => {
                      const isUnread = !notif.is_read;
                      return (
                        <button
                          type="button"
                          key={notif.id}
                          onClick={() => handleNotificationClick(notif)}
                          className={`relative flex w-full text-left items-start gap-3 rounded-[16px] border p-4 transition-colors cursor-pointer ${
                            isUnread
                              ? "bg-card border-primary/45 hover:border-primary"
                              : "bg-card border-border hover:border-border/80"
                          }`}
                        >
                          {isUnread && (
                            <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                          )}

                          <span className="flex-1 min-w-0 space-y-1.5">
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <span className="flex flex-wrap items-center gap-2 min-w-0">
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                    notif.notification_type === "NEW_JOB"
                                      ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/30"
                                      : notif.notification_type === "DEADLINE_WARNING"
                                        ? "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/30"
                                        : "bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30"
                                  }`}
                                >
                                  {notif.notification_type.replace(/_/g, " ")}
                                </span>
                                <span className={`text-sm font-semibold ${isUnread ? "text-foreground" : "text-muted-foreground"}`}>
                                  {notif.title}
                                </span>
                              </span>
                              <span className="text-[11px] text-muted-foreground font-mono shrink-0">
                                {safeFormatDate(notif.created_at)}
                              </span>
                            </span>
                            <span className="block text-sm text-muted-foreground leading-relaxed">
                              {notif.body}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[16px] border border-dashed border-border bg-card p-12 text-center space-y-2">
                    <h3 className="text-base font-semibold text-foreground">No notifications yet</h3>
                    <p className="text-sm text-muted-foreground max-w-md mx-auto">
                      New openings will appear here as soon as they are published. Add a keyword alert to also receive email updates.
                    </p>
                  </div>
                )}
                <Pagination label="Notifications pagination" itemLabel="notifications" page={notificationsPage} total={notifications.length} pageSize={20} onPageChange={setNotificationsPage} />
                {notificationsTotal > notifications.length && <p className="text-xs text-muted-foreground">Showing latest {notifications.length} of {notificationsTotal} notifications.</p>}
              </section>
            )}

            {/* PROFILE SCREEN */}
            {activeTab === "profile" && (
              <section
                id="panel-profile"
                role="tabpanel"
                aria-labelledby="tab-profile"
                className="rounded-[16px] border border-border bg-card p-5 sm:p-6 space-y-6 text-left"
              >
                <div>
                  <h2 className="text-lg font-bold text-foreground">Applicant Profile</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Manage your account details and contact information.
                  </p>
                </div>

                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-first-name" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        First Name
                      </label>
                      <input
                        id="profile-first-name"
                        name="given-name"
                        type="text"
                        autoComplete="given-name"
                        required
                        value={profileForm.firstName}
                        onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                        className="min-h-[44px] rounded-[10px] border border-border bg-background px-3 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-last-name" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Last Name
                      </label>
                      <input
                        id="profile-last-name"
                        name="family-name"
                        type="text"
                        autoComplete="family-name"
                        value={profileForm.lastName}
                        onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })}
                        className="min-h-[44px] rounded-[10px] border border-border bg-background px-3 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-email" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Email Address
                      </label>
                      <input
                        id="profile-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        disabled
                        aria-describedby="profile-email-note"
                        value={profileForm.email}
                        className="min-h-[44px] rounded-[10px] border border-border bg-muted text-muted-foreground px-3 py-2.5 text-base sm:text-sm cursor-not-allowed"
                      />
                      <p id="profile-email-note" className="text-[11px] text-muted-foreground">
                        Account email is locked for security.{" "}
                        <Link to="/contact" className="text-primary hover:underline">
                          Contact support
                        </Link>{" "}
                        if you need to change it.
                      </p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-phone" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Phone Number
                      </label>
                      <input
                        id="profile-phone"
                        name="tel"
                        type="tel"
                        autoComplete="tel"
                        placeholder="+234 812 345 6789"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        className="min-h-[44px] rounded-[10px] border border-border bg-background px-3 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                      />
                    </div>
                  </div>

                  <div className="border-t border-border pt-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-6 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {savingProfile ? "Saving..." : "Save Profile"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* SETTINGS SCREEN */}
            {activeTab === "settings" && (
              <div id="panel-settings" role="tabpanel" aria-labelledby="tab-settings" className="space-y-6">
                {/* Browser Push Notifications Card */}
                <section className="rounded-[16px] border border-border bg-card p-5 sm:p-6 space-y-4 text-left">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
                        <Bell className="size-4 text-primary" aria-hidden="true" />
                        Browser Push Alerts
                      </h2>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Receive instant browser notifications on this device when newly verified recruitment alerts are published.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={enablingPush || pushStatus === "unsupported" || pushStatus === "denied"}
                      onClick={handleEnablePush}
                      className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-5 text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {enablingPush
                        ? "Enabling..."
                        : pushStatus === "granted"
                          ? "Re-sync device alerts"
                          : pushStatus === "denied"
                            ? "Blocked in browser"
                            : pushStatus === "unsupported"
                              ? "Not supported on browser"
                              : "Enable push alerts"}
                    </button>
                  </div>
                  {pushStatus === "denied" && (
                    <p className="text-xs text-muted-foreground">
                      Notifications are currently blocked for this site in your browser settings. Allow notifications in your site permissions, then reload to enable alerts.
                    </p>
                  )}
                </section>

                {/* Change Password Card */}
                <section className="rounded-[16px] border border-border bg-card p-5 sm:p-6 space-y-5 text-left">
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Security &amp; Password</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Update your account password. Must be at least 8 characters and include at least 1 number.
                    </p>
                    {profileForm.authProvider === "google" && (
                      <p className="mt-2 rounded-[10px] border border-border bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
                        You signed up with Google and do not have a local password yet. If you want to add an email password, use{" "}
                        <Link to="/forgot-password" search={{ token: "" }} className="font-semibold text-primary hover:underline">
                          Reset Password ›
                        </Link>
                      </p>
                    )}
                  </div>

                  {profileForm.authProvider !== "google" && (
                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-current" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Current Password
                        </label>
                        <input
                          id="password-current"
                          name="current-password"
                          type="password"
                          autoComplete="current-password"
                          required
                          placeholder="••••••••"
                          value={passwordForm.oldPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                          className="min-h-[44px] rounded-[10px] border border-border bg-background px-3 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-new" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          New Password
                        </label>
                        <div className="relative">
                          <input
                            id="password-new"
                            name="new-password"
                            type={showNewPassword ? "text" : "password"}
                            autoComplete="new-password"
                            required
                            placeholder="8+ chars, 1 number"
                            value={passwordForm.newPassword}
                            onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                            className="w-full min-h-[44px] rounded-[10px] border border-border bg-background pl-3 pr-11 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                          />
                          <button
                            type="button"
                            aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                            aria-pressed={showNewPassword}
                            onClick={() => setShowNewPassword((prev) => !prev)}
                            className="absolute right-0.5 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                          >
                            {showNewPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-confirm" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Confirm New Password
                        </label>
                        <input
                          id="password-confirm"
                          name="confirm-new-password"
                          type={showNewPassword ? "text" : "password"}
                          autoComplete="new-password"
                          required
                          placeholder="••••••••"
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                          className="min-h-[44px] rounded-[10px] border border-border bg-background px-3 py-2.5 text-base sm:text-sm text-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                        />
                      </div>
                    </div>

                    {passwordError && (
                      <div role="alert" className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
                        {passwordError}
                      </div>
                    )}

                    <div className="border-t border-border pt-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="inline-flex min-h-[42px] items-center justify-center rounded-full bg-primary hover:bg-primary/90 text-primary-foreground px-6 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {changingPassword ? "Updating..." : "Update Password"}
                      </button>
                    </div>
                  </form>
                  )}
                </section>

                {/* Privacy & Data Rights (NDPA 2023) */}
                <section className="rounded-[16px] border border-border bg-card p-5 sm:p-6 space-y-4 text-left">
                  <div>
                    <h2 className="text-lg font-bold text-foreground">Privacy &amp; Data Rights</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Under the Nigeria Data Protection Act (NDPA 2023), you can export a copy of your account data or permanently delete your account at any time.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={handleExportData}
                      disabled={exportingData}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border bg-background px-5 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
                    >
                      <Download className="size-4" aria-hidden="true" />
                      {exportingData ? "Preparing export..." : "Download my data (JSON)"}
                    </button>
                    {!isStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteConfirmText("");
                          setDeleteOpen(true);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-destructive/40 bg-destructive/5 px-5 text-xs font-semibold text-destructive hover:bg-destructive/12 cursor-pointer"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        Delete my account
                      </button>
                    )}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      </main>

      <AccessibleModal
        isOpen={deleteOpen}
        onClose={() => !deletingAccount && setDeleteOpen(false)}
        title="Delete your RecruitmentAlert account?"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">
            This permanently removes your profile, saved jobs, keyword alert subscriptions, and in-app notifications. This action cannot be undone.
          </p>
          <div className="space-y-1.5">
            <label htmlFor="confirm-delete-input" className="block text-xs font-semibold text-foreground">
              Type <span className="font-mono text-destructive">DELETE</span> to confirm
            </label>
            <input
              id="confirm-delete-input"
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full min-h-[44px] rounded-[10px] border border-border bg-background px-3 text-base sm:text-sm text-foreground focus:border-destructive"
            />
          </div>
          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={deletingAccount}
              onClick={() => setDeleteOpen(false)}
              className="inline-flex min-h-[44px] items-center rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingAccount || deleteConfirmText.trim().toUpperCase() !== "DELETE"}
              onClick={handleDeleteAccount}
              className="inline-flex min-h-[44px] items-center rounded-full bg-destructive px-5 text-xs font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              {deletingAccount ? "Deleting..." : "Permanently Delete"}
            </button>
          </div>
        </div>
      </AccessibleModal>

      <Footer />
    </div>
  );
}
