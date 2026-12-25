import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Download,
  Search,
  Eye,
  History,
  AlertTriangle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  type AdminAuditDiffEntry,
  type AdminAuditLogRecord,
  type AdminContentVersionRecord,
} from "../lib/adminApi";
import { safeFormatDateTime } from "../lib/formatDate";
import { cn } from "../lib/utils";
import { AccessibleModal } from "../components/AccessibleModal";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { pageSlice } from "../lib/pagination";
import { ContentHistoryModal } from "../components/admin/ContentHistoryModal";

export const Route = createFileRoute("/admin/audit")({
  component: AdminAuditPage,
});

function formatVal(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function AdminAuditPage() {
  const [activeTab, setActiveTab] = useState<"audit" | "versions">("audit");

  // Audit logs state
  const [logs, setLogs] = useState<AdminAuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [versionsPage, setVersionsPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Filters
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");
  const [entityTypeFilter, setEntityTypeFilter] = useState("");
  const [hasDiffOnly, setHasDiffOnly] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [inspectingLog, setInspectingLog] = useState<AdminAuditLogRecord | null>(null);

  // Recent content versions state
  const [versions, setVersions] = useState<AdminContentVersionRecord[]>([]);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [versionTypeFilter, setVersionTypeFilter] = useState<
    "" | "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page"
  >("");
  const [historyTarget, setHistoryTarget] = useState<{
    entityType: "alert" | "blog_post" | "agency" | "agency_status_hub" | "cms_page";
    entityId: number;
    label: string;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadAuditLogs = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await adminApi.getAuditLogs({
        page,
        page_size: pageSize,
        search: debouncedSearch || undefined,
        action: actionFilter || undefined,
        actor: actorFilter || undefined,
        entity_type: entityTypeFilter || undefined,
        has_diff: hasDiffOnly,
      });
      setLogs(res.results || []);
      setTotalPages(res.total_pages || 1);
      setTotalCount(res.count || 0);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not load audit logs.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, debouncedSearch, actionFilter, actorFilter, entityTypeFilter, hasDiffOnly]);

  const loadRecentVersions = useCallback(async () => {
    setVersionsLoading(true);
    try {
      const res = await adminApi.listRecentContentVersions({
        entity_type: versionTypeFilter || undefined,
        limit: 50,
      });
      setVersions(res.results || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Could not load content version feed.";
      toast.error(msg);
    } finally {
      setVersionsLoading(false);
    }
  }, [versionTypeFilter]);

  useEffect(() => {
    if (activeTab === "audit") {
      void loadAuditLogs();
    } else {
      void loadRecentVersions();
    }
  }, [activeTab, loadAuditLogs, loadRecentVersions]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const csv = await adminApi.downloadAuditLogsCsv({
        search: debouncedSearch || undefined,
        action: actionFilter || undefined,
        actor: actorFilter || undefined,
        entity_type: entityTypeFilter || undefined,
        has_diff: hasDiffOnly,
        limit: 1000,
      });
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = `recruitmentalert-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
      toast.success("Exported formula-safe audit CSV.");
      void loadAuditLogs();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to export CSV.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <ClipboardList className="h-6 w-6 text-primary" />
            Immutable Audit Trail &amp; Content Versioning
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Append-only administrative logs with structured before/after diffs, version snapshots, and safe CSV export.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => (activeTab === "audit" ? void loadAuditLogs() : void loadRecentVersions())}
            className="px-3 py-1.5 bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold rounded-[6px] border border-border inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Refresh</span>
          </button>
          {activeTab === "audit" && (
            <button
              type="button"
              onClick={() => void handleExportCsv()}
              disabled={exporting}
              className="px-3 py-1.5 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold rounded-[6px] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("audit")}
          className={cn(
            "px-3.5 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors",
            activeTab === "audit"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground",
          )}
        >
          <ClipboardList className="h-3.5 w-3.5" />
          <span>Audit Trail ({loading && totalCount === 0 ? "…" : totalCount})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("versions")}
          className={cn(
            "px-3.5 py-1.5 rounded-[6px] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors",
            activeTab === "versions"
              ? "bg-primary text-primary-foreground"
              : "bg-muted text-muted-foreground hover:text-foreground",
          )}
        >
          <History className="h-3.5 w-3.5" />
          <span>Content Versions</span>
        </button>
      </div>

      {activeTab === "audit" ? (
        <>
          {/* Filter controls */}
          <div className="bg-card border border-border rounded-[10px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search action, actor, details, or diff…"
                aria-label="Search audit logs"
                className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-[8px] border border-border bg-background text-xs text-foreground"
              />
            </div>
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              placeholder="Exact action (e.g. ALERT_UPDATED)"
              aria-label="Filter by exact action"
              className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-border bg-background text-xs text-foreground font-mono"
            />
            <select
              value={entityTypeFilter}
              onChange={(e) => {
                setEntityTypeFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by entity type"
              className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-border bg-background text-xs text-foreground"
            >
              <option value="">All entities</option>
              <option value="alert">Alerts</option>
              <option value="blog_post">Blog Posts</option>
              <option value="agency">Agencies</option>
              <option value="agency_status_hub">Status Hubs</option>
              <option value="agency_domain">Agency Domains</option>
              <option value="staff_role">Staff Roles</option>
              <option value="setting">Settings</option>
              <option value="feature_flag">Feature Flags</option>
              <option value="redirect">Redirects</option>
            </select>
            <div className="sm:col-span-2 lg:col-span-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
              <input
                type="text"
                value={actorFilter}
                onChange={(e) => {
                  setActorFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="Actor"
                aria-label="Filter by actor"
                className="min-w-0 flex-1 min-h-[38px] px-3 py-1.5 rounded-[8px] border border-border bg-background text-xs text-foreground"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-foreground whitespace-nowrap cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasDiffOnly}
                  onChange={(e) => {
                    setHasDiffOnly(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Diffs only</span>
              </label>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-[10px] border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-center gap-2"
            >
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="bg-card border border-border rounded-[10px] overflow-hidden shadow-sm">
            {loading ? (
              <div className="flex items-center justify-center py-14 gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading audit events…</span>
              </div>
            ) : logs.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                No audit log events match your current filters.
              </div>
            ) : (
              <AdminTableScrollContainer>
                <table className="w-full min-w-[1150px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                      <th className="py-3 px-4 whitespace-nowrap">Action</th>
                      <th className="py-3 px-4 whitespace-nowrap">Actor</th>
                      <th className="py-3 px-4 whitespace-nowrap">Entity</th>
                      <th className="py-3 px-4">Details / Summary</th>
                      <th className={cn("py-3 px-4 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>
                        Diff
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {logs.map((row) => (
                      <tr key={row.id} className="hover:bg-muted/20">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {safeFormatDateTime(row.created_at, row.created_at || "-")}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-muted text-foreground">
                            {row.action}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-medium text-foreground">
                          {row.actor}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                          {row.entity_type ? `${row.entity_type}:${row.entity_id || "?"}` : "—"}
                        </td>
                        <td className="py-2.5 px-4 min-w-[220px] max-w-md break-words text-muted-foreground" title={row.details}>
                          {row.details}
                        </td>
                        <td className={cn("py-2.5 px-4 text-right whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                          <div className="inline-flex items-center justify-end gap-1.5">
                          {row.has_diff || row.before || row.after ? (
                            <button
                              type="button"
                              onClick={() => setInspectingLog(row)}
                              className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 px-2.5 py-1 rounded-[6px] border border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 text-xs sm:text-[11px] font-semibold cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              <span>View Diff</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setInspectingLog(row)}
                              className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border bg-background hover:bg-muted text-muted-foreground text-xs sm:text-[11px] cursor-pointer"
                            >
                              <Eye className="h-3 w-3" />
                              <span>Inspect</span>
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

            <div className="px-4 py-3 border-t border-border"><Pagination label="Audit log pagination" itemLabel="events" page={page} total={totalCount} pageSize={pageSize} pageSizeOptions={[25, 50, 100]} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} disabled={loading} /></div>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select
              value={versionTypeFilter}
              onChange={(e) =>
                setVersionTypeFilter(
                  e.target.value as
                    | ""
                    | "alert"
                    | "blog_post"
                    | "agency"
                    | "agency_status_hub"
                    | "cms_page",
                )
              }
              aria-label="Filter content versions by type"
              className="min-h-[38px] px-3 py-1.5 rounded-[8px] border border-border bg-card text-xs text-foreground"
            >
              <option value="">All content types</option>
              <option value="alert">Alerts</option>
              <option value="blog_post">Blog Posts</option>
              <option value="agency">Agencies</option>
              <option value="agency_status_hub">Status Hubs</option>
              <option value="cms_page">CMS Pages</option>
            </select>
          </div>

          <div className="bg-card border border-border rounded-[10px] overflow-hidden shadow-sm">
            {versionsLoading ? (
              <div className="flex items-center justify-center py-12 gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                <span>Loading content version snapshots…</span>
              </div>
            ) : versions.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                No content versions recorded yet.
              </div>
            ) : (
              <>
              <AdminTableScrollContainer>
                <table className="w-full min-w-[1150px] text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                      <th className="py-3 px-4 whitespace-nowrap">Timestamp</th>
                      <th className="py-3 px-4 whitespace-nowrap">Entity</th>
                      <th className="py-3 px-4 whitespace-nowrap">Version</th>
                      <th className="py-3 px-4 whitespace-nowrap">Action</th>
                      <th className="py-3 px-4 whitespace-nowrap">Actor</th>
                      <th className="py-3 px-4">Changed Fields</th>
                      <th className={cn("py-3 px-4 text-right whitespace-nowrap", STICKY_ACTIONS_TH_CLASS)}>
                        History
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {pageSlice(versions, versionsPage, 25).map((v) => (
                      <tr key={v.id} className="hover:bg-muted/20">
                        <td className="py-2.5 px-4 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {safeFormatDateTime(v.createdAt, v.createdAt)}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-foreground whitespace-nowrap">
                          {v.entityType}:{v.entityId}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-bold text-primary whitespace-nowrap">
                          v{v.version}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{v.action}</td>
                        <td className="py-2.5 px-4 whitespace-nowrap">{v.actor}</td>
                        <td className="py-2.5 px-4 text-muted-foreground">
                          {v.changedFields.length > 0 ? v.changedFields.join(", ") : v.reason || "Initial snapshot"}
                        </td>
                        <td className={cn("py-2.5 px-4 text-right whitespace-nowrap", STICKY_ACTIONS_TD_CLASS)}>
                          <div className="inline-flex items-center justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryTarget({
                                  entityType: v.entityType,
                                  entityId: v.entityId,
                                  label: `${v.entityType} #${v.entityId}`,
                                })
                              }
                              className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-[11px] font-semibold cursor-pointer"
                            >
                              <History className="h-3 w-3" />
                              <span>Inspect / Restore</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </AdminTableScrollContainer>
              <Pagination label="Content versions pagination" itemLabel="versions" page={versionsPage} total={versions.length} pageSize={25} onPageChange={setVersionsPage} disabled={versionsLoading} />
              {versions.length >= 50 && <p className="text-xs text-muted-foreground">Showing latest 50 versions returned by the server.</p>}
              </>
            )}
          </div>
        </div>
      )}

      {/* Audit Event Diff Modal */}
      <AccessibleModal
        isOpen={Boolean(inspectingLog)}
        onClose={() => setInspectingLog(null)}
        title={inspectingLog ? `Audit Event #${inspectingLog.id}: ${inspectingLog.action}` : "Audit Event"}
        description={
          inspectingLog
            ? `Actor: ${inspectingLog.actor} · IP: ${inspectingLog.ip_address || "unknown"} · ${safeFormatDateTime(inspectingLog.created_at, inspectingLog.created_at || "")}`
            : undefined
        }
        maxWidth="max-w-2xl"
      >
        {inspectingLog && (
          <div className="space-y-4 text-xs">
            <div className="rounded-[8px] border border-border bg-muted/40 p-3 font-mono text-[11px] break-all">
              {inspectingLog.details}
            </div>

            {inspectingLog.diff && Object.keys(inspectingLog.diff).length > 0 ? (
              <div className="rounded-[8px] border border-border overflow-hidden divide-y divide-border">
                {(Object.entries(inspectingLog.diff) as Array<[string, AdminAuditDiffEntry]>).map(([field, delta]) => (
                  <div key={field} className="p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 text-[11px]">
                    <div className="sm:col-span-3 font-mono font-semibold text-foreground break-all">
                      {field}
                    </div>
                    <div className="sm:col-span-4 text-destructive break-words">
                      <span className="font-semibold">Before: </span>
                      {formatVal(delta.before)}
                    </div>
                    <div className="sm:col-span-5 text-emerald-700 dark:text-emerald-300 break-words">
                      <span className="font-semibold">After: </span>
                      {formatVal(delta.after)}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">
                No field-level diff payload was attached to this event.
              </p>
            )}
          </div>
        )}
      </AccessibleModal>

      {historyTarget && (
        <ContentHistoryModal
          isOpen={Boolean(historyTarget)}
          entityType={historyTarget.entityType}
          entityId={historyTarget.entityId}
          entityLabel={historyTarget.label}
          onClose={() => setHistoryTarget(null)}
          onRestored={() => void loadRecentVersions()}
        />
      )}
    </div>
  );
}
