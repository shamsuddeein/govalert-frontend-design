import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Lock, User, AlertTriangle, Loader2, Eye, EyeOff, ShieldCheck, ArrowLeft } from "lucide-react";
import { adminApi } from "../lib/adminApi";
import { Logo, ThemeToggle } from "../components/layout";
import { SeoHead } from "../components/SeoHead";
import { BackButton } from "../components/BackButton";

export const Route = createFileRoute("/admin/login")({
  component: AdminLoginComponent,
});

function AdminLoginComponent() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError("Please enter both username and password.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await adminApi.login(username.trim(), password);
      if (res && "mfa_required" in res && res.mfa_required) {
        setMfaChallenge(res.mfa_challenge);
        setMfaCode("");
        return;
      }
      navigate({ to: "/admin/alerts" });
    } catch (err: any) {
      setError(err?.message || "Invalid username or password.");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    if (!mfaCode.trim()) {
      setError("Enter the 6-digit authenticator code or a recovery code.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      await adminApi.verifyMfa(mfaChallenge, mfaCode.trim());
      navigate({ to: "/admin/alerts" });
    } catch (err: any) {
      setError(err?.message || "Invalid verification code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col antialiased font-sans">
      <SeoHead
        title="Admin Sign In | RecruitmentAlert"
        description="Staff sign-in for RecruitmentAlert editorial console."
        canonicalUrl="/admin/login"
        noindex
      />
      <div className="h-[3px] w-full bg-primary" />

      <main id="main-content" tabIndex={-1} className="flex-1 flex items-center justify-center p-4 outline-none">
        <div className="w-full max-w-md bg-card border border-border rounded-[16px] p-6 sm:p-8 shadow-sm space-y-6 relative">
          <div className="flex items-center justify-between gap-2">
            <BackButton to="/" label="Back to Home" />
            <ThemeToggle />
          </div>

          <div className="text-center space-y-3">
            <div className="flex justify-center">
              <Logo />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-foreground font-sans">
                Admin Console
              </h1>
              <p className="text-xs text-muted-foreground mt-1 font-sans">
                Authenticated Operations Portal. Staff Credentials Required.
              </p>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-3 p-3.5 rounded-[8px] bg-destructive/10 border border-destructive/30 text-destructive text-xs font-sans"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex-1">{error}</div>
            </div>
          )}

          {mfaChallenge ? (
            <form onSubmit={handleMfaSubmit} className="space-y-4 font-sans">
              <div className="rounded-[8px] border border-primary/25 bg-primary/5 p-3.5 text-xs text-foreground flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Two-Factor Authentication</p>
                  <p className="text-muted-foreground mt-0.5">
                    Enter the 6-digit code from your authenticator app, or one of your single-use recovery codes.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-mfa-code" className="block text-xs font-semibold text-foreground uppercase tracking-wider font-sans">
                  Verification or Recovery Code
                </label>
                <input
                  id="admin-mfa-code"
                  name="mfa_code"
                  type="text"
                  inputMode="text"
                  autoComplete="one-time-code"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  placeholder="123456 or A1B2C-D3E4F"
                  className="w-full min-h-[44px] px-4 py-2.5 bg-background border border-border rounded-[8px] text-base sm:text-sm font-mono tracking-wider text-foreground placeholder-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors"
                  disabled={loading}
                  autoFocus
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] mt-2 py-3 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm rounded-[8px] transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer font-sans disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <span>Verify &amp; Sign In</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMfaChallenge(null);
                  setMfaCode("");
                  setError(null);
                }}
                disabled={loading}
                className="w-full min-h-[44px] py-2 px-3 border border-border hover:bg-muted text-xs font-medium text-muted-foreground hover:text-foreground rounded-[8px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to password sign-in</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 font-sans">
              <div className="space-y-1.5">
                <label htmlFor="admin-username" className="block text-xs font-semibold text-foreground uppercase tracking-wider font-sans">
                  Username or Email
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    id="admin-username"
                    name="username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="admin@recruitmentalert.com.ng or username"
                    className="w-full min-h-[44px] pl-9 pr-4 py-2.5 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground placeholder-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 font-sans transition-colors"
                    disabled={loading}
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="admin-password" className="block text-xs font-semibold text-foreground uppercase tracking-wider font-sans">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full min-h-[44px] pl-9 pr-12 py-2.5 bg-background border border-border rounded-[8px] text-base sm:text-sm text-foreground placeholder-muted-foreground focus:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 transition-colors font-sans"
                    disabled={loading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex size-10 items-center justify-center rounded-[6px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary transition-colors cursor-pointer"
                    disabled={loading}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] mt-2 py-3 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-semibold text-sm rounded-[8px] transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer font-sans disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Authenticating...</span>
                  </>
                ) : (
                  <span>Sign In to Admin Dashboard</span>
                )}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
