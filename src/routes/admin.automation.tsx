import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  KeyRound,
  Webhook,
  FileCode2,
  Plus,
  Trash2,
  Ban,
  Copy,
  RefreshCw,
  Download,
  RotateCcw,
  ShieldCheck,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";
import {
  adminApi,
  getAdminUser,
  isStepUpRequiredError,
  type AdminApiKeyRecord,
  type AdminOutboundWebhookRecord,
  type AdminUser,
  type AdminWebhookDeliveryRecord,
} from "../lib/adminApi";
import { safeFormatDateTime } from "../lib/formatDate";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { StepUpModal } from "../components/admin/StepUpModal";
import { AdminTableScrollContainer, STICKY_ACTIONS_TD_CLASS, STICKY_ACTIONS_TH_CLASS } from "../components/admin/AdminTableWrapper";

export const Route = createFileRoute("/admin/automation")({
  component: AdminAutomationPage,
});

type TabKey = "keys" | "webhooks" | "openapi";

function AdminAutomationPage() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);

  useEffect(() => {
    setUser(getAdminUser());
    setUserLoaded(true);
  }, []);

  const canManage =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    Boolean(user?.permissions?.includes("automation:manage"));

  const [tab, setTab] = useState<TabKey>("keys");
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState<AdminApiKeyRecord[]>([]);
  const [allowedScopes, setAllowedScopes] = useState<string[]>([]);
  const [webhooks, setWebhooks] = useState<AdminOutboundWebhookRecord[]>([]);
  const [deliveries, setDeliveries] = useState<AdminWebhookDeliveryRecord[]>([]);
  const [keysPage, setKeysPage] = useState(1);
  const [hooksPage, setHooksPage] = useState(1);
  const [deliveriesPage, setDeliveriesPage] = useState(1);
  const [validEvents, setValidEvents] = useState<string[]>([]);
  const [openApiJson, setOpenApiJson] = useState<string>("");

  // Create API key form
  const [keyName, setKeyName] = useState("");
  const [keyScopes, setKeyScopes] = useState<string[]>(["settings:read"]);
  const [keyExpiryDays, setKeyExpiryDays] = useState("90");
  const [keyRate, setKeyRate] = useState("60");
  const [keyIps, setKeyIps] = useState("");
  const [createdKeyOnce, setCreatedKeyOnce] = useState<string | null>(null);
  const [creatingKey, setCreatingKey] = useState(false);

  // Create Webhook form
  const [hookName, setHookName] = useState("");
  const [hookUrl, setHookUrl] = useState("");
  const [hookEvents, setHookEvents] = useState<string[]>(["job.published"]);
  const [createdSecretOnce, setCreatedSecretOnce] = useState<string | null>(null);
  const [creatingHook, setCreatingHook] = useState(false);

  const [revokeKeyTarget, setRevokeKeyTarget] = useState<AdminApiKeyRecord | null>(null);
  const [deleteHookTarget, setDeleteHookTarget] = useState<AdminOutboundWebhookRecord | null>(null);
  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    mfaEnabled: boolean;
    actionLabel: string;
    retry: () => Promise<void>;
  } | null>(null);

  const loadAll = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    // Fallbacks mirror server allowlists so a slow section cannot blank the form.
    setAllowedScopes((prev) => prev.length ? prev : ["jobs:write", "blog:write", "media:upload", "settings:read", "institutions:read", "taxonomies:read", "analytics:read"]);
    setValidEvents((prev) => prev.length ? prev : ["job.published", "job.expired", "blog.published", "agency.status_changed"]);
    try {
      const [keysRes, hooksRes, specRes] = await Promise.allSettled([
        adminApi.getApiKeys(),
        adminApi.getWebhooks(),
        adminApi.getOpenApiSpec(),
      ]);
      if (keysRes.status === "fulfilled" && keysRes.value) {
        setKeys(keysRes.value.keys);
        if (keysRes.value.allowed_scopes?.length) setAllowedScopes(keysRes.value.allowed_scopes);
      }
      if (hooksRes.status === "fulfilled" && hooksRes.value) {
        setWebhooks(hooksRes.value.webhooks);
        setDeliveries(hooksRes.value.deliveries);
        if (hooksRes.value.valid_events?.length) setValidEvents(hooksRes.value.valid_events);
      }
      if (specRes.status === "fulfilled" && specRes.value) {
        setOpenApiJson(JSON.stringify(specRes.value, null, 2));
      }
      const failed = [keysRes, hooksRes, specRes].filter((r) => r.status === "rejected");
      if (failed.length) toast.error("Some automation sections could not load. Refresh to retry.");
    } finally {
      setLoading(false);
    }
  }, [canManage]);

  useEffect(() => {
    if (!userLoaded) return;
    void loadAll();
  }, [loadAll, userLoaded]);

  const executeCreateKey = async () => {
    setCreatingKey(true);
    setCreatedKeyOnce(null);
    try {
      const allowed_ips = keyIps
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const expiryDays = Number(keyExpiryDays);
      const res = await adminApi.createApiKey({
        name: keyName.trim(),
        scopes: keyScopes,
        allowed_ips,
        rate_limit_per_min: Number(keyRate) || 60,
        ...(expiryDays > 0 ? { expires_in_days: expiryDays } : {}),
      });
      if (res?.ok) {
        setCreatedKeyOnce(res.plaintext_key);
        setKeyName("");
        setKeyIps("");
        setKeyScopes(["settings:read"]);
        setKeyExpiryDays("90");
        toast.success("Scoped draft-only API key created. Copy it now; it will never be shown again.");
        await loadAll();
      }
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `Create API key "${keyName.trim()}"`,
          retry: executeCreateKey,
        });
        return;
      }
      toast.error(err instanceof Error ? err.message : "Could not create API key.");
    } finally {
      setCreatingKey(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    await executeCreateKey();
  };

  const executeCreateWebhook = async () => {
    setCreatingHook(true);
    setCreatedSecretOnce(null);
    try {
      const res = await adminApi.createWebhook({
        name: hookName.trim(),
        target_url: hookUrl.trim(),
        events: hookEvents,
      });
      if (res?.ok) {
        setCreatedSecretOnce(res.signing_secret);
        setHookName("");
        setHookUrl("");
        toast.success("Outbound webhook created. Save its signing secret cleanly.");
        await loadAll();
      }
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `Create webhook "${hookName.trim()}"`,
          retry: executeCreateWebhook,
        });
        return;
      }
      toast.error(err instanceof Error ? err.message : "Failed to create webhook.");
    } finally {
      setCreatingHook(false);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    await executeCreateWebhook();
  };

  const toggleScope = (scope: string) => {
    setKeyScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope],
    );
  };

  const toggleEvent = (ev: string) => {
    setHookEvents((prev) =>
      prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev],
    );
  };

  if (!userLoaded) {
    return (
      <div className="py-12 flex justify-center text-muted-foreground">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!canManage) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-5 text-xs text-amber-800 dark:text-amber-300">
          API Keys and Signed Outbound Webhooks are restricted to Super Admin and Administrator roles.
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2.5">
            <KeyRound className="h-6 w-6 text-primary" />
            Draft-Only API Keys, Outbound Webhooks &amp; OpenAPI
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Scoped automation credentials strictly enforce draft-only writes (Owner Decision #8: human approval remains mandatory for publishing).
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="px-3 py-2 rounded-[6px] border border-border bg-card hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            { id: "keys", label: `Scoped API Keys (${loading ? "…" : keys.length})`, icon: KeyRound },
            { id: "webhooks", label: `Signed Webhooks (${loading ? "…" : webhooks.length})`, icon: Webhook },
            { id: "openapi", label: "OpenAPI 3.1 Spec", icon: FileCode2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === t.id
                  ? "bg-primary text-primary-foreground"
                  : "border border-border bg-card hover:bg-muted"
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading saved keys, webhooks and OpenAPI spec…
        </div>
      )}
      {tab === "keys" ? (
        <div className="space-y-6">
          {createdKeyOnce && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2 text-xs">
              <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4" /> Copy Your API Key Now (Shown Once Only)
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-background border border-border rounded-lg px-3 py-2 font-mono break-all">
                <span>{createdKeyOnce}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdKeyOnce).catch(() => {});
                    toast.success("Copied API key.");
                  }}
                  className="px-2.5 py-1 rounded border border-border bg-card hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateKey} className="rounded-xl border border-border bg-card p-5 space-y-4 text-xs">
            <h2 className="text-sm font-semibold">Create Scoped Draft-Only API Key</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Key Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Scraper Draft Bot"
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Rate Limit / Min</label>
                <input
                  type="number"
                  min={5}
                  max={600}
                  value={keyRate}
                  onChange={(e) => setKeyRate(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Optional IP Allowlist (comma-separated)</label>
                <input
                  type="text"
                  placeholder="Leave blank for any IP"
                  value={keyIps}
                  onChange={(e) => setKeyIps(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Key Expiry</label>
                <select
                  value={keyExpiryDays}
                  onChange={(e) => setKeyExpiryDays(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                >
                  <option value="30">Expires in 30 days</option>
                  <option value="90">Expires in 90 days (recommended)</option>
                  <option value="180">Expires in 180 days</option>
                  <option value="365">Expires in 365 days</option>
                  <option value="0">Never expires (not recommended)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-medium text-muted-foreground">Allowed Draft-Only Scopes</div>
              <p className="text-[11px] text-muted-foreground">No write scope is pre-ticked. Tick only what this key needs.</p>
              <div className="flex flex-wrap gap-2">
                {allowedScopes.map((scope) => (
                  <label
                    key={scope}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 cursor-pointer ${
                      keyScopes.includes(scope)
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-background"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={keyScopes.includes(scope)}
                      onChange={() => toggleScope(scope)}
                      className="sr-only"
                    />
                    <span>{scope}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={creatingKey || keyScopes.length === 0}
              className="px-4 py-2 rounded-[6px] bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> {creatingKey ? "Generating…" : "Generate Draft-Only Key"}
            </button>
          </form>

          <div className="rounded-xl border border-border bg-card overflow-hidden text-xs">
            <AdminTableScrollContainer>
            <table className="w-full min-w-[960px] text-left">
              <thead className="bg-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="p-3">Prefix / Name</th>
                  <th className="p-3">Scopes</th>
                  <th className="p-3">Rate Limit</th>
                  <th className="p-3">Last Used</th>
                  <th className="p-3">Expires</th>
                  <th className="p-3">Status</th>
                  <th className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {keys.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-muted-foreground">
                      {loading ? "Loading API keys…" : "No API keys issued yet."}
                    </td>
                  </tr>
                ) : (
                  pageSlice(keys, keysPage, 25).map((k) => (
                    <tr key={k.id}>
                      <td className="p-3">
                        <div className="font-semibold">{k.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{k.key_prefix}…</div>
                      </td>
                      <td className="p-3 font-mono text-[11px]">{k.scopes.join(", ")}</td>
                      <td className="p-3 font-mono">{k.rate_limit_per_min}/min</td>
                      <td className="p-3 font-mono text-[11px] text-muted-foreground">
                        {k.last_used_at ? safeFormatDateTime(k.last_used_at) : "Never"}
                      </td>
                      <td className="p-3 font-mono text-[11px] text-muted-foreground">
                        {k.expires_at ? safeFormatDateTime(k.expires_at) : "Never"}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            k.is_active
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-destructive/10 text-destructive"
                          }`}
                        >
                          {k.is_active ? "Active" : k.revoked_at ? "Revoked" : "Expired"}
                        </span>
                      </td>
                      <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                        {k.is_active && (
                          <button
                            type="button"
                            onClick={() => setRevokeKeyTarget(k)}
                            className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-red-300 dark:border-red-800 bg-background text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Ban className="h-3 w-3" /> Revoke
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </AdminTableScrollContainer>
          </div>
          <Pagination label="API keys pagination" itemLabel="API keys" page={keysPage} total={keys.length} pageSize={25} onPageChange={setKeysPage} disabled={loading} />
          {keys.length >= 100 && <p className="text-xs text-muted-foreground">Showing first 100 API keys returned by the server.</p>}
        </div>
      ) : tab === "webhooks" ? (
        <div className="space-y-6">
          {createdSecretOnce && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 space-y-2 text-xs">
              <div className="font-semibold text-emerald-800 dark:text-emerald-300">
                Save Signing Secret Now (Verify via HMAC-SHA256 `X-RecruitmentAlert-Signature`)
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 bg-background border border-border rounded-lg px-3 py-2 font-mono break-all">
                <span>{createdSecretOnce}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(createdSecretOnce).catch(() => {});
                    toast.success("Copied webhook signing secret.");
                  }}
                  className="px-2.5 py-1 rounded border border-border bg-card hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
              </div>
            </div>
          )}

          <form onSubmit={handleCreateWebhook} className="rounded-xl border border-border bg-card p-5 space-y-4 text-xs">
            <h2 className="text-sm font-semibold">Register Signed Outbound Webhook</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Endpoint Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Zapier Publish Listener"
                  value={hookName}
                  onChange={(e) => setHookName(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Public HTTPS Target URL *</label>
                <input
                  type="url"
                  required
                  placeholder="https://hooks.example.com/recruitmentalert"
                  value={hookUrl}
                  onChange={(e) => setHookUrl(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {validEvents.map((ev) => (
                <label
                  key={ev}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 cursor-pointer ${
                    hookEvents.includes(ev)
                      ? "border-primary bg-primary/10 text-primary font-semibold"
                      : "border-border bg-background"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={hookEvents.includes(ev)}
                    onChange={() => toggleEvent(ev)}
                    className="sr-only"
                  />
                  <span>{ev}</span>
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={creatingHook || hookEvents.length === 0}
              className="px-4 py-2 rounded-[6px] bg-primary text-primary-foreground font-semibold hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" /> {creatingHook ? "Creating…" : "Create Webhook"}
            </button>
          </form>

          <div className="rounded-xl border border-border bg-card overflow-hidden text-xs">
            <AdminTableScrollContainer>
            <table className="w-full min-w-[960px] text-left">
              <thead className="bg-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="p-3">Webhook</th>
                  <th className="p-3">Events</th>
                  <th className="p-3">Last Delivery</th>
                  <th className="p-3">Status</th>
                  <th className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {webhooks.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-muted-foreground">
                      {loading ? "Loading webhooks…" : "No outbound webhooks configured."}
                    </td>
                  </tr>
                ) : (
                  pageSlice(webhooks, hooksPage, 25).map((w) => (
                    <tr key={w.id}>
                      <td className="p-3">
                        <div className="font-semibold">{w.name}</div>
                        <div className="font-mono text-[11px] text-muted-foreground break-all">{w.target_url}</div>
                      </td>
                      <td className="p-3 font-mono text-[11px]">{w.events.join(", ")}</td>
                      <td className="p-3 text-[11px] text-muted-foreground">
                        {w.last_status || "Never triggered"}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                            w.is_active
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {w.is_active ? "Active" : "Paused"}
                        </span>
                      </td>
                      <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                        <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const toggleHook = async () => {
                              try {
                                await adminApi.updateWebhook(w.id, { is_active: !w.is_active });
                                await loadAll();
                              } catch (err: unknown) {
                                const stepUp = isStepUpRequiredError(err);
                                if (stepUp.required) {
                                  setStepUpState({
                                    open: true,
                                    mfaEnabled: stepUp.mfaEnabled,
                                    actionLabel: `${w.is_active ? "Pause" : "Enable"} webhook "${w.name}"`,
                                    retry: toggleHook,
                                  });
                                  return;
                                }
                                toast.error(err instanceof Error ? err.message : "Could not update webhook.");
                              }
                            };
                            void toggleHook();
                          }}
                          className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-border bg-background hover:bg-muted cursor-pointer"
                        >
                          {w.is_active ? "Pause" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteHookTarget(w)}
                          className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-red-300 dark:border-red-800 bg-background text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center gap-1 cursor-pointer"
                          aria-label={`Delete ${w.name}`}
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            </AdminTableScrollContainer>
          </div>
          <Pagination label="Webhooks pagination" itemLabel="webhooks" page={hooksPage} total={webhooks.length} pageSize={25} onPageChange={setHooksPage} disabled={loading} />
          {webhooks.length >= 100 && <p className="text-xs text-muted-foreground">Showing first 100 webhooks returned by the server.</p>}

          <div className="rounded-xl border border-border bg-card p-4 space-y-3 text-xs">
            <h3 className="text-sm font-semibold">Recent Webhook Delivery Attempts ({deliveries.length})</h3>
            {deliveries.length === 0 ? (
              <p className="text-muted-foreground">No delivery attempts recorded yet.</p>
            ) : (
              <AdminTableScrollContainer>
                <table className="w-full min-w-[960px] text-left">
                  <thead className="bg-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                    <tr>
                      <th className="p-2.5">Event</th>
                      <th className="p-2.5">Endpoint</th>
                      <th className="p-2.5">Status / Code</th>
                      <th className="p-2.5">Attempts</th>
                      <th className={`p-2.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Retry</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pageSlice(deliveries, deliveriesPage, 25).map((d) => (
                      <tr key={d.id}>
                        <td className="p-2.5 font-mono">{d.event_type}</td>
                        <td className="p-2.5 truncate max-w-xs">{d.webhook_name || d.target_url}</td>
                        <td className="p-2.5 font-mono">
                          {d.status} {d.response_status ? `(${d.response_status})` : d.last_error || ""}
                        </td>
                        <td className="p-2.5 font-mono">{d.attempts}/{d.max_attempts}</td>
                        <td className={`p-2.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                          <div className="inline-flex items-center justify-end">
                          {d.status !== "delivered" && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await adminApi.retryWebhookDelivery(d.id);
                                  toast.success("Webhook delivery retried.");
                                  await loadAll();
                                } catch (err: unknown) {
                                  toast.error(err instanceof Error ? err.message : "Could not retry webhook delivery.");
                                }
                              }}
                              className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-border bg-background hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" /> Retry
                            </button>
                          )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </AdminTableScrollContainer>
            )}
            <Pagination label="Webhook deliveries pagination" itemLabel="deliveries" page={deliveriesPage} total={deliveries.length} pageSize={25} onPageChange={setDeliveriesPage} disabled={loading} />
            {deliveries.length >= 50 && <p className="text-xs text-muted-foreground">Showing latest 50 delivery attempts returned by the server.</p>}
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card p-5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">OpenAPI 3.1 Specification (`/api/v1/admin/openapi.json`)</h2>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([openApiJson], { type: "application/json;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "recruitmentalert-openapi.json";
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
              }}
              className="px-3 py-1.5 rounded border border-border bg-background hover:bg-muted inline-flex items-center gap-1.5 font-semibold cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Download JSON
            </button>
          </div>
          <pre className="rounded-lg bg-muted/60 p-4 font-mono text-[11px] overflow-x-auto max-h-[540px]">
            {openApiJson || "Loading OpenAPI spec…"}
          </pre>
        </div>
      )}

      {revokeKeyTarget && (
        <ConfirmDialog
          variant="destructive"
          title={`Revoke API Key "${revokeKeyTarget.name}"?`}
          description="Immediately blocks all automation calls using this key."
          confirmLabel="Revoke Key"
          onConfirm={async () => {
            const target = revokeKeyTarget;
            const doRevoke = async () => {
              try {
                await adminApi.revokeApiKey(target.id);
                toast.success("API key revoked.");
                setRevokeKeyTarget(null);
                await loadAll();
              } catch (err: unknown) {
                const stepUp = isStepUpRequiredError(err);
                if (stepUp.required) {
                  setRevokeKeyTarget(null);
                  setStepUpState({
                    open: true,
                    mfaEnabled: stepUp.mfaEnabled,
                    actionLabel: `Revoke API key "${target.name}"`,
                    retry: doRevoke,
                  });
                  return;
                }
                toast.error(err instanceof Error ? err.message : "Could not revoke API key.");
              }
            };
            await doRevoke();
          }}
          onClose={() => setRevokeKeyTarget(null)}
        />
      )}

      {deleteHookTarget && (
        <ConfirmDialog
          variant="destructive"
          title={`Delete Webhook "${deleteHookTarget.name}"?`}
          description="Deletes this webhook and its delivery log permanently."
          confirmLabel="Delete Webhook"
          onConfirm={async () => {
            const target = deleteHookTarget;
            const doDelete = async () => {
              try {
                await adminApi.deleteWebhook(target.id);
                toast.success("Webhook deleted.");
                setDeleteHookTarget(null);
                await loadAll();
              } catch (err: unknown) {
                const stepUp = isStepUpRequiredError(err);
                if (stepUp.required) {
                  setDeleteHookTarget(null);
                  setStepUpState({
                    open: true,
                    mfaEnabled: stepUp.mfaEnabled,
                    actionLabel: `Delete webhook "${target.name}"`,
                    retry: doDelete,
                  });
                  return;
                }
                toast.error(err instanceof Error ? err.message : "Could not delete webhook.");
              }
            };
            await doDelete();
          }}
          onClose={() => setDeleteHookTarget(null)}
        />
      )}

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
