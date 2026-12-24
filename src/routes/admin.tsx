import { createFileRoute, Outlet, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ShieldAlert,
  ShieldCheck,
  Building2,
  Users,
  LogOut,
  Menu,
  X,
  ChevronRight,
  PlusCircle,
  FileText,
  LayoutDashboard,
  BarChart3,
  Landmark,
  SlidersHorizontal,
  ArrowRightLeft,
  ClipboardList,
  Cpu,
  Image as ImageIcon,
  Layers,
  Send,
  Globe,
  Tags,
  KeyRound,
} from "lucide-react";
import {
  adminApi,
  getAdminUser,
  type AdminUser,
} from "../lib/adminApi";
import { Logo, ThemeToggle } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { cn } from "../lib/utils";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

const ADMIN_PAGE_LABELS: Record<string, string> = {
  "": "Dashboard",
  alerts: "Alert Queue",
  "jobs-create": "Post New Job",
  agencies: "Agencies",
  institutions: "Institutions",
  taxonomies: "Taxonomies",
  blog: "Blog Posts",
  cms: "Pages & Navigation",
  media: "Media Library",
  users: "Users",
  notifications: "Notifications & Social",
  operations: "Operations",
  analytics: "Analytics & Backups",
  automation: "API Keys & Webhooks",
  seo: "SEO",
  settings: "Settings",
  security: "Security",
  audit: "Audit Log",
  redirects: "Redirects",
  login: "Admin Sign In",
  "sign-in": "Admin Sign In",
  "accept-invite": "Accept Invite",
};

function adminPageLabel(pathname: string): string {
  const slug = pathname.replace(/^\/admin\/?/, "").split("/")[0] || "";
  return ADMIN_PAGE_LABELS[slug] || slug.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Dashboard";
}

