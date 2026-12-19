import { useState, useEffect, useRef } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { isAuthenticated, api } from "../lib/api";
import { SITE_SELF_DESCRIPTION } from "../lib/siteCopy";

export const THEME_CHANGE_EVENT = "recruitmentalert-theme-change";

export function Logo() {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <Link to="/" className="flex min-h-[44px] items-center gap-1.5 sm:gap-2 hover:opacity-90 shrink-0 rounded-[6px] py-1">
        <img
          src="/brand-mark-64.png"
          alt=""
          aria-hidden="true"
          width={32}
          height={32}
          decoding="async"
          className="size-[28px] sm:size-[32px] rounded-[8px] shrink-0"
        />
        <span className="text-sm xs:text-base sm:text-lg tracking-tight text-foreground font-sans truncate">
          <span className="font-bold">Recruitment</span>
          <span className="font-normal">Alert</span>
        </span>
      </Link>
    </div>
  );
}

interface ThemeToggleProps {
  storageKey?: string;
}

export function ThemeToggle({ storageKey = "theme" }: ThemeToggleProps = {}) {
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const syncFromDomOrStorage = () => {
      try {
        const savedTheme = localStorage.getItem(storageKey);
        const isDark = savedTheme === "dark" || (!savedTheme && document.documentElement.classList.contains("dark"));
        setTheme(isDark ? "dark" : "light");
        document.documentElement.classList.toggle("dark", isDark);
      } catch {
        setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
      }
    };

    syncFromDomOrStorage();
    window.addEventListener(THEME_CHANGE_EVENT, syncFromDomOrStorage);
    window.addEventListener("storage", syncFromDomOrStorage);
    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, syncFromDomOrStorage);
      window.removeEventListener("storage", syncFromDomOrStorage);
    };
  }, [storageKey]);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    try {
      localStorage.setItem(storageKey, nextTheme);
    } catch {
      // ignore storage errors
    }
    document.documentElement.classList.toggle("dark", nextTheme === "dark");
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: nextTheme }));
  };

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="inline-flex size-[44px] items-center justify-center rounded-full bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer border-0 shrink-0 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
      aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
    >
      {theme === "light" ? (
        <svg
          className="size-4"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z"
          />
        </svg>
      ) : (
        <svg
          className="size-4"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth={2}
          stroke="currentColor"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 3v2.25m0 13.5V21M4.22 4.22l1.59 1.59m12.38 12.38l1.59 1.59M3 12h2.25m13.5 0H21M5.81 18.19l-1.59 1.59m12.38-12.38l-1.59 1.59M12 7.5a4.5 4.5 0 110 9 4.5 4.5 0 010-9z"
          />
        </svg>
      )}
    </button>
  );
}

const PRIMARY_LINKS = [
  { label: "Home", to: "/" },
  { label: "Jobs", to: "/jobs" },
  { label: "Agencies", to: "/agencies" },
        { label: "Institutions", to: "/institutions" },
  { label: "Verification", to: "/verification" },
  { label: "About", to: "/about" },
  { label: "Blog", to: "/blog" },
] as const;

