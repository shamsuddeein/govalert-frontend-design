import { createFileRoute, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { Nav, Footer } from "../components/layout";
import { StatusBadge, type Status } from "./index";
import { toast } from "sonner";
import { safeFormatDate, isJobClosed } from "../lib/formatDate";
import { jobSlug } from "../lib/jobSlug";
import { isAuthenticated, api, type ApiWebNotification, type ApiKeywordWatcher } from "../lib/api";
import { getAdminUser } from "../lib/adminApi";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

function parseTabFromSearch(searchStr: string): "saved" | "notifications" | "alerts" | "profile" | "settings" | null {
  const tab = new URLSearchParams(searchStr).get("tab");
  if (tab === "saved" || tab === "notifications" || tab === "alerts" || tab === "profile" || tab === "settings") {
    return tab;
  }
  return null;
}

function DashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isStaff, setIsStaff] = useState(false);

  const [activeTab, setActiveTab] = useState<"saved" | "notifications" | "alerts" | "profile" | "settings">(() => {
    if (typeof window !== "undefined") {
      return parseTabFromSearch(window.location.search) || "saved";
    }
    return "saved";
  });

  useEffect(() => {
    const adminUser = getAdminUser();
    setIsStaff(Boolean(adminUser?.is_staff || adminUser?.is_superuser));
  }, []);

  useEffect(() => {
    const tabFromUrl = parseTabFromSearch(location.searchStr || "");
    if (tabFromUrl) {
      setActiveTab(tabFromUrl);
    }
  }, [location.searchStr]);
  const [newKeyword, setNewKeyword] = useState("");
  const [addingKeyword, setAddingKeyword] = useState(false);
  const [savedJobs, setSavedJobs] = useState<any[]>([]);
  const [keywordWatchers, setKeywordWatchers] = useState<ApiKeywordWatcher[]>([]);
  const [removingWatcherId, setRemovingWatcherId] = useState<number | null>(null);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [notifications, setNotifications] = useState<ApiWebNotification[]>([]);
  const [unreadNotifCount, setUnreadNotifCount] = useState(0);

  // Profile Form State
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    phone: "",
  });
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  // Password Form State
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [changingPassword, setChangingPassword] = useState(false);

  // Load profile, saved jobs, and notifications from API
  const loadUserData = async () => {
    if (!isAuthenticated()) {
      navigate({ to: "/sign-in" });
      return;
    }
    
  setAuthChecked(true);
    setLoadingJobs(true);
    setLoadingProfile(true);

    try {
      const [profileRes, jobsRes, notifRes, watchersRes] = await Promise.all([
        api.getMe(),
        api.getSavedJobs(),
        api.getNotifications(), api.getMyKeywordWatchers(),
      ]);

      if (profileRes) {
        setProfileForm({
          firstName: profileRes.first_name || "",
          lastName: profileRes.last_name || "",
          email: profileRes.email || "",
          phone: profileRes.phone || "",
        });
      } else if (!isAuthenticated()) {
        toast.error("Your session has expired. Please sign in again.");
        navigate({ to: "/sign-in" });
        return;
      }

      if (jobsRes) {
        setSavedJobs(jobsRes);
      }

      if (watchersRes) {
        setKeywordWatchers(watchersRes);
      }

      if (notifRes) {
        setNotifications(notifRes.results || []);
        setUnreadNotifCount((notifRes.results || []).filter((n) => !n.is_read).length);
      }
    } catch (e) {
      console.warn("Failed to load user dashboard data:", e);
    } finally {
      setLoadingJobs(false);
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    loadUserData();
  }, []);

  const handleSignOut = async () => {
    await api.logout();
    toast.success("Signed out successfully.");
    navigate({ to: "/sign-in" });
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
      toast.success("All notifications marked as read");
    }
  };

  const handleNotificationClick = async (notif: ApiWebNotification) => {
    if (!notif.is_read) {
      api.markNotificationRead(notif.id);
      setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n)));
      setUnreadNotifCount((prev) => Math.max(0, prev - 1));
    }
    if (notif.target_url) {
      navigate({ to: notif.target_url as any });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    const res = await api.updateMe({
      first_name: profileForm.firstName,
      last_name: profileForm.lastName,
      phone: profileForm.phone,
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
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("New passwords do not match!");
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      toast.error("Password must be at least 8 characters.");
      return;
    }
    setChangingPassword(true);
    const success = await api.changePassword(passwordForm.oldPassword, passwordForm.newPassword);
    setChangingPassword(false);
    if (success) {
      toast.success("Password changed successfully!");
      setPasswordForm({ oldPassword: "", newPassword: "", confirmPassword: "" });
    } else {
      toast.error("Failed to change password. Check old password.");
    }
  };
  if (!authChecked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <SeoHead
          title="Applicant Dashboard — RecruitmentAlert"
          description="Manage your saved jobs, keyword alerts, notifications, and account details."
          canonicalUrl="/dashboard"
          noindex
        />
        <p className="text-sm text-muted-foreground">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground selection:bg-secondary/25 font-sans">
      <SeoHead
        title="Applicant Dashboard — RecruitmentAlert"
        description="Manage your saved jobs, keyword alerts, notifications, and account details."
        canonicalUrl="/dashboard"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-[1184px] px-4 sm:px-6 py-8 sm:py-12 outline-none font-sans">
        <div className="mb-4">
          <BackButton to="/" label="Back to Home" />
        </div>
        {/* Banner/Header */}
        <div className="mb-8 sm:mb-10 flex flex-col gap-4 sm:gap-6 md:flex-row md:items-center md:justify-between border-b border-border/40 pb-6 sm:pb-8">
          <div>
            <h1 className="flex flex-wrap items-center gap-3 text-3xl sm:text-4xl font-bold tracking-tight text-primary">Applicant Dashboard{isStaff && (<Link to="/admin" className="rounded-full bg-[#0a5c38] px-3 py-1.5 text-xs font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#3fb68e] dark:text-zinc-950">Admin</Link>)}</h1>
            <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
              Your saved jobs, keyword alerts, notifications, and account details.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-10 items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-muted-foreground transition-colors hover:border-[#b91c1c]/40 hover:text-[#b91c1c] cursor-pointer"
            >
              Sign out
            </button>
          </div>
        </div>

        {/* Outer Shell Grid (240px wide sidebar) */}
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
          {/* Navigation Sidebar */}
          <aside className="flex flex-row gap-2 overflow-x-auto pb-4 lg:flex-col lg:overflow-visible lg:pb-0 border-b border-border/40 lg:border-b-0 lg:border-r lg:border-border/40 lg:pr-6 no-scrollbar max-w-full min-w-0">
            <button
              onClick={() => setActiveTab("saved")}
              className={`flex items-center justify-between rounded-[18px] px-4 py-3 text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
                activeTab === "saved"
                  ? "bg-muted border-[#0a5c38]/40 dark:border-[#3fb68e]/40 text-[#0a5c38] dark:text-[#3fb68e] font-bold border-l-3 border-l-[#0a5c38] dark:border-l-[#3fb68e]"
                  : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z" />
                </svg>
                Saved Jobs
              </span>
              {savedJobs.length > 0 && (
                <span className="rounded-full bg-muted/60 border border-border px-1.5 py-0.5 text-[10px] font-bold">
                  {savedJobs.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab("notifications")}
              className={`flex items-center justify-between rounded-[18px] px-4 py-3 text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
                activeTab === "notifications"
                  ? "bg-muted border-[#0a5c38]/40 dark:border-[#3fb68e]/40 text-[#0a5c38] dark:text-[#3fb68e] font-bold border-l-3 border-l-[#0a5c38] dark:border-l-[#3fb68e]"
                  : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                </svg>
                Notifications
              </span>
              {notifications.some((n) => !n.is_read) && (
                <span className="size-2 rounded-full bg-[#b45309]" />
              )}
            </button>

                          <button
              onClick={() => setActiveTab("alerts")}
                className={"flex items-center justify-between rounded-[18px] px-4 py-3 text-xs font-semibold shrink-0 cursor-pointer border transition-colors " + (activeTab === "alerts"
                  ? "bg-muted border-[#0a5c38]/40 dark:border-[#3fb68e]/40 text-[#0a5c38] dark:text-[#3fb68e] font-bold border-l-3 border-l-[#0a5c38] dark:border-l-[#3fb68e]"
                  : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
                Keyword Alerts
              </span>
              {keywordWatchers.length > 0 && (
                <span className="rounded-full bg-muted/60 border border-border px-1.5 py-0.5 text-[10px] font-bold">
                  {keywordWatchers.length}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("profile")}
              className={`flex items-center rounded-[18px] px-4 py-3 text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
                activeTab === "profile"
                  ? "bg-muted border-[#0a5c38]/40 dark:border-[#3fb68e]/40 text-[#0a5c38] dark:text-[#3fb68e] font-bold border-l-3 border-l-[#0a5c38] dark:border-l-[#3fb68e]"
                  : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                My Profile
              </span>
            </button>

            <button
              onClick={() => setActiveTab("settings")}
              className={`flex items-center rounded-[18px] px-4 py-3 text-xs font-semibold shrink-0 cursor-pointer border transition-colors ${
                activeTab === "settings"
                  ? "bg-muted border-[#0a5c38]/40 dark:border-[#3fb68e]/40 text-[#0a5c38] dark:text-[#3fb68e] font-bold border-l-3 border-l-[#0a5c38] dark:border-l-[#3fb68e]"
                  : "text-muted-foreground border-transparent hover:bg-muted hover:text-foreground"
              }`}
            >
              <span className="flex items-center gap-2">
                <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Settings
              </span>
            </button>
          </aside>

          {/* Active Screen Area */}
          <div className="space-y-6">
            {/* SAVED JOBS SCREEN */}
            {activeTab === "saved" && (
              <section className="space-y-6 text-left">
                <div className="flex items-center justify-between border-b border-border/40 pb-3">
                  <h3 className="text-[16px] font-bold text-primary">Saved Recruitments</h3>
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {savedJobs.length} {savedJobs.length === 1 ? "job" : "jobs"} bookmarked
                  </span>
                </div>

                {loadingJobs ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2" aria-busy="true">
                    {[1, 2].map((idx) => (
                      <div key={idx} className="h-48 animate-pulse rounded-[18px] bg-muted/50 p-6" />
                    ))}
                  </div>
                ) : savedJobs.length > 0 ? (
                  <div className="grid grid-cols-[minmax(0,1fr)] gap-6 sm:grid-cols-2">
                    {savedJobs.map((job) => {
                      const ref = job.ref || job.id;
                      const agency = job.agency_name || job.agency;
                      const badgeStatus: Status = isJobClosed(job.status, job.closing_date)
                        ? "closed"
                        : job.status === "new_opening"
                          ? "new"
                          : ((job.status || "verified") as Status);
                      return (
                        <div
                          key={ref}
                          className="group flex flex-col justify-between rounded-[18px] bg-muted/50 p-6 interactive-card"
                        >
                          <div className="space-y-4">
                            <div className="flex items-center justify-between gap-2 min-w-0">
                              <span className="font-mono text-[11px] text-muted-foreground truncate min-w-0">REF: {ref}</span>
                              <StatusBadge status={badgeStatus} />
                            </div>

                            <div>
                              <h4 className="text-[17px] font-semibold leading-snug text-foreground">
                                {job.title}
                              </h4>
                              <p className="mt-1 text-[13px] font-medium text-[#0a5c38] dark:text-[#3fb68e]">
                                {agency}
                              </p>
                            </div>

                            <div className="border-t border-border pt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-[13px]">
                              <div>
                                <span className="block text-muted-foreground text-[12px]">Deadline</span>
                                <span className="font-medium text-foreground">{job.deadline ? safeFormatDate(job.deadline) : "See official notice"}</span>
                              </div>
                              <div>
                                <span className="block text-muted-foreground text-[12px]">Positions</span>
                                <span className="font-medium text-foreground">{job.positions || "See official notice"}</span>
                              </div>
                            </div>
                          </div>

                          <div className="mt-6 pt-3 flex items-center justify-between border-t border-border/40">
                            <button
                              type="button"
                              onClick={() => handleRemoveSaved(ref)}
                              className="inline-flex h-[32px] items-center justify-center rounded-[10px] border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-[#b91c1c] hover:border-[#b91c1c]/40 cursor-pointer"
                            >
                              Remove
                            </button>
                            <Link
                              to="/jobs/$jobId"
                              params={{ jobId: jobSlug(job.title || "", ref) }}
                              className="text-[13px] text-[#0a5c38] dark:text-[#3fb68e] hover:underline font-semibold"
                            >
                              View details &rarr;
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-16 border border-dashed border-border rounded-[18px] bg-muted/50">
                    <h4 className="text-sm font-bold text-primary uppercase tracking-wider">No saved jobs yet</h4>
                    <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
                      Bookmark openings on the Recruitments Feed to keep them here with their deadlines.
                    </p>
                    <Link
                      to="/jobs"
                      className="mt-6 inline-flex h-[40px] items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-[#0a5c38]/95"
                    >
                      Browse Recruitments
                    </Link>
                  </div>
                )}
              </section>
            )}

                    {/* KEYWORD ALERTS SCREEN */}
        {activeTab === "alerts" && (
          <section className="space-y-6 text-left">
            <div className="flex items-center justify-between border-b border-border/40 pb-3">
              <h3 className="text-[16px] font-bold text-primary">
                Keyword Alerts {keywordWatchers.length > 0 && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-[#0a5c38]/10 dark:bg-[#3fb68e]/10 text-[#0a5c38] dark:text-[#3fb68e] font-semibold">{keywordWatchers.length} {keywordWatchers.length === 1 ? "keyword" : "keywords"}</span>}
              </h3>
            </div>
            <p className="text-sm text-muted-foreground">
              When a new opening matches your keyword, we email you and add it to your Notifications tab. "all openings" matches every new job.
            </p>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={async (e) => {
                e.preventDefault();
                const keyword = newKeyword.trim();
                if (!keyword || !profileForm.email) return;
                setAddingKeyword(true);
                try {
                  await api.subscribeKeyword(profileForm.email, keyword);
                  setKeywordWatchers(await api.getMyKeywordWatchers());
                  setNewKeyword("");
                  toast.success("Keyword alert added.");
                } catch (err: any) {
                  toast.error(err?.message || "Could not add that keyword alert.");
                } finally { setAddingKeyword(false); }
              }}
            >
              <input aria-label="Keyword alert" value={newKeyword} onChange={(e) => setNewKeyword(e.target.value)} placeholder="e.g. customs, nursing, Kaduna, all openings" maxLength={100} className="flex-1 rounded-full border border-border bg-background px-4 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]" />
              <button type="submit" disabled={addingKeyword || !newKeyword.trim() || !profileForm.email} className="inline-flex h-[42px] items-center justify-center rounded-full bg-[#0a5c38] px-5 text-xs font-semibold text-white dark:bg-[#3fb68e] dark:text-[#0c1015] disabled:opacity-50 cursor-pointer">{addingKeyword ? "Adding…" : "Add alert"}</button>
            </form>
            {keywordWatchers.length > 0 ? (
              <div className="space-y-3">
                {keywordWatchers.map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between gap-4 rounded-[18px] border border-border bg-muted/50 p-4"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-primary">{w.keyword}</p>
                      <p className="text-xs text-muted-foreground">
                        {w.is_active ? "Active" : "Inactive"}
                        {w.created_at ? " · Since " + safeFormatDate(w.created_at) : ""}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRemoveWatcher(w.id)}
                      disabled={removingWatcherId === w.id}
                      className="inline-flex h-[32px] shrink-0 items-center justify-center rounded-[10px] border border-border bg-card px-3 text-xs font-semibold text-muted-foreground hover:text-[#b91c1c] disabled:opacity-50 cursor-pointer"
                    >
                      {removingWatcherId === w.id ? "Removing…" : "Remove"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-16 border border-dashed border-border rounded-[18px] bg-muted/50">
                <h4 className="text-sm font-bold text-primary uppercase tracking-wider">No keyword alerts yet</h4>
                <p className="mt-2 text-sm text-muted-foreground max-w-xs mx-auto">
                  Use Notify Me on a search to get alerted when a verified alert matches a keyword.
                </p>
                <Link
                  to="/search"
                  search={{ q: "" }}
                  className="mt-6 inline-flex h-[40px] items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground hover:bg-[#0a5c38]/95"
                >
                  Search Recruitments
                </Link>
              </div>
            )}
          </section>
        )}

        {/* NOTIFICATIONS SCREEN */}
            {activeTab === "notifications" && (
              <section className="space-y-6 text-left">
                <div className="flex items-center justify-between border-b border-border/40 pb-3">
                  <h3 className="text-[16px] font-bold text-primary">
                    Recent Alerts {unreadNotifCount > 0 && <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-[#0a5c38]/10 dark:bg-[#3fb68e]/10 text-[#0a5c38] dark:text-[#3fb68e] font-semibold">{unreadNotifCount} unread</span>}
                  </h3>
                  {unreadNotifCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-[#0a5c38] dark:text-[#3fb68e] hover:underline cursor-pointer"
                    >
                      Mark all as read
                    </button>
                  )}
                </div>

                {/* Notifications List */}
                {notifications.length > 0 ? (
                  <div className="space-y-3">
                    {notifications.map((notif) => {
                      const isUnread = !notif.is_read;
                      return (
                        <button
                          type="button"
                          key={notif.id}
                          onClick={() => handleNotificationClick(notif)}
                          className={`relative flex w-full text-left items-start gap-4 rounded-[18px] border p-4 transition-all cursor-pointer ${
                            isUnread
                              ? "bg-muted/50 border-[#0a5c38]/40 dark:border-[#3fb68e]/40 hover:border-[#0a5c38]"
                              : "bg-muted/50 border-border hover:border-border/80"
                          }`}
                        >
                          {isUnread && (
                            <span className="absolute left-2.5 top-3.5 size-2 rounded-full bg-[#0a5c38] dark:bg-[#3fb68e]" aria-hidden="true" />
                          )}

                          <div className="flex-1 space-y-1 pl-2">
                            <div className="flex items-center justify-between gap-4">
                              <div className="flex items-center gap-2">
                                <span className={`text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                  notif.notification_type === "NEW_JOB"
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                    : notif.notification_type === "DEADLINE_WARNING"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                    : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                                }`}>
                                  {notif.notification_type.replace("_", " ")}
                                </span>
                                <h4 className={`text-xs font-bold ${isUnread ? "text-primary font-semibold" : "text-muted-foreground"}`}>
                                  {notif.title}
                                </h4>
                              </div>
                              <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                                {safeFormatDate(notif.created_at)}
                              </span>
                            </div>
                            <p className="text-sm text-muted-foreground leading-relaxed">{notif.body}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-[18px] border border-dashed border-border p-12 text-center space-y-2">
                    <p className="text-sm font-semibold text-primary">No Notifications Yet</p>
                    <p className="text-sm text-muted-foreground">New openings will appear here as soon as they are published. Add a keyword alert to also get them by email.</p>
                  </div>
                )}
              </section>
            )}

            {/* PROFILE SCREEN */}
            {activeTab === "profile" && (
              <section className="rounded-[18px] bg-muted/50 p-6 space-y-6 text-left">
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-wider text-primary">Applicant Profile</h3>
                  <p className="text-sm text-muted-foreground">
                    Manage your account details and profile information.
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
                        type="text"
                        required
                        value={profileForm.firstName}
                        onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })}
                        className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-last-name" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Last Name
                      </label>
                      <input
                        id="profile-last-name"
                        type="text"
                        required
                        value={profileForm.lastName}
                        onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })}
                        className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-email" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Email Address
                      </label>
                      <input
                        id="profile-email"
                        type="email"
                        disabled
                        value={profileForm.email}
                        className="rounded-[10px] border border-border bg-muted/50 opacity-70 px-3 py-2.5 text-sm outline-none cursor-not-allowed"
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <label htmlFor="profile-phone" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Phone Number
                      </label>
                      <input
                        id="profile-phone"
                        type="text"
                        placeholder="+234 812 345 6789"
                        value={profileForm.phone}
                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                        className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                      />
                    </div>
                  </div>

                  <div className="border-t border-border pt-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex h-[40px] items-center justify-center rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] px-5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      {savingProfile ? "Saving..." : "Save Profile"}
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* SETTINGS SCREEN */}
            {activeTab === "settings" && (
              <div className="space-y-6">
                

                {/* Change Password Card */}
                <section className="rounded-[18px] bg-muted/50 p-6 space-y-6 text-left">
                  <div>
                    <h3 className="text-sm font-bold uppercase tracking-wider text-primary">Security & Password</h3>
                    <p className="text-sm text-muted-foreground">
                      Update your account security credentials.
                    </p>
                  </div>

                  <form onSubmit={handleChangePassword} className="space-y-4">
                    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-3">
                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-current" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Current Password
                        </label>
                        <input
                          id="password-current"
                          type="password"
                          required
                          placeholder="••••••••"
                          value={passwordForm.oldPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                          className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-new" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          New Password
                        </label>
                        <input
                          id="password-new"
                          type="password"
                          required
                          placeholder="••••••••"
                          value={passwordForm.newPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                          className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                        />
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label htmlFor="password-confirm" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Confirm New Password
                        </label>
                        <input
                          id="password-confirm"
                          type="password"
                          required
                          placeholder="••••••••"
                          value={passwordForm.confirmPassword}
                          onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                          className="rounded-[10px] border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-[#0a5c38] dark:focus:border-[#3fb68e]"
                        />
                      </div>
                    </div>

                    <div className="border-t border-border pt-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={changingPassword}
                        className="inline-flex h-[40px] items-center justify-center rounded-full bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] px-5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {changingPassword ? "Updating..." : "Update Password"}
                      </button>
                    </div>
                  </form>
                </section>
              </div>
            )}
          </div>
        </div>
      </main>

      

      <Footer />
    </div>
  );
}