function AdminLayout() {
  const location = useLocation();
  const pageLabel = adminPageLabel(location.pathname);
  const navigate = useNavigate();
  const isLoginPage =
    location.pathname === "/admin/login" ||
    location.pathname === "/admin/sign-in" ||
    location.pathname === "/admin/accept-invite";

  const [pendingCount, setPendingCount] = useState<number>(0);
  const [apiConnected, setApiConnected] = useState<boolean | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);

  // 1. Auth Guard for all /admin/* except /admin/login (verifies HttpOnly cookie session via /auth/me/)
  useEffect(() => {
    if (isLoginPage) {
      setAuthReady(true);
      return;
    }

    let cancelled = false;
    const cached = getAdminUser();
    if (cached) {
      // Show shell immediately for returning staff; server still
      // enforces every API call and verifySession below redirects
      // to login if the session is actually gone.
      setUser(cached);
      setAuthReady(true);
    }

    const verifySession = async () => {
      try {
        const me = await adminApi.getMe();
        if (cancelled) return;
        if (!me) {
          setAuthReady(false);
          setUser(null);
          navigate({ to: "/admin/login" });
          return;
        }
        setUser(me);
        setAuthReady(true);
      } catch {
        if (cancelled) return;
        setAuthReady(false);
        setUser(null);
        navigate({ to: "/admin/login" });
      }
    };

    void verifySession();
    return () => {
      cancelled = true;
    };
  }, [isLoginPage, navigate]);

  // 2. Poll pending alerts count every 60 seconds (paused on hidden tabs;
  // alert-stats responses are deduped/cached client-side for 15s)
  useEffect(() => {
    if (isLoginPage || !authReady || !user) return;

    const fetchStats = async () => {
      try {
        const stats = await adminApi.getAlertStats();
        if (stats && typeof stats.pending_count === "number") {
          setPendingCount(stats.pending_count);
          setApiConnected(true);
        }
      } catch {
        setApiConnected(false);
      }
    };

    fetchStats();
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetchStats();
    }, 60000);
    return () => clearInterval(interval);
  }, [isLoginPage, authReady, user]);

  // Sync user state & theme preference on navigation
  useEffect(() => {
    const cached = getAdminUser();
    if (cached) setUser(cached);
    try {
      const savedTheme = localStorage.getItem("theme");
      if (savedTheme === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    } catch {
      // ignore storage errors
    }
  }, [location.pathname]);

  const handleLogout = async () => {
    await adminApi.logout();
    navigate({ to: "/admin/login" });
  };

  if (isLoginPage) {
    return <Outlet />;
  }

  if (!authReady) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center font-sans">
        <SeoHead
          title={`${pageLabel} | Admin | RecruitmentAlert`}
          description="RecruitmentAlert editorial console."
          noindex
        />
        <p className="text-xs text-muted-foreground">Checking staff session…</p>
      </div>
    );
  }

  const hasPerm = (perm?: string) => {
    if (!perm) return true;
    if (!user?.permissions) return true;
    return user.permissions.includes(perm);
  };

  const navItems = [
    {
      label: "Dashboard",
      to: "/admin",
      icon: LayoutDashboard,
      exact: true,
      permission: "dashboard:read",
    },
    {
      label: "Analytics",
      to: "/admin/analytics",
      icon: BarChart3,
      permission: "analytics:read",
    },
    {
      label: "Alert Queue",
      to: "/admin/alerts",
      icon: ShieldAlert,
      badge: pendingCount > 0 ? pendingCount : null,
      permission: "alerts:read",
    },
    {
      label: "Post New Job",
      to: "/admin/jobs-create",
      icon: PlusCircle,
      permission: "alerts:create",
    },
    {
      label: "Agencies",
      to: "/admin/agencies",
      icon: Building2,
      permission: "agencies:read",
    },
    {
      label: "Institutions",
      to: "/admin/institutions",
      icon: Landmark,
      permission: "institutions:read",
    },
    {
      label: "Taxonomies",
      to: "/admin/taxonomies",
      icon: Tags,
      permission: "taxonomies:read",
    },
    {
      label: "Blog Posts",
      to: "/admin/blog",
      icon: FileText,
      permission: "blog:read",
    },
    {
      label: "Media Library",
      to: "/admin/media",
      icon: ImageIcon,
      permission: "media:read",
    },
    {
      label: "Pages & Navigation",
      to: "/admin/cms",
      icon: Layers,
      permission: "cms:read",
    },
    {
      label: "Users",
      to: "/admin/users",
      icon: Users,
      permission: "users:read",
    },
    {
      label: "Redirects",
      to: "/admin/redirects",
      icon: ArrowRightLeft,
      permission: "redirects:read",
    },
    {
      label: "SEO & Covers",
      to: "/admin/seo",
      icon: Globe,
      permission: "seo:read",
    },
    {
      label: "Audit Logs",
      to: "/admin/audit",
      icon: ClipboardList,
      permission: "audit:read",
    },
    {
      label: "Operations",
      to: "/admin/operations",
      icon: Cpu,
      permission: "jobs:read",
    },
    {
      label: "Notifications & Social",
      to: "/admin/notifications",
      icon: Send,
      permission: "notifications:read",
    },
    {
      label: "Settings & Flags",
      to: "/admin/settings",
      icon: SlidersHorizontal,
      permission: "settings:read",
    },
    {
      label: "API & Webhooks",
      to: "/admin/automation",
      icon: KeyRound,
      permission: "automation:manage",
    },
    {
      label: "Security",
      to: "/admin/security",
      icon: ShieldCheck,
      permission: "security:self",
    },
  ].filter((item) => hasPerm(item.permission));

  return (
    <div className="min-h-screen bg-background dark:bg-[#0a2416] text-foreground font-sans antialiased flex flex-col">
      <SeoHead
        title={`${pageLabel} | Admin | RecruitmentAlert`}
        description="RecruitmentAlert editorial console."
        noindex
      />
      {/* STEP 6: Top Brand Border Indicator (RecruitmentAlert emerald; gold in dark mode) */}
      <div className="h-[3px] w-full bg-[#0e311d] dark:bg-[#d3ab56] shrink-0" />

      <div className="flex-1 flex flex-col md:flex-row min-h-0">
        {/* Mobile Nav Top Bar */}
        <div className="md:hidden flex items-center justify-between px-4 py-3 bg-card border-b border-border">
          <div className="flex items-center gap-2">
            <Logo />
            <span className="text-[11px] uppercase font-semibold tracking-wider bg-[#0e311d] text-white border border-[#0e311d] px-2 py-0.5 rounded-[6px] font-sans">
              ADMIN
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-md bg-muted"
              aria-label="Toggle navigation"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Sidebar (240px) */}
        <aside
          className={cn(
            "w-full md:w-60 bg-card dark:bg-[#0e311d] border-r border-border dark:border-[#0a2416] flex flex-col justify-between shrink-0 transition-all z-30",
            mobileMenuOpen ? "block" : "hidden md:flex"
          )}
        >
          <div>
            {/* Logo & Admin Badge Header */}
            <div className="hidden md:flex flex-col gap-2 px-5 py-4 border-b border-border dark:border-white/10">
              <Logo />
              <span className="self-start text-[10px] uppercase font-bold tracking-wider bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] border border-[#0e311d] dark:border-[#d3ab56] px-2 py-0.5 rounded-[6px] font-sans">
                Admin
              </span>
            </div>

            {/* Navigation */}
            <nav className="p-3 space-y-1 font-sans">
              <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground dark:text-emerald-100/60">
                Navigation
              </div>
              {navItems.map((item) => {
                const isActive = item.exact
                  ? location.pathname === "/admin" || location.pathname === "/admin/"
                  : location.pathname.startsWith(item.to);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center justify-between px-3 py-2.5 rounded-[6px] text-sm font-medium transition-all group font-sans",
                      isActive
                        ? "bg-[#0e311d] text-white border border-[#0e311d] dark:bg-white/10 dark:border-white/20"
                        : "text-muted-foreground hover:bg-[#0e311d]/5 hover:text-[#0e311d] dark:text-emerald-50/75 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive ? "text-[#d3ab56]" : "text-muted-foreground group-hover:text-[#0e311d] dark:text-emerald-100/60 dark:group-hover:text-white"
                        )}
                      />
                      <span>{item.label}</span>
                    </div>
                    {item.badge !== null && item.badge !== undefined && (
                      <span className="ml-auto font-mono text-[11px] bg-[#d3ab56]/15 text-[#8a6d1f] dark:text-[#d3ab56] border border-[#d3ab56]/40 font-semibold px-2 py-0.5 rounded-[6px]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer : User Info & Logout */}
          <div className="p-3 border-t border-border dark:border-white/10 bg-muted/30 dark:bg-white/5">
            <div className="flex items-center justify-between px-3 py-2 rounded-[6px] bg-card dark:bg-white/5 border border-border dark:border-white/10">
              <div className="overflow-hidden pr-2">
                <div className="flex items-center gap-1.5">
                  <span className="block text-xs font-semibold text-foreground dark:text-white truncate font-sans">
                    {user?.username || "Staff Admin"}
                  </span>
                  {user?.role_label && (
                    <span className="shrink-0 rounded bg-[#0e311d]/10 dark:bg-[#d3ab56]/20 text-[#0e311d] dark:text-[#d3ab56] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">
                      {user.role_label}
                    </span>
                  )}
                </div>
                {user?.email && (
                  <span
                    title={user.email}
                    className="block text-[11px] text-muted-foreground dark:text-emerald-100/70 font-sans w-full max-w-[130px] whitespace-nowrap overflow-hidden text-ellipsis"
                  >
                    {user.email}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={handleLogout}
                title="Log out"
                aria-label="Log out"
                className="p-1.5 text-muted-foreground dark:text-emerald-100/70 hover:text-destructive dark:hover:text-white hover:bg-destructive/10 dark:hover:bg-white/10 rounded transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 bg-background dark:bg-[#0a2416] flex flex-col min-h-screen outline-none">
          {/* Top bar header */}
          <header className="h-14 border-b border-border dark:border-[#0a2416] bg-card dark:bg-[#0e311d] px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0 min-w-0">
            <div className="flex min-w-0 items-center gap-2 text-xs font-sans text-muted-foreground dark:text-emerald-100/70">
              <span className="text-muted-foreground dark:text-emerald-100/70 font-medium">Admin</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground dark:text-emerald-100/70" />
              <span className="text-[#0e311d] dark:text-white font-semibold capitalize">
                {pageLabel}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs font-sans">
              <span className="hidden md:inline-flex">
                <ThemeToggle />
              </span>
              <div
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1 rounded-[6px] border font-sans text-[11px] font-semibold",
                  apiConnected === false
                    ? "bg-destructive/10 border-destructive/30 text-destructive"
                    : "bg-[#0e311d]/5 dark:bg-white/10 border-[#0e311d]/20 dark:border-white/20 text-[#0e311d] dark:text-white"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    apiConnected === false
                      ? "bg-destructive"
                      : apiConnected === true
                        ? "bg-[#0a5c38] dark:bg-[#3fb68e]"
                        : "bg-muted-foreground animate-pulse"
                  )}
                />
                {apiConnected === false ? "API Disconnected" : apiConnected === true ? "API Connected" : "Checking API…"}
              </div>
            </div>
          </header>

          {/* Dynamic page content */}
          <div className="min-w-0 p-4 md:p-6 flex-1">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

