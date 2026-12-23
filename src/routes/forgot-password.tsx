import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Nav, Footer } from "../components/layout";
import { ShieldCheck, Copy, Check, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "../lib/api";
import { BackButton } from "../components/BackButton";
import { SeoHead } from "../components/SeoHead";

const SUPPORT_EMAIL = "contact@recruitmentalert.com.ng";

export const Route = createFileRoute("/forgot-password")({
  validateSearch: (search: Record<string, unknown>): { token?: string } => {
    const t = String(search.token ?? "").trim();
    return t ? { token: t } : {};
  },
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { token: tokenFromUrl } = Route.useSearch();
  const navigate = useNavigate();
  // Capture the reset token in memory, then scrub it from the address bar so
  // it cannot leak via history, referrer, screenshots, or analytics. The
  // trade-off: reloading this page loses the token and the user must open
  // the email link again.
  const [token, setToken] = useState(tokenFromUrl || "");
  useEffect(() => {
    if (tokenFromUrl) setToken(tokenFromUrl);
  }, [tokenFromUrl]);
  const scrubbedRef = useRef(false);
  useEffect(() => {
    if (scrubbedRef.current || typeof window === "undefined") return;
    scrubbedRef.current = true;
    if (window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname);
    }
  }, []);

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Confirm reset fields (when ?token= is present)
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const hasMinLen = newPassword.length >= 8;
  const hasDigit = /\d/.test(newPassword);

  const handleCopySupport = async () => {
    try {
      await navigator.clipboard.writeText(SUPPORT_EMAIL);
      setCopiedEmail(true);
      toast.success("Support email copied");
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      toast.error(`Please copy ${SUPPORT_EMAIL} manually.`);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSentMessage(null);
    if (!email.trim()) {
      setErrorMsg("Please enter the email address registered on your account.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.requestPasswordReset(email.trim());
      if (res?.ok) {
        setSentMessage(
          res.detail ||
            "If an account matches that email, a password reset link has been sent. Check your inbox and spam folder (valid for 30 minutes).",
        );
      } else {
        setErrorMsg(
          res?.detail || "Email delivery is currently unavailable. Please contact support below and we will help recover your account.",
        );
      }
    } catch {
      setErrorMsg("Could not reach the server. Please try again or email support.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!hasMinLen || !hasDigit) {
      setErrorMsg("Password must be at least 8 characters and include at least 1 number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.confirmPasswordReset(token || "", newPassword);
      if (res?.ok) {
        toast.success("Password updated. You can now sign in.");
        navigate({ to: "/sign-in" });
      } else {
        setErrorMsg(res?.detail || "This reset link is invalid or expired. Request a new link below.");
      }
    } catch {
      setErrorMsg("Could not update password right now. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-secondary/25">
      <SeoHead
        title="Reset Password | RecruitmentAlert"
        description="Reset your RecruitmentAlert account password or recover access to your saved jobs and alert watchers."
        canonicalUrl="/forgot-password"
        noindex
      />
      <Nav />
      <main id="main-content" tabIndex={-1} className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-12 outline-none">
        <div className="w-full max-w-md rounded-[16px] bg-muted/70 dark:bg-card border border-border/70 p-6 sm:p-8">
          <div className="mb-5">
            <BackButton to="/sign-in" label="Back to Sign In" />
          </div>

          <div className="text-center mb-6">
            <div className="mx-auto grid size-10 place-items-center rounded-[10px] bg-primary/10 text-primary">
              <ShieldCheck className="size-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
              {token ? "Choose a new password" : "Reset password"}
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              {token
                ? "Enter a new password for your RecruitmentAlert account."
                : "Enter your email address and we will send you a 30-minute reset link."}
            </p>
          </div>

          {token ? (
            <form onSubmit={handleConfirmReset} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reset-new-password" className="block text-xs font-semibold text-foreground mb-1.5">
                  New password <span className="text-destructive" aria-hidden="true">*</span>
                </label>
                <div className="relative">
                  <input
                    id="reset-new-password"
                    name="new-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters and 1 number"
                    aria-invalid={Boolean(errorMsg)}
                    aria-describedby={errorMsg ? "reset-error" : undefined}
                    className="w-full min-h-[44px] rounded-[8px] border border-border bg-background px-3.5 pr-12 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[8px] text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
                  </button>
                </div>
                <ul aria-live="polite" className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <li className={hasMinLen ? "text-primary font-medium" : ""}>
                    {hasMinLen ? "✓" : "·"} At least 8 characters
                  </li>
                  <li className={hasDigit ? "text-primary font-medium" : ""}>
                    {hasDigit ? "✓" : "·"} At least 1 number
                  </li>
                </ul>
              </div>

              <div>
                <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-foreground mb-1.5">
                  Confirm new password <span className="text-destructive" aria-hidden="true">*</span>
                </label>
                <input
                  id="reset-confirm-password"
                  name="confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? "reset-error" : undefined}
                  className="w-full min-h-[44px] rounded-[8px] border border-border bg-background px-3.5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                />
              </div>

              {errorMsg && (
                <p id="reset-error" role="alert" className="rounded-[8px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Updating password..." : "Update password"}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-semibold text-foreground mb-1.5">
                  Email address <span className="text-destructive" aria-hidden="true">*</span>
                </label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  aria-invalid={Boolean(errorMsg)}
                  aria-describedby={errorMsg ? "reset-error" : undefined}
                  className="w-full min-h-[44px] rounded-[8px] border border-border bg-background px-3.5 text-base sm:text-sm text-foreground focus-visible:ring-2 focus-visible:ring-primary focus:border-primary"
                />
              </div>

              {errorMsg && (
                <p id="reset-error" role="alert" className="rounded-[8px] border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-xs font-semibold text-destructive">
                  {errorMsg}
                </p>
              )}

              {sentMessage && (
                <p role="status" aria-live="polite" className="rounded-[8px] border border-primary/30 bg-primary/10 px-3.5 py-3 text-xs text-foreground leading-relaxed">
                  {sentMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-full bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? "Sending reset link..." : "Send reset link"}
              </button>
            </form>
          )}

          <div className="mt-6 rounded-[12px] border border-border bg-background p-4 space-y-2 text-xs text-muted-foreground">
            <p className="font-semibold text-foreground">Signed up with Google?</p>
            <p className="leading-relaxed">
              You don&apos;t need a password reset, go back to{" "}
              <Link to="/sign-in" className="text-primary font-semibold hover:underline underline-offset-2">
                Sign In
              </Link>{" "}
              and choose <strong>Continue with Google</strong>.
            </p>
          </div>

          <div className="mt-6 border-t border-border pt-5 text-center space-y-2">
            <p className="text-xs text-muted-foreground">Still locked out? Contact support:</p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={handleCopySupport}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
              >
                {copiedEmail ? <Check className="size-3.5 text-primary" aria-hidden="true" /> : <Copy className="size-3.5" aria-hidden="true" />}
                <span>{copiedEmail ? "Copied email" : SUPPORT_EMAIL}</span>
              </button>
            </div>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
