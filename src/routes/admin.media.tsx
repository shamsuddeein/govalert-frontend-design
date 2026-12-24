import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Image as ImageIcon,
  Search,
  RefreshCw,
  Upload,
  Eye,
  Trash2,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Replace,
  Link2,
  CloudUpload,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  isStepUpRequiredError,
  type AdminMediaAsset,
  type AdminMediaDetail,
  type AdminR2BackfillResult,
} from "../lib/adminApi";
import { safeFormatDateTime } from "../lib/formatDate";
import { cn } from "../lib/utils";
import { mediaSrc } from "../lib/mediaSrc";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { StepUpModal } from "../components/admin/StepUpModal";
import { ImageUpload } from "../components/admin/ImageUpload";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";

export const Route = createFileRoute("/admin/media")({
  component: AdminMediaPage,
});

type StatusFilter = "active" | "quarantined" | "orphans" | "unreconciled" | "all";
type KindFilter = "all" | "logo" | "job-cover" | "blog-cover";

const STATUS_TABS: ReadonlyArray<{ key: StatusFilter; label: string }> = [
  { key: "active", label: "Active" },
  { key: "quarantined", label: "Quarantined" },
  { key: "orphans", label: "Unused Orphans" },
  { key: "unreconciled", label: "Unreconciled" },
  { key: "all", label: "All Assets" },
];

const VERIFICATION_BADGE: Record<string, string> = {
  verified: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  unverified: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/25",
  rejected: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function MediaThumb({ src, alt }: { src: string; alt: string }) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <div className="relative w-16 h-11 rounded-md border border-border bg-muted/60 overflow-hidden shrink-0">
      {!loaded && (
        <div
          role="status"
          aria-label={failed ? "Thumbnail failed to load" : "Loading thumbnail"}
          className={`absolute inset-0 flex flex-col items-center justify-center gap-0.5 text-muted-foreground ${failed ? "" : "animate-pulse"}`}
        >
          <ImageIcon className="w-4 h-4" aria-hidden="true" />
          <span className="text-[9px] leading-none">{failed ? "No preview" : "Loading"}</span>
        </div>
      )}
      {!failed && (
        <img
          src={src}
          alt={alt}
          width={64}
          height={44}
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={`relative w-16 h-11 object-contain bg-white transition-opacity ${loaded ? "opacity-100" : "opacity-0"}`}
        />
      )}
    </div>
  );
}

