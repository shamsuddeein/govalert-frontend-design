import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  SlidersHorizontal,
  Flag,
  ShieldCheck,
  History,
  RotateCcw,
  Lock,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Save,
} from "lucide-react";
import {
  adminApi,
  getAdminUser,
  isStepUpRequiredError,
  type AdminFeatureFlagRecord,
  type AdminFeatureFlagVersionRecord,
  type AdminIntegrationStatusRecord,
  type AdminSettingRecord,
  type AdminSettingVersionRecord,
  type AdminUser,
} from "../lib/adminApi";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { StepUpModal } from "../components/admin/StepUpModal";

export const Route = createFileRoute("/admin/settings")({
  component: AdminSettingsPage,
});

type ActiveTab = "settings" | "flags" | "integrations";

const CATEGORY_LABELS: Record<AdminSettingRecord["category"], string> = {
  site: "Public Site & Display",
  editorial: "Editorial & Trust Policy",
  notifications: "Email & Telegram Controls",
  seo: "SEO & Indexation",
  operations: "Platform Operations",
};

function formatDisplayValue(val: unknown): string {
  if (typeof val === "boolean") return val ? "Enabled (true)" : "Disabled (false)";
  if (Array.isArray(val)) return val.join(", ") || "[]";
  if (val === null || val === undefined || val === "") return "(empty)";
  return String(val);
}

