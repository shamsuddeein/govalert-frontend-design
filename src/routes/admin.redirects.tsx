import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRightLeft,
  Plus,
  Search,
  Pencil,
  Trash2,
  Power,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import {
  adminApi,
  getAdminUser,
  type AdminRedirectRecord,
  type AdminUser,
} from "../lib/adminApi";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";

export const Route = createFileRoute("/admin/redirects")({
  component: AdminRedirectsPage,
});

function AdminRedirectsPage() {
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [redirects, setRedirects] = useState<AdminRedirectRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [activeCount, setActiveCount] = useState(0);
  const [legacyCount, setLegacyCount] = useState(0);
  const [canWrite, setCanWrite] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [filteredCount, setFilteredCount] = useState(0);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "path" | "blog_slug">("all");

  // Create/Edit Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<AdminRedirectRecord | null>(null);
  const [sourceInput, setSourceInput] = useState("");
  const [targetInput, setTargetInput] = useState("");
  const [statusCodeInput, setStatusCodeInput] = useState<number>(301);
  const [redirectTypeInput, setRedirectTypeInput] = useState<"path" | "blog_slug">("path");
  const [notesInput, setNotesInput] = useState("");
  const [activeInput, setActiveInput] = useState(true);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  // Toggle / Delete State
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminRedirectRecord | null>(null);

  const loadRedirects = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getRedirects({
        search: debouncedSearch.trim() || undefined,
        status: statusFilter,
        type: typeFilter,
        page,
        page_size: pageSize,
      });
      setRedirects(res.results || []);
      setFilteredCount(res.count ?? res.results?.length ?? 0);
      if (res.page && res.page !== page) setPage(res.page);
      setTotalCount(res.total || 0);
      setActiveCount(res.active_count || 0);
      setLegacyCount(res.legacy_count || 0);
      setCanWrite(Boolean(res.can_write));
      setCanDelete(Boolean(res.can_delete));
      setLoaded(true);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load redirects.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, typeFilter, page, pageSize]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setUser(getAdminUser());
    void loadRedirects();
  }, [loadRedirects]);

  const openCreateModal = () => {
    setEditingRule(null);
    setSourceInput("");
    setTargetInput("");
    setStatusCodeInput(301);
    setRedirectTypeInput("path");
    setNotesInput("");
    setActiveInput(true);
    setFormError("");
    setEditorOpen(true);
  };

  const openEditModal = (rule: AdminRedirectRecord) => {
    setEditingRule(rule);
    setSourceInput(rule.sourcePath);
    setTargetInput(rule.targetPath);
    setStatusCodeInput(rule.statusCode);
    setRedirectTypeInput(rule.redirectType);
    setNotesInput(rule.notes);
    setActiveInput(rule.isActive);
    setFormError("");
    setEditorOpen(true);
  };

  const handleSaveRule = async (e: FormEvent) => {
    e.preventDefault();
    setFormError("");
    setNotice("");
    setError("");
    setSaving(true);
    try {
      if (editingRule) {
        const res = await adminApi.updateRedirect(editingRule.id, {
          source_path: sourceInput,
          target_path: targetInput,
          status_code: statusCodeInput,
          redirect_type: redirectTypeInput,
          is_active: activeInput,
          notes: notesInput,
        });
        setNotice(`Updated redirect ${res.redirect.sourcePath} → ${res.redirect.targetPath}.`);
      } else {
        const res = await adminApi.createRedirect({
          source_path: sourceInput,
          target_path: targetInput,
          status_code: statusCodeInput,
          redirect_type: redirectTypeInput,
          is_active: activeInput,
          notes: notesInput,
        });
        setNotice(`Created redirect ${res.redirect.sourcePath} → ${res.redirect.targetPath}.`);
      }
      setEditorOpen(false);
      await loadRedirects();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not save redirect.";
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (rule: AdminRedirectRecord) => {
    setTogglingId(rule.id);
    setError("");
    setNotice("");
    try {
      const res = await adminApi.updateRedirect(rule.id, { is_active: !rule.isActive });
      setNotice(
        `${res.redirect.sourcePath} is now ${res.redirect.isActive ? "Active" : "Paused"}.`,
      );
      await loadRedirects();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not update redirect status.";
      setError(msg);
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError("");
    setNotice("");
    try {
      const res = await adminApi.deleteRedirect(deleteTarget.id);
      setNotice(`Deleted redirect rule ${res.deleted.sourcePath}.`);
      setDeleteTarget(null);
      await loadRedirects();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not delete redirect.";
      setError(msg);
      setDeleteTarget(null);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <ArrowRightLeft className="h-6 w-6 text-primary" />
            Redirect Manager
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Internal HTTP redirects with cycle, chain, and open-redirect protection. Preserves query strings and ?s= stripping.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreateModal}
            className="self-start inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-[8px] bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] text-xs font-semibold hover:opacity-90 cursor-pointer shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Redirect
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[10px] border border-border bg-card px-4 py-3">
          <div className="text-xs text-muted-foreground">Total Rules</div>
          <div className="text-xl font-bold text-foreground mt-0.5">{loaded ? totalCount : "—"}</div>
        </div>
        <div className="rounded-[10px] border border-border bg-card px-4 py-3">
          <div className="text-xs text-muted-foreground">Active Redirects</div>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
            {loaded ? activeCount : "—"}
          </div>
        </div>
        <div className="rounded-[10px] border border-border bg-card px-4 py-3">
          <div className="text-xs text-muted-foreground">Migrated Legacy Rules</div>
          <div className="text-xl font-bold text-foreground mt-0.5">{loaded ? legacyCount : "—"}</div>
        </div>
      </div>

      {/* Filters & Info */}
      <div className="rounded-[10px] border border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>
          Only internal paths starting with <code className="font-mono">/</code> are permitted. External URLs,
          protocol-relative paths (<code className="font-mono">//</code>), redirect loops, and redirect chains are blocked automatically.
        </span>
      </div>

      {loaded && !canWrite && user?.role_label && (
        <div className="rounded-[10px] border border-border bg-card px-4 py-2.5 text-xs text-muted-foreground">
          Viewing in read-only mode ({user.role_label}). Administrator or Super Admin permissions are required to modify redirects.
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[10px] border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive flex items-start gap-2"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => void loadRedirects()} className="shrink-0 rounded-md border border-destructive/40 px-2.5 py-1 text-xs font-semibold">Retry</button>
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

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Filter by source, target, or note…"
            aria-label="Filter redirects"
            className="w-full min-h-[40px] rounded-[8px] border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value as "all" | "active" | "inactive"); setPage(1); }}
          aria-label="Filter by status"
          className="min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All statuses</option>
          <option value="active">Active only</option>
          <option value="inactive">Paused only</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => { setTypeFilter(e.target.value as "all" | "path" | "blog_slug"); setPage(1); }}
          aria-label="Filter by type"
          className="min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground"
        >
          <option value="all">All types</option>
          <option value="path">Path redirects</option>
          <option value="blog_slug">Blog slug redirects</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading redirect rules…
        </div>
      ) : error && !loaded ? (
        <div className="rounded-[12px] border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Redirect rules could not load. Use Retry above.
        </div>
      ) : redirects.length === 0 ? (
        <div className="rounded-[12px] border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          No redirect rules match your current filter.
        </div>
      ) : (
        <div className="rounded-[12px] border border-border bg-card overflow-hidden">
          <AdminTableScrollContainer>
            <table className="w-full min-w-[900px] text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4 font-semibold">Source Path</th>
                  <th className="py-3 px-4 font-semibold">Target Path</th>
                  <th className="py-3 px-4 font-semibold">Code</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  {(canWrite || canDelete) && (
                    <th className={`py-3 px-4 font-semibold text-right ${STICKY_ACTIONS_TH_CLASS}`}>
                      Actions
                    </th>
                  )}
                </tr>
              </thead>
            <tbody className="divide-y divide-border">
              {redirects.map((rule) => (
                <tr key={rule.id} className="hover:bg-muted/20">
                  <td className="py-3 px-4 font-mono text-xs text-foreground break-all">
                    <div>{rule.sourcePath}</div>
                    {rule.notes && (
                      <div className="text-[11px] font-sans text-muted-foreground mt-0.5 line-clamp-1">
                        {rule.notes}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-primary break-all">
                    {rule.targetPath}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                    {rule.statusCode}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                      {rule.redirectType === "blog_slug" ? "Blog Slug" : "Path"}
                    </span>
                    {rule.isLegacySeed && (
                      <span className="ml-1 text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                        Legacy
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                        rule.isActive
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {rule.isActive ? "Active" : "Paused"}
                    </span>
                  </td>
                  {(canWrite || canDelete) && (
                    <td className={`py-3 px-4 whitespace-nowrap text-right ${STICKY_ACTIONS_TD_CLASS}`}>
                      <div className="inline-flex items-center gap-1.5">
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleToggleActive(rule)}
                              disabled={togglingId === rule.id}
                              aria-label={rule.isActive ? `Pause redirect ${rule.sourcePath}` : `Activate redirect ${rule.sourcePath}`}
                              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] p-1.5 rounded-[6px] border border-border bg-background hover:bg-muted text-foreground cursor-pointer disabled:opacity-50"
                              title={rule.isActive ? "Pause redirect" : "Activate redirect"}
                            >
                              <Power className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(rule)}
                              aria-label={`Edit redirect ${rule.sourcePath}`}
                              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] p-1.5 rounded-[6px] border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
                              title="Edit redirect"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(rule)}
                            aria-label={`Delete redirect ${rule.sourcePath}`}
                            className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] p-1.5 rounded-[6px] border border-destructive/30 bg-background hover:bg-destructive/10 text-destructive cursor-pointer"
                            title="Delete redirect"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </AdminTableScrollContainer>
          <div className="px-4 pb-4">
            <Pagination label="Redirects pagination" itemLabel="redirects" page={page} total={filteredCount} pageSize={pageSize} pageSizeOptions={[25, 50, 100]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} disabled={loading} />
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      <AccessibleModal
        isOpen={editorOpen}
        onClose={() => !saving && setEditorOpen(false)}
        title={editingRule ? "Edit Internal Redirect" : "Create Internal Redirect"}
        description="Both source and target must be internal paths starting with '/'. Conflicts, chains, and loops are blocked."
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
          {formError && (
            <div
              role="alert"
              className="rounded-[8px] border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {formError}
            </div>
          )}

          <div>
            <label htmlFor="redirect-source" className="block text-xs font-semibold text-foreground mb-1">
              Source Path
            </label>
            <input
              id="redirect-source"
              type="text"
              required
              placeholder="/old-path"
              value={sourceInput}
              onChange={(e) => setSourceInput(e.target.value)}
              className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm font-mono text-foreground"
            />
          </div>

          <div>
            <label htmlFor="redirect-target" className="block text-xs font-semibold text-foreground mb-1">
              Target Internal Path
            </label>
            <input
              id="redirect-target"
              type="text"
              required
              placeholder="/jobs"
              value={targetInput}
              onChange={(e) => setTargetInput(e.target.value)}
              className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm font-mono text-foreground"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="redirect-status-code" className="block text-xs font-semibold text-foreground mb-1">
                HTTP Status
              </label>
              <select
                id="redirect-status-code"
                value={statusCodeInput}
                onChange={(e) => setStatusCodeInput(Number(e.target.value))}
                className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value={301}>301 — Permanent</option>
                <option value={302}>302 — Temporary</option>
                <option value={307}>307 — Temporary (Strict Method)</option>
                <option value={308}>308 — Permanent (Strict Method)</option>
              </select>
            </div>

            <div>
              <label htmlFor="redirect-type" className="block text-xs font-semibold text-foreground mb-1">
                Redirect Category
              </label>
              <select
                id="redirect-type"
                value={redirectTypeInput}
                onChange={(e) => setRedirectTypeInput(e.target.value as "path" | "blog_slug")}
                className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground"
              >
                <option value="path">Path Redirect</option>
                <option value="blog_slug">Blog Slug Redirect</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="redirect-notes" className="block text-xs font-semibold text-foreground mb-1">
              Notes (optional)
            </label>
            <input
              id="redirect-notes"
              type="text"
              maxLength={400}
              placeholder="Reason for redirect (e.g. GSC retired URL)"
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              className="w-full min-h-[40px] rounded-[8px] border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={activeInput}
              onChange={(e) => setActiveInput(e.target.checked)}
              className="rounded border-border"
            />
            Rule is active immediately
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-[8px] border border-border bg-background hover:bg-muted text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 rounded-[8px] bg-[#0e311d] text-white dark:bg-[#d3ab56] dark:text-[#0e311d] text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving…" : editingRule ? "Save Changes" : "Create Redirect"}
            </button>
          </div>
        </form>
      </AccessibleModal>

      {deleteTarget && (
        <ConfirmDialog
          title={`Delete redirect ${deleteTarget.sourcePath}?`}
          description={`Requests to ${deleteTarget.sourcePath} will stop redirecting to ${deleteTarget.targetPath}. You can recreate it later if needed.`}
          confirmLabel="Delete Redirect"
          variant="destructive"
          onConfirm={handleConfirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
