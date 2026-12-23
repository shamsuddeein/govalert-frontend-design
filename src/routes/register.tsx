import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Nav, Footer } from "../components/layout";
import { User, Mail, Lock, ArrowRight, Eye, EyeOff, CheckCircle2, Bell } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { cn } from "../lib/utils";
import { GoogleAuthButton } from "../lib/googleAuth";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";
import { trackEvent } from "../lib/analytics";

function safeRedirectTarget(raw: unknown): string {
  const s = String(raw || "").trim();
  if (/^\/(?!\/)/.test(s) && !s.startsWith("/sign-in") && !s.startsWith("/register")) {
    return s;
  }
  return "/dashboard";
}

function safeKeyword(raw: unknown): string {
  return String(raw || "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 100);
}

export const Route = createFileRoute("/register")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { redirect?: string; keyword?: string } => ({
    redirect: typeof search.redirect === "string" && search.redirect ? search.redirect : undefined,
    keyword: safeKeyword(search.keyword) || undefined,
  }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const { redirect, keyword: keywordParam } = Route.useSearch();
  const nextPath = safeRedirectTarget(redirect || (keywordParam ? "/dashboard?tab=alerts" : undefined));

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [keyword, setKeyword] = useState(keywordParam || "");
  const [agree, setAgree] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [agreeError, setAgreeError] = useState(false);
  // GoogleAuthButton renders an empty box until Google's script loads and
  // injects its iframe; if the script is blocked it never appears. Only
  // show the button area and the "or with email" divider once the real
  // button is in the DOM, so there is no orphan divider or empty space.
  const googleWrapRef = useRef<HTMLDivElement>(null);
  const [googleReady, setGoogleReady] = useState(false);
  useEffect(() => {
    const wrap = googleWrapRef.current;
    if (!wrap) return;
    const check = () => {
      if (wrap.querySelector("[data-google-fallback]")) { setGoogleReady(true); return; }
      const iframe = wrap.querySelector("iframe");
      if (!iframe) {
        setGoogleReady(false);
        return;
      }
      const rect = iframe.getBoundingClientRect();
      setGoogleReady(rect.width > 10 && rect.height > 10);
    };
    check();
    const timer = setInterval(check, 400);
    const stopTimer = setTimeout(() => clearInterval(timer), 15000);
    const observer = new MutationObserver(check);
    observer.observe(wrap, { childList: true, subtree: true });
    return () => { observer.disconnect(); clearInterval(timer); clearTimeout(stopTimer); };
  }, []);

  const goToNextPath = () => {
    const [pathname, query = ""] = nextPath.split("?");
    const search = Object.fromEntries(new URLSearchParams(query));
    navigate({ to: pathname as any, search: search as any });
  };

  const saveKeywordIfNeeded = async (accountEmail: string): Promise<boolean> => {
    const alertKeyword = safeKeyword(keyword);
    if (!alertKeyword) return true;
    try {
      await api.subscribeKeyword(accountEmail, alertKeyword);
      trackEvent("alert_created",{source:"register"});
      return true;
    } catch {
      return false;
    }
  };

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const idToken = hash.get("id_token");
    if (idToken) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
      void handleGoogleCredential(idToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGoogleCredential = async (idToken: string) => {
    setGoogleLoading(true);
    setFormError(null);
    const res = await api.googleAuth(idToken);
    if (res.tokens) {
      trackEvent("signup_complete",{method:"google"});
      const profile = await api.getMe().catch(() => null);
      const keywordSaved = profile?.email ? await saveKeywordIfNeeded(profile.email) : !safeKeyword(keyword);
      setGoogleLoading(false);
      if (keywordSaved) {
        toast.success(safeKeyword(keyword) ? "Account created and alert saved." : "Successfully registered with Google!");
      } else {
        toast.error("Account created, but we could not save this alert. Add it from your dashboard.");
      }
      goToNextPath();
    } else {
      setGoogleLoading(false);
      const msg = res.error || "Google sign-up failed. Please try again.";
      setFormError(msg);
      toast.error(msg);
    }
  };

  const hasMinLength = password.length >= 8;
  const hasNumber = /\d/.test(password);
  const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!hasMinLength || !hasNumber) {
      const msg = "Password must be at least 8 characters and include at least 1 number.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (password !== confirmPassword) {
      const msg = "Passwords do not match.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (!name.trim()) {
      const msg = "Please enter your name.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      const msg = "Please enter a valid email address.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (keywordParam && !safeKeyword(keyword)) {
      const msg = "Please enter a keyword or agency for your alert.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    if (!agree) {
      setAgreeError(true);
      const msg = "You must agree to the Terms of Service and Privacy Policy.";
      setFormError(msg);
      toast.error(msg);
      return;
    }
    setLoading(true);

    const res = await api.register(name.trim(), email.trim(), password);

    if (res.tokens) {
      trackEvent("signup_complete",{method:"email"});
      const keywordSaved = await saveKeywordIfNeeded(email.trim());
      setLoading(false);
      if (keywordSaved) {
        toast.success(safeKeyword(keyword) ? "Account created and alert saved." : "Account created successfully!");
      } else {
        toast.error("Account created, but we could not save this alert. Add it from your dashboard.");
      }
      goToNextPath();
    } else {
      setLoading(false);
      const msg = res.error || "Failed to create account.";
      setFormError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <SeoHead
        title="Create an Account | RecruitmentAlert"
        description="Create a free RecruitmentAlert account to bookmark openings, track deadlines, and manage Nigerian public-sector recruitment alerts."
        canonicalUrl="/register"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-start px-4 sm:px-6 py-6 sm:py-8 md:py-10 outline-none">
        <div className="w-full max-w-md rounded-[18px] bg-card border border-border p-5 sm:p-6 relative shadow-sm">
          <div className="mb-3">
            <BackButton to="/" label="Back to Home" />
          </div>
          <div className="text-center mb-4">
            <div className="flex items-center justify-center gap-2 mb-2 select-none">
              <span className="text-xl font-extrabold tracking-tight text-primary">
                RecruitmentAlert
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {keywordParam ? "Sign up for job alerts" : "Create an account"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {keywordParam
                ? "Create your free account and save your keyword. Join Telegram for alerts now."
                : "Save jobs, keep their closing dates in one place, and get alerts for agencies you follow."}
            </p>
          </div>

          <div
            ref={googleWrapRef}
            className="w-full flex justify-center"
            // Height 0 (not display:none) keeps the width measurable so
            // Google still renders its button at the right size.
            style={googleReady ? undefined : { height: 44, overflow: "hidden", opacity: 0 }}
          >
            <GoogleAuthButton onCredential={handleGoogleCredential} text="signup_with" disabled={googleLoading || loading} />
          </div>

          {googleReady ? (
            <div className="my-4 flex w-full items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-border" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">or with email</span>
              <span className="h-px flex-1 bg-border" />
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-name" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Full Name
              </label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="register-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-10 pr-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-email" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-10 pr-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
              </div>
            </div>

            {keywordParam ? (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="register-keyword" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Keyword or agency
                </label>
                <div className="relative">
                  <Bell className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    id="register-keyword"
                    name="keyword"
                    type="text"
                    required
                    maxLength={100}
                    placeholder="e.g. Customs, nursing, Kaduna"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-10 pr-4 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                  />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Use “all openings” to follow every new alert.{" "}
                  <a
                    href="https://t.me/RecruitmentAlertch"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 whitespace-nowrap font-semibold text-primary hover:underline underline-offset-4"
                  >
                    Or follow on Telegram <span aria-hidden="true">›</span>
                  </a>
                </p>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-password" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="register-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  aria-describedby="password-requirements"
                  placeholder="Create a password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-10 pr-12 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div
                id="password-requirements"
                aria-live="polite"
                className="mt-1 rounded-[10px] bg-muted/70 border border-border/60 p-2 space-y-1 font-sans"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={cn(
                      "size-3.5 shrink-0 transition-colors",
                      hasMinLength ? "text-primary" : "text-muted-foreground/60",
                    )}
                    aria-hidden="true"
                  />
                  <span className={cn("text-xs font-medium transition-colors", hasMinLength ? "text-primary" : "text-muted-foreground")}>
                    Minimum 8 characters {hasMinLength ? "✓" : ""}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <CheckCircle2
                    className={cn(
                      "size-3.5 shrink-0 transition-colors",
                      hasNumber ? "text-primary" : "text-muted-foreground/60",
                    )}
                    aria-hidden="true"
                  />
                  <span className={cn("text-xs font-medium transition-colors", hasNumber ? "text-primary" : "text-muted-foreground")}>
                    At least one number {hasNumber ? "✓" : ""}
                  </span>
                </div>

                {password.length > 0 && confirmPassword.length > 0 && (
                  <div className="flex items-center gap-2">
                    <CheckCircle2
                      className={cn(
                        "size-3.5 shrink-0 transition-colors",
                        passwordsMatch ? "text-primary" : "text-muted-foreground/60",
                      )}
                      aria-hidden="true"
                    />
                    <span className={cn("text-xs font-medium transition-colors", passwordsMatch ? "text-primary" : "text-muted-foreground")}>
                      Passwords match {passwordsMatch ? "✓" : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="register-confirm-password" className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="register-confirm-password"
                  name="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-[10px] border border-border bg-background py-2.5 pl-10 pr-12 text-base sm:text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  aria-pressed={showConfirmPassword}
                  className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <label
              htmlFor="agree"
              className="flex min-h-[44px] items-start gap-2.5 py-1.5 text-xs text-muted-foreground leading-relaxed select-none cursor-pointer"
            >
              <input
                id="agree"
                name="agree"
                type="checkbox"
                aria-invalid={agreeError && !agree ? true : undefined}
                aria-describedby={agreeError && !agree ? "agree-error" : undefined}
                checked={agree}
                onChange={(e) => {
                  setAgree(e.target.checked);
                  if (e.target.checked) setAgreeError(false);
                }}
                className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
              />
              <span>
                I agree to the{" "}
                <Link to="/terms" className="text-primary hover:underline font-medium">
                  Terms of Service
                </Link>{" "}
                and{" "}
                <Link to="/privacy" className="text-primary hover:underline font-medium">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            {agreeError && !agree ? (
              <p id="agree-error" role="alert" className="text-xs font-medium text-destructive">
                Please agree to the Terms of Service and Privacy Policy to continue.
              </p>
            ) : null}

            {formError && (
              <div
                role="alert"
                className="rounded-[10px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive text-center"
              >
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="mt-2 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loading ? "Creating account..." : keywordParam ? "Sign up and save alert" : "Create Account"}
              {!loading && <ArrowRight className="size-4" aria-hidden="true" />}
            </button>
          </form>

          <div className="mt-5 border-t border-border pt-4 text-center text-[13px] text-muted-foreground">
            Already have an account?{" "}
            <Link
              to="/sign-in"
              search={{ redirect: redirect || "" }}
              className="font-semibold text-primary hover:underline"
            >
              Sign in ›
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
