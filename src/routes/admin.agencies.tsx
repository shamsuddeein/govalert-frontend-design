import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Building2,
  Plus,
  Search,
  CheckCircle,
  XCircle,
  Loader2,
  ShieldCheck,
  ExternalLink,
  History,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi, getAdminUser, isStepUpRequiredError, type AdminAgency, type AdminDomainVerification } from "../lib/adminApi";
import { safeFormatDate } from "../lib/formatDate";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { ContentHistoryModal } from "../components/admin/ContentHistoryModal";
import { StatusHubsPanel } from "../components/admin/StatusHubsPanel";
import { StepUpModal } from "../components/admin/StepUpModal";
import { ImageUpload } from "../components/admin/ImageUpload";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { FormSteps, FormStepFooter } from "../components/FormSteps";
import { pageSlice } from "../lib/pagination";
import { agencyLogoIsInitialsFallback } from "../lib/logoFallback";
import { AgencyLogo } from "../components/AgencyLogo";

export const Route = createFileRoute("/admin/agencies")({
  component: AdminAgenciesComponent,
});

const AGENCY_CATEGORIES = [
  "Security and Law Enforcement",
  "Civil Service",
  "Finance and Revenue",
  "Energy and Resources",
  "Private Sector",
  "Health",
  "Education",
  "Transport and Infrastructure",
  "Technology & Telecoms",
  "Environment & Agriculture",
  "Statistics & Data",
  "Judiciary & Legal",
  "International & Development",
  "Other",
] as const;

