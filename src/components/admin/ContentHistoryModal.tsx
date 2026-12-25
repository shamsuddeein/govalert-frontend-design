import { useCallback, useEffect, useState } from "react";
import { History, RotateCcw, AlertTriangle, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { AccessibleModal } from "../AccessibleModal";
import { ConfirmDialog } from "./ConfirmDialog";
import { adminApi, type AdminContentVersionRecord } from "../../lib/adminApi";
import { safeFormatDateTime } from "../../lib/formatDate";

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined || val === "") return "—";
  if (typeof val === "object") return JSON.stringify(val);
  return String(val);
}

export function ContentHistoryModal({
  isOpen,
  entityType,
  entityId,
  entityLabel,
  onClose,
  onRestored,
}: {
  isOpen: boolean;
  entityType: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";
  entityId: number | null;
  entityLabel: string;
  onClose: () => void;
  onRestored?: () => void | Promise<void>;
}) {
  const [loading, setLoading] = useState(false);
  const [versions, setVersions] = useState<AdminContentVersionRecord[]>([]);
  const [canRestore, setCanRestore] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [gateFailures, setGateFailures] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [restoreTarget, setRestoreTarget] = useState<AdminContentVersionRecord | null>(null);
  const [restoreReason, setRestoreReason] = useState("");
  const [restoring, setRestoring] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!isOpen || !entityId) return;
    setLoading(true);
    setError("");
    setGateFailures([]);
    try {
      const res = await adminApi.getContentVersions(entityType, entityId);
      setVersions(res.versions || []);
      setCanRestore(Boolean(res.can_restore));
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not load version history.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [isOpen, entityType, entityId]);

  useEffect(() => {
    if (isOpen) {
      setNotice("");
      setWarnings([]);
      setGateFailures([]);
      setRestoreReason("");
      void loadHistory();
    }
  }, [isOpen, loadHistory]);

  const executeRestore = async () => {
    if (!restoreTarget || !entityId) return;
    setRestoring(true);
    setError("");
    setNotice("");
    setGateFailures([]);
    setWarnings([]);
    try {
      const res = await adminApi.restoreContentVersion(entityType, entityId, {
        target_version: restoreTarget.version,
        reason: restoreReason.trim() || undefined,
      });
      setNotice(res.detail);
      setWarnings(res.warnings || []);
      setRestoreTarget(null);
      setRestoreReason("");
      await loadHistory();
      if (onRestored) await onRestored();
    } catch (err: unknown) {
      const errObj = err as {
        message?: string;
        data?: { error?: string; detail?: string; gate_failures?: string[] };
      };
      setError(errObj?.data?.error || errObj?.data?.detail || errObj?.message || "Restore failed.");
      setGateFailures(errObj?.data?.gate_failures || []);
      setRestoreTarget(null);
    } finally {
      setRestoring(false);
    }
  };

  const titleLabel =
    entityType === "alert"
      ? `Alert #${entityId} Version History`
      : entityType === "blog_post"
        ? `Blog Post #${entityId} Version History`
        : entityType === "agency_status_hub"
          ? `Agency Status Hub #${entityId} Version History`
          : entityType === "cms_page"
            ? `CMS Page #${entityId} Version History`
            : `Agency #${entityId} Version History`;

  return (
    <>
      <AccessibleModal
        isOpen={isOpen}
        onClose={() => !restoring && onClose()}
        title={titleLabel}
        description={`Immutable snapshots & field diffs for "${entityLabel}". Restoring re-runs all current trust gates and always saves alerts/blogs as PENDING/Draft (never auto-published).`}
        maxWidth="max-w-3xl"
      >
        <div className="space-y-4">
          {notice && (
            <div
              role="status"
              className="rounded-[8px] border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200 flex items-start gap-2"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{notice}</p>
                {warnings.map((w, idx) => (
                  <p key={idx} className="text-[11px] opacity-90">
                    Warning: {w}
                  </p>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive space-y-1.5"
            >
              <div className="flex items-start gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {gateFailures.length > 0 && (
                <ul className="list-disc pl-6 space-y-0.5 text-[11px]">
                  {gateFailures.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-10 gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span>Loading immutable version snapshots…</span>
            </div>
          ) : versions.length === 0 ? (
            <div className="rounded-[10px] border border-border bg-muted/30 p-6 text-center text-xs text-muted-foreground space-y-1">
              <History className="h-5 w-5 mx-auto opacity-60" />
              <p className="font-semibold text-foreground">No saved versions recorded yet</p>
              <p>Snapshots are captured automatically whenever this record is created, updated, moderated, or restored.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {versions.map((ver, idx) => {
                const diffEntries = Object.entries(ver.diff || {});
                const isLatest = idx === 0;
                return (
                  <div
                    key={ver.id}
                    className="rounded-[10px] border border-border bg-card p-3.5 space-y-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold px-2 py-0.5 rounded bg-primary/10 text-primary">
                          v{ver.version}
                        </span>
                        <span className="font-semibold text-foreground">{ver.action}</span>
                        <span className="text-muted-foreground">by {ver.actor}</span>
                        <span className="text-muted-foreground font-mono text-[11px]">
                          {safeFormatDateTime(ver.createdAt, ver.createdAt)}
                        </span>
                      </div>

                      {canRestore && !isLatest && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreReason("");
                            setRestoreTarget(ver);
                          }}
                          className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 px-3 sm:px-2.5 py-1 rounded-[6px] border border-border bg-background hover:bg-muted text-foreground font-semibold cursor-pointer text-xs sm:text-[11px]"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Restore v{ver.version}</span>
                        </button>
                      )}
                    </div>

                    {ver.reason && (
                      <p className="text-[11px] text-muted-foreground">Reason: {ver.reason}</p>
                    )}

                    {diffEntries.length > 0 && (
                      <div className="rounded-[8px] border border-border/70 bg-muted/30 divide-y divide-border/60 overflow-hidden">
                        {diffEntries.slice(0, 12).map(([field, delta]) => (
                          <div key={field} className="px-2.5 py-1.5 grid grid-cols-1 sm:grid-cols-12 gap-1.5 text-[11px]">
                            <div className="sm:col-span-3 font-mono font-semibold text-foreground break-all">
                              {field}
                            </div>
                            <div className="sm:col-span-4 text-destructive/90 break-words">
                              <span className="font-semibold">Before: </span>
                              {formatCellValue(delta.before)}
                            </div>
                            <div className="sm:col-span-5 text-emerald-700 dark:text-emerald-300 break-words">
                              <span className="font-semibold">After: </span>
                              {formatCellValue(delta.after)}
                            </div>
                          </div>
                        ))}
                        {diffEntries.length > 12 && (
                          <div className="px-2.5 py-1 text-[11px] text-muted-foreground">
                            + {diffEntries.length - 12} additional changed field(s)
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {canRestore && versions.length > 1 && (
            <div className="rounded-[8px] border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Trust Policy: Restoring a historical alert or blog version re-validates source, official domain, genuine logo, dates, and media integrity and enters Pending/Draft status for fresh review.
              </span>
            </div>
          )}
        </div>
      </AccessibleModal>

      {restoreTarget && (
        <ConfirmDialog
          title={`Restore ${entityType} #${entityId} to v${restoreTarget.version}?`}
          description={
            entityType === "alert"
              ? "Restored alerts are ALWAYS saved as PENDING (not APPROVED) and must pass all current official domain, genuine logo, dates, expiry, duplicate, and cover checks."
              : entityType === "blog_post"
                ? "Restored blog posts are ALWAYS saved as Draft (unpublished) and re-checked for slug conflicts and active media."
                : "Restoring an agency preserves currently approved official domains and requires a genuine active official logo."
          }
          confirmLabel={`Restore v${restoreTarget.version}`}
          variant="primary"
          onConfirm={executeRestore}
          onClose={() => setRestoreTarget(null)}
          details={
            <div className="space-y-1.5 text-left">
              <label htmlFor="restore-version-reason" className="block text-xs font-semibold text-foreground">
                Restore Reason (recorded in audit log)
              </label>
              <input
                id="restore-version-reason"
                type="text"
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                placeholder={`Restoring snapshot v${restoreTarget.version} for review`}
                maxLength={250}
                className="w-full min-h-[44px] sm:min-h-0 px-3 py-2 rounded-[6px] border border-border bg-background text-base sm:text-xs text-foreground"
              />
            </div>
          }
        />
      )}
    </>
  );
}
