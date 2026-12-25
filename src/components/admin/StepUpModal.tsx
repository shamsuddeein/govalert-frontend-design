import { useEffect, useState, type FormEvent } from "react";
import { ShieldAlert, Loader2 } from "lucide-react";
import { AccessibleModal } from "../AccessibleModal";
import { adminApi } from "../../lib/adminApi";

export function StepUpModal({
  isOpen,
  mfaEnabled,
  actionLabel,
  onClose,
  onVerified,
}: {
  isOpen: boolean;
  mfaEnabled: boolean;
  actionLabel?: string;
  onClose: () => void;
  onVerified: () => void | Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setPassword("");
      setCode("");
      setError("");
      setBusy(false);
    }
  }, [isOpen]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (mfaEnabled && !code.trim()) {
      setError("Enter your 6-digit authenticator code or a single-use recovery code.");
      return;
    }
    if (!mfaEnabled && !password) {
      setError("Enter your current password to verify your identity.");
      return;
    }

    setBusy(true);
    try {
      await adminApi.stepUpReauth(
        mfaEnabled
          ? { code: code.trim(), ...(password ? { password } : {}) }
          : { password },
      );
      await onVerified();
      onClose();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Re-authentication failed. Check your credentials and try again.";
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={() => !busy && onClose()}
      title="Confirm Identity (Step-Up Verification)"
      description={
        actionLabel
          ? `Recent identity confirmation is required before: ${actionLabel}. Step-up verification remains active for 10 minutes on this session.`
          : "Recent identity confirmation is required for this sensitive administrative operation."
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-[8px] border border-primary/25 bg-primary/5 p-3 text-xs text-foreground flex items-start gap-2.5">
          <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-primary" aria-hidden="true" />
          <div>
            {mfaEnabled ? (
              <span>
                Two-factor authentication is enabled on your account. Enter a fresh authenticator or recovery code to proceed.
              </span>
            ) : (
              <span>
                Confirm your current account password to unlock sensitive security and staff management operations for 10 minutes.
              </span>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-[8px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </div>
        )}

        {mfaEnabled ? (
          <div>
            <label
              htmlFor="stepup-mfa-code"
              className="block text-xs font-semibold text-foreground mb-1"
            >
              Authenticator or Recovery Code
            </label>
            <input
              id="stepup-mfa-code"
              type="text"
              inputMode="text"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456 or A1B2C3D4-..."
              className="w-full min-h-[44px] rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-sm font-mono text-foreground"
              disabled={busy}
              autoFocus
              required
            />
          </div>
        ) : (
          <div>
            <label
              htmlFor="stepup-password"
              className="block text-xs font-semibold text-foreground mb-1"
            >
              Current Account Password
            </label>
            <input
              id="stepup-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full min-h-[44px] rounded-[8px] border border-border bg-background px-3 py-2 text-base sm:text-sm text-foreground"
              disabled={busy}
              autoFocus
              required
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-h-[44px] px-4 rounded-[8px] border border-border bg-background text-sm font-medium text-foreground hover:bg-muted cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy}
            className="min-h-[44px] px-4 rounded-[8px] bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 cursor-pointer inline-flex items-center gap-2 disabled:opacity-50"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Verify &amp; Continue</span>
          </button>
        </div>
      </form>
    </AccessibleModal>
  );
}