function AdminMediaPage() {
  const user = getAdminUser();
  const perms = new Set(user?.permissions ?? []);
  const isSuper = user?.role === "super_admin";
  const canWrite =
    isSuper || user?.role === "administrator" || user?.role === "editor" || user?.role === "content_manager" || perms.has("media:write");
  const canDelete = isSuper || user?.role === "administrator" || perms.has("media:delete");
  const canVerifyMedia = isSuper || user?.role === "administrator" || perms.has("domains:approve");

  const [assets, setAssets] = useState<AdminMediaAsset[]>([]);
  const [total, setTotal] = useState(0);
  const [orphanCount, setOrphanCount] = useState(0);
  const [quarantinedCount, setQuarantinedCount] = useState(0);
  const [unreconciledCount, setUnreconciledCount] = useState(0);
  const [reconciled, setReconciled] = useState(true);
  const [betaEnabled, setBetaEnabled] = useState(true);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 24;

  const [loading, setLoading] = useState(true);
  const [reconciling, setReconciling] = useState(false);
  const [error, setError] = useState("");
  const [dupReport, setDupReport] = useState<{
    activeCount: number;
    canonicalExpectedCount: number;
    duplicateIds: number[];
    extraOrphanIds: number[];
  } | null>(null);
  const [dedupingMedia, setDedupingMedia] = useState(false);

  // R2 backfill panel state. Dry-run is read-only; apply copies asset bytes
  // to R2 and records metadata, Turso bytes are retained, delivery unchanged.
  const [r2Result, setR2Result] = useState<AdminR2BackfillResult | null>(null);
  const [r2Busy, setR2Busy] = useState<"dry" | "apply" | null>(null);
  const [r2ConfirmLimit, setR2ConfirmLimit] = useState<number | null>(null);

  // Inspect / preview modal state
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedDetail, setSelectedDetail] = useState<AdminMediaDetail | null>(null);
  const [editAltText, setEditAltText] = useState("");
  const [editSourceUrl, setEditSourceUrl] = useState("");
  const [savingMeta, setSavingMeta] = useState(false);

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadKind, setUploadKind] = useState<"logo" | "job-cover" | "blog-cover">("job-cover");
  const [uploadKey, setUploadKey] = useState("");
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadSourceUrl, setUploadSourceUrl] = useState("");
  const [uploadDataUrl, setUploadDataUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Replace modal state
  const [replaceTarget, setReplaceTarget] = useState<AdminMediaAsset | null>(null);
  const [replaceDataUrl, setReplaceDataUrl] = useState<string | null>(null);
  const [replaceAlt, setReplaceAlt] = useState("");
  const [replaceSourceUrl, setReplaceSourceUrl] = useState("");
  const [replaceReason, setReplaceReason] = useState("");
  const [replacing, setReplacing] = useState(false);

  // Confirm delete (quarantine) / restore state + step-up modal fallback
  const [confirmAction, setConfirmAction] = useState<{
    type: "quarantine" | "restore";
    asset: AdminMediaAsset;
  } | null>(null);
  const [quarantineReason, setQuarantineReason] = useState("Quarantined orphaned asset via Admin Media Library");
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    mfaEnabled: boolean;
    actionLabel: string;
    retry: () => Promise<void>;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setOffset(0);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    adminApi
      .getFeatureFlags()
      .then((res) => {
        const flag = res.results.find((f) => f.key === "ops.media_library_beta");
        if (flag) setBetaEnabled(Boolean(flag.enabled && flag.rolloutMode !== "off"));
      })
      .catch(() => {
        // Non-fatal if flag read isn't accessible
      });
  }, []);

  const loadMedia = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getMedia({
        status: statusFilter,
        kind: kindFilter,
        search: debouncedSearch.trim() || undefined,
        limit,
        offset,
      });
      const matchingCount = typeof res.count === "number" ? res.count : res.total;
      if (offset > 0 && res.results.length === 0 && matchingCount > 0) {
        setOffset(0);
        return;
      }
      setAssets(res.results);
      setTotal(matchingCount);
      setOrphanCount(res.orphan_count);
      setQuarantinedCount(res.quarantined_count);
      setUnreconciledCount(res.unreconciled_count);
      setReconciled(res.reconciled);
      adminApi
        .getMediaDuplicates()
        .then((d) =>
          setDupReport({
            activeCount: d.activeCount,
            canonicalExpectedCount: d.canonicalExpectedCount,
            duplicateIds: d.duplicateIds,
            extraOrphanIds: d.extraOrphanIds,
          }),
        )
        .catch(() => {});
    } catch (err) {
      const msg = (err as { message?: string })?.message || "Failed to load media library.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, kindFilter, debouncedSearch, limit, offset]);

  useEffect(() => {
    void loadMedia();
  }, [loadMedia]);

  const openDetail = async (asset: AdminMediaAsset) => {
    setDetailLoading(true);
    setSelectedDetail({ ...asset, usages: [] });
    setEditAltText(asset.altText || "");
    setEditSourceUrl(asset.sourceUrl || "");
    try {
      const detail = await adminApi.getMediaDetail(asset.id);
      setSelectedDetail(detail);
      setEditAltText(detail.altText || "");
      setEditSourceUrl(detail.sourceUrl || "");
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to load asset details.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleReconcile = async () => {
    if (!canDelete) return;
    setReconciling(true);
    try {
      const report = await adminApi.reconcileMediaUsages();
      toast.success(
        `Reconciled ${report.reconciledAssets} assets across ${report.scannedEntities} entities (${report.orphanAssets} orphans, ${report.brokenReferences} broken refs).`,
      );
      await loadMedia();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Media reconciliation failed.");
    } finally {
      setReconciling(false);
    }
  };

  const runR2Backfill = async (dryRun: boolean, limit: number) => {
    if (!canDelete || r2Busy) return;
    setR2Busy(dryRun ? "dry" : "apply");
    try {
      const res = await adminApi.r2Backfill({ dryRun, limit });
      if (dryRun) {
        setR2Result(res);
        toast.success(
          `R2 dry-run: ${res.verifiedAssets}/${res.totalAssets} verified, ${res.pendingAssets} pending, storage ${res.storageMode}, delivery ${res.deliveryMode}.`,
        );
      } else {
        const migrated = res.migrated?.length ?? 0;
        const failures = res.failures?.length ?? 0;
        if (failures > 0) {
          toast.error(`R2 backfill: ${migrated} migrated, ${failures} failed. See panel for errors.`);
        } else {
          toast.success(`R2 backfill: ${migrated} asset(s) migrated and verified. Turso copies retained.`);
        }
        // Summary totals in the apply response predate the migration; refresh.
        const refreshed = await adminApi.r2Backfill({ dryRun: true, limit: 5 }).catch(() => null);
        setR2Result(refreshed ? { ...refreshed, migrated: res.migrated, skipped: res.skipped, failures: res.failures } : res);
        await loadMedia();
      }
    } catch (err) {
      toast.error((err as { message?: string })?.message || "R2 backfill request failed.");
    } finally {
      setR2Busy(null);
      setR2ConfirmLimit(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite || !uploadDataUrl) {
      toast.error("Please select a valid image file to upload.");
      return;
    }
    setUploading(true);
    try {
      await adminApi.uploadMedia({
        kind: uploadKind,
        data_url: uploadDataUrl,
        owner_key: uploadKey.trim() || undefined,
        alt_text: uploadAlt.trim() || undefined,
        source_url: uploadSourceUrl.trim() || undefined,
      });
      toast.success("Media uploaded (initial status: unverified).");
      setUploadOpen(false);
      setUploadDataUrl(null);
      setUploadKey("");
      setUploadAlt("");
      setUploadSourceUrl("");
      await loadMedia();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Media upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveMeta = async (verificationStatus?: "verified" | "rejected" | "unverified") => {
    if (!selectedDetail || !canWrite) return;
    setSavingMeta(true);
    try {
      const res = await adminApi.updateMediaMetadata(selectedDetail.id, {
        alt_text: editAltText.trim() || null,
        source_url: editSourceUrl.trim() || null,
        ...(verificationStatus ? { verification_status: verificationStatus } : {}),
      });
      toast.success(verificationStatus ? `Media marked ${verificationStatus}.` : "Metadata updated.");
      setSelectedDetail((prev) => (prev ? { ...prev, ...res.asset } : null));
      await loadMedia();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Failed to update metadata.");
    } finally {
      setSavingMeta(false);
    }
  };

  const handleReplaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !canWrite || !replaceDataUrl) {
      toast.error("Select a replacement image file.");
      return;
    }
    setReplacing(true);
    try {
      await adminApi.replaceMedia(replaceTarget.id, {
        data_url: replaceDataUrl,
        alt_text: replaceAlt.trim() || undefined,
        source_url: replaceSourceUrl.trim() || undefined,
        reason: replaceReason.trim() || undefined,
      });
      toast.success(`Replaced asset ${replaceTarget.ownerKey} cleanly.`);
      setReplaceTarget(null);
      setReplaceDataUrl(null);
      setSelectedDetail(null);
      await loadMedia();
    } catch (err) {
      toast.error((err as { message?: string })?.message || "Replacement failed.");
    } finally {
      setReplacing(false);
    }
  };

  const executeConfirmedAction = async () => {
    if (!confirmAction || !canDelete) return;
    const { type, asset } = confirmAction;
    const run = async () => {
      if (type === "quarantine") {
        const cleanReason =
          quarantineReason.trim() || "Quarantined orphaned asset via Admin Media Library";
        await adminApi.quarantineMedia(asset.id, cleanReason);
        toast.success(`Quarantined ${asset.kind}/${asset.ownerKey} cleanly.`);
      } else {
        await adminApi.restoreMedia(asset.id);
        toast.success(`Restored ${asset.kind}/${asset.ownerKey} cleanly.`);
      }
      setConfirmAction(null);
      if (selectedDetail?.id === asset.id) {
        setSelectedDetail(null);
      }
      await loadMedia();
    };

    try {
      await run();
    } catch (err) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setConfirmAction(null);
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel:
            type === "quarantine"
              ? `Quarantine ${asset.kind}/${asset.ownerKey}`
              : `Restore ${asset.kind}/${asset.ownerKey}`,
          retry: async () => {
            setStepUpState(null);
            await run();
          },
        });
        return;
      }
      toast.error((err as { message?: string })?.message || `Failed to ${type} asset.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <ImageIcon className="w-6 h-6 text-[#0e311d] dark:text-[#d3ab56]" />
            Media Library &amp; Integrity
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Inspect active, orphaned, and quarantined logos and covers stored cleanly with exact-key usage tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadMedia()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            Refresh
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={() => void handleReconcile()}
              disabled={reconciling}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors"
            >
              {reconciling ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              Reconcile Usages
            </button>
          )}
          {canWrite && (
            <button
              type="button"
              onClick={() => setUploadOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] transition-colors"
            >
              <Upload className="w-3.5 h-3.5" />
              Upload Media
            </button>
          )}
        </div>
      </div>

      {!loading && !betaEnabled && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Feature flag <code className="font-mono">ops.media_library_beta</code> is paused in Settings &amp; Flags. Read-only inspection remains available.
          </span>
        </div>
      )}

      {!loading && (!reconciled || unreconciledCount > 0) && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              {unreconciledCount} asset(s) have not been reconciled against live entities. Quarantine is blocked until reconciliation confirms usage count = 0.
            </span>
          </div>
          {canDelete && (
            <button
              type="button"
              onClick={() => void handleReconcile()}
              disabled={reconciling}
              className="shrink-0 px-2.5 py-1 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700"
            >
              Reconcile Now
            </button>
          )}
        </div>
      )}

      {dupReport && (dupReport.duplicateIds.length > 0 || dupReport.extraOrphanIds.length > 0) && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-semibold">
              {dupReport.activeCount} active assets in DB (expected {dupReport.canonicalExpectedCount} canonical).
              {dupReport.duplicateIds.length > 0 ? ` Duplicate IDs: #${dupReport.duplicateIds.join(", #")}.` : ""}
              {dupReport.extraOrphanIds.length > 0 ? ` Unreferenced non-canonical orphan IDs: #${dupReport.extraOrphanIds.join(", #")}.` : ""}
            </p>
            <p className="text-[11px] opacity-90">
              In-use URLs are protected and never modified. Cleanup only soft-quarantines unused duplicate assets.
            </p>
          </div>
          {canDelete && dupReport.duplicateIds.length > 0 && (
            <button
              type="button"
              disabled={dedupingMedia}
              onClick={async () => {
                setDedupingMedia(true);
                try {
                  const res = await adminApi.dedupeMediaAssets({ dryRun: false });
                  toast.success(`Quarantined ${res.quarantinedIds.length} unused duplicate media asset(s).`);
                  await loadMedia();
                } catch (err) {
                  toast.error((err as { message?: string })?.message || "Media duplicate cleanup failed.");
                } finally {
                  setDedupingMedia(false);
                }
              }}
              className="shrink-0 px-3 py-1.5 rounded-md bg-amber-600 text-white font-semibold hover:bg-amber-700 disabled:opacity-50"
            >
              {dedupingMedia ? "Quarantining..." : `Quarantine ${dupReport.duplicateIds.length} Unused Duplicate(s)`}
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Matching Filter", value: total, tone: "text-foreground" },
          { label: "Unused Orphans", value: orphanCount, tone: "text-amber-600 dark:text-amber-300" },
          { label: "Quarantined", value: quarantinedCount, tone: "text-rose-600 dark:text-rose-300" },
          { label: "Unreconciled", value: unreconciledCount, tone: "text-sky-600 dark:text-sky-300" },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
              {card.label}
            </p>
            <p className={cn("text-2xl font-bold mt-1", card.tone)}>{loading ? "…" : card.value}</p>
          </div>
        ))}
      </div>

      {/* R2 Backfill Panel */}
      {canDelete && (
        <section aria-label="R2 media backfill" className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <CloudUpload className="w-4 h-4 text-[#0e311d] dark:text-[#d3ab56]" />
                R2 Media Backfill
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Dry-run reads totals only and copies nothing. Apply copies the next pending assets to Cloudflare R2 and
                verifies each object; Turso copies are retained and visitor delivery does not change here.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void runR2Backfill(true, 5)}
                disabled={r2Busy !== null}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors disabled:opacity-50"
              >
                {r2Busy === "dry" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                Dry-run (next 5)
              </button>
              <button
                type="button"
                onClick={() => setR2ConfirmLimit(5)}
                disabled={r2Busy !== null || !r2Result || r2Result.pendingAssets === 0}
                title={!r2Result ? "Run a dry-run first" : undefined}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] transition-colors disabled:opacity-50"
              >
                {r2Busy === "apply" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CloudUpload className="w-3.5 h-3.5" />}
                Apply next 5
              </button>
              <button
                type="button"
                onClick={() => setR2ConfirmLimit(25)}
                disabled={r2Busy !== null || !r2Result || r2Result.pendingAssets === 0}
                title={!r2Result ? "Run a dry-run first" : undefined}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-border bg-card hover:bg-muted transition-colors disabled:opacity-50"
              >
                Apply next 25
              </button>
            </div>
          </div>

          {r2Result ? (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs">
                <span>Storage: <strong className="font-mono">{r2Result.storageMode}</strong></span>
                <span>Delivery: <strong className="font-mono">{r2Result.deliveryMode}</strong></span>
                <span>
                  R2 configured:{" "}
                  <strong className={r2Result.r2Configured ? "text-emerald-600 dark:text-emerald-300" : "text-rose-600 dark:text-rose-300"}>
                    {r2Result.r2Configured ? "yes" : "no"}
                  </strong>
                </span>
                <span>Total: <strong>{r2Result.totalAssets}</strong> ({formatBytes(r2Result.totalBytes)})</span>
                <span>Verified in R2: <strong>{r2Result.verifiedAssets}</strong></span>
                <span>Pending: <strong>{r2Result.pendingAssets}</strong></span>
              </div>

              {r2Result.migrated && r2Result.migrated.length > 0 && (
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs space-y-1">
                  <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                    Migrated and verified ({r2Result.migrated.length})
                  </p>
                  {r2Result.migrated.map((m) => (
                    <p key={`${m.kind}/${m.ownerKey}`} className="font-mono break-all">
                      {m.kind}/{m.ownerKey}
                      {m.publicUrl ? (
                        <>
                          {" — "}
                          <a href={m.publicUrl} target="_blank" rel="noreferrer" className="underline">
                            {m.publicUrl}
                          </a>
                        </>
                      ) : null}
                    </p>
                  ))}
                </div>
              )}

              {r2Result.failures && r2Result.failures.length > 0 && (
                <div className="rounded-lg border border-rose-500/25 bg-rose-500/10 p-3 text-xs space-y-1">
                  <p className="font-semibold text-rose-700 dark:text-rose-300">Failures ({r2Result.failures.length})</p>
                  {r2Result.failures.map((f) => (
                    <p key={`${f.kind}/${f.ownerKey}`} className="font-mono break-all">
                      {f.kind}/{f.ownerKey} — {f.error}
                    </p>
                  ))}
                </div>
              )}

              {r2Result.items && r2Result.items.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[960px] text-xs text-left">
                    <thead className="text-muted-foreground border-b border-border">
                      <tr>
                        <th className="py-1.5 pr-3 font-medium">Next pending asset</th>
                        <th className="py-1.5 pr-3 font-medium">Type</th>
                        <th className="py-1.5 pr-3 font-medium">Size</th>
                        <th className="py-1.5 font-medium">SHA-256</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {r2Result.items.map((item) => (
                        <tr key={item.id}>
                          <td className="py-1.5 pr-3 font-mono break-all">{item.kind}/{item.ownerKey}</td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">{item.mimeType}</td>
                          <td className="py-1.5 pr-3 whitespace-nowrap">{formatBytes(item.byteSize)}</td>
                          <td className="py-1.5 font-mono break-all">{item.sha256 ? `${item.sha256.slice(0, 16)}…` : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" /> No pending assets. Every active asset is verified in R2.
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Run a dry-run to load R2 totals and the next pending assets. Apply stays locked until then.</p>
          )}
        </section>
      )}

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setOffset(0);
              }}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                statusFilter === tab.key
                  ? "bg-[#0e311d] text-white border-[#0e311d]"
                  : "bg-card text-muted-foreground border-border hover:bg-muted",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by media kind"
            value={kindFilter}
            onChange={(e) => {
              setKindFilter(e.target.value as KindFilter);
              setOffset(0);
            }}
            className="text-xs rounded-lg border border-border bg-background px-2.5 py-2"
          >
            <option value="all">All Kinds</option>
            <option value="logo">Agency Logos</option>
            <option value="job-cover">Job Covers</option>
            <option value="blog-cover">Blog Covers</option>
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search key, alt, URL..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-border bg-background w-52 focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>
      </div>

      {/* Table */}
      <section className="rounded-xl border border-border bg-card shadow-xs overflow-hidden">
        <AdminTableScrollContainer>
          <table className="w-full min-w-[960px] text-sm text-left">
            <thead className="bg-muted/40 text-xs uppercase text-muted-foreground border-b border-border">
              <tr>
                <th className="px-4 py-2.5 font-medium">Preview</th>
                <th className="px-4 py-2.5 font-medium">Key &amp; Kind</th>
                <th className="px-4 py-2.5 font-medium">Dimensions / Size</th>
                <th className="px-4 py-2.5 font-medium">Usage</th>
                <th className="px-4 py-2.5 font-medium">Verification</th>
                <th className="px-4 py-2.5 font-medium">Quarantine Status</th>
                <th className={`px-4 py-2.5 font-medium text-right ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {assets.map((asset) => {
                const canQuarantineThis =
                  canDelete && !asset.isQuarantined && asset.isReconciled && asset.usageCount === 0;
                const quarantineDisabledReason = !asset.isReconciled
                  ? "Reconcile usages first before quarantining"
                  : asset.usageCount > 0
                    ? `In use by ${asset.usageCount} live entity reference(s)`
                    : undefined;

                return (
                  <tr key={asset.id} className="hover:bg-muted/20">
                    <td className="px-4 py-2.5">
                      {asset.isQuarantined ? (
                        <div className="w-16 h-11 rounded-md border border-rose-500/30 bg-rose-500/10 flex items-center justify-center text-[10px] font-medium text-rose-700 dark:text-rose-300 text-center px-1">
                          Quarantined
                        </div>
                      ) : (
                        <MediaThumb
                          src={mediaSrc(asset.url)}
                          alt={asset.altText || asset.ownerKey}
                        />
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-mono text-xs font-semibold">{asset.ownerKey}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-muted font-mono">{asset.kind}</span>
                        <span>{asset.mimeType}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      <div>
                        {asset.width && asset.height ? `${asset.width}x${asset.height}` : "—"}
                      </div>
                      <div>{formatBytes(asset.byteSize)}</div>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full font-mono text-[11px] border",
                          asset.usageCount > 0
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20"
                            : asset.isReconciled
                              ? "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
                              : "bg-muted text-muted-foreground border-border",
                        )}
                      >
                        {asset.usageCount} ref{asset.usageCount === 1 ? "" : "s"}
                      </span>
                      {asset.isOrphan && (
                        <span className="ml-1.5 text-[11px] text-amber-600 dark:text-amber-300">
                          Orphan
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={cn(
                          "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border",
                          VERIFICATION_BADGE[asset.verificationStatus] ||
                            VERIFICATION_BADGE.unverified,
                        )}
                      >
                        {asset.verificationStatus}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {asset.isQuarantined ? (
                        <div>
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30">
                            Quarantined
                          </span>
                          {asset.deleteReason && (
                            <div className="text-[11px] text-muted-foreground truncate max-w-[180px] mt-0.5">
                              {asset.deleteReason}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20">
                          Active
                        </span>
                      )}
                    </td>
                    <td className={`px-4 py-3 ${STICKY_ACTIONS_TD_CLASS}`}>
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openDetail(asset)}
                          title="Preview & inspect usage"
                          className="p-1.5 rounded-md border border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canWrite && !asset.isQuarantined && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplaceTarget(asset);
                              setReplaceAlt(asset.altText || "");
                              setReplaceSourceUrl(asset.sourceUrl || "");
                              setReplaceReason("");
                              setReplaceDataUrl(null);
                            }}
                            title="Replace image cleanly"
                            className="p-1.5 rounded-md border border-border hover:bg-muted text-muted-foreground hover:text-foreground"
                          >
                            <Replace className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && !asset.isQuarantined && (
                          <button
                            type="button"
                            disabled={!canQuarantineThis}
                            title={quarantineDisabledReason || "Quarantine (soft-delete) unused asset"}
                            onClick={() => {
                              setQuarantineReason("Quarantined orphaned asset via Admin Media Library");
                              setConfirmAction({ type: "quarantine", asset });
                            }}
                            className="p-1.5 rounded-md border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && asset.isQuarantined && (
                          <button
                            type="button"
                            title="Restore quarantined asset"
                            onClick={() => setConfirmAction({ type: "restore", asset })}
                            className="p-1.5 rounded-md border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {assets.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                    <CheckCircle2 className="w-5 h-5 mx-auto mb-2 opacity-60" />
                    No media assets match the current filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </AdminTableScrollContainer>

        {total > limit && (
          <div className="px-4 py-3 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing {offset + 1}–{Math.min(offset + limit, total)} of {total}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset(Math.max(0, offset - limit))}
                className="px-2.5 py-1 rounded border border-border hover:bg-muted disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={offset + limit >= total}
                onClick={() => setOffset(offset + limit)}
                className="px-2.5 py-1 rounded border border-border hover:bg-muted disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Preview & Usage Modal */}
      <AccessibleModal
        isOpen={Boolean(selectedDetail)}
        onClose={() => setSelectedDetail(null)}
        title={selectedDetail ? `${selectedDetail.kind}/${selectedDetail.ownerKey}` : "Media Preview"}
        maxWidth="max-w-2xl"
      >
        {selectedDetail && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-border bg-muted/30 p-3 flex items-center justify-center min-h-[160px]">
              {selectedDetail.isQuarantined ? (
                <div className="text-center space-y-1 text-rose-700 dark:text-rose-300">
                  <Trash2 className="w-6 h-6 mx-auto" />
                  <div className="font-semibold">Asset is Quarantined (404 on public media URL)</div>
                  {selectedDetail.deletedAt && (
                    <div className="text-[11px] text-muted-foreground">
                      Quarantined {safeFormatDateTime(selectedDetail.deletedAt)} by{" "}
                      {selectedDetail.deletedBy || "admin"}
                    </div>
                  )}
                  {selectedDetail.deleteReason && (
                    <div className="text-[11px]">Reason: {selectedDetail.deleteReason}</div>
                  )}
                </div>
              ) : (
                <img
                  src={mediaSrc(selectedDetail.url)}
                  alt={selectedDetail.altText || selectedDetail.ownerKey}
                  className="max-h-60 object-contain rounded"
                />
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-muted/30 p-3 rounded-lg">
              <div>
                <span className="text-muted-foreground">Kind:</span>{" "}
                <span className="font-mono font-semibold">{selectedDetail.kind}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Size:</span>{" "}
                {formatBytes(selectedDetail.byteSize)}
              </div>
              <div>
                <span className="text-muted-foreground">Uploaded By:</span>{" "}
                {selectedDetail.uploadedBy || "System"}
              </div>
              <div>
                <span className="text-muted-foreground">Provider:</span>{" "}
                {selectedDetail.storageProvider}
              </div>
              <div>
                <span className="text-muted-foreground">R2:</span>{" "}
                {selectedDetail.migrationVerifiedAt ? "Verified" : "Not migrated"}
              </div>
              {selectedDetail.publicUrl && (
                <div className="col-span-2 sm:col-span-3">
                  <span className="text-muted-foreground">R2 URL:</span>{" "}
                  <span className="font-mono break-all">{selectedDetail.publicUrl}</span>
                </div>
              )}
              <div>
                <span className="text-muted-foreground">Reconciled:</span>{" "}
                {selectedDetail.reconciledAt ? safeFormatDateTime(selectedDetail.reconciledAt) : "Not yet"}
              </div>
              <div>
                <span className="text-muted-foreground">URL:</span>{" "}
                <span className="font-mono break-all">{selectedDetail.url}</span>
              </div>
            </div>

            {/* Live Usages List */}
            <div>
              <div className="font-semibold mb-1.5">
                Tracked Live References ({selectedDetail.usageCount})
              </div>
              {detailLoading ? (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading references...
                </div>
              ) : selectedDetail.usages.length > 0 ? (
                <ul className="space-y-1 border border-border rounded-lg p-2.5 bg-background">
                  {selectedDetail.usages.map((u, idx) => (
                    <li key={`${u.entityType}-${u.entityId}-${u.usageRole}-${idx}`} className="flex justify-between font-mono text-[11px]">
                      <span>
                        {u.entityType} #{u.entityId} ({u.usageRole})
                      </span>
                      <span className="text-muted-foreground">{safeFormatDateTime(u.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground">No live entity references tracked.</p>
              )}
            </div>

            {/* Metadata & Independent Verification */}
            {canWrite && (
              <div className="space-y-3 border-t border-border pt-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">Alt Text</label>
                    <input
                      type="text"
                      value={editAltText}
                      onChange={(e) => setEditAltText(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Source URL</label>
                    <input
                      type="url"
                      value={editSourceUrl}
                      onChange={(e) => setEditSourceUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-2">
                    {canVerifyMedia &&
                      selectedDetail.uploadedBy?.toLowerCase() !== (user?.username || "").toLowerCase() && (
                        <>
                          <button
                            type="button"
                            disabled={savingMeta}
                            onClick={() => void handleSaveMeta("verified")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/10 font-medium"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Mark Verified
                          </button>
                          <button
                            type="button"
                            disabled={savingMeta}
                            onClick={() => void handleSaveMeta("rejected")}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 text-rose-700 dark:text-rose-300 hover:bg-rose-500/10 font-medium"
                          >
                            Mark Rejected
                          </button>
                        </>
                      )}
                  </div>
                  <button
                    type="button"
                    disabled={savingMeta}
                    onClick={() => void handleSaveMeta()}
                    className="px-3 py-1.5 rounded-lg bg-[#0e311d] text-white font-semibold hover:bg-[#144328] disabled:opacity-60"
                  >
                    {savingMeta ? "Saving..." : "Save Metadata"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </AccessibleModal>

      {/* Upload Media Modal */}
      <AccessibleModal
        isOpen={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload Media Asset"
      >
        <form onSubmit={(e) => void handleUploadSubmit(e)} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Media Kind</label>
            <select
              value={uploadKind}
              onChange={(e) =>
                setUploadKind(e.target.value as "logo" | "job-cover" | "blog-cover")
              }
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="job-cover">Job Cover</option>
              <option value="blog-cover">Blog Cover</option>
              <option value="logo">Agency Logo</option>
            </select>
          </div>
          <ImageUpload
            label="Image File"
            kind={uploadKind === "logo" ? "logo" : "cover"}
            onChange={(url) => setUploadDataUrl(url)}
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Owner Key Stem (optional)</label>
              <input
                type="text"
                value={uploadKey}
                onChange={(e) => setUploadKey(e.target.value)}
                placeholder="e.g. customs-2026"
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Alt Text (optional)</label>
              <input
                type="text"
                value={uploadAlt}
                onChange={(e) => setUploadAlt(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Official Source URL (optional)</label>
            <input
              type="url"
              value={uploadSourceUrl}
              onChange={(e) => setUploadSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setUploadOpen(false)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploading || !uploadDataUrl}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] disabled:opacity-60"
            >
              {uploading ? "Uploading..." : "Upload Asset"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Replace Media Modal */}
      <AccessibleModal
        isOpen={Boolean(replaceTarget)}
        onClose={() => setReplaceTarget(null)}
        title={replaceTarget ? `Replace ${replaceTarget.kind}/${replaceTarget.ownerKey}` : "Replace Asset"}
      >
        <form onSubmit={(e) => void handleReplaceSubmit(e)} className="space-y-4">
          <ImageUpload
            label="Replacement Image"
            kind={replaceTarget?.kind === "logo" ? "logo" : "cover"}
            currentUrl={replaceTarget?.url}
            onChange={(url) => setReplaceDataUrl(url)}
          />
          <div>
            <label className="block text-xs font-medium mb-1">Audit Reason (optional)</label>
            <input
              type="text"
              value={replaceReason}
              onChange={(e) => setReplaceReason(e.target.value)}
              placeholder="e.g. Updated official agency crest"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReplaceTarget(null)}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-border hover:bg-muted"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={replacing || !replaceDataUrl}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#0e311d] text-white hover:bg-[#144328] disabled:opacity-60"
            >
              {replacing ? "Replacing..." : "Replace Asset"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {/* Confirm Quarantine / Restore Dialog */}
      {confirmAction && (
        <ConfirmDialog
          title={
            confirmAction.type === "quarantine"
              ? `Quarantine ${confirmAction.asset.kind}/${confirmAction.asset.ownerKey}?`
              : `Restore ${confirmAction.asset.kind}/${confirmAction.asset.ownerKey}?`
          }
          description={
            confirmAction.type === "quarantine"
              ? "Quarantining soft-deletes this unused asset so its public media URL returns 404. Only assets with 0 live references can be quarantined."
              : "Restoring reactivates this media asset at its original URL."
          }
          details={
            confirmAction.type === "quarantine" ? (
              <div className="space-y-1.5 text-left">
                <label htmlFor="quarantine-reason" className="block text-xs font-medium">
                  Quarantine Reason
                </label>
                <input
                  id="quarantine-reason"
                  type="text"
                  value={quarantineReason}
                  onChange={(e) => setQuarantineReason(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
              </div>
            ) : undefined
          }
          confirmLabel={confirmAction.type === "quarantine" ? "Quarantine Asset" : "Restore Asset"}
          variant={confirmAction.type === "quarantine" ? "destructive" : "primary"}
          onConfirm={executeConfirmedAction}
          onClose={() => setConfirmAction(null)}
        />
      )}

      {/* Confirm R2 Backfill Apply */}
      {r2ConfirmLimit !== null && (
        <ConfirmDialog
          title={`Copy next ${r2ConfirmLimit} pending asset(s) to R2?`}
          description="Each asset is uploaded to the recruitmentalert-media bucket and verified by size and SHA-256 before it is marked migrated. Turso copies are retained for rollback. Visitor delivery does not change."
          confirmLabel={r2Busy === "apply" ? "Copying..." : `Apply next ${r2ConfirmLimit}`}
          variant="primary"
          onConfirm={() => void runR2Backfill(false, r2ConfirmLimit)}
          onClose={() => setR2ConfirmLimit(null)}
        />
      )}

      {/* Step-Up Modal if required by server policy */}
      {stepUpState && (
        <StepUpModal
          isOpen={stepUpState.open}
          mfaEnabled={stepUpState.mfaEnabled}
          actionLabel={stepUpState.actionLabel}
          onClose={() => setStepUpState(null)}
          onVerified={stepUpState.retry}
        />
      )}
    </div>
  );
}
