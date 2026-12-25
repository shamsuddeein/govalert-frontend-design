import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  KeyRound,
  ShieldCheck,
  Smartphone,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Monitor,
  AlertTriangle,
} from "lucide-react";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  adminApi,
  getAdminUser,
  type AdminUser,
  type AdminMfaStatus,
  type AdminMfaSetupResponse,
  type AdminSessionRecord,
} from "../lib/adminApi";

export const Route = createFileRoute("/admin/security")({
  component: AdminSecurityPage,
});

function AdminSecurityPage() {
  const navigate = useNavigate();
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);

  // Password form
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  // MFA state
  const [mfaStatus, setMfaStatus] = useState<AdminMfaStatus | null>(null);
  const [mfaSetup, setMfaSetup] = useState<AdminMfaSetupResponse | null>(null);
  const [mfaVerifyCode, setMfaVerifyCode] = useState("");
  const [mfaPassword, setMfaPassword] = useState("");
  const [mfaActionCode, setMfaActionCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [confirmDisableMfa, setConfirmDisableMfa] = useState(false);
  const [mfaMessage, setMfaMessage] = useState("");
  const [mfaError, setMfaError] = useState("");
  const [mfaBusy, setMfaBusy] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Sessions state
  const [sessions, setSessions] = useState<AdminSessionRecord[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsMessage, setSessionsMessage] = useState("");
  const [sessionsError, setSessionsError] = useState("");
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadSecurityData = async () => {
    setSessionsLoading(true);
    try {
      const [mfaRes, sessRes] = await Promise.allSettled([
        adminApi.getMfaStatus(),
        adminApi.getSessions(),
      ]);
      if (mfaRes.status === "fulfilled") setMfaStatus(mfaRes.value);
      if (sessRes.status === "fulfilled") setSessions(sessRes.value.results || []);
      if (mfaRes.status === "rejected" || sessRes.status === "rejected") {
        setSessionsError("Some security status could not load. Refresh to retry.");
      }
    } catch (err: any) {
      setSessionsError(err?.message || "Failed to load security status.");
    } finally {
      setSessionsLoading(false);
    }
  };

  useEffect(() => {
    setAdminUser(getAdminUser());
    void loadSecurityData();
  }, []);

  async function copyText(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField((prev) => (prev === label ? null : prev)), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    if (!currentPassword || !newPassword || !confirmPassword) {
      setError("Please fill in all three password fields.");
      return;
    }
    if (
      newPassword.length < 14 ||
      !/[a-z]/.test(newPassword) ||
      !/[A-Z]/.test(newPassword) ||
      !/[0-9]/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      setError(
        "Staff passwords must be at least 14 characters with uppercase, lowercase, a number, and a symbol.",
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const res = await adminApi.changePassword(currentPassword, newPassword);
      setMessage(res.detail || "Password changed successfully. Previous sessions have been invalidated.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      void loadSecurityData();
    } catch (err: any) {
      setError(err?.message || "Password change failed. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStartMfaSetup() {
    setMfaError("");
    setMfaMessage("");
    // Setup requires the current password; replacing an existing
    // authenticator also requires a current authenticator/recovery code.
    // Both reuse the manage-MFA fields (mfaPassword / mfaActionCode).
    if (!mfaPassword) {
      setMfaError("Enter your current password to start MFA setup.");
      return;
    }
    if (mfaStatus?.enabled && !mfaActionCode.trim()) {
      setMfaError(
        "Enter a current authenticator or recovery code to replace your existing authenticator.",
      );
      return;
    }
    setRecoveryCodes(null);
    setMfaBusy(true);
    try {
      const res = await adminApi.setupMfa(
        mfaPassword,
        mfaStatus?.enabled ? mfaActionCode.trim() : undefined,
      );
      setMfaSetup(res);
      setMfaVerifyCode("");
      // The current code is consumed; keep mfaPassword for the enable step.
      setMfaActionCode("");
    } catch (err: any) {
      setMfaError(err?.message || "Failed to start MFA setup.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleEnableMfa(e: FormEvent) {
    e.preventDefault();
    setMfaError("");
    setMfaMessage("");
    if (!mfaVerifyCode.trim()) {
      setMfaError("Enter the 6-digit code from your authenticator app.");
      return;
    }
    if (!mfaPassword) {
      setMfaError("Enter your current password to enable MFA.");
      return;
    }
    setMfaBusy(true);
    try {
      const res = await adminApi.enableMfa(mfaVerifyCode.trim(), mfaPassword);
      setRecoveryCodes(res.recovery_codes);
      setMfaSetup(null);
      setMfaVerifyCode("");
      setMfaPassword("");
      setMfaActionCode("");
      setMfaMessage(res.detail || "Two-factor authentication enabled.");
      await loadSecurityData();
    } catch (err: any) {
      setMfaError(err?.message || "Could not enable MFA.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleRegenerateCodes() {
    setMfaError("");
    setMfaMessage("");
    if (!mfaPassword || !mfaActionCode.trim()) {
      setMfaError("Enter your current password and a valid authenticator or recovery code.");
      return;
    }
    setMfaBusy(true);
    try {
      const res = await adminApi.regenerateRecoveryCodes(mfaPassword, mfaActionCode.trim());
      setRecoveryCodes(res.recovery_codes);
      setMfaPassword("");
      setMfaActionCode("");
      setMfaMessage(res.detail || "New recovery codes generated.");
      await loadSecurityData();
    } catch (err: any) {
      setMfaError(err?.message || "Failed to regenerate recovery codes.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleDisableMfa() {
    setMfaError("");
    setMfaMessage("");
    if (!mfaPassword || !mfaActionCode.trim()) {
      setMfaError("Enter your current password and a valid authenticator or recovery code to disable MFA.");
      return;
    }
    setMfaBusy(true);
    try {
      const res = await adminApi.disableMfa(mfaPassword, mfaActionCode.trim());
      setRecoveryCodes(null);
      setMfaPassword("");
      setMfaActionCode("");
      setMfaMessage(res.detail || "Two-factor authentication disabled.");
      await loadSecurityData();
    } catch (err: any) {
      setMfaError(err?.message || "Failed to disable MFA.");
    } finally {
      setMfaBusy(false);
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setSessionsError("");
    setSessionsMessage("");
    setRevokingId(sessionId);
    try {
      await adminApi.revokeSession(sessionId);
      setSessionsMessage("Session revoked.");
      await loadSecurityData();
    } catch (err: any) {
      setSessionsError(err?.message || "Could not revoke session.");
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeAllSessions() {
    setSessionsError("");
    setSessionsMessage("");
    setRevokingId("ALL");
    try {
      await adminApi.revokeAllSessions();
      navigate({ to: "/admin/login" });
    } catch (err: any) {
      setSessionsError(err?.message || "Could not revoke sessions.");
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6 font-sans max-w-4xl">
      <div>
        <h1 className="text-3xl font-bold text-[#0e311d] dark:text-foreground">Security</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage password, two-factor authentication (TOTP), and active HttpOnly cookie sessions
          {adminUser?.email ? ` for ${adminUser.email}` : ""}.
        </p>
      </div>

      {/* Two-Factor Authentication (MFA) */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0e311d] text-[#d3ab56] dark:bg-[#d3ab56]/15 shrink-0">
              <Smartphone className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Two-Factor Authentication (Authenticator App)
              </h2>
              <p className="text-sm text-muted-foreground">
                Require a 6-digit TOTP code at sign-in. Compatible with Google Authenticator, Authy, 1Password, and Bitwarden.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              mfaStatus?.enabled
                ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                : "bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30"
            }`}
          >
            {mfaStatus === null
              ? "Checking MFA status…"
              : mfaStatus.enabled
                ? `Enabled (${mfaStatus.recovery_codes_remaining} recovery codes left)`
                : "Not enabled"}
          </span>
        </div>

        {mfaMessage && (
          <p className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            {mfaMessage}
          </p>
        )}
        {mfaError && (
          <p className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300">
            {mfaError}
          </p>
        )}

        {recoveryCodes && recoveryCodes.length > 0 && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="text-xs">
                <p className="font-semibold">Save these single-use recovery codes now.</p>
                <p className="mt-0.5 opacity-90">
                  They will not be shown again. Store them in your password manager or offline vault in case you lose your authenticator device.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {recoveryCodes.map((code) => (
                <code
                  key={code}
                  className="rounded-md bg-background border border-border px-2.5 py-1.5 text-center font-mono text-xs font-semibold text-foreground"
                >
                  {code}
                </code>
              ))}
            </div>
            <button
              type="button"
              onClick={() => copyText(recoveryCodes.join("\n"), "recovery")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              {copiedField === "recovery" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedField === "recovery" ? "Copied all codes" : "Copy all recovery codes"}
            </button>
          </div>
        )}

        {mfaStatus !== null && !mfaStatus.enabled && !mfaSetup && (
          <div className="space-y-3">
            <div className="max-w-sm">
              <label htmlFor="mfa-setup-password" className="mb-1 block text-xs font-medium text-foreground">
                Current password (required to set up MFA)
              </label>
              <input
                id="mfa-setup-password"
                type="password"
                autoComplete="current-password"
                value={mfaPassword}
                onChange={(e) => setMfaPassword(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
              />
            </div>
            <button
              type="button"
              onClick={handleStartMfaSetup}
              disabled={mfaBusy || !mfaPassword}
              className="inline-flex items-center gap-2 rounded-full bg-[#0e311d] dark:bg-[#d3ab56] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0c1015] transition hover:bg-[#0a2415] dark:hover:bg-[#d3ab56]/90 disabled:opacity-50 cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              {mfaBusy ? "Preparing..." : "Set up Authenticator App"}
            </button>
          </div>
        )}

        {mfaSetup && (
          <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-4">
            <div className="space-y-2 text-sm">
              <p className="font-semibold text-foreground">Step 1: Add this account to your authenticator app</p>
              <p className="text-xs text-muted-foreground">
                Add a new TOTP entry manually using the secret key below (SHA-1, 6 digits, 30s period), or import the otpauth URI.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="rounded-lg bg-background border border-border px-3 py-2 font-mono text-xs text-foreground break-all">
                  {mfaSetup.secret}
                </code>
                <button
                  type="button"
                  onClick={() => copyText(mfaSetup.secret, "secret")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted cursor-pointer"
                >
                  {copiedField === "secret" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === "secret" ? "Copied key" : "Copy key"}
                </button>
                <button
                  type="button"
                  onClick={() => copyText(mfaSetup.otpauth_uri, "uri")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-xs font-medium hover:bg-muted cursor-pointer"
                >
                  {copiedField === "uri" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedField === "uri" ? "Copied URI" : "Copy otpauth URI"}
                </button>
              </div>
            </div>

            <form onSubmit={handleEnableMfa} className="space-y-3 pt-2 border-t border-border">
              <p className="text-sm font-semibold text-foreground">
                Step 2: Enter the 6-digit code and your password to activate
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  aria-label="6-digit authenticator code"
                  value={mfaVerifyCode}
                  onChange={(e) => setMfaVerifyCode(e.target.value)}
                  placeholder="123456"
                  className="w-40 rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground focus:border-[#0e311d] dark:focus:border-[#3fb68e] focus:outline-none"
                />
                <input
                  type="password"
                  autoComplete="current-password"
                  aria-label="Current password"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  placeholder="Current password"
                  className="w-56 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-[#0e311d] dark:focus:border-[#3fb68e] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={mfaBusy || !mfaPassword || !mfaVerifyCode.trim()}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0e311d] dark:bg-[#d3ab56] px-4 py-2 text-xs font-semibold text-white dark:text-[#0c1015] disabled:opacity-50 cursor-pointer"
                >
                  {mfaBusy ? "Verifying..." : "Confirm & Enable MFA"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMfaSetup(null);
                    setMfaVerifyCode("");
                    setMfaPassword("");
                    setMfaActionCode("");
                  }}
                  className="rounded-full border border-border px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {mfaStatus?.enabled && !mfaSetup && (
          <div className="rounded-xl border border-border bg-muted/20 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Manage Active MFA
            </p>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="mfa-manage-password" className="mb-1 block text-xs font-medium text-foreground">
                  Current password
                </label>
                <input
                  id="mfa-manage-password"
                  type="password"
                  autoComplete="current-password"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>
              <div>
                <label htmlFor="mfa-manage-code" className="mb-1 block text-xs font-medium text-foreground">
                  6-digit authenticator or recovery code
                </label>
                <input
                  id="mfa-manage-code"
                  type="text"
                  autoComplete="one-time-code"
                  value={mfaActionCode}
                  onChange={(e) => setMfaActionCode(e.target.value)}
                  placeholder="123456"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm text-foreground"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleRegenerateCodes()}
                disabled={mfaBusy}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate Recovery Codes
              </button>
              <button
                type="button"
                onClick={handleStartMfaSetup}
                disabled={mfaBusy || !mfaPassword || !mfaActionCode.trim()}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
              >
                <Smartphone className="h-3.5 w-3.5" />
                Replace Authenticator
              </button>
              <button
                type="button"
                onClick={() => setConfirmDisableMfa(true)}
                disabled={mfaBusy}
                className="inline-flex items-center gap-1.5 rounded-full border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/50 disabled:opacity-50 cursor-pointer"
              >
                Disable MFA
              </button>
            </div>
          </div>
        )}
      </section>

      {confirmDisableMfa && (
        <ConfirmDialog
          title="Disable MFA?"
          description="Two-factor authentication will be turned off for your admin account. Your password and current authenticator or recovery code are still checked before it is disabled."
          confirmLabel="Disable MFA"
          onClose={() => setConfirmDisableMfa(false)}
          onConfirm={async () => {
            setConfirmDisableMfa(false);
            await handleDisableMfa();
          }}
        />
      )}

      {/* Active Sessions */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0e311d] text-[#d3ab56] dark:bg-[#d3ab56]/15 shrink-0">
              <Monitor className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">Active Admin Sessions</h2>
              <p className="text-sm text-muted-foreground">
                Tracked HttpOnly cookie sessions with automatic refresh-token rotation and reuse detection.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleRevokeAllSessions}
            disabled={revokingId === "ALL"}
            className="inline-flex items-center gap-1.5 rounded-full border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 px-4 py-2 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/50 disabled:opacity-50 cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            {revokingId === "ALL" ? "Revoking..." : "Sign out all sessions"}
          </button>
        </div>

        {sessionsMessage && (
          <p className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            {sessionsMessage}
          </p>
        )}
        {sessionsError && (
          <p className="rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
            {sessionsError}
          </p>
        )}

        {sessionsLoading ? (
          <p className="text-xs text-muted-foreground">Loading active sessions…</p>
        ) : sessions.length === 0 ? (
          <p className="text-xs text-muted-foreground">No tracked active sessions found.</p>
        ) : (
          <div className="divide-y divide-border rounded-xl border border-border">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">{s.ip_address || "Unknown IP"}</span>
                    {s.is_current && (
                      <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold">
                        Current session
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground truncate max-w-md" title={s.user_agent || ""}>
                    {s.user_agent || "Unknown client"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Created {new Date(s.created_at).toLocaleString()} · Expires {new Date(s.expires_at).toLocaleDateString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleRevokeSession(s.id)}
                  disabled={revokingId === s.id}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50 cursor-pointer"
                >
                  {revokingId === s.id ? "Revoking..." : "Revoke"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Change Password */}
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0e311d] text-[#d3ab56] dark:bg-[#d3ab56]/15 shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-foreground">Change password</h2>
            <p className="text-sm text-muted-foreground">
              Changing your password revokes all existing sessions and issues a fresh HttpOnly cookie session.
            </p>
          </div>
        </div>

        {message && (
          <p className="mb-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-sm font-medium text-emerald-700 dark:text-emerald-300">
            {message}
          </p>
        )}
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300">
            {error}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="current-password" className="mb-1 block text-sm font-medium text-foreground">
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-[#0e311d] dark:focus:border-[#3fb68e] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1 block text-sm font-medium text-foreground">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-[#0e311d] dark:focus:border-[#3fb68e] focus:outline-none"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              At least 14 characters, including uppercase, lowercase, a number, and a symbol.
            </p>
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1 block text-sm font-medium text-foreground">
              Confirm new password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-[#0e311d] dark:focus:border-[#3fb68e] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-full bg-[#0e311d] dark:bg-[#d3ab56] px-5 py-2.5 text-sm font-semibold text-white dark:text-[#0c1015] transition hover:bg-[#0a2415] dark:hover:bg-[#d3ab56]/90 disabled:opacity-50 cursor-pointer"
          >
            <KeyRound className="h-4 w-4" />
            {saving ? "Updating..." : "Change password"}
          </button>
        </form>
      </section>
    </div>
  );
}
