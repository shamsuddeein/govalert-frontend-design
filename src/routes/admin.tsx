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
} from "lucide-react";
import {
  adminApi,
  isAdminAuthenticated,
  getAdminUser,
  clearAdminTokens,
} from "../lib/adminApi";
import { Logo, ThemeToggle } from "../components/layout";
import { cn } from "../lib/utils";

export const Route = createFileRoute("/admin")({
  component: AdminLayout,
});

function AdminLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const isLoginPage = location.pathname === "/admin/login";

  const [pendingCount, setPendingCount] = useState<number>(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [user, setUser] = useState(getAdminUser());

  // 1. Auth Guard for all /admin/* except /admin/login
  useEffect(() => {
    if (!isLoginPage && !isAdminAuthenticated()) {
      navigate({ to: "/admin/login" });
    }
  }, [isLoginPage, navigate, location.pathname]);

  // 2. Poll pending alerts count every 30 seconds
  useEffect(() => {
    if (isLoginPage || !isAdminAuthenticated()) return;

    const fetchStats = async () => {
      try {
              const stats = await adminApi.getAlertStats().catch(() => null);
        if (stats && typeof stats.pending_count === "number") {
          setPendingCount(stats.pending_count);
        }
      } catch (e) {
        // Silently handle polling errors
      }
    };

    fetchStats();
    const interval = setInterval(fetchStats, 30000);
    return () => clearInterval(interval);
  }, [isLoginPage]);

  // Sync user state & theme preference on navigation
  useEffect(() => {
    setUser(getAdminUser());
    const savedTheme = localStorage.getItem("theme");
    if (savedTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  }, [location.pathname]);

  const handleLogout = () => {
    clearAdminTokens();
    navigate({ to: "/admin/login" });
  };

  if (isLoginPage) {
    return <Outlet />;
  }

  const navItems = [
    {
      label: "Alert Queue",
      to: "/admin/alerts",
      icon: ShieldAlert,
      badge: pendingCount > 0 ? pendingCount : null,
    },
    {
      label: "Post New Job",
      to: "/admin/jobs-create",
      icon: PlusCircle,
    },
    {
      label: "Agencies",
      to: "/admin/agencies",
      icon: Building2,
    },
    {
      label: "Blog Posts",
      to: "/admin/blog",
      icon: FileText,
    },
    {
      label: "Users",
      to: "/admin/users",
      icon: Users,
    },
    {
      label: "Security",
      to: "/admin/security",
      icon: ShieldCheck,
    },
  ];

  return (
    <div className="min-h-screen bg-background dark:bg-[#0a2416] text-foreground font-sans antialiased flex flex-col">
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
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-md bg-muted"
              aria-label="Toggle navigation"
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
              <div className="flex items-center justify-between">
                <Logo />
                <span className="text-[10px] uppercase font-bold tracking-wider bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] border border-[#0e311d] dark:border-[#d3ab56] px-2 py-0.5 rounded-[6px] font-sans">
                  Admin
                </span>
              </div>
            </div>

            {/* Navigation */}
            <nav className="p-3 space-y-1 font-sans">
              <div className="px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground dark:text-emerald-100/60">
                Navigation
              </div>
              {navItems.map((item) => {
                const isActive = location.pathname.startsWith(item.to);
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
                <span className="block text-xs font-semibold text-foreground dark:text-white truncate font-sans">
                  {user?.username || "Admin User"}
                </span>
                <span
                  title={user?.email || "talktoshamsuddeen@gmail.com"}
                  className="block text-[11px] text-muted-foreground dark:text-emerald-100/70 font-sans w-full max-w-[130px] whitespace-nowrap overflow-hidden text-ellipsis"
                >
                  {user?.email || "talktoshamsuddeen@gmail.com"}
                </span>
              </div>
              <button
                onClick={handleLogout}
                title="Log out"
                className="p-1.5 text-muted-foreground dark:text-emerald-100/70 hover:text-destructive dark:hover:text-white hover:bg-destructive/10 dark:hover:bg-white/10 rounded transition-colors"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 min-w-0 bg-background dark:bg-[#0a2416] flex flex-col min-h-screen">
          {/* Top bar header */}
          <header className="h-14 border-b border-border dark:border-[#0a2416] bg-card dark:bg-[#0e311d] px-6 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 text-xs font-sans text-muted-foreground dark:text-emerald-100/70">
              <span className="text-muted-foreground dark:text-emerald-100/70 font-medium">Admin</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground dark:text-emerald-100/70" />
              <span className="text-[#0e311d] dark:text-white font-semibold capitalize">
                {location.pathname.replace("/admin/", "").replace("-", " ") || "Dashboard"}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs font-sans">
              <ThemeToggle />
              <div className="flex items-center gap-2 px-2.5 py-1 rounded-[6px] bg-[#0e311d]/5 dark:bg-white/10 border border-[#0e311d]/20 dark:border-white/20 text-[#0e311d] dark:text-white font-sans text-[11px] font-semibold">
                <span className="h-2 w-2 rounded-full bg-[#0e311d] dark:bg-[#d3ab56] animate-pulse" />
                API Connected
              </div>
            </div>
          </header>

          {/* Dynamic page content */}
          <div className="p-4 md:p-6 flex-1">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
