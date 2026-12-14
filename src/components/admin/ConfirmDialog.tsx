import { useEffect, useId, useState, type ReactNode } from "react";
import { Loader2, Trash2 } from "lucide-react";

// Reusable in-app confirmation dialog for destructive admin actions.
// Replaces native window.confirm() dialogs (which render as the browser's
// raw "<domain> says" popup). Visual pattern mirrors DeleteAlertConfirmModal
// in src/routes/admin.alerts.tsx so every admin confirmation looks the same.
//
// Contract: onConfirm performs the action and closes the dialog itself on
// success (by clearing the parent's state). If onConfirm fails, it leaves the
// dialog open and surfaces the error its own way (toast / banner), exactly
// like the alerts delete modal does.
export function ConfirmDialog({
  title,
  description,
  details,
  confirmLabel = "Delete Permanently",
  onConfirm,
  onClose,
}: {
  title: string;
  description?: string;
  details?: ReactNode;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);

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
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="bg-card border border-destructive/30 rounded-lg p-6 max-w-md w-full space-y-4 shadow-xl text-foreground font-sans"
      >
        <div className="flex items-center gap-3 text-destructive">
          <div className="p-2 bg-destructive/10 rounded-full border border-destructive/20">
            <Trash2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h2 id={titleId} className="text-base font-bold">{title}</h2>
            <p className="text-xs text-muted-foreground">This action cannot be undone.</p>
          </div>
        </div>

        {description && (
          <p className="text-xs text-muted-foreground">{description}</p>
        )}

        {details && (
          <div className="bg-muted/50 p-3 rounded-[6px] border border-border text-xs space-y-1">
            {details}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-border rounded-[6px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className="px-5 py-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold rounded-[6px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
