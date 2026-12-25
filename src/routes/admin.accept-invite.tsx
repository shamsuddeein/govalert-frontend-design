import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { adminApi, type AdminInvitePreview } from "../lib/adminApi";
import { Logo, ThemeToggle } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/admin/accept-invite")({
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === "string" ? search.token : "",
  }),
  component: AdminAcceptInvitePage,
});

function AdminAcceptInvitePage() {
  const search = useSearch({ from: "/admin/accept-invite" });
  const token = (search.token || "").trim();

  const [preview, setPreview] = useState<AdminInvitePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewError, setPreviewError] = useState("");

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [acceptedUser, setAcceptedUser] = useState<{
    username: string;
    email: string;
    role_label: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadPreview() {
      if (!token) {
        setPreviewError("Missing invitation token. Open the full invitation link sent by an administrator.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setPreviewError("");
      try {
        const res = await adminApi.previewStaffInvite(token);
        if (active) setPreview(res);
      } catch (err: unknown) {
        if (active) {
          setPreviewError(
            err instanceof Error ? err.message : "This staff invitation link is invalid or expired.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadPreview();
    return () => {
      active = false;
    };
  }, [token]);

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError("");

    if (
      password.length < 14 ||
      !/[a-z]/.test(password) ||
      !/[A-Z]/.test(password) ||
      !/\d/.test(password) ||
      !/[^A-Za-z0-9]/.test(password)
    ) {
      setSubmitError(
        "Staff passwords must be at least 14 characters long and include uppercase, lowercase, a number, and a symbol.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError("Passwords do not match.");
      return;
    }
    if (preview?.existingAccount && !currentPassword) {
      setSubmitError("Enter your current web account password to confirm ownership.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminApi.acceptStaffInvite({
        token,
        password,
        ...(preview?.existingAccount ? { current_password: currentPassword } : {}),
        ...(firstName.trim() ? { first_name: firstName.trim() } : {}),
        ...(lastName.trim() ? { last_name: lastName.trim() } : {}),
      });
      setAcceptedUser({
        username: res.user.username,
        email: res.user.email,
        role_label: res.user.role_label,
      });
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not complete staff invitation.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col antialiased font-sans">
      <SeoHead
        title="Accept Staff Invitation | RecruitmentAlert"
        description="Complete onboarding for your RecruitmentAlert staff account."
        canonicalUrl="/admin/accept-invite"
        noindex
      />
      <div className="h-[3px] w-full bg-primary" />

      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center p-4 outline-none">
        <div className="w-full max-w-md bg-card border border-border rounded-[16px] p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center justify-between gap-2">
            <BackButton to="/admin/login" label="Admin Sign In" />
            <ThemeToggle />
          </div>

          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <Logo />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground">
                Staff Invitation Onboarding
              </h1>
              <p className="text-xs text-muted-foreground mt-1">
                Activate your RecruitmentAlert editorial &amp; operations account.
              </p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-8 gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Validating invitation token…</span>
            </div>
          ) : acceptedUser ? (
            <div className="space-y-4">
              <div className="rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs text-emerald-800 dark:text-emerald-200 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Staff Account Activated</span>
                </div>
                <p>
                  Signed up <span className="font-semibold">{acceptedUser.email}</span> (username{" "}
                  <code className="font-mono">{acceptedUser.username}</code>) with{" "}
                  <span className="font-semibold">{acceptedUser.role_label}</span> permissions.
                </p>
                <p className="text-[11px] opacity-90">
                  After signing in, open Security &amp; MFA in the Admin console to enable two-factor authentication.
                </p>
              </div>
              <Link
                to="/admin/login"
                className="w-full min-h-[44px] py-3 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm rounded-[8px] flex items-center justify-center gap-2"
              >
                <KeyRound className="h-4 w-4" />
                <span>Proceed to Admin Sign In</span>
              </Link>
            </div>
          ) : previewError || !preview ? (
            <div
              role="alert"
              className="rounded-[10px] border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive flex items-start gap-2.5"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Invitation Unavailable</p>
                <p>{previewError || "This invitation link cannot be used."}</p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAccept} className="space-y-4">
              <div className="rounded-[10px] border border-primary/25 bg-primary/5 p-3.5 text-xs space-y-1.5">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                  <span>Invited Role: {preview.roleLabel}</span>
                </div>
                <p className="text-muted-foreground">
                  Account: <span className="font-mono text-foreground">{preview.emailMasked}</span>
                </p>
                <p className="text-muted-foreground">
                  Invited by <span className="text-foreground">{preview.invitedByUsername}</span> · Expires{" "}
                  {new Date(preview.expiresAt).toLocaleString()}
                </p>
                {preview.note && (
                  <p className="text-[11px] text-muted-foreground border-t border-border/60 pt-1.5 mt-1.5">
                    Note: {preview.note}
                  </p>
                )}
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="rounded-[8px] border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-start gap-2"
                >
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {preview.existingAccount ? (
                <div>
                  <label
                    htmlFor="invite-current-password"
                    className="block text-xs font-semibold text-foreground mb-1"
                  >
                    Current Web Account Password
                  </label>
                  <input
                    id="invite-current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Confirm your existing account password"
                    className="w-full min-h-[40px] px-3 py-2 bg-background border border-border rounded-[8px] text-sm text-foreground"
                    disabled={submitting}
                    required
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="invite-first-name" className="block text-xs font-semibold text-foreground mb-1">
                      First Name
                    </label>
                    <input
                      id="invite-first-name"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[40px] px-3 py-2 bg-background border border-border rounded-[8px] text-sm text-foreground"
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <label htmlFor="invite-last-name" className="block text-xs font-semibold text-foreground mb-1">
                      Last Name
                    </label>
                    <input
                      id="invite-last-name"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Optional"
                      className="w-full min-h-[40px] px-3 py-2 bg-background border border-border rounded-[8px] text-sm text-foreground"
                      disabled={submitting}
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="invite-new-password" className="block text-xs font-semibold text-foreground mb-1">
                  {preview.existingAccount ? "New Staff Password" : "Set Staff Password"}
                </label>
                <div className="relative">
                  <input
                    id="invite-new-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="14+ chars, upper/lower, number & symbol"
                    className="w-full min-h-[44px] pl-3 pr-12 py-2 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground"
                    disabled={submitting}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-11 items-center justify-center rounded-[6px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-1">
                  Minimum 14 characters with uppercase, lowercase, a digit, and a symbol.
                </p>
              </div>

              <div>
                <label htmlFor="invite-confirm-password" className="block text-xs font-semibold text-foreground mb-1">
                  Confirm Password
                </label>
                <input
                  id="invite-confirm-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-[44px] px-3 py-2 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground"
                  disabled={submitting}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-3 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm rounded-[8px] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                <span>Activate Staff Account</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
