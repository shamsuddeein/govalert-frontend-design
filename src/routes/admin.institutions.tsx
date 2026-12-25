import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Landmark,
  Search,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Upload,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  Plus,
  Edit2,
  Trash2,
  Download,
  GitMerge,
  ShieldAlert,
  Globe,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminInstitutionDuplicateGroup,
  type AdminInstitutionQualityReport,
  type AdminInstitutionRecord,
  type AdminInstitutionsResponse,
} from "../lib/adminApi";
import { INSTITUTION_CATEGORIES } from "../lib/institutions";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { FormSteps, FormStepFooter } from "../components/FormSteps";
import { pageSlice } from "../lib/pagination";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { AccessibleModal } from "../components/AccessibleModal";

export const Route = createFileRoute("/admin/institutions")({
  component: AdminInstitutionsPage,
});

type InstTab = "directory" | "duplicates" | "quality";

function AdminInstitutionsPage() {
  const user = getAdminUser();
  const perms = new Set(user?.permissions ?? []);
  const canWrite =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("institutions:write");
  const canDelete =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("institutions:delete");
  const canImport =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("institutions:import");

  const [tab, setTab] = useState<InstTab>("directory");
  const [data, setData] = useState<AdminInstitutionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [tier, setTier] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dupPage, setDupPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRow, setEditingRow] = useState<AdminInstitutionRecord | null>(null);
  const [savingForm, setSavingForm] = useState(false);
  const [fName, setFName] = useState("");
  const [fAbbr, setFAbbr] = useState("");
  const [fSlug, setFSlug] = useState("");
  const [fCategory, setFCategory] = useState("university");
  const [fOwnership, setFOwnership] = useState("");
  const [fType, setFType] = useState("");
  const [fState, setFState] = useState("");
  const [fLga, setFLga] = useState("");
  const [fCity, setFCity] = useState("");
  const [fWebsite, setFWebsite] = useState("");
  const [fRecruitUrl, setFRecruitUrl] = useState("");
  const [fSourceUrl, setFSourceUrl] = useState("");
  const [fAgencySlug, setFAgencySlug] = useState("");
  const [fNotes, setFNotes] = useState("");
  const [fStatus, setFStatus] = useState<"approved" | "pending" | "rejected">("pending");
  const [fPublished, setFPublished] = useState(false);
  const [formStep, setFormStep] = useState(0);
  const [formStepError, setFormStepError] = useState("");
  const INSTITUTION_STEPS = [
    { id: "identity", label: "Identity" },
    { id: "location", label: "Location" },
    { id: "website", label: "Website and status" },
    { id: "review", label: "Review" },
  ];
  const validateInstitutionStep = (target: number): string => {
    if (target === 0 && !fName.trim()) return "Institution name is required.";
    if (target === 2) {
      if (!fSourceUrl.trim()) return "Verified HTTPS source URL is required.";
      for (const [label, value] of [["Source URL", fSourceUrl], ["Official website", fWebsite], ["Recruitment portal URL", fRecruitUrl]] as const) {
        if (!value.trim()) continue;
        try {
          const url = new URL(value.trim());
          if (url.protocol !== "https:") return `${label} must start with https://`;
        } catch { return `${label} is not a valid URL.`; }
      }
    }
    return "";
  };
  const goNextInstitutionStep = () => {
    const error = validateInstitutionStep(formStep);
    if (error) { setFormStepError(error); toast.error(error); return; }
    setFormStepError("");
    setFormStep((value) => Math.min(3, value + 1));
  };

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<AdminInstitutionRecord | null>(null);

  // Duplicates & Merge state
  const [dupGroups, setDupGroups] = useState<AdminInstitutionDuplicateGroup[]>([]);
  const [loadingDups, setLoadingDups] = useState(false);
  const [mergeTarget, setMergeTarget] = useState<{
    group: AdminInstitutionDuplicateGroup;
    keeperId: number;
  } | null>(null);

  // Quality report & Tier A batch publish state
  const [qualityReport, setQualityReport] = useState<AdminInstitutionQualityReport | null>(null);
  const [loadingQuality, setLoadingQuality] = useState(false);
  const [batchConfirmOpen, setBatchConfirmOpen] = useState(false);

  const loadInstitutions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getInstitutions({
        search: search || undefined,
        category: category || undefined,
        state: stateFilter || undefined,
        tier: tier || undefined,
        review_status: reviewStatus || undefined,
        page,
        page_size: pageSize,
      });
      setData(res);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load institutions.");
    } finally {
      setLoading(false);
    }
  }, [search, category, stateFilter, tier, reviewStatus, page, pageSize]);

  const loadDuplicates = useCallback(async () => {
    setLoadingDups(true);
    try {
      const res = await adminApi.getInstitutionDuplicates();
      setDupGroups(res.groups);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load duplicate suspects.");
    } finally {
      setLoadingDups(false);
    }
  }, []);

  const loadQualityReport = useCallback(async () => {
    setLoadingQuality(true);
    try {
      const res = await adminApi.getInstitutionQualityReport();
      setQualityReport(res);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not load data-quality report.");
    } finally {
      setLoadingQuality(false);
    }
  }, []);

  // Live search: typing filters after a short pause, no Enter needed.
  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      setSearch(searchInput.trim());
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    void loadInstitutions();
  }, [loadInstitutions]);

  useEffect(() => {
    if (tab === "duplicates") void loadDuplicates();
    else if (tab === "quality") void loadQualityReport();
  }, [tab, loadDuplicates, loadQualityReport]);

  const openCreateModal = () => {
    setEditingRow(null);
    setFName("");
    setFAbbr("");
    setFSlug("");
    setFCategory("university");
    setFOwnership("");
    setFType("");
    setFState("");
    setFLga("");
    setFCity("");
    setFWebsite("");
    setFRecruitUrl("");
    setFSourceUrl("");
    setFAgencySlug("");
    setFNotes("");
    setFStatus("pending");
    setFPublished(false);
    setFormStep(0);
    setFormStepError("");
    setModalOpen(true);
  };

  const openEditModal = (row: AdminInstitutionRecord) => {
    setEditingRow(row);
    setFName(row.name);
    setFAbbr(row.abbreviation || "");
    setFSlug(row.slug);
    setFCategory(row.category);
    setFOwnership(row.ownership || "");
    setFType(row.institution_type || "");
    setFState(row.state || "");
    setFLga(row.lga || "");
    setFCity(row.city || "");
    setFWebsite(row.official_website || "");
    setFRecruitUrl(row.recruitment_url || "");
    setFSourceUrl(row.source_url);
    setFAgencySlug(row.agency_slug || "");
    setFNotes(row.accreditation_notes || "");
    setFStatus(row.review_status);
    setFPublished(Boolean(row.is_published));
    setFormStep(0);
    setFormStepError("");
    setModalOpen(true);
  };

  const handleSaveInstitution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formStep < 3) { goNextInstitutionStep(); return; }
    const firstError = [0, 2].map((target) => ({ target, error: validateInstitutionStep(target) })).find((item) => item.error);
    if (firstError) {
      setFormStep(firstError.target);
      setFormStepError(firstError.error);
      toast.error(firstError.error);
      return;
    }
    if (!canWrite) return;
    setSavingForm(true);
    try {
      const payload = {
        name: fName.trim(),
        abbreviation: fAbbr.trim() || undefined,
        slug: fSlug.trim() || undefined,
        category: fCategory,
        ownership: fOwnership.trim() || undefined,
        institution_type: fType.trim() || undefined,
        state: fState.trim() || undefined,
        lga: fLga.trim() || undefined,
        city: fCity.trim() || undefined,
        official_website: fWebsite.trim() || undefined,
        recruitment_url: fRecruitUrl.trim() || undefined,
        source_url: fSourceUrl.trim(),
        agency_slug: fAgencySlug.trim() || undefined,
        accreditation_notes: fNotes.trim() || undefined,
        review_status: fStatus,
        is_published: fPublished,
      };
      if (editingRow) {
        await adminApi.updateInstitution(editingRow.id, payload);
        toast.success(`Updated "${payload.name}".`);
      } else {
        await adminApi.createInstitution(payload);
        toast.success(`Created "${payload.name}".`);
      }
      setModalOpen(false);
      await loadInstitutions();
      if (tab === "quality") void loadQualityReport();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: unknown }).message || "Failed to save institution.")
          : "Failed to save institution.";
      toast.error(msg);
    } finally {
      setSavingForm(false);
    }
  };

  const handleDeleteInstitution = async () => {
    if (!deleteTarget || !canDelete) return;
    try {
      await adminApi.deleteInstitution(deleteTarget.id);
      toast.success(`Deleted "${deleteTarget.name}".`);
      setDeleteTarget(null);
      await loadInstitutions();
      if (tab === "duplicates") void loadDuplicates();
      if (tab === "quality") void loadQualityReport();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: unknown }).message || "Delete failed.")
          : "Delete failed.";
      toast.error(msg);
    }
  };

  const handleStatusChange = async (
    row: AdminInstitutionRecord,
    nextStatus: "approved" | "pending" | "rejected",
  ) => {
    if (!canWrite) return;
    setBusyId(row.id);
    try {
      await adminApi.updateInstitution(row.id, { review_status: nextStatus });
      toast.success(`"${row.name}" marked ${nextStatus}.`);
      await loadInstitutions();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message?: unknown }).message || "Failed to update institution.")
          : "Failed to update institution.";
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  };

  const handleImportBundled = async () => {
    if (!canImport) return;
    setImporting(true);
    try {
      const res = await adminApi.importInstitutions({ source: "bundled", approve: true });
      toast.success(
        `Import finished: ${res.imported} imported, ${res.held} held, ${res.disambiguated} slug collisions disambiguated.`,
      );
      setConfirmImportOpen(false);
      await loadInstitutions();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to import institutions.");
    } finally {
      setImporting(false);
    }
  };

  const handleExport = async (format: "csv" | "json") => {
    try {
      const { filename, blob } = await adminApi.downloadInstitutionsExport(
        {
          search: search || undefined,
          category: category || undefined,
          state: stateFilter || undefined,
          tier: tier || undefined,
          review_status: reviewStatus || undefined,
        },
        format,
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${format.toUpperCase()} (${filename}).`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handleMergeConfirm = async () => {
    if (!mergeTarget || !canWrite) return;
    const duplicateIds = mergeTarget.group.items
      .map((i) => i.id)
      .filter((id) => id !== mergeTarget.keeperId);
    try {
      const res = await adminApi.mergeInstitutions({
        keeper_id: mergeTarget.keeperId,
        duplicate_ids: duplicateIds,
      });
      toast.success(
        `Merged ${res.merged_ids.length} duplicate(s) into "${res.keeper.name}".`,
      );
      setMergeTarget(null);
      await Promise.all([loadDuplicates(), loadInstitutions()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Merge failed.");
    }
  };

  const handleBatchPublishTierA = async () => {
    if (!canWrite) return;
    try {
      const res = await adminApi.batchPublishTierAInstitutions({ dry_run: false });
      toast.success(
        `Published ${res.published_count} eligible Tier A institution(s); skipped ${res.skipped_thin_count} thin/incomplete row(s).`,
      );
      setBatchConfirmOpen(false);
      await Promise.all([loadQualityReport(), loadInstitutions()]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Batch publish failed.");
    }
  };

  const rows = data?.results || [];
  const tierCounts = data?.tier_counts || { A: 0, B: 0, C: 0 };
  const statusCounts = data?.status_counts || { approved: 0, pending: 0, rejected: 0 };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Landmark className="h-6 w-6 text-primary" />
            Institutions Directory &amp; Governance
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {data
              ? `${data.total.toLocaleString()} total records in admin (all review statuses) · Approved ${statusCounts.approved.toLocaleString()} (public directory count) · Pending ${statusCounts.pending.toLocaleString()} · Rejected ${statusCounts.rejected.toLocaleString()}`
              : "Loading…"}{" "}
            · Tier A{" "}
            {tierCounts.A.toLocaleString()} · Tier B {tierCounts.B.toLocaleString()} · Tier C{" "}
            {tierCounts.C.toLocaleString()} · Published hubs{" "}
            {(data?.published_count ?? 0).toLocaleString()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleExport("csv")}
            className="px-3 py-2 rounded-[6px] border border-border bg-card hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> CSV
          </button>
          <button
            type="button"
            onClick={() => void handleExport("json")}
            className="px-3 py-2 rounded-[6px] border border-border bg-card hover:bg-muted text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> JSON
          </button>
          {canWrite && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 bg-[#0a5c38] hover:bg-[#0f7a4a] dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 text-white dark:text-[#0c1015] font-semibold text-xs rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Add Institution
            </button>
          )}
          {canImport && (
            <button
              type="button"
              onClick={() => setConfirmImportOpen(true)}
              disabled={importing}
              className="px-3.5 py-2 border border-border bg-card hover:bg-muted text-xs font-medium rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {importing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
              <span>Import Seed</span>
            </button>
          )}
        </div>
      </div>

      {!canWrite && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
          Read-only view: Institution creation, edits, merging, imports, and deletions require Administrator or Super Admin privileges.
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        {(
          [
            { id: "directory", label: "Directory & CRUD" },
            { id: "duplicates", label: "Duplicates & Merge" },
            { id: "quality", label: "Data Quality & Tier A Publishing" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              tab === t.id
                ? "bg-primary text-primary-foreground"
                : "border border-border bg-card hover:bg-muted text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "directory" && (
        <>
          {/* Filters */}
          <div className="bg-card border border-border rounded-[8px] p-4 grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearch(searchInput.trim());
              }}
              className="relative sm:col-span-2 lg:col-span-3 xl:col-span-2"
            >
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                aria-label="Search institutions"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search name or abbreviation, e.g. UNIZIK (live, no Enter needed)…"
                className="pl-9 pr-4 h-[44px] sm:h-[40px] w-full bg-background border border-border rounded-[6px] text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
            </form>

            <select
              aria-label="Filter by category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="h-[44px] sm:h-[40px] px-3 bg-background border border-border rounded-[6px] text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="">All categories</option>
              {INSTITUTION_CATEGORIES.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.order}. {c.label} ({data?.counts?.[c.key] ?? "…"})
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by state"
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setPage(1);
              }}
              className="h-[40px] px-3 bg-background border border-border rounded-[6px] text-xs text-foreground outline-none focus:border-primary"
            >
              <option value="">All states</option>
              {(data?.states || []).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Filter by tier"
                value={tier}
                onChange={(e) => {
                  setTier(e.target.value);
                  setPage(1);
                }}
                className="h-[40px] px-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground outline-none focus:border-primary"
              >
                <option value="">All tiers</option>
                <option value="A">Tier A ({tierCounts.A})</option>
                <option value="B">Tier B ({tierCounts.B})</option>
                <option value="C">Tier C ({tierCounts.C})</option>
              </select>

              <select
                aria-label="Filter by review status"
                value={reviewStatus}
                onChange={(e) => {
                  setReviewStatus(e.target.value);
                  setPage(1);
                }}
                className="h-[40px] px-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground outline-none focus:border-primary"
              >
                <option value="">All statuses</option>
                <option value="approved">Approved ({statusCounts.approved || 0})</option>
                <option value="pending">Pending ({statusCounts.pending || 0})</option>
                <option value="rejected">Rejected ({statusCounts.rejected || 0})</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
              <span className="text-xs">Loading institutions…</span>
            </div>
          ) : rows.length === 0 ? (
            <div className="bg-card border border-border rounded-[8px] p-10 text-center text-xs text-muted-foreground">
              No institutions match your current filters.
            </div>
          ) : (
            <div className="bg-card border border-border rounded-[8px] overflow-hidden shadow-sm">
              <AdminTableScrollContainer>
                <table className="w-full min-w-[1080px] text-left text-xs">
                  <thead className="bg-muted border-b border-border text-muted-foreground font-semibold uppercase tracking-wider">
                    <tr>
                      <th className="p-3">Institution</th>
                      <th className="p-3 whitespace-nowrap">Category</th>
                      <th className="p-3 whitespace-nowrap">State / LGA</th>
                      <th className="p-3 whitespace-nowrap">Tier / Score</th>
                      <th className="p-3 whitespace-nowrap">Status / Hub</th>
                      <th className={`p-2.5 md:p-3 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rows.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                        <td className="p-3 max-w-[190px] sm:max-w-md">
                          <div className="font-semibold text-foreground truncate" title={r.name}>
                            {r.name}
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono truncate">
                            {r.slug}
                            {r.official_website && (
                              <>
                                {" · "}
                                <a
                                  href={r.official_website}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-primary hover:underline inline-flex items-center gap-0.5"
                                >
                                  site <ExternalLink className="h-3 w-3" />
                                </a>
                              </>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {r.category_order}. {r.category}
                        </td>
                        <td className="p-3 text-muted-foreground whitespace-nowrap">
                          {[r.lga, r.city, r.state].filter(Boolean).join(", ") || "—"}
                        </td>
                        <td className="p-3 font-mono whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-muted border border-border font-bold">
                            {r.publishing_tier}
                          </span>
                          <span className="ml-1.5 text-[11px] text-muted-foreground">
                            {r.quality_score}%
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap space-x-1">
                          {r.review_status === "approved" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded text-[11px] font-semibold">
                              <CheckCircle2 className="h-3 w-3" /> Approved
                            </span>
                          ) : r.review_status === "pending" ? (
                            <span className="inline-flex items-center gap-1 text-amber-800 dark:text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded text-[11px] font-semibold">
                              <Clock className="h-3 w-3" /> Pending
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700 dark:text-red-300 bg-red-500/10 border border-red-500/30 px-2 py-0.5 rounded text-[11px] font-semibold">
                              <XCircle className="h-3 w-3" /> Rejected
                            </span>
                          )}
                          {r.is_published && (
                            <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 bg-sky-500/10 border border-sky-500/30 px-2 py-0.5 rounded text-[11px] font-semibold">
                              <Globe className="h-3 w-3" /> Published
                            </span>
                          )}
                        </td>
                        <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                          {canWrite && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(r)}
                                className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit2 className="h-3 w-3" /> Edit
                              </button>
                              <button
                                type="button"
                                disabled={busyId === r.id || r.review_status === "approved"}
                                onClick={() => handleStatusChange(r, "approved")}
                                className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded bg-[#0a5c38] hover:bg-[#0f7a4a] text-white text-xs sm:text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={busyId === r.id || r.review_status === "pending"}
                                onClick={() => handleStatusChange(r, "pending")}
                                className="min-h-[44px] sm:min-h-[30px] px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                              >
                                Hold
                              </button>
                            </>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(r)}
                              className="min-h-[44px] min-w-[44px] sm:min-h-[30px] sm:min-w-[30px] px-2 py-1 rounded border border-red-300 dark:border-red-800 bg-background text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs sm:text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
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

              {data && (<div className="px-4 py-3 border-t border-border bg-muted/20"><Pagination label="Institutions pagination" itemLabel="institutions" page={page} total={data.count} pageSize={pageSize} pageSizeOptions={[25, 50, 100]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} disabled={loading} /></div>)}
            </div>
          )}
        </>
      )}

      {tab === "duplicates" && (
        <div className="space-y-4">
          {loadingDups ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Scanning institutions for duplicate candidates…
            </div>
          ) : dupGroups.length === 0 ? (
            <div className="bg-card border border-border rounded-[8px] p-8 text-center text-xs text-muted-foreground">
              No duplicate institution groups detected.
            </div>
          ) : (
            pageSlice(dupGroups, dupPage, 25).map((group) => (
              <div key={group.group_key} className="bg-card border border-border rounded-[8px] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold">{group.reason}</h3>
                    <p className="text-xs text-muted-foreground font-mono">
                      {group.items.length} records · Recommended keeper #{group.recommended_keeper_id}
                    </p>
                  </div>
                  {canWrite && (
                    <button
                      type="button"
                      onClick={() =>
                        setMergeTarget({
                          group,
                          keeperId: group.recommended_keeper_id,
                        })
                      }
                      className="px-3 py-1.5 rounded-[6px] bg-primary text-primary-foreground text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <GitMerge className="h-3.5 w-3.5" /> Merge Into Keeper #{group.recommended_keeper_id}
                    </button>
                  )}
                </div>
                <div className="grid gap-2 md:grid-cols-2">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-3 text-xs space-y-1 ${
                        item.id === group.recommended_keeper_id
                          ? "border-primary/50 bg-primary/5"
                          : "border-border"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          #{item.id} · {item.name}
                        </span>
                        <span className="font-mono text-[11px]">
                          Tier {item.publishing_tier} · {item.quality_score}%
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        slug: {item.slug} · status: {item.review_status} · state: {item.state || "—"}
                      </div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        site: {item.official_website || "(missing)"}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
          <Pagination label="Duplicate groups pagination" itemLabel="duplicate groups" page={dupPage} total={dupGroups.length} pageSize={25} onPageChange={setDupPage} disabled={loadingDups} />
        </div>
      )}

      {tab === "quality" && (
        <div className="space-y-5">
          {loadingQuality || !qualityReport ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Generating institution data-quality audit…
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {[
                  { label: "Total Records", val: qualityReport.summary.total },
                  { label: "Published Hubs", val: qualityReport.summary.published },
                  { label: "Publish-Ready Tier A", val: qualityReport.summary.publish_ready_tier_a_count },
                  { label: "Thin Approved (Blocked)", val: qualityReport.summary.thin_approved_count },
                  { label: "Missing Website", val: qualityReport.summary.missing_official_website },
                  { label: "Missing State", val: qualityReport.summary.missing_state },
                  { label: "Missing LGA", val: qualityReport.summary.missing_lga },
                  { label: "Missing Logo", val: qualityReport.summary.missing_logo },
                  { label: "Missing Agency Link", val: qualityReport.summary.missing_agency_link },
                  { label: "Duplicate Groups", val: qualityReport.summary.duplicate_groups_count },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-lg border border-border bg-card p-3.5">
                    <div className="text-[11px] text-muted-foreground">{kpi.label}</div>
                    <div className="text-lg font-bold mt-1">{kpi.val.toLocaleString()}</div>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <h3 className="text-sm font-semibold flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-primary" /> Non-Thin Tier A Batch Publication
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Only approved Tier A institutions with verified HTTPS official website, HTTPS source URL, canonical state (where applicable), and quality score &gt;= 65 can be published. Thin pages are automatically blocked.
                  </p>
                </div>
                {canWrite && (
                  <button
                    type="button"
                    disabled={qualityReport.summary.publish_ready_tier_a_count === 0}
                    onClick={() => setBatchConfirmOpen(true)}
                    className="px-4 py-2 rounded-[6px] bg-[#0a5c38] hover:bg-[#0f7a4a] text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
                  >
                    Publish {qualityReport.summary.publish_ready_tier_a_count} Ready Tier A
                  </button>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-border bg-card p-4 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Sample Approved Records Blocked From Publishing (Thin)
                  </h4>
                  {qualityReport.samples.thin_approved.length === 0 ? (
                    <p className="text-xs text-muted-foreground">None.</p>
                  ) : (
                    qualityReport.samples.thin_approved.slice(0, 8).map((r) => (
                      <div key={r.id} className="text-xs border-b border-border/60 pb-2">
                        <div className="font-medium">{r.name} (Tier {r.publishing_tier}, {r.quality_score}%)</div>
                        <div className="text-[11px] text-amber-700 dark:text-amber-300">
                          {(r.publish_blockers || []).join("; ")}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="rounded-lg border border-border bg-card p-4 space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Sample Missing Official Website
                  </h4>
                  {qualityReport.samples.missing_website.length === 0 ? (
                    <p className="text-xs text-muted-foreground">All institutions have websites.</p>
                  ) : (
                    qualityReport.samples.missing_website.slice(0, 8).map((r) => (
                      <div key={r.id} className="flex items-center justify-between text-xs border-b border-border/60 pb-1.5">
                        <span className="truncate pr-2">{r.name}</span>
                        {canWrite && (
                          <button
                            type="button"
                            onClick={() => openEditModal(r)}
                            className="text-primary hover:underline text-[11px] shrink-0 cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {modalOpen && (
        <AccessibleModal
          isOpen={modalOpen}
          title={editingRow ? `Edit Institution #${editingRow.id}` : "Create Institution"}
          onClose={() => setModalOpen(false)}
          maxWidth="max-w-2xl"
        >
          <form onSubmit={handleSaveInstitution} noValidate className="space-y-3 text-xs">
            <FormSteps steps={INSTITUTION_STEPS} currentStep={formStep} onStepChange={(next) => { setFormStep(next); setFormStepError(""); }} />
            {formStepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{formStepError}</p>}
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${formStep === 0 ? "" : "hidden"}`}>
              <div className="sm:col-span-2">
                <label className="block font-medium text-muted-foreground mb-1">Institution Name *</label>
                <input
                  type="text"
                  required
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Abbreviation</label>
                <input
                  type="text"
                  value={fAbbr}
                  onChange={(e) => setFAbbr(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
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
                <label className="block font-medium text-muted-foreground mb-1">Category *</label>
                <select
                  value={fCategory}
                  onChange={(e) => setFCategory(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                >
                  {INSTITUTION_CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.order}. {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Ownership / Type</label>
                <input
                  type="text"
                  placeholder="Federal / State / Private"
                  value={fOwnership}
                  onChange={(e) => setFOwnership(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
            </div>
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${formStep === 1 ? "" : "hidden"}`}>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">State</label>
                <input
                  type="text"
                  placeholder="e.g. Kaduna"
                  value={fState}
                  onChange={(e) => setFState(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">LGA</label>
                <input
                  type="text"
                  placeholder="e.g. Kaduna North"
                  value={fLga}
                  onChange={(e) => setFLga(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">City</label>
                <input
                  type="text"
                  value={fCity}
                  onChange={(e) => setFCity(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Linked Agency Slug</label>
                <input
                  type="text"
                  placeholder="e.g. unizik"
                  value={fAgencySlug}
                  onChange={(e) => setFAgencySlug(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${formStep === 2 ? "" : "hidden"}`}>
              <div className="sm:col-span-2">
                <label className="block font-medium text-muted-foreground mb-1">Verified HTTPS Source URL *</label>
                <input
                  type="url"
                  required
                  placeholder="https://nuc.edu.ng/..."
                  value={fSourceUrl}
                  onChange={(e) => setFSourceUrl(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Official Website (HTTPS)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={fWebsite}
                  onChange={(e) => setFWebsite(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Recruitment Portal URL (HTTPS)</label>
                <input
                  type="url"
                  placeholder="https://..."
                  value={fRecruitUrl}
                  onChange={(e) => setFRecruitUrl(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-muted-foreground mb-1">Accreditation / Governance Notes</label>
                <textarea
                  rows={2}
                  value={fNotes}
                  onChange={(e) => setFNotes(e.target.value)}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-medium text-muted-foreground mb-1">Review Status</label>
                <select
                  value={fStatus}
                  onChange={(e) => setFStatus(e.target.value as "approved" | "pending" | "rejected")}
                  className="w-full rounded-[6px] border border-border bg-background px-3 py-2"
                >
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fPublished}
                    onChange={(e) => setFPublished(e.target.checked)}
                    className="rounded border-border"
                  />
                  <span>Publish Institution Page (Tier A non-thin only)</span>
                </label>
              </div>
            </div>

            {formStep === 3 && (
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div><dt className="font-semibold text-muted-foreground">Name</dt><dd>{fName || "Not entered"}{fAbbr ? ` (${fAbbr})` : ""}</dd></div>
                <div><dt className="font-semibold text-muted-foreground">Category</dt><dd>{fCategory}</dd></div>
                <div><dt className="font-semibold text-muted-foreground">Location</dt><dd>{[fCity, fLga, fState].filter(Boolean).join(", ") || "Not entered"}</dd></div>
                <div><dt className="font-semibold text-muted-foreground">Linked agency</dt><dd>{fAgencySlug || "None"}</dd></div>
                <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Source</dt><dd className="break-all">{fSourceUrl || "Not entered"}</dd></div>
                <div><dt className="font-semibold text-muted-foreground">Website</dt><dd className="break-all">{fWebsite || "Not entered"}</dd></div>
                <div><dt className="font-semibold text-muted-foreground">Review status</dt><dd>{fStatus}{fPublished ? ", publish page" : ", do not publish page"}</dd></div>
              </dl>
            )}
            <div className="flex justify-end gap-2 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-[6px] border border-border bg-background hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <FormStepFooter currentStep={formStep} totalSteps={INSTITUTION_STEPS.length} onBack={() => { setFormStep((value) => Math.max(0, value - 1)); setFormStepError(""); }} onNext={goNextInstitutionStep} submitLabel={editingRow ? "Save Changes" : "Create Institution"} submitting={savingForm} />
          </form>
        </AccessibleModal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          variant="destructive"
          title={`Delete "${deleteTarget.name}"?`}
          description="Removes this institution record permanently. Audit trail is preserved."
          confirmLabel="Delete Institution"
          onConfirm={handleDeleteInstitution}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {mergeTarget && (
        <ConfirmDialog
          variant="primary"
          title={`Merge ${mergeTarget.group.items.length - 1} Duplicate(s) Into #${mergeTarget.keeperId}?`}
          description="Missing metadata fields on the keeper will be filled from duplicates inside a transaction, and duplicate rows will be removed."
          confirmLabel="Merge Duplicates"
          onConfirm={handleMergeConfirm}
          onClose={() => setMergeTarget(null)}
        />
      )}

      {batchConfirmOpen && (
        <ConfirmDialog
          variant="primary"
          title="Publish Eligible Tier A Institutions?"
          description="Marks approved, non-thin Tier A institutions (official HTTPS website + source + state + score >= 65) as published. Thin records stay unpublished."
          confirmLabel="Publish Eligible Tier A"
          onConfirm={handleBatchPublishTierA}
          onClose={() => setBatchConfirmOpen(false)}
        />
      )}

      {confirmImportOpen && (
        <ConfirmDialog
          variant="primary"
          title="Import Bundled Institution Seed?"
          subtitle="Explicit approval required before importing."
          description="This imports the bundled institution seed data and marks eligible records as approved. Held or pending records will still require manual review afterwards."
          confirmLabel="Import & Approve"
          onConfirm={handleImportBundled}
          onClose={() => setConfirmImportOpen(false)}
        />
      )}
    </div>
  );
}
