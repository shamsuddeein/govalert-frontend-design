import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Loader2, Shield, Trash2 } from "lucide-react";
import { isTopModalLayer, popModalLayer, pushModalLayer } from "../../lib/modalStack";

// Reusable in-app confirmation dialog for destructive admin actions.
// Includes body scroll lock, Escape handling, focus trapping, and focus restoration.
export function ConfirmDialog({
  title,
  description,
  details,
  confirmLabel = "Delete Permanently",
  variant = "destructive",
  subtitle,
  onConfirm,
  onClose,
}: {
  title: string;
  description?: string;
  details?: ReactNode;
  confirmLabel?: string;
  variant?: "destructive" | "primary";
  subtitle?: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    pushModalLayer(titleId);
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    document.body.style.overflow = "hidden";
    const timer = setTimeout(() => {
      const firstBtn = dialogRef.current?.querySelector<HTMLElement>("button:not([disabled])");
      if (firstBtn) firstBtn.focus();
      else dialogRef.current?.focus();
    }, 30);

    return () => {
      popModalLayer(titleId);
      clearTimeout(timer);
      document.body.style.overflow = "";
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
    };
  }, [titleId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isTopModalLayer(titleId)) return;
      if (e.key === "Escape" && !busy) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose, titleId]);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start sm:items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`bg-card border ${variant === "primary" ? "border-primary/30" : "border-destructive/30"} rounded-[12px] p-4 sm:p-6 max-w-md w-full max-h-[92dvh] overflow-y-auto space-y-4 shadow-xl text-foreground font-sans outline-none`}
      >
        <div className={`flex items-start sm:items-center gap-3 ${variant === "primary" ? "text-primary" : "text-destructive"}`}>
          <div className={`p-2 rounded-full border shrink-0 ${variant === "primary" ? "bg-primary/10 border-primary/20" : "bg-destructive/10 border-destructive/20"}`}>
            {variant === "primary" ? <Shield className="h-6 w-6" aria-hidden="true" /> : <Trash2 className="h-6 w-6" aria-hidden="true" />}
          </div>
          <div className="min-w-0">
            <h2 id={titleId} className="text-base font-bold break-words">{title}</h2>
            <p className="text-xs text-muted-foreground break-words">{subtitle || "This action cannot be undone."}</p>
          </div>
        </div>

        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}

        {details && (
          <div className="bg-muted/60 p-3 rounded-[8px] border border-border text-xs space-y-1">
            {details}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="min-h-[44px] px-4 py-2 border border-border rounded-[8px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={`min-h-[44px] px-5 py-2 ${variant === "primary" ? "bg-primary hover:bg-primary/90 text-primary-foreground" : "bg-destructive hover:bg-destructive/90 text-destructive-foreground"} font-semibold rounded-[8px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50`}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
