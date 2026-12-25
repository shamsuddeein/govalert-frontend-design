import { useCallback, useEffect, useState } from "react";
import {
  Search,
  Plus,
  History,
  Pencil,
  ExternalLink,
  CheckCircle2,
  XCircle,
  Loader2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { adminApi, getAdminUser, type AdminAgency, type AdminStatusHub } from "../../lib/adminApi";
import { AccessibleModal } from "../AccessibleModal";
import { ConfirmDialog } from "./ConfirmDialog";
import { ContentHistoryModal } from "./ContentHistoryModal";
import { ImageUpload } from "./ImageUpload";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "./AdminTableWrapper";

interface StatusHubsPanelProps {
  agencies: AdminAgency[];
}

export function StatusHubsPanel({ agencies }: StatusHubsPanelProps) {
  const currentStaff = getAdminUser();
  const perms = new Set(currentStaff?.permissions || []);
  const isSuper = currentStaff?.role === "super_admin";
  const canWriteAgencies = isSuper || perms.has("agencies:write");
  const canDeleteAgencies = isSuper || perms.has("agencies:delete");
  const [hubs, setHubs] = useState<AdminStatusHub[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [editingHub, setEditingHub] = useState<AdminStatusHub | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [historyHub, setHistoryHub] = useState<AdminStatusHub | null>(null);
  const [deactivatingHub, setDeactivatingHub] = useState<AdminStatusHub | null>(null);

  const loadHubs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getStatusHubs({
        search: search.trim() || undefined,
        status: statusFilter,
      });
      setHubs(res.results || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load status hubs.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    void loadHubs();
  }, [statusFilter]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void loadHubs();
  };

  const confirmDeactivate = async () => {
    if (!deactivatingHub) return;
    try {
      await adminApi.deactivateStatusHub(deactivatingHub.id);
      toast.success(`Status hub '${deactivatingHub.agency_slug}' deactivated.`);
      setDeactivatingHub(null);
      if (editingHub?.id === deactivatingHub.id) setEditingHub(null);
      await loadHubs();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to deactivate status hub.";
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 bg-card p-3.5 rounded-[8px] border border-border">
        <form onSubmit={handleSearch} className="relative w-full md:w-80 font-sans">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search slug, headline, or SEO title..."
            className="pl-9 pr-4 h-[44px] w-full bg-card border border-border rounded-[6px] text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary font-sans"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter status hubs"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "active" | "inactive")}
            className="h-[44px] px-3 bg-card border border-border rounded-[6px] text-xs font-medium text-foreground outline-none cursor-pointer focus:border-primary"
          >
            <option value="all">All Hubs</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          {canWriteAgencies && (
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="min-h-[44px] px-4 py-2 bg-[#0a5c38] hover:bg-[#0f7a4a] dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 text-white dark:text-[#0c1015] font-sans font-semibold text-xs rounded-[6px] flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Add Status Hub</span>
          </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground space-y-2">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <span className="text-xs">Loading agency &amp; candidate status hubs...</span>
        </div>
      ) : hubs.length === 0 ? (
        <div className="bg-card border border-border rounded-[8px] p-12 text-center">
          <p className="text-sm font-semibold text-foreground">No status hubs match your filters</p>
          <p className="text-xs text-muted-foreground mt-1">
            Create or edit a checked agency or candidate status hub to control public /agencies/&lt;slug&gt; pages without code deploys.
          </p>
        </div>
      ) : (
        <AdminTableScrollContainer>
          <table className="w-full min-w-[820px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground uppercase tracking-wider text-[10px]">
                <th className="p-3.5 whitespace-nowrap">Slug</th>
                <th className="p-3.5">Headline</th>
                <th className="p-3.5 whitespace-nowrap">Portal Status</th>
                <th className="p-3.5 whitespace-nowrap">Checked Date</th>
                <th className="p-3.5 whitespace-nowrap">FAQs / Guides</th>
                <th className={`p-3 md:p-3.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-foreground">
              {hubs.map((hub) => (
                <tr
                  key={hub.id}
                  onClick={() => canWriteAgencies && setEditingHub(hub)}
                  className={canWriteAgencies ? "hover:bg-muted/40 cursor-pointer transition-colors" : "hover:bg-muted/20 transition-colors"}
                >
                  <td className="p-3.5 whitespace-nowrap">
                    <div className="font-mono font-bold text-primary">/{hub.agency_slug}</div>
                    {hub.agency_acronym && (
                      <div className="text-[10px] text-muted-foreground">{hub.agency_acronym}</div>
                    )}
                  </td>
                  <td className="p-3.5 max-w-xs">
                    <div className="font-semibold text-foreground truncate">{hub.headline}</div>
                    {hub.seo_title && (
                      <div className="text-[11px] text-muted-foreground truncate">
                        SEO: {hub.seo_title}
                      </div>
                    )}
                  </td>
                  <td className="p-3.5 whitespace-nowrap">
                    <div className="flex flex-wrap gap-1">
                      {!hub.is_active ? (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground border border-border">
                          <XCircle className="h-3 w-3" /> Inactive
                        </span>
                      ) : hub.applications_open ? (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#0a5c38]/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#0a5c38] dark:text-[#3fb68e]">
                          <CheckCircle2 className="h-3 w-3" /> Open
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[6px] bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                          Closed
                        </span>
                      )}
                      {hub.candidate_hub && (
                        <span className="inline-flex items-center rounded-[6px] bg-blue-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-blue-700 dark:text-blue-300">
                          Candidate Hub
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3.5 whitespace-nowrap font-mono text-muted-foreground">
                    <div>{hub.checked_date}</div>
                    <div className="text-[10px]">{hub.checked_label}</div>
                  </td>
                  <td className="p-3.5 whitespace-nowrap font-mono text-muted-foreground">
                    {hub.faqs.length} {hub.faqs.length === 1 ? "FAQ" : "FAQs"} · {hub.guide_links.length} {hub.guide_links.length === 1 ? "guide" : "guides"}
                  </td>
                  <td className={`p-2.5 md:p-3.5 text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                    <div className="inline-flex items-center gap-1.5">
                      <a
                        href={`/agencies/${hub.agency_slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title={`View /agencies/${hub.agency_slug}`}
                        aria-label={`View public status hub /agencies/${hub.agency_slug}`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 rounded border border-border bg-background hover:bg-muted text-foreground"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHistoryHub(hub);
                        }}
                        title="Version History"
                        aria-label={`Version history for ${hub.agency_slug} status hub`}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 rounded border border-border bg-background hover:bg-muted text-foreground cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                      </button>
                      {canWriteAgencies && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingHub(hub);
                        }}
                        className="inline-flex min-h-[44px] sm:min-h-[32px] items-center gap-1 px-3 sm:px-2.5 py-1 rounded border border-border bg-background hover:bg-muted text-foreground text-xs sm:text-[11px] font-semibold cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit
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

      {(isCreating || editingHub) && canWriteAgencies && (
        <StatusHubFormModal
          hub={editingHub}
          agencies={agencies}
          onClose={() => {
            setIsCreating(false);
            setEditingHub(null);
          }}
          onSuccess={() => {
            setIsCreating(false);
            setEditingHub(null);
            void loadHubs();
          }}
          onDeactivateRequest={
            editingHub && editingHub.is_active && canDeleteAgencies
              ? () => setDeactivatingHub(editingHub)
              : undefined
          }
        />
      )}

      {deactivatingHub && (
        <ConfirmDialog
          title="Deactivate Status Hub?"
          description={`Deactivating /agencies/${deactivatingHub.agency_slug} hides checked status blocks on the public agency page without falling back to old code copy.`}
          confirmLabel="Deactivate Hub"
          variant="destructive"
          onConfirm={confirmDeactivate}
          onClose={() => setDeactivatingHub(null)}
        />
      )}

      {historyHub && (
        <ContentHistoryModal
          isOpen={Boolean(historyHub)}
          entityType="agency_status_hub"
          entityId={historyHub.id}
          entityLabel={`Status Hub: /agencies/${historyHub.agency_slug}`}
          onClose={() => setHistoryHub(null)}
          onRestored={() => void loadHubs()}
        />
      )}
    </div>
  );
}

function StatusHubFormModal({
  hub,
  agencies,
  onClose,
  onSuccess,
  onDeactivateRequest,
}: {
  hub: AdminStatusHub | null;
  agencies: AdminAgency[];
  onClose: () => void;
  onSuccess: () => void;
  onDeactivateRequest?: () => void;
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<"status" | "links" | "seo">("status");

  const [agencySlug, setAgencySlug] = useState(hub?.agency_slug || "");
  const [checkedDate, setCheckedDate] = useState(hub?.checked_date || todayIso);
  const [checkedLabel, setCheckedLabel] = useState(hub?.checked_label || `Checked ${todayIso}`);
  const [statusHeading, setStatusHeading] = useState(hub?.status_heading || "");
  const [headline, setHeadline] = useState(hub?.headline || "");
  const [summary, setSummary] = useState(hub?.summary || "");
  const [lastExercise, setLastExercise] = useState(hub?.last_exercise || "");
  const [applicationsOpen, setApplicationsOpen] = useState(hub?.applications_open ?? false);
  const [candidateHub, setCandidateHub] = useState(hub?.candidate_hub ?? false);
  const [isActive, setIsActive] = useState(hub?.is_active ?? true);

  const [officialPortalLabel, setOfficialPortalLabel] = useState(hub?.official_portal_label || "");
  const [officialPortalUrl, setOfficialPortalUrl] = useState(hub?.official_portal_url || "");
  const [howToCheck, setHowToCheck] = useState(hub?.how_to_check || "");
  const [warning, setWarning] = useState(hub?.warning || "");
  const [nextStep, setNextStep] = useState(hub?.next_step || "");
  const [feeAnswer, setFeeAnswer] = useState(hub?.fee_answer || "");

  const [candidateAlertHeading, setCandidateAlertHeading] = useState(hub?.candidate_alert_heading || "");
  const [candidateAlertText, setCandidateAlertText] = useState(hub?.candidate_alert_text || "");
  const [portalSafetyText, setPortalSafetyText] = useState(hub?.portal_safety_text || "");
  const [closingSafetyText, setClosingSafetyText] = useState(hub?.closing_safety_text || "");

  const [seoTitle, setSeoTitle] = useState(hub?.seo_title || "");
  const [seoDescription, setSeoDescription] = useState(hub?.seo_description || "");
  const [coverImage, setCoverImage] = useState(hub?.cover_image || "");
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [coverAlt, setCoverAlt] = useState(hub?.cover_alt || "");

  const [keyDates, setKeyDates] = useState<Array<{ label: string; value: string; note?: string }>>(
    hub?.key_dates || [],
  );
  const [fees, setFees] = useState<Array<{ label: string; value: string }>>(hub?.fees || []);
  const [officialLinks, setOfficialLinks] = useState<Array<{ label: string; url: string; note: string }>>(
    hub?.official_links || [],
  );
  const [guideLinks, setGuideLinks] = useState<Array<{ slug: string; label: string }>>(
    hub?.guide_links || [],
  );
  const [steps, setSteps] = useState<string[]>(hub?.steps || []);
  const [faqs, setFaqs] = useState<Array<{ question: string; answer: string }>>(hub?.faqs || []);
  const [relatedSlugsText, setRelatedSlugsText] = useState((hub?.related_slugs || []).join(", "));

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      agency_slug: agencySlug.trim().toLowerCase(),
      checked_date: checkedDate.trim(),
      checked_label: checkedLabel.trim(),
      status_heading: statusHeading.trim(),
      headline: headline.trim(),
      summary: summary.trim(),
      last_exercise: lastExercise.trim(),
      applications_open: applicationsOpen,
      candidate_hub: candidateHub,
      is_active: isActive,
      official_portal_label: officialPortalLabel.trim(),
      official_portal_url: officialPortalUrl.trim(),
      how_to_check: howToCheck.trim(),
      warning: warning.trim(),
      next_step: nextStep.trim(),
      fee_answer: feeAnswer.trim(),
      candidate_alert_heading: candidateAlertHeading.trim(),
      candidate_alert_text: candidateAlertText.trim(),
      portal_safety_text: portalSafetyText.trim(),
      closing_safety_text: closingSafetyText.trim(),
      seo_title: seoTitle.trim(),
      seo_description: seoDescription.trim(),
      cover_image: coverImage.trim(),
      cover_data_url: coverDataUrl || undefined,
      cover_alt: coverAlt.trim(),
      key_dates: keyDates.filter((d) => d.label.trim() && d.value.trim()),
      fees: fees.filter((f) => f.label.trim() && f.value.trim()),
      official_links: officialLinks.filter((l) => l.label.trim() && l.url.trim()),
      guide_links: guideLinks.filter((g) => g.slug.trim() && g.label.trim()),
      steps: steps.map((s) => s.trim()).filter(Boolean),
      faqs: faqs.filter((f) => f.question.trim() && f.answer.trim()),
      related_slugs: relatedSlugsText
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    };

    try {
      if (hub) {
        await adminApi.updateStatusHub(hub.id, payload);
        toast.success(`Status hub '/agencies/${payload.agency_slug}' updated.`);
      } else {
        await adminApi.createStatusHub(payload);
        toast.success(`Status hub '/agencies/${payload.agency_slug}' created.`);
      }
      onSuccess();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "data" in err && (err as { data?: { error?: string } }).data?.error
          ? String((err as { data: { error: string } }).data.error)
          : err && typeof err === "object" && "message" in err
            ? String((err as { message: unknown }).message)
            : "Failed to save status hub.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AccessibleModal
      isOpen={true}
      onClose={onClose}
      title={hub ? `Edit Status Hub: /agencies/${hub.agency_slug}` : "Create Status Hub"}
      description="Manage live status copy, dates, official links, guides, FAQs, and SEO metadata for public agency/candidate hubs."
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 font-sans text-xs pt-1">
        <div className="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
          {([
            ["status", "Status, Dates & Fees"],
            ["links", "Official Links, Guides & Safety"],
            ["seo", `FAQs (${faqs.length}) & SEO`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-[6px] font-semibold cursor-pointer border ${
                tab === key
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-muted/40 text-muted-foreground border-border hover:text-foreground"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "status" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Agency Slug *</label>
                <input
                  type="text"
                  list="status-hub-agency-slugs"
                  value={agencySlug}
                  onChange={(e) => setAgencySlug(e.target.value)}
                  disabled={Boolean(hub)}
                  placeholder="e.g. nysc, inec, kaduna-subeb"
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] font-mono disabled:opacity-60"
                  required
                />
                <datalist id="status-hub-agency-slugs">
                  {agencies.map((a) => (
                    <option key={a.id} value={a.slug}>
                      {a.acronym} — {a.name}
                    </option>
                  ))}
                </datalist>
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Checked Date (ISO) *</label>
                <input
                  type="date"
                  value={checkedDate}
                  onChange={(e) => setCheckedDate(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] font-mono"
                  required
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Checked Label *</label>
                <input
                  type="text"
                  value={checkedLabel}
                  onChange={(e) => setCheckedLabel(e.target.value)}
                  placeholder="Checked 20 Dec 2026"
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <label className="flex items-center gap-2 rounded-[6px] border border-border p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applicationsOpen}
                  onChange={(e) => setApplicationsOpen(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-semibold">Applications currently open</span>
              </label>
              <label className="flex items-center gap-2 rounded-[6px] border border-border p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={candidateHub}
                  onChange={(e) => setCandidateHub(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-semibold">Candidate Hub (NYSC/JAMB)</span>
              </label>
              <label className="flex items-center gap-2 rounded-[6px] border border-border p-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-primary"
                />
                <span className="font-semibold">Published on public hub</span>
              </label>
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Status Section Heading</label>
              <input
                type="text"
                value={statusHeading}
                onChange={(e) => setStatusHeading(e.target.value)}
                placeholder="Optional override heading, e.g. JAMB portal status: UTME and CAPS"
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Headline *</label>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="e.g. INEC is not recruiting right now."
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Summary *</label>
              <textarea
                rows={3}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Last Checked Exercise</label>
              <textarea
                rows={2}
                value={lastExercise}
                onChange={(e) => setLastExercise(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Fee Answer Override</label>
              <input
                type="text"
                value={feeAnswer}
                onChange={(e) => setFeeAnswer(e.target.value)}
                placeholder="Optional verified fee answer for NDA / JAMB / NYSC / UN agencies"
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            {/* Key Dates Repeater */}
            <div className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Key Dates Grid ({keyDates.length})</span>
                <button
                  type="button"
                  onClick={() => setKeyDates([...keyDates, { label: "", value: "", note: "" }])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Key Date
                </button>
              </div>
              {keyDates.map((d, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-7 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Label"
                    value={d.label}
                    onChange={(e) =>
                      setKeyDates(keyDates.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                  <input
                    type="text"
                    placeholder="Value"
                    value={d.value}
                    onChange={(e) =>
                      setKeyDates(keyDates.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                  <input
                    type="text"
                    placeholder="Note (optional)"
                    value={d.note || ""}
                    onChange={(e) =>
                      setKeyDates(keyDates.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                  <button
                    type="button"
                    onClick={() => setKeyDates(keyDates.filter((_, i) => i !== idx))}
                    aria-label="Remove key date"
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center p-1.5 text-destructive hover:bg-destructive/10 rounded justify-self-end cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Fees Repeater */}
            <div className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Fees Table ({fees.length})</span>
                <button
                  type="button"
                  onClick={() => setFees([...fees, { label: "", value: "" }])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Fee Row
                </button>
              </div>
              {fees.map((f, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Item"
                    value={f.label}
                    onChange={(e) =>
                      setFees(fees.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    className="sm:col-span-2 min-w-0 px-2.5 py-2 sm:py-1.5 bg-background border border-border rounded"
                  />
                  <input
                    type="text"
                    placeholder="Amount / Free"
                    value={f.value}
                    onChange={(e) =>
                      setFees(fees.map((x, i) => (i === idx ? { ...x, value: e.target.value } : x)))
                    }
                    className="sm:col-span-2 min-w-0 px-2.5 py-2 sm:py-1.5 bg-background border border-border rounded"
                  />
                  <button
                    type="button"
                    onClick={() => setFees(fees.filter((_, i) => i !== idx))}
                    aria-label="Remove fee row"
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center p-1.5 text-destructive hover:bg-destructive/10 rounded justify-self-end cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Steps Repeater */}
            <div className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">What To Do Steps ({steps.length})</span>
                <button
                  type="button"
                  onClick={() => setSteps([...steps, ""])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Step
                </button>
              </div>
              {steps.map((s, idx) => (
                <div key={idx} className="flex gap-2 items-center">
                  <span className="font-mono text-muted-foreground w-5 shrink-0">{idx + 1}.</span>
                  <input
                    type="text"
                    value={s}
                    onChange={(e) => setSteps(steps.map((x, i) => (i === idx ? e.target.value : x)))}
                    className="min-w-0 flex-1 px-2.5 py-2 sm:py-1.5 bg-background border border-border rounded"
                  />
                  <button
                    type="button"
                    onClick={() => setSteps(steps.filter((_, i) => i !== idx))}
                    aria-label="Remove step"
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center p-1.5 text-destructive hover:bg-destructive/10 rounded shrink-0 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "links" && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Official Portal Label</label>
                <input
                  type="text"
                  value={officialPortalLabel}
                  onChange={(e) => setOfficialPortalLabel(e.target.value)}
                  placeholder="e.g. customs.gov.ng"
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Official Portal URL</label>
                <input
                  type="url"
                  value={officialPortalUrl}
                  onChange={(e) => setOfficialPortalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] font-mono"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">How To Check Officially</label>
              <textarea
                rows={2}
                value={howToCheck}
                onChange={(e) => setHowToCheck(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Scam / Verification Warning</label>
              <textarea
                rows={2}
                value={warning}
                onChange={(e) => setWarning(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Next Step Guidance</label>
              <textarea
                rows={2}
                value={nextStep}
                onChange={(e) => setNextStep(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            {/* Official Links Repeater */}
            <div className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Official Links ({officialLinks.length})</span>
                <button
                  type="button"
                  onClick={() => setOfficialLinks([...officialLinks, { label: "", url: "", note: "" }])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Official Link
                </button>
              </div>
              {officialLinks.map((l, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-7 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="Label"
                    value={l.label}
                    onChange={(e) =>
                      setOfficialLinks(officialLinks.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={l.url}
                    onChange={(e) =>
                      setOfficialLinks(officialLinks.map((x, i) => (i === idx ? { ...x, url: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Short note"
                    value={l.note}
                    onChange={(e) =>
                      setOfficialLinks(officialLinks.map((x, i) => (i === idx ? { ...x, note: e.target.value } : x)))
                    }
                    className="sm:col-span-2 px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                  <button
                    type="button"
                    onClick={() => setOfficialLinks(officialLinks.filter((_, i) => i !== idx))}
                    aria-label="Remove official link"
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center p-1.5 text-destructive hover:bg-destructive/10 rounded justify-self-end cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {/* Guide Links Repeater */}
            <div className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Blog Guide Links ({guideLinks.length})</span>
                <button
                  type="button"
                  onClick={() => setGuideLinks([...guideLinks, { slug: "", label: "" }])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add Guide Link
                </button>
              </div>
              {guideLinks.map((g, idx) => (
                <div key={idx} className="grid grid-cols-1 sm:grid-cols-5 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="blog-article-slug"
                    value={g.slug}
                    onChange={(e) =>
                      setGuideLinks(guideLinks.map((x, i) => (i === idx ? { ...x, slug: e.target.value } : x)))
                    }
                    className="sm:col-span-2 min-w-0 px-2.5 py-2 sm:py-1.5 bg-background border border-border rounded font-mono"
                  />
                  <input
                    type="text"
                    placeholder="Display label"
                    value={g.label}
                    onChange={(e) =>
                      setGuideLinks(guideLinks.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x)))
                    }
                    className="sm:col-span-2 min-w-0 px-2.5 py-2 sm:py-1.5 bg-background border border-border rounded"
                  />
                  <button
                    type="button"
                    onClick={() => setGuideLinks(guideLinks.filter((_, i) => i !== idx))}
                    aria-label="Remove guide link"
                    className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[34px] sm:min-w-[34px] items-center justify-center p-1.5 text-destructive hover:bg-destructive/10 rounded justify-self-end cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-muted-foreground">Related Status Hub Slugs (comma-separated)</label>
              <input
                type="text"
                value={relatedSlugsText}
                onChange={(e) => setRelatedSlugsText(e.target.value)}
                placeholder="e.g. cdcfib, nis, nscdc, ffs"
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px] font-mono"
              />
            </div>

            <ImageUpload
              kind="cover"
              label="Hub Cover Image (optional)"
              currentUrl={coverImage}
              onChange={setCoverDataUrl}
              hint="Optional editorial hero image (1200x600 / 2:1) stored cleanly in Media Library."
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Cover Image Path / URL</label>
                <input
                  type="text"
                  value={coverImage}
                  onChange={(e) => setCoverImage(e.target.value)}
                  placeholder="/blog/...svg or /api/v1/media/..."
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px] font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-semibold text-muted-foreground">Cover Alt Text</label>
                <input
                  type="text"
                  value={coverAlt}
                  onChange={(e) => setCoverAlt(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
                />
              </div>
            </div>

            {candidateHub && (
              <div className="rounded-[8px] border border-border p-3 space-y-2.5 bg-muted/20">
                <p className="font-semibold text-foreground">Candidate Hub Messaging Overrides</p>
                <input
                  type="text"
                  placeholder="Candidate Alert Heading"
                  value={candidateAlertHeading}
                  onChange={(e) => setCandidateAlertHeading(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-background border border-border rounded"
                />
                <textarea
                  rows={2}
                  placeholder="Candidate Alert Text"
                  value={candidateAlertText}
                  onChange={(e) => setCandidateAlertText(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-background border border-border rounded"
                />
                <textarea
                  rows={2}
                  placeholder="Portal Safety Text"
                  value={portalSafetyText}
                  onChange={(e) => setPortalSafetyText(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-background border border-border rounded"
                />
                <textarea
                  rows={2}
                  placeholder="Closing Safety Text"
                  value={closingSafetyText}
                  onChange={(e) => setClosingSafetyText(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-background border border-border rounded"
                />
              </div>
            )}
          </div>
        )}

        {tab === "seo" && (
          <div className="space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="font-semibold text-muted-foreground">SEO Title Override</label>
                <span className="text-[10px] text-muted-foreground">{seoTitle.length} chars</span>
              </div>
              <input
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder="Default: <ACRONYM> Recruitment Status, Shortlist & Official Portal | RecruitmentAlert"
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <label className="font-semibold text-muted-foreground">SEO Meta Description Override</label>
                <span className="text-[10px] text-muted-foreground">{seoDescription.length}/300 chars</span>
              </div>
              <textarea
                rows={3}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-[6px]"
              />
            </div>

            <div className="rounded-[8px] border border-border p-3 space-y-2.5 bg-muted/20">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">
                  FAQs ({faqs.length}) — feeds visible FAQ list &amp; FAQPage JSON-LD
                </span>
                <button
                  type="button"
                  onClick={() => setFaqs([...faqs, { question: "", answer: "" }])}
                  className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  + Add FAQ
                </button>
              </div>
              {faqs.map((faq, idx) => (
                <div key={idx} className="rounded border border-border bg-background p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-muted-foreground">FAQ #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setFaqs(faqs.filter((_, i) => i !== idx))}
                      aria-label={`Remove FAQ ${idx + 1}`}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1 text-destructive hover:bg-destructive/10 rounded cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="Question"
                    value={faq.question}
                    onChange={(e) =>
                      setFaqs(faqs.map((x, i) => (i === idx ? { ...x, question: e.target.value } : x)))
                    }
                    className="w-full px-2.5 py-1.5 bg-background border border-border rounded font-semibold"
                  />
                  <textarea
                    rows={2}
                    placeholder="Answer"
                    value={faq.answer}
                    onChange={(e) =>
                      setFaqs(faqs.map((x, i) => (i === idx ? { ...x, answer: e.target.value } : x)))
                    }
                    className="w-full px-2.5 py-1.5 bg-background border border-border rounded"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-destructive bg-destructive/10 border border-destructive/30 rounded p-2.5">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <div>
            {hub && onDeactivateRequest && hub.is_active && (
              <button
                type="button"
                onClick={onDeactivateRequest}
                className="px-3 py-2 text-xs font-semibold text-destructive border border-destructive/30 rounded-[6px] hover:bg-destructive/10 cursor-pointer"
              >
                Deactivate Hub
              </button>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 border border-border rounded-[6px] hover:bg-muted text-muted-foreground font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 py-2 bg-[#0a5c38] hover:bg-[#0f7a4a] dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 text-white dark:text-[#0c1015] font-semibold rounded-[6px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{hub ? "Save Status Hub" : "Create Status Hub"}</span>
            </button>
          </div>
        </div>
      </form>
    </AccessibleModal>
  );
}
