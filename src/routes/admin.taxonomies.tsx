import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Tags, Plus, Edit2, Trash2, Search, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminTaxonomyRecord,
  type AdminTaxonomyType,
} from "../lib/adminApi";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { AccessibleModal } from "../components/AccessibleModal";
import { Pagination } from "../components/Pagination";
import { AdminTableScrollContainer, STICKY_ACTIONS_TD_CLASS, STICKY_ACTIONS_TH_CLASS } from "../components/admin/AdminTableWrapper";
import { FormSteps, FormStepFooter } from "../components/FormSteps";

export const Route = createFileRoute("/admin/taxonomies")({
  component: AdminTaxonomiesPage,
});

const TAXONOMY_TABS: Array<{ id: AdminTaxonomyType; label: string; singular: string }> = [
  { id: "job_category", label: "Job Categories", singular: "Job Category" },
  { id: "agency_category", label: "Agency Categories", singular: "Agency Category" },
  { id: "state", label: "States", singular: "State" },
  { id: "lga", label: "LGAs", singular: "LGA" },
  { id: "qualification", label: "Qualifications", singular: "Qualification" },
  { id: "job_type", label: "Job Types", singular: "Job Type" },
  { id: "blog_category", label: "Blog Categories", singular: "Blog Category" },
  { id: "blog_tag", label: "Blog Tags", singular: "Blog Tag" },
];

