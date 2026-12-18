import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  type AdminInstitutionRecord,
  type AdminInstitutionsResponse,
} from "../lib/adminApi";
import { INSTITUTION_CATEGORIES } from "../lib/institutions";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";

export const Route = createFileRoute("/admin/institutions")({
  component: AdminInstitutionsPage,
});

function AdminInstitutionsPage() {
  const [data, setData] = useState<AdminInstitutionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [tier, setTier] = useState("");
  const [reviewStatus, setReviewStatus] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [importing, setImporting] = useState(false);
  const [confirmImportOpen, setConfirmImportOpen] = useState(false);

  const loadInstitutions = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getInstitutions({
        search: search || undefined,
        category: category || undefined,
        state: stateFilter || undefined,
        tier: tier || undefined,
        review_status: reviewStatus || undefined,
        page,
        page_size: 50,
      });
      setData(res);
    } catch (err: any) {
      toast.error(err?.message || "Could not load institutions.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInstitutions();
  }, [search, category, stateFilter, tier, reviewStatus, page]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const handleStatusChange = async (
    row: AdminInstitutionRecord,
    nextStatus: "approved" | "pending" | "rejected",
  ) => {
    setBusyId(row.id);
    try {
      await adminApi.updateInstitution(row.id, { review_status: nextStatus });
      toast.success(`"${row.name}" marked ${nextStatus}.`);
      await loadInstitutions();
    } catch (err: any) {
      toast.error(err?.message || "Failed to update institution.");
    } finally {
      setBusyId(null);
    }
  };

  const handleImportBundled = async () => {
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

  const rows = data?.results || [];
  const tierCounts = data?.tier_counts || { A: 0, B: 0, C: 0 };
  const statusCounts = data?.status_counts || { approved: 0, pending: 0, rejected: 0 };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Landmark className="h-6 w-6 text-primary" />
            Institutions Directory &amp; Review Queue
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            {data ? `${data.total.toLocaleString()} total records` : "Loading directory…"} · Tier A{" "}
            {tierCounts.A.toLocaleString()} · Tier B {tierCounts.B.toLocaleString()} · Tier C{" "}
            {tierCounts.C.toLocaleString()} · Approved {(statusCounts.approved || 0).toLocaleString()} · Pending{" "}
            {(statusCounts.pending || 0).toLocaleString()}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmImportOpen(true)}
          disabled={importing}
          className="px-4 py-2.5 bg-[#0a5c38] hover:bg-[#0f7a4a] dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 text-white dark:text-[#0c1015] font-semibold text-xs rounded-[6px] transition-all flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 self-start md:self-auto"
        >
          {importing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          <span>{importing ? "Importing…" : "Import & Approve Bundled Seed"}</span>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-card border border-border rounded-[8px] p-4 grid gap-3 md:grid-cols-5">
        <form onSubmit={handleSearchSubmit} className="relative md:col-span-2">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            aria-label="Search institutions"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, abbreviation, city, state, or slug…"
            className="pl-9 pr-4 h-[40px] w-full bg-background border border-border rounded-[6px] text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
          />
        </form>

        <select
          aria-label="Filter by category"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className="h-[40px] px-3 bg-background border border-border rounded-[6px] text-xs text-foreground outline-none focus:border-primary"
        >
          <option value="">All categories</option>
          {INSTITUTION_CATEGORIES.map((c) => (
            <option key={c.key} value={c.key}>
              {c.order}. {c.label} ({data?.counts?.[c.key] ?? 0})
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
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
      </div>

      {/* Results */}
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
            <table className="w-full text-left text-xs">
              <thead className="bg-muted border-b border-border text-muted-foreground font-semibold uppercase tracking-wider">
                <tr>
                  <th className="p-3">Institution</th>
                  <th className="p-3 whitespace-nowrap">Category</th>
                  <th className="p-3 whitespace-nowrap">State / City</th>
                  <th className="p-3 whitespace-nowrap">Tier</th>
                  <th className="p-3 whitespace-nowrap">Status</th>
                  <th className={`p-2.5 md:p-3 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                    <td className="p-3 max-w-[175px] sm:max-w-md">
                      <div className="font-semibold text-foreground truncate" title={r.name}>{r.name}</div>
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
                      {[r.city, r.state].filter(Boolean).join(", ") || "—"}
                    </td>
                    <td className="p-3 font-mono font-bold">
                      <span className="px-2 py-0.5 rounded bg-muted border border-border">
                        {r.publishing_tier}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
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
                    </td>
                    <td className={`p-2 md:p-3 text-right whitespace-nowrap space-x-1 md:space-x-1.5 ${STICKY_ACTIONS_TD_CLASS}`}>
                      <button
                        type="button"
                        disabled={busyId === r.id || r.review_status === "approved"}
                        onClick={() => handleStatusChange(r, "approved")}
                        className="px-2 md:px-2.5 py-1 rounded bg-[#0a5c38] hover:bg-[#0f7a4a] text-white text-[10px] md:text-[11px] font-semibold disabled:opacity-40 cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id || r.review_status === "pending"}
                        onClick={() => handleStatusChange(r, "pending")}
                        className="px-2 md:px-2.5 py-1 rounded border border-border hover:bg-muted text-foreground text-[10px] md:text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                      >
                        Hold
                      </button>
                      <button
                        type="button"
                        disabled={busyId === r.id || r.review_status === "rejected"}
                        onClick={() => handleStatusChange(r, "rejected")}
                        className="px-2 md:px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-[10px] md:text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                      >
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableScrollContainer>

          {/* Pagination Footer */}
          {data && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border bg-muted/20 text-xs text-muted-foreground">
              <span>
                Showing {(data.page - 1) * data.page_size + 1}–
                {Math.min(data.page * data.page_size, data.count)} of {data.count.toLocaleString()} matching records
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Previous
                </button>
                <span className="font-mono">
                  Page {data.page} / {data.total_pages}
                </span>
                <button
                  type="button"
                  disabled={page >= data.total_pages}
                  onClick={() => setPage((p) => Math.min(data.total_pages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded border border-border bg-background text-foreground hover:bg-muted disabled:opacity-40 cursor-pointer"
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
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