export function Nav() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authed, setAuthed] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [announcement, setAnnouncement] = useState<{ text: string; href: string } | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  useEffect(() => {
    const isAuthed = isAuthenticated();
    setAuthed(isAuthed);
    if (isAuthed) {
      api.getNotifications({ unread: true }).then((res) => {
        if (res) setUnreadCount(res.unread_count || 0);
      });
    } else {
      setUnreadCount(0);
    }
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/site-config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { settings?: Record<string, unknown> } | null) => {
        if (cancelled || !data?.settings) return;
        const enabled = data.settings["site.announcement_banner_enabled"] === true;
        const text = typeof data.settings["site.announcement_banner_text"] === "string"
          ? data.settings["site.announcement_banner_text"].trim()
          : "";
        const href = typeof data.settings["site.announcement_banner_href"] === "string"
          ? data.settings["site.announcement_banner_href"].trim()
          : "";
        if (enabled && text) {
          setAnnouncement({ text, href: href.startsWith("/") && !href.startsWith("//") ? href : "" });
        } else {
          setAnnouncement(null);
        }
      })
      .catch(() => {
        // Non-fatal fallback: omit banner
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    await api.logout();
    setAuthed(false);
    window.location.href = "/sign-in";
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-md">
      {announcement && (
        <div
          role="region"
          aria-label="Site announcement"
          className="bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] px-4 py-1.5 text-center text-xs font-medium"
        >
          {announcement.href ? (
            <Link to={announcement.href as "/"} className="underline underline-offset-2 hover:opacity-90">
              {announcement.text}
            </Link>
          ) : (
            <span>{announcement.text}</span>
          )}
        </div>
      )}
      <nav aria-label="Primary" className="h-[52px]">
        <div className="mx-auto flex h-full max-w-[1184px] items-center justify-between gap-2 px-4 sm:px-6">
          <div className="flex items-center gap-3 lg:gap-8 min-w-0 shrink">
            <Logo />
            <div className="hidden items-center gap-5 lg:flex">
              {PRIMARY_LINKS.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="nav-link-underline inline-flex min-h-[44px] items-center text-[13px] font-medium text-muted-foreground transition-colors hover:text-primary py-1.5 whitespace-nowrap"
                  activeProps={{ className: "text-primary font-semibold" }}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <ThemeToggle />
            {authed ? (
              <>
                <Link
                  to="/dashboard"
                  search={{ tab: "notifications" } as any}
                  className="relative inline-flex items-center justify-center size-[44px] rounded-full bg-muted/60 text-muted-foreground hover:text-primary hover:bg-muted transition-colors cursor-pointer"
                  title="In-Dashboard Notifications"
                  aria-label={unreadCount > 0 ? `In-Dashboard Notifications (${unreadCount} unread)` : "In-Dashboard Notifications"}
                >
                  <svg className="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full bg-primary text-[9px] font-bold text-primary-foreground">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  to="/dashboard"
                  className="hidden min-h-[44px] text-[14px] font-medium text-muted-foreground hover:text-primary lg:inline-flex items-center py-1.5 cursor-pointer transition-colors whitespace-nowrap"
                  activeProps={{ className: "text-primary font-semibold" }}
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="hidden min-h-[44px] text-[14px] font-medium text-muted-foreground hover:text-destructive lg:inline-flex items-center py-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="hidden min-h-[44px] text-[14px] font-medium text-muted-foreground hover:text-primary lg:inline-flex items-center py-1.5 px-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="hidden h-[44px] items-center rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 lg:inline-flex cursor-pointer whitespace-nowrap"
                >
                  Sign Up
                </Link>
              </>
            )}

            {/* Mobile & Tablet Hamburger Menu Toggle (< 1024px) */}
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex size-[44px] items-center justify-center rounded-full border border-transparent lg:hidden cursor-pointer shrink-0 hover:bg-muted focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary"
              aria-label="Toggle mobile navigation menu"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-drawer"
            >
              {mobileMenuOpen ? (
                <svg className="size-5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg className="size-5 text-foreground" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Click-away scrim + scrollable Mobile/Tablet Drawer */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-x-0 top-[52px] bottom-0 z-30 bg-black/30 backdrop-blur-[1px] lg:hidden"
            />
            <div
              id="mobile-nav-drawer"
              role="region"
              aria-label="Mobile Navigation Menu"
              className="fixed top-[52px] left-0 right-0 max-h-[calc(100dvh-52px)] overflow-y-auto overscroll-contain bg-background border-b border-border z-40 flex flex-col p-5 pb-8 lg:hidden shadow-xl animate-in slide-in-from-top-2 duration-150"
            >
              {/* Section 1: Navigation */}
              <div className="flex flex-col space-y-1">
                {PRIMARY_LINKS.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-medium text-foreground hover:bg-muted transition-colors"
                    activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  to="/search"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-medium text-foreground hover:bg-muted transition-colors"
                  activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}
                >
                  Search jobs
                </Link>
              </div>

              <hr className="my-3 border-border/60" />

              {/* Section 2: Account */}
              <div className="flex flex-col space-y-1">
                {authed ? (
                  <>
                    <Link
                      to="/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-medium text-foreground hover:bg-muted"
                      activeProps={{ className: "bg-primary/10 text-primary font-semibold" }}
                    >
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={() => { setMobileMenuOpen(false); handleLogout(); }}
                      className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-medium text-muted-foreground hover:text-destructive hover:bg-muted w-full text-left cursor-pointer"
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/sign-in"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-medium text-foreground hover:bg-muted"
                    >
                      Sign In
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[15px] font-semibold text-primary hover:bg-primary/10"
                    >
                      Sign Up
                    </Link>
                  </>
                )}
              </div>

              <hr className="my-3 border-border/60" />

              {/* Section 3: Support & Legal (no duplicate Verification) */}
              <div>
                <p className="font-sans text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-3 mb-1">
                  Support &amp; Legal
                </p>
                <div className="flex flex-col space-y-0.5">
                  <Link to="/telegram" onClick={() => setMobileMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[14px] text-muted-foreground hover:text-primary hover:bg-muted">Telegram Alerts</Link>
                  <Link to="/contact" onClick={() => setMobileMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[14px] text-muted-foreground hover:text-primary hover:bg-muted">Contact</Link>
                  <Link to="/faq" onClick={() => setMobileMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[14px] text-muted-foreground hover:text-primary hover:bg-muted">FAQ</Link>
                  <Link to="/privacy" onClick={() => setMobileMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[14px] text-muted-foreground hover:text-primary hover:bg-muted">Privacy Policy</Link>
                  <Link to="/terms" onClick={() => setMobileMenuOpen(false)} className="flex items-center min-h-[44px] px-3 rounded-[8px] text-[14px] text-muted-foreground hover:text-primary hover:bg-muted">Terms of Service</Link>
                </div>
              </div>
            </div>
          </>
        )}
      </nav>
    </header>
  );
}

export function Footer() {
  const cols = [
    {
      heading: "Directory",
      links: [
        { label: "Latest jobs", to: "/jobs" },
        { label: "University jobs", to: "/university-jobs" },
        { label: "Healthcare jobs", to: "/healthcare-jobs" },
        { label: "Search jobs", to: "/search" },
        { label: "Agencies", to: "/agencies" },
        { label: "Telegram alerts", to: "/telegram" },
      ],
    },
    {
      heading: "Guides & Safety",
      links: [
        { label: "Guides", to: "/blog" },
        { label: "How to know a job is real", to: "/verification" },
        { label: "FAQ", to: "/faq" },
        { label: "Contact", to: "/contact" },
      ],
    },
    {
      heading: "About",
      links: [
        { label: "About RecruitmentAlert", to: "/about" },
        { label: "Privacy Policy", to: "/privacy" },
        { label: "Terms of Service", to: "/terms" },
      ],
    },
  ];

  return (
    <footer className="bg-muted dark:bg-card border-t border-border/60 font-sans">
      <div className="mx-auto max-w-[1184px] px-4 sm:px-6 py-12">
        <div className="grid grid-cols-2 gap-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="col-span-2 md:col-span-1">
            <Logo />
            <p className="mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {SITE_SELF_DESCRIPTION}
            </p>
          </div>
          {cols.map((c) => (
            <div key={c.heading}>
              <h2 className="text-xs font-semibold text-foreground">{c.heading}</h2>
              <ul className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      to={l.to}
                      className="inline-flex min-h-[44px] items-center py-1 transition-colors hover:text-foreground hover:underline underline-offset-2"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-10 border-t border-border pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {"© " + new Date().getFullYear() + " RecruitmentAlert. All rights reserved."}
          </p>
          <p className="text-[11px] text-muted-foreground">
            Logos only help you recognise the agency. They don&apos;t mean the agency supports us.
          </p>
        </div>
      </div>
    </footer>
  );
}

export function Divider({ className = "" }: { className?: string }) {
  return <hr className={`my-8 border-border ${className}`} />;
}