function AdminSettingsPage() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [tab, setTab] = useState<ActiveTab>("settings");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Data
  const [settings, setSettings] = useState<AdminSettingRecord[]>([]);
  const [canEditSettings, setCanEditSettings] = useState(false);
  const [canEditSuperAdminSettings, setCanEditSuperAdminSettings] = useState(false);

  const [flags, setFlags] = useState<AdminFeatureFlagRecord[]>([]);
  const [canEditFlags, setCanEditFlags] = useState(false);
  const [canEditSuperAdminFlags, setCanEditSuperAdminFlags] = useState(false);

  const [integrations, setIntegrations] = useState<AdminIntegrationStatusRecord[]>([]);
  const [integrationNote, setIntegrationNote] = useState("");

  // Draft values + reasons per key
  const [settingDrafts, setSettingDrafts] = useState<Record<string, boolean | number | string | string[]>>({});
  const [settingReasons, setSettingReasons] = useState<Record<string, string>>({});
  const [savingSettingKey, setSavingSettingKey] = useState<string | null>(null);

  const [flagDrafts, setFlagDrafts] = useState<
    Record<string, { enabled: boolean; rolloutMode: "off" | "staff_only" | "all" }>
  >({});
  const [flagReasons, setFlagReasons] = useState<Record<string, string>>({});
  const [savingFlagKey, setSavingFlagKey] = useState<string | null>(null);

  // History modal state
  const [historyTarget, setHistoryTarget] = useState<
    | { kind: "setting"; key: string; label: string; currentVersion: number; canEdit: boolean }
    | { kind: "flag"; key: string; label: string; currentVersion: number; canEdit: boolean }
    | null
  >(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [settingHistory, setSettingHistory] = useState<AdminSettingVersionRecord[]>([]);
  const [flagHistory, setFlagHistory] = useState<AdminFeatureFlagVersionRecord[]>([]);
  const [rollbackConfirm, setRollbackConfirm] = useState<{
    kind: "setting" | "flag";
    key: string;
    label: string;
    targetVersion: number;
    expectedVersion: number;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [settingsRes, flagsRes, intRes] = await Promise.all([
        adminApi.getSettings(),
        adminApi.getFeatureFlags(),
        adminApi.getIntegrationsStatus(),
      ]);

      setSettings(settingsRes.results || []);
      setCanEditSettings(Boolean(settingsRes.can_edit));
      setCanEditSuperAdminSettings(Boolean(settingsRes.can_edit_super_admin_settings));
      const nextSettingDrafts: Record<string, boolean | number | string | string[]> = {};
      for (const s of settingsRes.results || []) {
        nextSettingDrafts[s.key] = s.value;
      }
      setSettingDrafts(nextSettingDrafts);

      setFlags(flagsRes.results || []);
      setCanEditFlags(Boolean(flagsRes.can_edit));
      setCanEditSuperAdminFlags(Boolean(flagsRes.can_edit_super_admin_flags));
      const nextFlagDrafts: Record<string, { enabled: boolean; rolloutMode: "off" | "staff_only" | "all" }> = {};
      for (const f of flagsRes.results || []) {
        nextFlagDrafts[f.key] = { enabled: f.enabled, rolloutMode: f.rolloutMode };
      }
      setFlagDrafts(nextFlagDrafts);

      setIntegrations(intRes.results || []);
      setIntegrationNote(intRes.note || "");
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load settings and feature flags.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUser(getAdminUser());
    void loadAll();
  }, [loadAll]);

  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    mfaEnabled: boolean;
    actionLabel: string;
    retry: () => Promise<void>;
  } | null>(null);

  const handleSaveSetting = async (item: AdminSettingRecord) => {
    setSavingSettingKey(item.key);
    setError("");
    setNotice("");
    try {
      const draftValue = settingDrafts[item.key] ?? item.value;
      const reason = settingReasons[item.key] || "";
      const res = await adminApi.updateSetting(item.key, {
        value: draftValue,
        reason,
        expected_version: item.version,
      });
      setNotice(
        res.changed
          ? `Saved "${item.label}" (v${res.setting.version}).`
          : `No changes detected for "${item.label}".`,
      );
      setSettingReasons((prev) => ({ ...prev, [item.key]: "" }));
      // Update only the saved row locally: a full reload reset every
      // other unsaved setting/flag draft on the page.
      setSettings((prev) => prev.map((row) => (row.key === item.key ? res.setting : row)));
      setSettingDrafts((prev) => ({ ...prev, [item.key]: res.setting.value }));
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `Update Super Admin setting "${item.label}"`,
          retry: () => handleSaveSetting(item),
        });
        return;
      }
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not save setting.";
      setError(msg);
    } finally {
      setSavingSettingKey(null);
    }
  };

  const handleSaveFlag = async (item: AdminFeatureFlagRecord) => {
    setSavingFlagKey(item.key);
    setError("");
    setNotice("");
    try {
      const draft = flagDrafts[item.key] || { enabled: item.enabled, rolloutMode: item.rolloutMode };
      const reason = flagReasons[item.key] || "";
      const res = await adminApi.updateFeatureFlag(item.key, {
        enabled: draft.enabled,
        rollout_mode: draft.rolloutMode,
        reason,
        expected_version: item.version,
      });
      setNotice(
        res.changed
          ? `Updated flag "${item.label}" (v${res.flag.version}: ${res.flag.rolloutMode}).`
          : `No changes detected for "${item.label}".`,
      );
      setFlagReasons((prev) => ({ ...prev, [item.key]: "" }));
      setFlags((prev) => prev.map((row) => (row.key === item.key ? res.flag : row)));
      setFlagDrafts((prev) => ({
        ...prev,
        [item.key]: { enabled: res.flag.enabled, rolloutMode: res.flag.rolloutMode },
      }));
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `Update Super Admin feature flag "${item.label}"`,
          retry: () => handleSaveFlag(item),
        });
        return;
      }
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not save feature flag.";
      setError(msg);
    } finally {
      setSavingFlagKey(null);
    }
  };

  const openHistory = async (
    target:
      | { kind: "setting"; item: AdminSettingRecord }
      | { kind: "flag"; item: AdminFeatureFlagRecord },
  ) => {
    const canEdit =
      target.kind === "setting"
        ? canEditSettings && (!target.item.requiresSuperAdmin || canEditSuperAdminSettings)
        : canEditFlags && (!target.item.requiresSuperAdmin || canEditSuperAdminFlags);

    setHistoryTarget({
      kind: target.kind,
      key: target.item.key,
      label: target.item.label,
      currentVersion: target.item.version,
      canEdit,
    });
    setHistoryLoading(true);
    setSettingHistory([]);
    setFlagHistory([]);
    try {
      if (target.kind === "setting") {
        const res = await adminApi.getSettingHistory(target.item.key);
        setSettingHistory(res.results || []);
      } else {
        const res = await adminApi.getFeatureFlagHistory(target.item.key);
        setFlagHistory(res.results || []);
      }
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load version history.";
      setError(msg);
      setHistoryTarget(null);
    } finally {
      setHistoryLoading(false);
    }
  };

  const executeRollback = async () => {
    if (!rollbackConfirm) return;
    setError("");
    setNotice("");
    try {
      if (rollbackConfirm.kind === "setting") {
        const res = await adminApi.rollbackSetting(rollbackConfirm.key, {
          target_version: rollbackConfirm.targetVersion,
          expected_version: rollbackConfirm.expectedVersion,
          reason: `Admin rollback to v${rollbackConfirm.targetVersion}`,
        });
        setNotice(
          `Restored "${rollbackConfirm.label}" from v${rollbackConfirm.targetVersion} as new version v${res.setting.version}.`,
        );
      } else {
        const res = await adminApi.rollbackFeatureFlag(rollbackConfirm.key, {
          target_version: rollbackConfirm.targetVersion,
          expected_version: rollbackConfirm.expectedVersion,
          reason: `Admin rollback to v${rollbackConfirm.targetVersion}`,
        });
        setNotice(
          `Restored flag "${rollbackConfirm.label}" from v${rollbackConfirm.targetVersion} as new version v${res.flag.version}.`,
        );
      }
      setRollbackConfirm(null);
      setHistoryTarget(null);
      await loadAll();
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `Rollback "${rollbackConfirm.label}" to v${rollbackConfirm.targetVersion}`,
          retry: executeRollback,
        });
        return;
      }
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Rollback failed.";
      setError(msg);
      setRollbackConfirm(null);
    }
  };

  const categoriesOrder: AdminSettingRecord["category"][] = [
    "site",
    "editorial",
    "notifications",
    "seo",
    "operations",
  ];

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Operational Settings &amp; Feature Flags
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Version-tracked platform configuration and safe feature rollouts. Secrets never leave server environment variables.
          </p>
        </div>
        {user?.role_label && (
          <span className="self-start text-xs font-semibold px-2.5 py-1 rounded-full bg-muted text-foreground border border-border">
            Role: {user.role_label}
          </span>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[10px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-[10px] border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-start gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-2" role="tablist" aria-label="Settings sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "settings"}
          onClick={() => setTab("settings")}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-[8px] text-sm font-semibold transition-colors cursor-pointer ${
            tab === "settings"
              ? "bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d]"
              : "bg-card text-muted-foreground hover:bg-muted border border-border"
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Operational Settings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "flags"}
          onClick={() => setTab("flags")}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-[8px] text-sm font-semibold transition-colors cursor-pointer ${
            tab === "flags"
              ? "bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d]"
              : "bg-card text-muted-foreground hover:bg-muted border border-border"
          }`}
        >
          <Flag className="h-4 w-4" />
          Feature Flags
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "integrations"}
          onClick={() => setTab("integrations")}
          className={`inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-[8px] text-sm font-semibold transition-colors cursor-pointer ${
            tab === "integrations"
              ? "bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d]"
              : "bg-card text-muted-foreground hover:bg-muted border border-border"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          Integrations Posture (Read-Only)
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading configuration…
        </div>
      ) : tab === "settings" ? (
        <div className="space-y-6">
          {!canEditSettings && (
            <div className="rounded-[10px] border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              Your current role has read-only access to operational settings. Saving and rollback require Administrator or Super Admin permissions.
            </div>
          )}

          {categoriesOrder.map((category) => {
            const items = settings.filter((s) => s.category === category);
            if (items.length === 0) return null;
            return (
              <section key={category} className="space-y-3">
                <h2 className="text-base font-bold text-foreground border-b border-border pb-1.5">
                  {CATEGORY_LABELS[category]}
                </h2>
                <div className="grid gap-4">
                  {items.map((item) => {
                    const lockedByRole = !canEditSettings || (item.requiresSuperAdmin && !canEditSuperAdminSettings);
                    const draft = settingDrafts[item.key] ?? item.value;
                    const isDirty = JSON.stringify(draft) !== JSON.stringify(item.value);
                    const isBusy = savingSettingKey === item.key;

                    return (
                      <div
                        key={item.key}
                        className="rounded-[12px] border border-border bg-card p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-foreground">{item.label}</h3>
                              <code className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                                {item.key}
                              </code>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                                v{item.version}
                              </span>
                              {item.requiresSuperAdmin && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  <Lock className="h-3 w-3" /> Super Admin
                                </span>
                              )}
                              {item.publicReadable && (
                                <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                                  Public-readable
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground">{item.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => openHistory({ kind: "setting", item })}
                            className="self-start inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-[8px] border border-border bg-background hover:bg-muted text-xs font-medium text-foreground cursor-pointer shrink-0"
                          >
                            <History className="h-3.5 w-3.5" />
                            History
                          </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 items-end pt-1">
                          <div>
                            <label
                              htmlFor={`setting-val-${item.key}`}
                              className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1"
                            >
                              Value
                            </label>
                            {item.valueType === "boolean" ? (
                              <button
                                id={`setting-val-${item.key}`}
                                type="button"
                                role="switch"
                                aria-checked={Boolean(draft)}
                                disabled={lockedByRole || isBusy}
                                onClick={() =>
                                  setSettingDrafts((prev) => ({ ...prev, [item.key]: !draft }))
                                }
                                className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-[8px] border text-xs font-semibold transition-colors ${
                                  lockedByRole ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                                } ${
                                  draft
                                    ? "bg-emerald-600/15 border-emerald-600/40 text-emerald-700 dark:text-emerald-300"
                                    : "bg-muted border-border text-muted-foreground"
                                }`}
                              >
                                <span
                                  className={`h-2.5 w-2.5 rounded-full ${
                                    draft ? "bg-emerald-500" : "bg-muted-foreground"
                                  }`}
                                />
                                {draft ? "Enabled (true)" : "Disabled (false)"}
                              </button>
                            ) : item.valueType === "enum" ? (
                              <select
                                id={`setting-val-${item.key}`}
                                value={String(draft ?? "")}
                                disabled={lockedByRole || isBusy}
                                onChange={(e) =>
                                  setSettingDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))
                                }
                                className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                              >
                                {(item.constraints.allowedValues || []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : item.valueType === "integer" ? (
                              <div className="space-y-1">
                                <input
                                  id={`setting-val-${item.key}`}
                                  type="number"
                                  min={item.constraints.min}
                                  max={item.constraints.max}
                                  step={1}
                                  value={Number(draft ?? item.defaultValue)}
                                  disabled={lockedByRole || isBusy}
                                  onChange={(e) => {
                                    const parsed = parseInt(e.target.value, 10);
                                    setSettingDrafts((prev) => ({
                                      ...prev,
                                      [item.key]: Number.isNaN(parsed) ? 0 : parsed,
                                    }));
                                  }}
                                  className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                                />
                                {(item.constraints.min !== undefined || item.constraints.max !== undefined) && (
                                  <p className="text-[11px] text-muted-foreground">
                                    Allowed range: {item.constraints.min ?? "-∞"} to {item.constraints.max ?? "∞"}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <input
                                id={`setting-val-${item.key}`}
                                type="text"
                                maxLength={item.constraints.maxLength}
                                value={String(draft ?? "")}
                                disabled={lockedByRole || isBusy}
                                onChange={(e) =>
                                  setSettingDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))
                                }
                                className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                              />
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor={`setting-reason-${item.key}`}
                              className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1"
                            >
                              Change reason (optional)
                            </label>
                            <input
                              id={`setting-reason-${item.key}`}
                              type="text"
                              maxLength={300}
                              placeholder="Why is this changing?"
                              value={settingReasons[item.key] || ""}
                              disabled={lockedByRole || isBusy}
                              onChange={(e) =>
                                setSettingReasons((prev) => ({ ...prev, [item.key]: e.target.value }))
                              }
                              className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={lockedByRole || isBusy || !isDirty}
                            onClick={() => void handleSaveSetting(item)}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[8px] bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] text-xs font-semibold hover:opacity-90 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                          >
                            {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                            Save
                          </button>
                        </div>

                        <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                          <span>Default: {formatDisplayValue(item.defaultValue)}</span>
                          {item.updatedBy && (
                            <span>
                              Last updated by <strong>{item.updatedBy}</strong>
                              {item.updatedAt ? ` on ${item.updatedAt.slice(0, 19).replace("T", " ")} UTC` : ""}
                            </span>
                          )}
                          {item.updateReason && <span>Note: {item.updateReason}</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      ) : tab === "flags" ? (
        <div className="space-y-4">
          {!canEditFlags && (
            <div className="rounded-[10px] border border-border bg-muted/50 px-4 py-3 text-xs text-muted-foreground flex items-center gap-2">
              <Lock className="h-4 w-4 shrink-0" />
              Your current role has read-only access to feature flags.
            </div>
          )}

          {flags.map((flag) => {
            const lockedByRole = !canEditFlags || (flag.requiresSuperAdmin && !canEditSuperAdminFlags);
            const draft = flagDrafts[flag.key] || { enabled: flag.enabled, rolloutMode: flag.rolloutMode };
            const isDirty = draft.enabled !== flag.enabled || draft.rolloutMode !== flag.rolloutMode;
            const isBusy = savingFlagKey === flag.key;

            return (
              <div
                key={flag.key}
                className="rounded-[12px] border border-border bg-card p-4 sm:p-5 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-foreground">{flag.label}</h3>
                      <code className="text-[11px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono">
                        {flag.key}
                      </code>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                        v{flag.version}
                      </span>
                      {flag.requiresSuperAdmin && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          <Lock className="h-3 w-3" /> Super Admin
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{flag.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openHistory({ kind: "flag", item: flag })}
                    className="self-start inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-[8px] border border-border bg-background hover:bg-muted text-xs font-medium text-foreground cursor-pointer shrink-0"
                  >
                    <History className="h-3.5 w-3.5" />
                    History
                  </button>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-[auto_180px_minmax(0,1fr)_auto] gap-3 items-end pt-1">
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                      State
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.enabled}
                      disabled={lockedByRole || isBusy}
                      onClick={() => {
                        const nextEnabled = !draft.enabled;
                        setFlagDrafts((prev) => ({
                          ...prev,
                          [flag.key]: {
                            enabled: nextEnabled,
                            rolloutMode: nextEnabled
                              ? flag.defaultRolloutMode === "off"
                                ? "staff_only"
                                : flag.defaultRolloutMode
                              : "off",
                          },
                        }));
                      }}
                      className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-[8px] border text-xs font-semibold transition-colors ${
                        lockedByRole ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                      } ${
                        draft.enabled
                          ? "bg-emerald-600/15 border-emerald-600/40 text-emerald-700 dark:text-emerald-300"
                          : "bg-muted border-border text-muted-foreground"
                      }`}
                    >
                      {draft.enabled ? "Enabled" : "Off"}
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor={`flag-mode-${flag.key}`}
                      className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1"
                    >
                      Rollout Scope
                    </label>
                    <select
                      id={`flag-mode-${flag.key}`}
                      value={draft.rolloutMode}
                      disabled={lockedByRole || isBusy}
                      onChange={(e) => {
                        const mode = e.target.value as "off" | "staff_only" | "all";
                        setFlagDrafts((prev) => ({
                          ...prev,
                          [flag.key]: {
                            enabled: mode !== "off",
                            rolloutMode: mode,
                          },
                        }));
                      }}
                      className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                    >
                      <option value="off">off (disabled)</option>
                      <option value="staff_only">staff_only (Admin verified)</option>
                      <option value="all">all (public + staff)</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor={`flag-reason-${flag.key}`}
                      className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1"
                    >
                      Change reason (optional)
                    </label>
                    <input
                      id={`flag-reason-${flag.key}`}
                      type="text"
                      maxLength={300}
                      placeholder="Rollout or rollback note"
                      value={flagReasons[flag.key] || ""}
                      disabled={lockedByRole || isBusy}
                      onChange={(e) =>
                        setFlagReasons((prev) => ({ ...prev, [flag.key]: e.target.value }))
                      }
                      className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-60"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={lockedByRole || isBusy || !isDirty}
                    onClick={() => void handleSaveFlag(flag)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[8px] bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] text-xs font-semibold hover:opacity-90 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                    Save
                  </button>
                </div>

                <div className="text-[11px] text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    Default: {flag.defaultEnabled ? `Enabled (${flag.defaultRolloutMode})` : "Off"}
                  </span>
                  {flag.updatedBy && (
                    <span>
                      Last updated by <strong>{flag.updatedBy}</strong>
                      {flag.updatedAt ? ` on ${flag.updatedAt.slice(0, 19).replace("T", " ")} UTC` : ""}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-[10px] border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            {integrationNote ||
              "Secrets remain exclusively in server environment variables and are never stored in the database or displayed in Admin."}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {integrations.map((item) => (
              <div
                key={item.id}
                className="rounded-[12px] border border-border bg-card p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-foreground">{item.name}</h3>
                    <p className="text-xs text-muted-foreground">{item.provider}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      item.status === "configured"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                        : item.status === "warning"
                          ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {item.status === "configured" ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : item.status === "warning" ? (
                      <AlertTriangle className="h-3 w-3" />
                    ) : (
                      <XCircle className="h-3 w-3" />
                    )}
                    {item.status === "configured"
                      ? "Configured"
                      : item.status === "warning"
                        ? "Warning"
                        : "Not configured"}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{item.detail}</p>
                <div className="text-[11px] text-muted-foreground space-y-1 pt-1 border-t border-border/60">
                  <div>
                    Env vars checked:{" "}
                    {item.envVarsChecked.map((v) => (
                      <code key={v} className="mr-1.5 px-1.5 py-0.5 rounded bg-muted font-mono">
                        {v}
                      </code>
                    ))}
                  </div>
                  <div>
                    Last successful check:{" "}
                    {item.lastSuccessfulCheckAt
                      ? `${item.lastSuccessfulCheckAt.slice(0, 19).replace("T", " ")} UTC`
                      : "Not recorded yet"}
                  </div>
                  <div>Secrets stored in database: Never (environment-only)</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Immutable Version History Modal */}
      <AccessibleModal
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title={historyTarget ? `Version History: ${historyTarget.label}` : "Version History"}
        description="Latest 50 changes. Append-only history. Rollbacks create a new version without rewriting history."
        maxWidth="max-w-2xl"
      >
        {historyLoading ? (
          <div className="flex items-center justify-center py-8 text-sm text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
          </div>
        ) : historyTarget?.kind === "setting" ? (
          settingHistory.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">
              No changes recorded yet. This setting is currently at its built-in safe default.
            </p>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
              {settingHistory.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-[10px] border border-border bg-muted/30 p-3 space-y-1.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground">Version v{rev.version}</span>
                      <span className="text-muted-foreground">by {rev.changedBy}</span>
                      <span className="text-muted-foreground">{rev.createdAt.slice(0, 19).replace("T", " ")} UTC</span>
                    </div>
                    {historyTarget.canEdit && rev.version !== historyTarget.currentVersion && (
                      <button
                        type="button"
                        onClick={() =>
                          setRollbackConfirm({
                            kind: "setting",
                            key: historyTarget.key,
                            label: historyTarget.label,
                            targetVersion: rev.version,
                            expectedVersion: historyTarget.currentVersion,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border bg-background hover:bg-muted font-semibold cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" /> Restore v{rev.version}
                      </button>
                    )}
                  </div>
                  <div className="font-mono text-[11px] text-foreground break-words">
                    {rev.previousValue !== null ? `${formatDisplayValue(rev.previousValue)} → ` : ""}
                    <strong>{formatDisplayValue(rev.value)}</strong>
                  </div>
                  {rev.reason && <p className="text-muted-foreground">Reason: {rev.reason}</p>}
                </div>
              ))}
            </div>
          )
        ) : flagHistory.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No changes recorded yet. This flag is currently at its built-in default state.
          </p>
        ) : (
          <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
            {flagHistory.map((rev) => (
              <div
                key={rev.id}
                className="rounded-[10px] border border-border bg-muted/30 p-3 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-foreground">Version v{rev.version}</span>
                    <span className="text-muted-foreground">by {rev.changedBy}</span>
                    <span className="text-muted-foreground">{rev.createdAt.slice(0, 19).replace("T", " ")} UTC</span>
                  </div>
                  {historyTarget?.canEdit && rev.version !== historyTarget.currentVersion && (
                    <button
                      type="button"
                      onClick={() =>
                        setRollbackConfirm({
                          kind: "flag",
                          key: historyTarget.key,
                          label: historyTarget.label,
                          targetVersion: rev.version,
                          expectedVersion: historyTarget.currentVersion,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border bg-background hover:bg-muted font-semibold cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Restore v{rev.version}
                    </button>
                  )}
                </div>
                <div className="font-mono text-[11px] text-foreground">
                  {rev.previousRolloutMode ? `${rev.previousRolloutMode} → ` : ""}
                  <strong>{rev.rolloutMode}</strong> ({rev.enabled ? "enabled" : "off"})
                </div>
                {rev.reason && <p className="text-muted-foreground">Reason: {rev.reason}</p>}
              </div>
            ))}
          </div>
        )}
      </AccessibleModal>

      {rollbackConfirm && (
        <ConfirmDialog
          title={`Restore ${rollbackConfirm.label} to v${rollbackConfirm.targetVersion}?`}
          description="This re-validates the historical value against current safety rules and creates a new incremented version entry in history."
          confirmLabel={`Restore v${rollbackConfirm.targetVersion}`}
          variant="primary"
          onConfirm={executeRollback}
          onClose={() => setRollbackConfirm(null)}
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