function AdminTaxonomiesPage() {
  const user = getAdminUser();
  const perms = new Set(user?.permissions ?? []);
  const canWrite =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("taxonomies:write");
  const canDelete =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("taxonomies:delete");

  const [activeType, setActiveType] = useState<AdminTaxonomyType>("job_category");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [rows, setRows] = useState<AdminTaxonomyRecord[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [totalCount, setTotalCount] = useState(0);
  const [countsByType, setCountsByType] = useState<Record<string, number>>({});
  const [stateOptions, setStateOptions] = useState<AdminTaxonomyRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminTaxonomyRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [fName, setFName] = useState("");
  const [fSlug, setFSlug] = useState("");
  const [fParentSlug, setFParentSlug] = useState("");
  const [fDescription, setFDescription] = useState("");
  const [fSeoTitle, setFSeoTitle] = useState("");
  const [fSeoDesc, setFSeoDesc] = useState("");
  const [fOrder, setFOrder] = useState("100");
  const [fActive, setFActive] = useState(true);
  const [formStep, setFormStep] = useState(0);
  const [formStepError, setFormStepError] = useState("");
  const TAXONOMY_STEPS = [
    { id: "details", label: "Details" },
    { id: "seo", label: "SEO and review" },
  ];
  const validateTaxonomyStep = (): string => {
    if (!fName.trim()) return "Display name is required.";
    if (activeType === "lga" && !fParentSlug.trim()) return "Parent state is required for an LGA.";
    if (fSlug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(fSlug.trim())) return "Slug must use lowercase letters, numbers and hyphens only.";
    return "";
  };
  const goNextTaxonomyStep = () => {
    const error = validateTaxonomyStep();
    if (error) { setFormStepError(error); toast.error(error); return; }
    setFormStepError("");
    setFormStep(1);
  };
  const [deleteTarget, setDeleteTarget] = useState<AdminTaxonomyRecord | null>(null);
  const [lgaImportText, setLgaImportText] = useState("");
  const [importingLgas, setImportingLgas] = useState(false);

  const handleImportLgas = async () => {
    const items: Array<{ state: string; lga: string }> = [];
    const text = lgaImportText.trim();
    try {
      if (text.startsWith("[")) {
        const parsed = JSON.parse(text) as Array<Record<string, unknown>>;
        for (const row of parsed) {
          items.push({ state: String(row.state || ""), lga: String(row.lga || row.name || "") });
        }
      } else {
        for (const line of text.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const parts = trimmed.split(/[,\t;]/).map((part) => part.trim());
          if (parts.length >= 2) items.push({ state: parts[0], lga: parts.slice(1).join(", ") });
        }
      }
    } catch {
      toast.error("Could not parse import text. Use JSON array or one 'State, LGA' per line.");
      return;
    }
    if (items.length === 0) {
      toast.error("Paste LGA rows first: one 'State, LGA' per line, or a JSON array.");
      return;
    }
    setImportingLgas(true);
    try {
      const res = await adminApi.importLgas(items);
      if (res) {
        toast.success(
          `LGA import: ${res.created} created, ${res.skipped_existing} already existed, ${res.errors.length} errors. Total LGAs now ${res.total_lgas} of 774.`,
        );
        if (res.errors.length) toast.error(res.errors.slice(0, 3).join(" · "));
        setLgaImportText("");
        await loadData();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "LGA import failed.");
    } finally {
      setImportingLgas(false);
    }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, statesRes] = await Promise.all([
        adminApi.getTaxonomies({
          type: activeType,
          search: debouncedSearch.trim() || undefined,
          active: "all",
          page,
          page_size: pageSize,
        }),
        adminApi.getTaxonomies({ type: "state", active: "active" }),
      ]);
      if (res) {
        setRows(res.results);
        setCountsByType(res.counts_by_type);
        setTotalCount(res.count ?? res.results.length);
        if (res.page && res.page !== page) setPage(res.page);
      }
      if (statesRes) setStateOptions(statesRes.results);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load taxonomies.");
    } finally {
      setLoading(false);
    }
  }, [activeType, debouncedSearch, page, pageSize]);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setFName("");
    setFSlug("");
    setFParentSlug(activeType === "lga" && stateOptions[0] ? stateOptions[0].slug : "");
    setFDescription("");
    setFSeoTitle("");
    setFSeoDesc("");
    setFOrder("100");
    setFActive(true);
    setFormStep(0);
    setFormStepError("");
    setModalOpen(true);
  };

  const openEdit = (row: AdminTaxonomyRecord) => {
    setEditing(row);
    setFName(row.name);
    setFSlug(row.slug);
    setFParentSlug(row.parent_slug || "");
    setFDescription(row.description || "");
    setFSeoTitle(row.seo_title || "");
    setFSeoDesc(row.seo_description || "");
    setFOrder(String(row.sort_order));
    setFActive(row.is_active);
    setFormStep(0);
    setFormStepError("");
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formStep < 1) { goNextTaxonomyStep(); return; }
    const error = validateTaxonomyStep();
    if (error) {
      setFormStep(0);
      setFormStepError(error);
      toast.error(error);
      return;
    }
    if (!canWrite) return;
    setSaving(true);
    try {
      if (editing) {
        await adminApi.updateTaxonomy(editing.id, {
          name: fName.trim(),
          slug: fSlug.trim() || undefined,
          parent_slug: activeType === "lga" ? fParentSlug.trim() : null,
          description: fDescription.trim(),
          seo_title: fSeoTitle.trim(),
          seo_description: fSeoDesc.trim(),
          sort_order: Number(fOrder) || 100,
          is_active: fActive,
        });
        toast.success(`Updated "${fName.trim()}".`);
      } else {
        await adminApi.createTaxonomy({
          taxonomy_type: activeType,
          name: fName.trim(),
          slug: fSlug.trim() || undefined,
          parent_slug: activeType === "lga" ? fParentSlug.trim() : null,
          description: fDescription.trim(),
          seo_title: fSeoTitle.trim(),
          seo_description: fSeoDesc.trim(),
          sort_order: Number(fOrder) || 100,
          is_active: fActive,
        });
        toast.success(`Created "${fName.trim()}".`);
      }
      setModalOpen(false);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to save taxonomy.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || !canDelete) return;
    try {
      await adminApi.deleteTaxonomy(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight flex items-center gap-2.5">
            <Tags className="h-6 w-6 text-primary" />
            Taxonomies &amp; Geography Manager
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Manage job &amp; agency categories, Nigerian states, LGAs, qualification levels, job types, blog categories, and tags without code deployments.
          </p>
        </div>

        {canWrite && (
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 rounded-[6px] bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 inline-flex items-center gap-1.5 cursor-pointer self-start"
          >
            <Plus className="h-4 w-4" /> Add {TAXONOMY_TABS.find((t) => t.id === activeType)?.singular}
          </button>
        )}
      </div>

      {!canWrite && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Read-only view: Creating, editing, or deleting taxonomies is restricted to Administrator and Super Admin accounts.
        </div>
      )}

      {/* Taxonomy Type Tabs */}
      <div className="flex flex-wrap gap-2">
        {TAXONOMY_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setActiveType(t.id); setPage(1); }}
            className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeType === t.id
                ? "bg-primary text-primary-foreground font-semibold"
                : "border border-border bg-card hover:bg-muted text-foreground"
            }`}
          >
            {t.label} ({countsByType[t.id] ?? "…"})
          </button>
        ))}
      </div>

      {activeType === "lga" && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 space-y-2">
          <p>
            LGA coverage: <strong>{countsByType.lga ?? 0} of 774</strong> Nigerian LGAs are in the
            taxonomy. {(countsByType.lga ?? 0) >= 774 ? "Coverage is complete. " : "Coverage is partial. "}
            Import LGAs only from an authoritative dataset; do not invent names.
          </p>
          {canWrite && (
            <div className="space-y-2">
              <textarea
                value={lgaImportText}
                onChange={(e) => setLgaImportText(e.target.value)}
                rows={4}
                placeholder={"Paste authoritative rows, one per line: State, LGA\nKaduna, Chikun\nLagos, Ikeja\nOr paste a JSON array of {\"state\": \"...\", \"lga\": \"...\"}"}
                className="w-full rounded-[6px] border border-border bg-background px-3 py-2 text-xs font-mono text-foreground"
              />
              <button
                type="button"
                disabled={importingLgas || !lgaImportText.trim()}
                onClick={() => void handleImportLgas()}
                className="px-3 py-1.5 rounded-[6px] bg-primary text-primary-foreground text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                {importingLgas ? "Importing…" : "Import LGAs (duplicates skipped)"}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Filter by name, slug, or description…"
          className="pl-9 pr-4 h-[40px] w-full rounded-[6px] border border-border bg-card text-xs"
        />
      </div>

      {loading ? (
        <div className="py-12 flex justify-center text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <div className="bg-card border border-border rounded-[8px] p-8 text-center text-xs text-muted-foreground">
          No taxonomy entries found for this filter.
        </div>
      ) : (
        <div className="bg-card border border-border rounded-[8px] overflow-hidden shadow-sm">
          <AdminTableScrollContainer>
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="bg-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="p-3">Order</th>
                  <th className="p-3">Name</th>
                  <th className="p-3">Slug</th>
                  {activeType === "lga" && <th className="p-3">State</th>}
                  <th className="p-3">Status</th>
                  <th className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30">
                    <td className="p-3 font-mono text-muted-foreground">{r.sort_order}</td>
                    <td className="p-3">
                      <div className="font-semibold text-foreground">{r.name}</div>
                      {r.description && (
                        <div className="text-[11px] text-muted-foreground truncate max-w-md">{r.description}</div>
                      )}
                    </td>
                    <td className="p-3 font-mono text-muted-foreground">{r.slug}</td>
                    {activeType === "lga" && (
                      <td className="p-3 font-mono text-muted-foreground">{r.parent_slug || "—"}</td>
                    )}
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          r.is_active
                            ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {r.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                      <div className="inline-flex items-center justify-end gap-1.5">
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEdit(r)}
                            className="px-2.5 py-1 min-h-[44px] sm:min-h-[32px] rounded border border-border bg-background hover:bg-muted inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" /> Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(r)}
                            className="p-2 min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] rounded border border-red-300 dark:border-red-800 bg-background text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 inline-flex items-center justify-center cursor-pointer"
                            aria-label={`Delete ${r.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableScrollContainer>
        </div>
      )}

      {!loading && totalCount > 0 && (
        <Pagination
          label="Taxonomies pagination"
          itemLabel="entries"
          page={page}
          total={totalCount}
          pageSize={pageSize}
          pageSizeOptions={[25, 50, 100]}
          onPageChange={setPage}
          onPageSizeChange={(size) => { setPageSize(size); setPage(1); }}
        />
      )}

      {modalOpen && (
        <AccessibleModal
          isOpen={modalOpen}
          title={editing ? `Edit ${editing.name}` : `New ${TAXONOMY_TABS.find((t) => t.id === activeType)?.singular}`}
          onClose={() => setModalOpen(false)}
          maxWidth="max-w-lg"
        >
          <form onSubmit={handleSave} noValidate className="space-y-3 text-xs">
            <FormSteps steps={TAXONOMY_STEPS} currentStep={formStep} onStepChange={(next) => { setFormStep(next); setFormStepError(""); }} />
            {formStepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{formStepError}</p>}
            {formStep === 0 && (<>
            <div>
              <label className="block font-medium text-muted-foreground mb-1">Display Name *</label>
              <input
                type="text"
                required
                value={fName}
                onChange={(e) => setFName(e.target.value)}
                className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Slug (auto if blank)</label>
                <input
                  type="text"
                  value={fSlug}
                  onChange={(e) => setFSlug(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Sort Order</label>
                <input
                  type="number"
                  min={0}
                  max={9999}
                  value={fOrder}
                  onChange={(e) => setFOrder(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
            </div>
            {activeType === "lga" && (
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Parent State *</label>
                <select
                  required
                  value={fParentSlug}
                  onChange={(e) => setFParentSlug(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                >
                  <option value="">Select state…</option>
                  {stateOptions.map((st) => (
                    <option key={st.slug} value={st.slug}>
                      {st.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block font-medium text-muted-foreground mb-1">Description</label>
              <textarea
                rows={2}
                value={fDescription}
                onChange={(e) => setFDescription(e.target.value)}
                className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
              />
            </div>
            </>)}
            {formStep === 1 && (<>
            <div>
              <label className="block font-medium text-muted-foreground mb-1">SEO Title (optional)</label>
              <input
                type="text"
                value={fSeoTitle}
                onChange={(e) => setFSeoTitle(e.target.value)}
                className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-muted-foreground mb-1">SEO Description (optional)</label>
              <textarea
                rows={2}
                value={fSeoDesc}
                onChange={(e) => setFSeoDesc(e.target.value)}
                className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
              />
            </div>
            <label className="inline-flex items-center gap-2 font-medium cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={fActive}
                onChange={(e) => setFActive(e.target.checked)}
                className="rounded border-border"
              />
              <span>Active in public filters &amp; hubs</span>
            </label>
            <dl className="grid grid-cols-2 gap-2 rounded-[6px] border border-border bg-muted/20 p-3">
              <div><dt className="font-semibold text-muted-foreground">Name</dt><dd>{fName || "Not entered"}</dd></div>
              <div><dt className="font-semibold text-muted-foreground">Slug</dt><dd>{fSlug || "Generated on save"}</dd></div>
              {activeType === "lga" && <div><dt className="font-semibold text-muted-foreground">Parent state</dt><dd>{stateOptions.find((st) => st.slug === fParentSlug)?.name || fParentSlug || "Not selected"}</dd></div>}
              <div><dt className="font-semibold text-muted-foreground">Active</dt><dd>{fActive ? "Yes" : "No"}</dd></div>
            </dl>
            </>)}
            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-[6px] border border-border bg-background hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <FormStepFooter currentStep={formStep} totalSteps={TAXONOMY_STEPS.length} onBack={() => { setFormStep(0); setFormStepError(""); }} onNext={goNextTaxonomyStep} submitLabel={editing ? "Save Changes" : "Create Entry"} submitting={saving} />
          </form>
        </AccessibleModal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          variant="destructive"
          title={`Delete "${deleteTarget.name}"?`}
          description="Removes this taxonomy item cleanly. Existing live job or blog text is preserved."
          confirmLabel="Delete Taxonomy"
          onConfirm={handleDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
}
