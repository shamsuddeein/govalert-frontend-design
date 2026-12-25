import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, ShieldOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AccessibleModal } from "../AccessibleModal";
import {
  adminApi,
  type AdminPreviewTokenSummary,
} from "../../lib/adminApi";
import { safeFormatDateTime } from "../../lib/formatDate";

export function SharePreviewModal({
  isOpen,
  entityType,
  entityId,
  entityLabel,
  onClose,
}: {
  isOpen: boolean;
  entityType: "alert" | "blog_post";
  entityId: number | null;
  entityLabel: string;
  onClose: () => void;
}) {
  const [tokens, setTokens] = useState<AdminPreviewTokenSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [ttlHours, setTtlHours] = useState<number>(24);
  const [latestUrl, setLatestUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const loadTokens = useCallback(async () => {
    if (!isOpen || !entityId) return;
    setLoading(true);
    try {
      const res = await adminApi.getPreviewTokens(entityType, entityId);
      setTokens(res.results || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load preview tokens.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [isOpen, entityType, entityId]);

  useEffect(() => {
    setLatestUrl("");
    setCopied(false);
    if (isOpen && entityId) {
      void loadTokens();
    }
  }, [isOpen, entityId, loadTokens]);

  const handleGenerate = async () => {
    if (!entityId) return;
    setCreating(true);
    try {
      const res = await adminApi.createPreviewToken({
        entity_type: entityType,
        entity_id: entityId,
        ttl_hours: ttlHours,
      });
      const origin = typeof window !== "undefined" ? window.location.origin : "https://www.recruitmentalert.com.ng";
      const fullUrl = `${origin}${res.previewPath}`;
      setLatestUrl(fullUrl);
      setCopied(false);
      toast.success(`Signed preview link issued (expires in ${res.ttlHours}h).`);
      await loadTokens();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to create preview link.";
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async () => {
    if (!latestUrl) return;
    try {
      await navigator.clipboard.writeText(latestUrl);
      setCopied(true);
      toast.success("Signed preview URL copied to clipboard.");
    } catch {
      toast.error("Clipboard copy unavailable; copy the URL manually.");
    }
  };

  const handleRevoke = async (id: number) => {
    setRevokingId(id);
    try {
      await adminApi.revokePreviewToken(id);
      toast.success("Preview link revoked.");
      await loadTokens();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to revoke preview token.";
      toast.error(msg);
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <AccessibleModal
      isOpen={isOpen}
      onClose={onClose}
      title="Signed Expiring Preview Links"
      description={`Generate revocable, non-indexed draft preview links for ${entityLabel}.`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-xs font-sans pt-1">
        <div className="rounded-[8px] border border-border bg-muted/30 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="preview-ttl-select" className="font-semibold text-foreground">
              Link Expiry Window
            </label>
            <select
              id="preview-ttl-select"
              value={ttlHours}
              onChange={(e) => setTtlHours(Number(e.target.value))}
              className="min-h-[44px] sm:min-h-[36px] bg-background border border-border rounded-[6px] px-2.5 py-1.5 text-base sm:text-xs text-foreground"
            >
              <option value={4}>4 hours</option>
              <option value={24}>24 hours (Recommended)</option>
              <option value={72}>72 hours (Max)</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[8px] bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
          >
            {creating ? <Loader2 className="size-3.5 animate-spin" /> : <Link2 className="size-3.5" />}
            <span>Generate Signed Preview Link</span>
          </button>
          <p className="text-[11px] text-muted-foreground">
            Tokens are HMAC-signed, scoped strictly to this item, serve <code className="font-mono">no-store</code> &amp; <code className="font-mono">noindex</code> headers, and can be revoked at any time.
          </p>
        </div>

        {latestUrl ? (
          <div className="rounded-[8px] border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-2">
            <div className="font-semibold text-emerald-700 dark:text-emerald-300">
              Generated Preview URL (copy &amp; share privately):
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                readOnly
                value={latestUrl}
                aria-label="Generated signed preview URL"
                className="min-w-0 flex-1 bg-background border border-border rounded-[6px] px-2.5 py-2 sm:py-1.5 font-mono text-sm sm:text-[11px] text-foreground"
              />
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex min-h-[44px] sm:min-h-[34px] items-center gap-1 px-3 py-1.5 rounded-[6px] border border-border bg-background hover:bg-muted font-medium cursor-pointer shrink-0"
              >
                {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        ) : null}

        <div className="space-y-2">
          <div className="font-semibold text-foreground">Issued Tokens ({tokens.length})</div>
          {loading ? (
            <div className="p-4 flex items-center justify-center gap-2 text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              <span>Loading issued links…</span>
            </div>
          ) : tokens.length === 0 ? (
            <div className="p-4 rounded-[8px] border border-border text-center text-muted-foreground">
              No preview links have been issued for this item yet.
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-border border border-border rounded-[8px]">
              {tokens.map((t) => (
                <div key={t.id} className="p-2.5 flex items-center justify-between gap-2 bg-card">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-semibold text-foreground">Token #{t.id}</span>
                      <span
                        className={
                          t.isActive
                            ? "px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold"
                            : "px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[10px] font-semibold"
                        }
                      >
                        {t.revokedAt ? "Revoked" : t.isActive ? "Active" : "Expired"}
                      </span>
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      By {t.createdBy} · Views: {t.accessCount} · Expires: {safeFormatDateTime(t.expiresAt, t.expiresAt)}
                    </div>
                  </div>
                  {t.isActive ? (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(t.id)}
                      disabled={revokingId === t.id}
                      className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 px-2.5 py-1 rounded border border-destructive/40 text-destructive hover:bg-destructive/10 text-xs sm:text-[11px] font-semibold shrink-0 cursor-pointer"
                    >
                      {revokingId === t.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Trash2 className="size-3" />
                      )}
                      <span>Revoke</span>
                    </button>
                  ) : (
                    <ShieldOff className="size-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AccessibleModal>
  );
}