function AdminAgenciesComponent() {
  const currentStaff = getAdminUser();
  const perms = new Set(currentStaff?.permissions || []);
  const isSuper = currentStaff?.role === "super_admin";
  const canWriteAgencies = isSuper || perms.has("agencies:write");
  const canDeleteAgencies = isSuper || perms.has("agencies:delete");
  const canApproveDomains = isSuper || perms.has("domains:approve");
  const [agencies, setAgencies] = useState<AdminAgency[]>([]);
  const [page, setPage] = useState(1);
  const [verificationsPage, setVerificationsPage] = useState(1);
  const [activeTab, setActiveTab] = useState<"agencies" | "status_hubs">("agencies");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 400);
    return () => clearTimeout(t);
  }, [search]);
  
  // Modals state
  const [selectedAgency, setSelectedAgency] = useState<AdminAgency | null>(null);
  const [historyAgency, setHistoryAgency] = useState<AdminAgency | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [deactivatingAgency, setDeactivatingAgency] = useState<AdminAgency | null>(null);

  // Domain verification queue state
  const [verifications, setVerifications] = useState<AdminDomainVerification[]>([]);
  const [verificationCounts, setVerificationCounts] = useState({ pending: 0, approved: 0, rejected: 0, revoked: 0 });
  const [verificationFilter, setVerificationFilter] = useState<string>("pending");
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const [showDomainQueue, setShowDomainQueue] = useState(false);
  const [domainReasonModal, setDomainReasonModal] = useState<{
    verification: AdminDomainVerification;
    decision: "rejected" | "revoked";
  } | null>(null);
  const [domainReasonInput, setDomainReasonInput] = useState("");
  const [domainReasonError, setDomainReasonError] = useState("");

  const loadDomainVerifications = async (statusFilter = verificationFilter) => {
    try {
      const res = await adminApi.getDomainVerifications({ status: statusFilter });
      setVerifications(res.results || []);
      setVerificationCounts(res.counts || { pending: 0, approved: 0, rejected: 0, revoked: 0 });
    } catch {
      // non-blocking
    }
  };

  const [stepUpState, setStepUpState] = useState<{
    open: boolean;
    mfaEnabled: boolean;
    actionLabel: string;
    retry: () => Promise<void>;
  } | null>(null);

  const submitDomainDecision = async (
    v: AdminDomainVerification,
    decision: "approved" | "rejected" | "revoked",
    reason: string,
  ) => {
    setReviewingId(v.id);
    try {
      const res = await adminApi.reviewDomainVerification(v.id, { status: decision, reason });
      toast.success(res.detail || `Domain ${v.domain} marked ${decision}.`);
      setDomainReasonModal(null);
      setDomainReasonInput("");
      setDomainReasonError("");
      await Promise.all([loadDomainVerifications(), loadAgencies()]);
    } catch (err: unknown) {
      const stepUp = isStepUpRequiredError(err);
      if (stepUp.required) {
        setStepUpState({
          open: true,
          mfaEnabled: stepUp.mfaEnabled,
          actionLabel: `${decision} official domain ${v.domain}`,
          retry: () => submitDomainDecision(v, decision, reason),
        });
        return;
      }
      toast.error(err instanceof Error ? err.message : "Failed to review domain.");
    } finally {
      setReviewingId(null);
    }
  };

  const handleDomainDecision = async (
    v: AdminDomainVerification,
    decision: "approved" | "rejected" | "revoked",
  ) => {
    if (decision === "rejected" || decision === "revoked") {
      setDomainReasonInput("");
      setDomainReasonError("");
      setDomainReasonModal({ verification: v, decision });
      return;
    }
    await submitDomainDecision(v, decision, "");
  };

  const handleConfirmDomainReason = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!domainReasonModal) return;
    const trimmed = domainReasonInput.trim();
    if (!trimmed) {
      setDomainReasonError(`Please provide a reason for marking ${domainReasonModal.verification.domain} as ${domainReasonModal.decision}.`);
      return;
    }
    setDomainReasonError("");
    await submitDomainDecision(domainReasonModal.verification, domainReasonModal.decision, trimmed);
  };

  const loadAgencies = async () => {
    setLoading(true);
    try {
      const data = await adminApi.getAgencies({ search: debouncedSearch, category });
      setAgencies(data);
    } catch (err: any) {
      toast.error(err?.message || "Failed to load agencies.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { setPage(1); }, [category, debouncedSearch]);
  useEffect(() => {
    loadAgencies();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, debouncedSearch]);

  useEffect(() => {
    void loadDomainVerifications(verificationFilter);
  }, [verificationFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadAgencies();
  };

  const confirmDeactivate = async () => {
    if (!deactivatingAgency) return;
    try {
      await adminApi.deleteAgency(deactivatingAgency.id);
      toast.success(`Agency '${deactivatingAgency.name}' deactivated.`);
      setDeactivatingAgency(null);
      if (selectedAgency?.id === deactivatingAgency.id) {
        setSelectedAgency(null);
      }
      loadAgencies();
    } catch (err: any) {
      toast.error(err?.message || "Failed to deactivate agency.");
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto font-sans antialiased">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2.5">
            <Building2 className="h-6 w-6 text-primary" />
            Agency Management
          </h1>
          <p className="text-xs text-muted-foreground mt-1 font-sans">
            Manage tracked Nigerian government bodies and their registered official domains.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setShowDomainQueue((prev) => !prev)}
            className="px-3.5 py-2.5 bg-card hover:bg-muted border border-border text-foreground font-sans font-semibold text-xs rounded-[6px] transition-all flex items-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="h-4 w-4 text-primary" />
            <span>Domain Verification</span>
            {verificationCounts.pending > 0 && (
              <span className="rounded-full bg-amber-500/20 text-amber-800 dark:text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                {verificationCounts.pending} pending
              </span>
            )}
          </button>

          {canWriteAgencies && (
          <button
            onClick={() => setIsCreateModalOpen(true)}
            className="px-4 py-2.5 bg-[#0a5c38] hover:bg-[#0f7a4a] dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 text-white dark:text-[#0c1015] font-sans font-semibold text-xs rounded-[6px] transition-all flex items-center gap-2 shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Agency</span>
          </button>
          )}
        </div>
      </div>

      {/* Section Tabs: Agencies vs Checked Status Hubs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("agencies")}
          className={`px-3.5 py-2 rounded-[6px] text-xs font-semibold border cursor-pointer transition-colors ${
            activeTab === "agencies"
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-muted-foreground border-border hover:text-foreground"
          }`}
        >
          Agencies ({loading ? "…" : agencies.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("status_hubs")}
          className={`px-3.5 py-2 rounded-[6px] text-xs font-semibold border cursor-pointer transition-colors ${
            activeTab === "status_hubs"
              ? "bg-primary text-primary-foreground border-primary"
              : "bg-card text-muted-foreground border-border hover:text-foreground"
          }`}
        >
          Status &amp; Candidate Hubs
        </button>
      </div>

      {activeTab === "status_hubs" ? (
        <StatusHubsPanel agencies={agencies} />
      ) : (
      <>
      {/* Independent Domain Verification Queue */}
      {(showDomainQueue || verificationCounts.pending > 0) && (
        <section className="bg-card border border-border rounded-[8px] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-foreground flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Independent Domain Verification Queue
              </h2>
              <p className="text-[11px] text-muted-foreground">
                Submitted domains stay pending until an authorized administrator verifies official ownership and approves them.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {(["pending", "approved", "rejected", "revoked", "all"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setVerificationFilter(st)}
                  className={`px-2.5 py-1 rounded-md border font-medium capitalize cursor-pointer ${
                    verificationFilter === st
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background text-muted-foreground border-border hover:text-foreground"
                  }`}
                >
                  {st}
                  {st !== "all" ? ` (${verificationCounts[st]})` : ""}
                </button>
              ))}
            </div>
          </div>

          {verifications.length === 0 ? (
            <p className="text-xs text-muted-foreground py-3">
              No {verificationFilter === "all" ? "" : verificationFilter} domain verification records.
            </p>
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {pageSlice(verifications, verificationsPage, 25).map((v) => (
                <div key={v.id} className="p-3 flex flex-wrap items-start justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-foreground">{v.domain}</span>
                      <span className="text-muted-foreground">
                        → {v.agency_acronym || `#${v.agency_id}`} ({v.agency_name})
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          v.status === "approved"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                            : v.status === "pending"
                              ? "bg-amber-500/15 text-amber-800 dark:text-amber-300"
                              : "bg-red-500/15 text-red-700 dark:text-red-300"
                        }`}
                      >
                        {v.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Submitted by <strong>{v.submitted_by}</strong> on {safeFormatDate(v.submitted_at, v.submitted_at)}
                      {v.reviewed_by ? ` · Reviewed by ${v.reviewed_by} on ${safeFormatDate(v.reviewed_at || "", "")}` : ""}
                    </p>
                    {v.evidence_notes && <p className="text-[11px] text-foreground/80">Notes: {v.evidence_notes}</p>}
                    {v.reason && <p className="text-[11px] text-red-700 dark:text-red-300">Reason: {v.reason}</p>}
                    {v.evidence_url && (
                      <a
                        href={v.evidence_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline break-all"
                      >
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        {v.evidence_url}
                      </a>
                    )}
                  </div>
                  {canApproveDomains && (
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {v.status !== "approved" && (
                      <button
                        type="button"
                        disabled={reviewingId === v.id}
                        onClick={() => handleDomainDecision(v, "approved")}
                        className="px-2.5 py-1 rounded bg-[#0a5c38] hover:bg-[#0f7a4a] text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        Approve
                      </button>
                    )}
                    {v.status === "pending" && (
                      <button
                        type="button"
                        disabled={reviewingId === v.id}
                        onClick={() => handleDomainDecision(v, "rejected")}
                        className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        Reject
                      </button>
                    )}
                    {v.status === "approved" && (
                      <button
                        type="button"
                        disabled={reviewingId === v.id}
                        onClick={() => handleDomainDecision(v, "revoked")}
                        className="px-2.5 py-1 rounded border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30 text-[11px] font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-card p-3.5 rounded-[8px] border border-border">
        <form onSubmit={handleSearchSubmit} className="relative w-full md:flex-1 md:max-w-sm font-sans">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search acronym or name (live, no Enter needed)..."
            className="pl-9 pr-4 h-[44px] w-full bg-card border border-border rounded-[6px] text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary font-sans"
          />
        </form>

        <div className="w-full md:w-56 shrink-0">
          <select
            aria-label="Filter agencies by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-[44px] w-full px-3 bg-card border border-border rounded-[6px] text-xs font-medium text-foreground outline-none cursor-pointer focus:border-primary font-sans"
          >
            <option value="">All Categories</option>
            {AGENCY_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>{cat}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground space-y-3 font-sans">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="text-xs font-sans">Loading agency roster...</span>
        </div>
      ) : agencies.length === 0 ? (
        <div className="bg-card border border-border rounded-[8px] p-12 text-center text-muted-foreground text-xs font-sans">
          No agencies match your search.
        </div>
      ) : (
        <div className="bg-card border border-border rounded-[8px] overflow-hidden shadow-sm font-sans">
          <AdminTableScrollContainer>
            <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="bg-muted border-b border-border text-muted-foreground font-sans font-semibold uppercase tracking-wider">
                <tr>
                  <th className="p-3.5 whitespace-nowrap">Acronym</th>
                  <th className="p-3.5">Agency Name</th>
                  <th className="p-3.5 whitespace-nowrap">Category</th>
                  <th className="p-3.5 whitespace-nowrap">Status</th>
                  <th className="p-3.5 whitespace-nowrap">Vetted Score</th>
                  <th className="p-3.5 whitespace-nowrap">Jobs Available</th>
                  <th className="hidden p-3.5 whitespace-nowrap xl:table-cell">Subscribers</th>
                  <th className="hidden p-3.5 whitespace-nowrap 2xl:table-cell">Last Updated</th>
                  <th className={`p-3 md:p-3.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-foreground">
                {pageSlice(agencies, page, 25).map((agency) => (
                  <tr
                    key={agency.id}
                    onClick={() => setSelectedAgency(agency)}
                    className="hover:bg-muted/40 cursor-pointer transition-colors group"
                  >
                    <td className="p-3.5 font-mono font-bold text-primary whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedAgency(agency);
                        }}
                        className="font-mono font-bold text-primary group-hover:underline hover:underline text-left cursor-pointer"
                      >
                        {agency.acronym}
                      </button>
                      {(agency.logo_needs_dark_chip || agency.logo_is_wide) && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {agency.logo_needs_dark_chip && (
                            <span className="inline-block rounded bg-[#0a5c38]/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-[#0a5c38] dark:text-[#3fb68e]">
                              Dark Chip
                            </span>
                          )}
                          {agency.logo_is_wide && (
                            <span className="inline-block rounded bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground border border-border">
                              Wide
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5 font-semibold text-foreground max-w-[160px] sm:max-w-xs truncate font-sans">
                      {agency.name}
                    </td>
                    <td className="p-3.5 font-sans text-muted-foreground whitespace-nowrap">{agency.category}</td>
                    <td className="p-3.5 font-sans whitespace-nowrap">
                      {agency.is_active ? (
                        <span className="inline-flex items-center gap-1 text-[#0a5c38] dark:text-[#3fb68e] bg-[#0a5c38]/10 border border-[#0a5c38]/30 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold uppercase tracking-wider font-sans">
                          <CheckCircle className="h-3 w-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-muted-foreground bg-[color:var(--closed)]/10 border border-[color:var(--closed)]/20 px-2.5 py-0.5 rounded-[6px] text-[11px] font-semibold uppercase tracking-wider font-sans">
                          <XCircle className="h-3 w-3" /> Inactive
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 font-mono whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded-[6px] bg-muted text-foreground border border-border font-bold">
                        {agency.vetted_score != null ? `${agency.vetted_score}/100` : "-"}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-foreground font-semibold whitespace-nowrap">
                      {agency.alert_count ?? agency.portal_count ?? 0}
                    </td>
                    <td className="hidden p-3.5 font-mono text-muted-foreground font-semibold whitespace-nowrap xl:table-cell">
                      {agency.subscriber_count ?? 0}
                    </td>
                    <td className="hidden p-3.5 font-mono text-muted-foreground whitespace-nowrap 2xl:table-cell">
                      {safeFormatDate(agency.updated_at || agency.created_at, "-")}
                    </td>
                    <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHistoryAgency(agency);
                          }}
                          title="Version History"
                          aria-label={`Version history for ${agency.name}`}
                          className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] shrink-0 items-center justify-center p-1.5 rounded border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
                        >
                          <History className="h-4 w-4 shrink-0" />
                        </button>
                        {canWriteAgencies && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAgency(agency);
                          }}
                          className="inline-flex min-h-[44px] sm:min-h-[32px] items-center justify-center px-3 sm:px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-[11px] font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </AdminTableScrollContainer>
          <div className="px-4 pb-4"><Pagination label="Domain verifications pagination" itemLabel="verifications" page={verificationsPage} total={verifications.length} pageSize={25} onPageChange={setVerificationsPage} /></div>
          <div className="px-4 pb-4"><Pagination label="Agencies pagination" itemLabel="agencies" page={page} total={agencies.length} pageSize={25} onPageChange={setPage} disabled={loading} /></div>
        </div>
      )}

      {/* Add Agency Modal */}
      {isCreateModalOpen && canWriteAgencies && (
        <AgencyFormModal
          agency={null}
          onClose={() => setIsCreateModalOpen(false)}
          onSuccess={() => {
            setIsCreateModalOpen(false);
            loadAgencies();
            void loadDomainVerifications();
          }}
        />
      )}

      {/* Row Click Detail & Edit View Drawer/Modal */}
      {selectedAgency && canWriteAgencies && (
        <AgencyFormModal
          agency={selectedAgency}
          onClose={() => setSelectedAgency(null)}
          onSuccess={() => {
            setSelectedAgency(null);
            loadAgencies();
            void loadDomainVerifications();
          }}
          onDeactivateRequest={
            canDeleteAgencies ? () => setDeactivatingAgency(selectedAgency) : undefined
          }
        />
      )}

      {/* Deactivation Confirmation Dialog */}
      {deactivatingAgency && (
        <ConfirmDialog
          title="Confirm Agency Deactivation"
          description={`This will hide ${deactivatingAgency.name} from the public site. You can reactivate it anytime by editing the agency.`}
          confirmLabel="Confirm Deactivate"
          onConfirm={confirmDeactivate}
          onClose={() => setDeactivatingAgency(null)}
        />
      )}

      {/* Domain Rejection / Revocation Reason Modal */}
      <AccessibleModal
        isOpen={Boolean(domainReasonModal)}
        onClose={() => {
          if (reviewingId !== null) return;
          setDomainReasonModal(null);
          setDomainReasonInput("");
          setDomainReasonError("");
        }}
        title={
          domainReasonModal?.decision === "revoked"
            ? "Revoke Approved Official Domain"
            : "Reject Domain Verification Request"
        }
        description={
          domainReasonModal
            ? `Record a clear audit reason before marking ${domainReasonModal.verification.domain} as ${domainReasonModal.decision}.`
            : undefined
        }
        maxWidth="max-w-md"
      >
        {domainReasonModal && (
          <form onSubmit={handleConfirmDomainReason} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="domain-decision-reason"
                className="block text-xs font-semibold text-foreground"
              >
                Audit reason ({domainReasonModal.decision})
              </label>
              <textarea
                id="domain-decision-reason"
                rows={3}
                value={domainReasonInput}
                onChange={(e) => {
                  setDomainReasonInput(e.target.value);
                  if (domainReasonError) setDomainReasonError("");
                }}
                placeholder={
                  domainReasonModal.decision === "revoked"
                    ? "e.g. Official agency moved to a new .gov.ng portal or domain expired."
                    : "e.g. Domain ownership could not be verified on the official agency website."
                }
                aria-invalid={Boolean(domainReasonError)}
                aria-describedby={domainReasonError ? "domain-decision-reason-error" : undefined}
                className="w-full px-3 py-2 bg-background border border-border rounded-[8px] text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
              {domainReasonError && (
                <p id="domain-decision-reason-error" role="alert" className="text-xs text-destructive">
                  {domainReasonError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={reviewingId !== null}
                onClick={() => {
                  setDomainReasonModal(null);
                  setDomainReasonInput("");
                  setDomainReasonError("");
                }}
                className="min-h-[44px] px-4 py-2 border border-border rounded-[8px] hover:bg-muted text-muted-foreground text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reviewingId !== null}
                className="min-h-[44px] px-5 py-2 bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold rounded-[8px] text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {reviewingId !== null ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : domainReasonModal.decision === "revoked" ? (
                  "Confirm Revoke"
                ) : (
                  "Confirm Reject"
                )}
              </button>
            </div>
          </form>
        )}
      </AccessibleModal>

      {stepUpState && (
        <StepUpModal
          isOpen={stepUpState.open}
          mfaEnabled={stepUpState.mfaEnabled}
          actionLabel={stepUpState.actionLabel}
          onClose={() => setStepUpState(null)}
          onVerified={stepUpState.retry}
        />
      )}

      {historyAgency && (
        <ContentHistoryModal
          isOpen={Boolean(historyAgency)}
          entityType="agency"
          entityId={historyAgency.id}
          entityLabel={historyAgency.name}
          onClose={() => setHistoryAgency(null)}
          onRestored={() => void loadAgencies()}
        />
      )}
      </>
      )}
    </div>
  );
}

// ─── Agency Form & Detail Modal ──────────────────────────────────

// The admin API stores official_domains as a JSON array string, e.g.
// '["customs.gov.ng", "updates.customs.gov.ng"]'. Older responses may
// carry fragments of that string, so normalize any shape into clean domains.
function parseOfficialDomains(value: string[] | string | undefined): string[] {
  const clean = (d: string) => {
    let s = d.trim();
    while (s.startsWith("[") || s.startsWith('"')) s = s.slice(1);
    while (s.endsWith("]") || s.endsWith('"')) s = s.slice(0, -1);
    return s.trim();
  };
  if (Array.isArray(value)) {
    // Re-join first: a JSON array string split on commas comes back as
    // fragments like '["customs.gov.ng"' and '"updates.customs.gov.ng"]'.
    const joined = value.join(",");
    try {
      const parsed = JSON.parse(joined);
      if (Array.isArray(parsed)) return parsed.map((d) => clean(String(d))).filter(Boolean);
    } catch {
      // fall through to treating the entries as comma-separated text
    }
    return value.flatMap((d) => String(d).split(",")).map(clean).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((d) => clean(String(d))).filter(Boolean);
      } catch {
        // fall through to the comma split below
      }
    }
    return trimmed.split(",").map(clean).filter(Boolean);
  }
  return [];
}

function AgencyFormModal({
  agency,
  onClose,
  onSuccess,
  onDeactivateRequest,
}: {
  agency: AdminAgency | null;
  onClose: () => void;
  onSuccess: () => void;
  onDeactivateRequest?: () => void;
}) {
  const [name, setName] = useState(agency?.name || "");
  const [acronym, setAcronym] = useState(agency?.acronym || "");
  const [slug, setSlug] = useState(agency?.slug || "");
  const [category, setCategory] = useState(agency?.category || "Security and Law Enforcement");
  const [domainsText, setDomainsText] = useState(() => parseOfficialDomains(agency?.official_domains).join(", "));
  const [portalUrl, setPortalUrl] = useState(agency?.portal_url || "");
  const [logoUrl, setLogoUrl] = useState(agency?.logo_url || "");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoNeedsDarkChip, setLogoNeedsDarkChip] = useState<boolean>(
    agency ? Boolean(agency.logo_needs_dark_chip) : false,
  );
  const [logoIsWide, setLogoIsWide] = useState<boolean>(
    agency ? Boolean(agency.logo_is_wide) : false,
  );
  const [vettedScore, setVettedScore] = useState(agency?.vetted_score ?? 85);
  const [description, setDescription] = useState(agency?.description || "");
  const [isActive, setIsActive] = useState(agency?.is_active ?? true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState("");
  const AGENCY_STEPS = [
    { id: "identity", label: "Identity" },
    { id: "website", label: "Website and logo" },
    { id: "review", label: "Review" },
  ];
  const validateStep = (target: number): string => {
    if (target === 0) {
      if (!name.trim() || !acronym.trim()) return "Name and acronym are required.";
      if (Number(vettedScore) < 0 || Number(vettedScore) > 100) return "Vetted score must be between 0 and 100.";
    }
    if (target === 1 && portalUrl.trim()) {
      try { new URL(portalUrl.trim()); } catch { return "Portal URL is not a valid URL."; }
    }
    return "";
  };
  const goNext = () => {
    const error = validateStep(step);
    if (error) { setStepError(error); toast.error(error); return; }
    setStepError("");
    setStep((value) => Math.min(2, value + 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 2) { goNext(); return; }
    const firstError = [0, 1].map((target) => ({ target, error: validateStep(target) })).find((item) => item.error);
    if (firstError) {
      setStep(firstError.target);
      setStepError(firstError.error);
      toast.error(firstError.error);
      return;
    }

    setSaving(true);
    setSaveError("");
    const payload = {
      name: name.trim(),
      acronym: acronym.trim(),
    slug: slug.trim(),
      category,
      official_domains: parseOfficialDomains(domainsText),
      logo_url: logoUrl.trim(),
      logo_data_url: logoDataUrl || undefined,
      logo_needs_dark_chip: logoNeedsDarkChip,
      logo_is_wide: logoIsWide,
      vetted_score: Number(vettedScore),
      description: description.trim(),
      is_active: isActive,
      portal_url: portalUrl.trim(),
    };

    try {
      if (agency) {
        await adminApi.updateAgency(agency.id, payload);
        toast.success(`Agency '${acronym}' updated successfully.`);
      } else {
        await adminApi.createAgency(payload);
        toast.success(`Agency '${acronym}' created successfully.`);
      }
      onSuccess();
    } catch (err: any) {
      const message = err?.data?.error || err?.message || "Failed to save agency.";
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title={agency ? `Edit Agency: ${agency.acronym}` : "Create New Agency"}
      description="Configure official recruitment agency details and registered official domains."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4 font-sans text-xs pt-1">
        <FormSteps steps={AGENCY_STEPS} currentStep={step} onStepChange={(next) => { setStep(next); setStepError(""); }} />
        {stepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{stepError}</p>}
        {step === 0 && (<>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block font-sans text-muted-foreground font-semibold">Agency Name *</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Nigeria Customs Service"
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground focus:outline-none focus:border-primary font-sans"
              required
            />
          </div>

          <div className="space-y-1">
            <label className="block font-sans text-muted-foreground font-semibold">Acronym *</label>
            <input
              type="text"
              value={acronym}
              onChange={(e) => setAcronym(e.target.value)}
              placeholder="e.g. NCS"
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-mono focus:outline-none focus:border-primary"
              required
            />
          </div>
        </div>

        <div className="space-y-1">
      <label className="block font-sans text-muted-foreground font-semibold">Slug</label>
      <input
        type="text"
        value={slug}
        onChange={(e) => setSlug(e.target.value)}
        placeholder="ncs"
        className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-mono focus:outline-none focus:border-primary"
      />
    </div>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block font-sans text-muted-foreground font-semibold">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-sans focus:outline-none focus:border-primary"
            >
              {AGENCY_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
              {category && !AGENCY_CATEGORIES.includes(category as any) && (
                <option value={category}>{category}</option>
              )}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-sans text-muted-foreground font-semibold">Vetted Score (0–100)</label>
            <input
              type="number"
              min={0}
              max={100}
              value={vettedScore}
              onChange={(e) => setVettedScore(Number(e.target.value))}
              className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-mono focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="space-y-1">
      <label className="block font-sans text-muted-foreground font-semibold">Description</label>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={3}
        placeholder="What this agency does"
        className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground focus:outline-none focus:border-primary font-sans"
      />
    </div>

        </>)}
        {step === 1 && (<>
    <ImageUpload
      kind="logo"
      label="Agency logo / crest"
      currentUrl={agency?.logo_url}
      onChange={setLogoDataUrl}
      hint="Genuine official logo from the organisation's official website only, never a random image. Automatically optimised to max 320px and stored in the database."
    />

    <div className="rounded-[8px] border border-border bg-muted/30 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-sans text-xs font-semibold text-foreground">
            Logo Appearance Hints
          </p>
          <p className="text-[11px] text-muted-foreground font-sans">
            Stored in database for public cards and detail headers. Database is the only source.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <AgencyLogo
            short={acronym || slug || "ORG"}
            name={name || acronym || "Organisation"}
            url={logoDataUrl || logoUrl}
            logoNeedsDarkChip={logoNeedsDarkChip}
            logoIsWide={logoIsWide}
            size={40}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
        <label className="flex items-start gap-2 rounded-[6px] border border-border bg-background px-2.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={logoNeedsDarkChip}
            onChange={(e) => setLogoNeedsDarkChip(e.target.checked)}
            className="mt-0.5 rounded border-border accent-primary"
          />
          <span>
            <span className="block font-sans font-semibold text-foreground">
              Dark emerald background chip
            </span>
            <span className="block text-[10px] text-muted-foreground font-sans">
              Use `#0a5c38` tile backing for white/light crests (e.g. NSCDC, FMOE, NUC).
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2 rounded-[6px] border border-border bg-background px-2.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={logoIsWide}
            onChange={(e) => setLogoIsWide(e.target.checked)}
            className="mt-0.5 rounded border-border accent-primary"
          />
          <span>
            <span className="block font-sans font-semibold text-foreground">
              Wide horizontal wordmark
            </span>
            <span className="block text-[10px] text-muted-foreground font-sans">
              Give wide banner logos up to 3.8× horizontal tile room (e.g. WFP, FPE, AUN).
            </span>
          </span>
        </label>
      </div>
    </div>

    {!logoDataUrl && agencyLogoIsInitialsFallback(acronym, logoUrl) && (
      <p
        role="alert"
        className="rounded-[6px] bg-amber-500/10 border border-amber-500/40 px-3 py-2 text-amber-700 dark:text-amber-400 font-sans"
      >
        Logo warning: this agency has no official logo yet, so the site
        shows a generic initials tile. Initials are a temporary fallback
        only, get the genuine logo from the organisation's official
        website and upload it here before publishing its listings.
      </p>
    )}

    <div className="space-y-1">
      <label className="block font-sans text-muted-foreground font-semibold">Portal URL</label>
      <input
        type="url"
        value={portalUrl}
        onChange={(e) => setPortalUrl(e.target.value)}
        placeholder="https://example.gov.ng/"
        className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-mono focus:outline-none focus:border-primary"
      />
      <p className="text-[10px] text-muted-foreground font-sans">
        The agency's official portal address. Saved in the portals table, where the public
        directory reads it from, including for agencies that have no portal yet.
      </p>
    </div>


        <div className="space-y-1">
      <label className="block font-sans text-muted-foreground font-semibold">Official Domains (Approved / Submit New)</label>
      <input
        type="text"
        value={domainsText}
        onChange={(e) => setDomainsText(e.target.value)}
        placeholder="customs.gov.ng, updates.customs.gov.ng"
        className="w-full px-3 py-2 bg-background border border-border rounded-[6px] text-foreground font-mono focus:outline-none focus:border-primary"
      />
      <p className="text-[10px] text-muted-foreground font-sans">
        New domains entered here are queued as <strong>pending</strong> in the Independent Domain Verification Queue and are not active until approved by an authorized administrator.
      </p>
    </div>

    <div className="flex items-center gap-2.5 pt-1">
      <input
        id="agency-is-active"
        type="checkbox"
        checked={isActive}
        onChange={(e) => setIsActive(e.target.checked)}
        className="size-4 rounded accent-[#0a5c38]"
      />
      <label htmlFor="agency-is-active" className="font-semibold text-foreground cursor-pointer font-sans">
        Active on public directory (uncheck to hide; re-check to reactivate)
      </label>
    </div>

        </>)}
        {step === 2 && (
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div><dt className="font-semibold text-muted-foreground">Name</dt><dd>{name || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Acronym</dt><dd>{acronym || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Slug</dt><dd>{slug || "Generated on save"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Category</dt><dd>{category}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Portal</dt><dd className="break-all">{portalUrl || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Official domains</dt><dd className="break-all">{domainsText || "None entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Logo</dt><dd>{logoDataUrl ? "New logo attached" : logoUrl ? "Existing logo kept" : "No official logo yet"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Public directory</dt><dd>{isActive ? "Active" : "Hidden"}</dd></div>
          </dl>
        )}
    {saveError && (
      <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive font-sans">
        {saveError}
      </p>
    )}

    {/* Action Buttons */}
        <div className="pt-3 border-t border-border flex items-center justify-between">
          {agency && agency.is_active && onDeactivateRequest ? (
            <button
              type="button"
              onClick={onDeactivateRequest}
              className="px-3 py-1.5 rounded-[6px] font-semibold flex items-center gap-1 transition-colors cursor-pointer text-xs font-sans bg-destructive/10 text-destructive hover:bg-destructive/20"
            >
              <XCircle className="h-3.5 w-3.5" />
              <span>Deactivate Agency</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2 font-sans">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-muted hover:bg-muted/80 text-foreground rounded-[6px] font-semibold cursor-pointer text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
        <FormStepFooter currentStep={step} totalSteps={AGENCY_STEPS.length} onBack={() => { setStep((value) => Math.max(0, value - 1)); setStepError(""); }} onNext={goNext} submitLabel="Save Agency" submitting={saving} />
      </form>
    </AccessibleModal>
  );
}
