import { createFileRoute, Outlet, Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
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
  const [isDesktopViewport, setIsDesktopViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia("(min-width: 1024px)").matches : true
  );
  const [user, setUser] = useState<AdminUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const wasDrawerOpenRef = useRef<boolean>(false);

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

  // Sync user state & theme preference on navigation, close mobile drawer
  useEffect(() => {
    setMobileMenuOpen(false);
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

  // Track desktop (>= 1024px) breakpoint; auto-close mobile drawer on resize
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => {
      setIsDesktopViewport(mq.matches);
      if (mq.matches) {
        setMobileMenuOpen(false);
      }
    };
    syncViewport();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", syncViewport);
      return () => mq.removeEventListener("change", syncViewport);
    }
    mq.addListener(syncViewport);
    return () => mq.removeListener(syncViewport);
  }, []);

  // Keep closed mobile/tablet drawer out of sequential keyboard navigation
  // (must depend on authReady/isLoginPage so initial mount sets inert once <aside> renders)
  useEffect(() => {
    const asideEl = drawerRef.current;
    if (!asideEl) return;
    asideEl.inert = !isDesktopViewport && !mobileMenuOpen;
  }, [isDesktopViewport, mobileMenuOpen, authReady, isLoginPage]);

  // Move focus into drawer when opened, restore focus to trigger on close
  useEffect(() => {
    if (mobileMenuOpen && !isDesktopViewport) {
      wasDrawerOpenRef.current = true;
      const frame = window.requestAnimationFrame(() => {
        closeButtonRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    if (wasDrawerOpenRef.current && !mobileMenuOpen) {
      wasDrawerOpenRef.current = false;
      if (!isDesktopViewport) {
        menuButtonRef.current?.focus();
      }
    }
  }, [mobileMenuOpen, isDesktopViewport]);

  // Lock body scroll, handle Escape, and trap Tab while mobile/tablet drawer is open
  useEffect(() => {
    if (!mobileMenuOpen || isDesktopViewport) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        return;
      }
      if (e.key !== "Tab" || !drawerRef.current) return;
      const focusable = Array.from(
        drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileMenuOpen, isDesktopViewport]);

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
    <div
      data-admin-shell="true"
      className="min-h-screen bg-background dark:bg-[#0a2416] text-foreground font-sans antialiased flex flex-col"
    >
      <SeoHead
        title={`${pageLabel} | Admin | RecruitmentAlert`}
        description="RecruitmentAlert editorial console."
        noindex
      />
      {/* STEP 6: Top Brand Border Indicator (RecruitmentAlert emerald; gold in dark mode) */}
      <div className="h-[3px] w-full bg-[#0e311d] dark:bg-[#d3ab56] shrink-0" />

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Mobile & Tablet Top Bar (< 1024px) */}
        <div className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-4 py-2 bg-card/95 backdrop-blur border-b border-border min-h-[56px]">
          <div className="flex items-center gap-2 min-w-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center text-muted-foreground hover:text-foreground rounded-md bg-muted shrink-0 cursor-pointer"
              aria-label="Toggle navigation"
              aria-expanded={mobileMenuOpen}
              aria-controls="admin-sidebar-drawer"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <div className="flex items-center gap-1.5 min-w-0">
              <Logo />
              <span className="hidden xs:inline-block text-[10px] uppercase font-semibold tracking-wider bg-[#0e311d] text-white border border-[#0e311d] px-1.5 py-0.5 rounded-[6px] font-sans shrink-0">
                ADMIN
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div
              title={apiConnected === false ? "API Disconnected" : apiConnected === true ? "API Connected" : "Checking API…"}
              className={cn(
                "flex items-center gap-1.5 px-2 py-1.5 rounded-[6px] border font-sans text-[11px] font-semibold whitespace-nowrap",
                apiConnected === false
                  ? "bg-destructive/10 border-destructive/30 text-destructive"
                  : "bg-[#0e311d]/5 dark:bg-white/10 border-[#0e311d]/20 dark:border-white/20 text-[#0e311d] dark:text-white"
              )}
            >
              <span
                className={cn(
                  "h-2 w-2 rounded-full shrink-0",
                  apiConnected === false
                    ? "bg-destructive"
                    : apiConnected === true
                      ? "bg-[#0a5c38] dark:bg-[#3fb68e]"
                      : "bg-muted-foreground animate-pulse"
                )}
              />
              <span className="sr-only sm:not-sr-only">
                {apiConnected === false ? "Disconnected" : apiConnected === true ? "Connected" : "Checking…"}
              </span>
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Slide-over drawer backdrop on phone/tablet (< 1024px) */}
        {mobileMenuOpen && (
          <div
            aria-hidden="true"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[1px] lg:hidden"
          />
        )}

        {/* Sidebar (Slide-over drawer < lg; sticky 224px-240px on laptop >= lg) */}
        <aside
          ref={drawerRef}
          id="admin-sidebar-drawer"
          aria-label="Admin navigation"
          role={mobileMenuOpen && !isDesktopViewport ? "dialog" : undefined}
          aria-modal={mobileMenuOpen && !isDesktopViewport ? true : undefined}
          aria-hidden={!mobileMenuOpen && !isDesktopViewport ? true : undefined}
          className={cn(
            "bg-card dark:bg-[#0e311d] border-r border-border dark:border-[#0a2416] flex flex-col justify-between shrink-0 transition-transform duration-200",
            "fixed inset-y-0 left-0 z-50 w-[min(86vw,296px)] h-[100dvh] overflow-y-auto shadow-2xl",
            "lg:inset-auto lg:sticky lg:top-0 lg:z-20 lg:w-56 xl:w-60 lg:h-[100dvh] lg:overflow-y-auto lg:shadow-none lg:translate-x-0",
            mobileMenuOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
          )}
        >
          <div>
            {/* Logo & Admin Badge Header (Desktop >= lg and Drawer Header < lg) */}
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-border dark:border-white/10">
              <div className="flex flex-col gap-1.5 min-w-0">
                <Logo />
                <span className="self-start text-[10px] uppercase font-bold tracking-wider bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] border border-[#0e311d] dark:border-[#d3ab56] px-2 py-0.5 rounded-[6px] font-sans">
                  Admin
                </span>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="lg:hidden inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] text-muted-foreground hover:bg-muted hover:text-foreground dark:text-emerald-100/80 dark:hover:bg-white/10 cursor-pointer shrink-0"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Navigation */}
            <nav className="p-2.5 sm:p-3 space-y-1 font-sans">
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground dark:text-emerald-100/60">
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
                      "flex min-h-[44px] items-center justify-between px-3 py-2 rounded-[6px] text-sm font-medium transition-all group font-sans",
                      isActive
                        ? "bg-[#0e311d] text-white border border-[#0e311d] dark:bg-white/10 dark:border-white/20"
                        : "text-muted-foreground hover:bg-[#0e311d]/5 hover:text-[#0e311d] dark:text-emerald-50/75 dark:hover:bg-white/10 dark:hover:text-white"
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0 transition-colors",
                          isActive ? "text-[#d3ab56]" : "text-muted-foreground group-hover:text-[#0e311d] dark:text-emerald-100/60 dark:group-hover:text-white"
                        )}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>
                    {item.badge !== null && item.badge !== undefined && (
                      <span className="ml-2 shrink-0 font-mono text-[11px] bg-[#d3ab56]/15 text-[#8a6d1f] dark:text-[#d3ab56] border border-[#d3ab56]/40 font-semibold px-2 py-0.5 rounded-[6px]">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Sidebar Footer : User Info & Logout */}
          <div className="p-3 border-t border-border dark:border-white/10 bg-muted/30 dark:bg-white/5 shrink-0">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[6px] bg-card dark:bg-white/5 border border-border dark:border-white/10">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 min-w-0">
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
                    className="block text-[11px] text-muted-foreground dark:text-emerald-100/70 font-sans truncate"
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
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center text-muted-foreground dark:text-emerald-100/70 hover:text-destructive dark:hover:text-white hover:bg-destructive/10 dark:hover:bg-white/10 rounded transition-colors cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main id="main-content" tabIndex={-1} className="flex-1 min-w-0 bg-background dark:bg-[#0a2416] flex flex-col min-h-screen outline-none">
          {/* Desktop/Breadcrumb Header */}
          <header className="min-h-[44px] lg:h-14 border-b border-border dark:border-[#0a2416] bg-card dark:bg-[#0e311d] px-4 lg:px-6 py-2 lg:py-0 flex items-center justify-between gap-3 shrink-0 min-w-0">
            <div className="flex min-w-0 items-center gap-2 text-xs font-sans text-muted-foreground dark:text-emerald-100/70">
              <span className="text-muted-foreground dark:text-emerald-100/70 font-medium shrink-0">Admin</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground dark:text-emerald-100/70 shrink-0" />
              <span className="text-[#0e311d] dark:text-white font-semibold capitalize truncate">
                {pageLabel}
              </span>
            </div>

            <div className="hidden lg:flex items-center gap-3 text-xs font-sans shrink-0">
              <span className="hidden lg:inline-flex">
                <ThemeToggle />
              </span>
              <div
                className={cn(
                  "flex items-center gap-2 px-2.5 py-1 rounded-[6px] border font-sans text-[11px] font-semibold whitespace-nowrap",
                  apiConnected === false
                    ? "bg-destructive/10 border-destructive/30 text-destructive"
                    : "bg-[#0e311d]/5 dark:bg-white/10 border-[#0e311d]/20 dark:border-white/20 text-[#0e311d] dark:text-white"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full shrink-0",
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
          <div className="min-w-0 p-3 sm:p-5 lg:p-6 flex-1">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

