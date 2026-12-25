import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ExternalLink,
  History,
  Layers,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminCmsPageRecord,
} from "../lib/adminApi";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { FormSteps, FormStepFooter } from "../components/FormSteps";
import { pageSlice } from "../lib/pagination";
import { ContentHistoryModal } from "../components/admin/ContentHistoryModal";
import { cn } from "../lib/utils";
import type { CmsFaqItem, CmsFooterColumn, CmsLinkItem } from "../lib/cmsTypes";

export const Route = createFileRoute("/admin/cms")({
  component: AdminCmsComponent,
});

const TYPE_FILTERS = [
  { id: "all", label: "All Entries" },
  { id: "navigation", label: "Navigation & Footer" },
  { id: "homepage", label: "Homepage" },
  { id: "faq", label: "FAQ" },
  { id: "seo_hub", label: "SEO Hubs" },
  { id: "page", label: "CMS Pages" },
] as const;

const TYPE_BADGES: Record<string, { label: string; cls: string }> = {
  navigation: {
    label: "Navigation & Footer",
    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  homepage: {
    label: "Homepage",
    cls: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  faq: {
    label: "FAQ",
    cls: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  seo_hub: {
    label: "SEO Hub",
    cls: "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20",
  },
  page: {
    label: "CMS Page",
    cls: "bg-muted text-muted-foreground border-border",
  },
};

function AdminCmsComponent() {
  const currentUser = getAdminUser();
  const canEdit = Boolean(
    !currentUser?.permissions || currentUser.permissions.includes("cms:write"),
  );

  const [pages, setPages] = useState<AdminCmsPageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [page, setPage] = useState(1);
  const [editingPage, setEditingPage] = useState<AdminCmsPageRecord | null>(null);
  const [historyPage, setHistoryPage] = useState<AdminCmsPageRecord | null>(null);

  const loadPages = useCallback(async () => {
    setLoading(true);
    try {
      const res = await adminApi.getCmsPages();
      setPages(res.results || []);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: unknown }).message)
          : "Failed to load CMS pages.";
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  const filteredPages = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pages.filter((p) => {
      if (typeFilter !== "all" && p.page_type !== typeFilter) return false;
      if (!q) return true;
      return (
        p.page_key.toLowerCase().includes(q) ||
        p.nav_label.toLowerCase().includes(q) ||
        p.headline.toLowerCase().includes(q) ||
        p.route_path.toLowerCase().includes(q) ||
        p.seo_title.toLowerCase().includes(q)
      );
    });
  }, [pages, typeFilter, search]);

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Layers className="size-5 text-primary" aria-hidden="true" />
            <span>Pages, FAQ, SEO Hubs &amp; Navigation</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Database-backed copy, metadata, FAQ entries, SEO hub checklists, homepage wording, and header/footer links. Every save records an immutable version snapshot and audit diff.
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between bg-card border border-border rounded-[12px] p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter CMS entries by type">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={cn(
                "px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                typeFilter === f.id
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted/70 text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="size-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Filter by key, route, or title..."
            aria-label="Filter CMS pages"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-background border border-border rounded-[8px] focus:outline-none focus:border-primary"
          />
        </div>
      </div>

      <div className="bg-card border border-border rounded-[12px] overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading CMS entries…</span>
          </div>
        ) : filteredPages.length === 0 ? (
          <div className="p-10 text-center text-xs text-muted-foreground">
            No CMS entries match this filter.
          </div>
        ) : (
          <AdminTableScrollContainer>
            <table className="w-full min-w-[1024px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-muted-foreground font-semibold">
                  <th className="py-3 px-4">Page / Surface</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Headline &amp; SEO Title</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Updated</th>
                  <th className={`py-3 px-4 text-right whitespace-nowrap ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pageSlice(filteredPages, page, 25).map((p) => {
                  const badge = TYPE_BADGES[p.page_type] || TYPE_BADGES.page;
                  return (
                    <tr key={p.id} className="hover:bg-muted/20 transition-colors">
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-foreground">{p.nav_label || p.page_key}</div>
                        <div className="font-mono text-[11px] text-muted-foreground mt-0.5">{p.page_key}</div>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span className={cn("inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border", badge.cls)}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {p.route_path}
                      </td>
                      <td className="py-3 px-4 align-top max-w-md">
                        <div className="font-medium text-foreground truncate">{p.headline}</div>
                        {p.seo_title ? (
                          <div className="text-[11px] text-muted-foreground truncate mt-0.5">
                            SEO: {p.seo_title}
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap">
                        <span
                          className={cn(
                            "inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium",
                            p.is_active
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {p.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-top whitespace-nowrap text-muted-foreground">
                        <div>{p.checked_date || String(p.updated_at || "").slice(0, 10) || "—"}</div>
                        <div className="text-[11px]">{p.updated_by || "System"}</div>
                      </td>
                      <td className={`py-3 px-4 align-top whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                        <div className="flex items-center justify-end gap-1.5">
                          {p.route_path.startsWith("/") ? (
                            <a
                              href={p.route_path}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`Open ${p.route_path} in new tab`}
                              className="p-1.5 rounded-[6px] border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                            >
                              <ExternalLink className="size-3.5" aria-hidden="true" />
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setHistoryPage(p)}
                            title="Version history"
                            className="p-1.5 rounded-[6px] border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                          >
                            <History className="size-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPage(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[6px] bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 cursor-pointer"
                          >
                            <Pencil className="size-3" aria-hidden="true" />
                            <span>{canEdit ? "Edit" : "View"}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </AdminTableScrollContainer>
        )}
        <Pagination label="CMS pages pagination" itemLabel="pages" page={page} total={filteredPages.length} pageSize={25} onPageChange={setPage} disabled={loading} />
      </div>

      {editingPage ? (
        <CmsPageEditorModal
          page={editingPage}
          canEdit={canEdit}
          onClose={() => setEditingPage(null)}
          onSaved={async () => {
            setEditingPage(null);
            await loadPages();
          }}
        />
      ) : null}

      <ContentHistoryModal
        isOpen={Boolean(historyPage)}
        entityType="cms_page"
        entityId={historyPage?.id ?? null}
        entityLabel={historyPage ? `${historyPage.nav_label || historyPage.page_key} (${historyPage.page_key})` : ""}
        onClose={() => setHistoryPage(null)}
        onRestored={loadPages}
      />

    </div>
  );
}

function safeParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function CmsPageEditorModal({
  page,
  canEdit,
  onClose,
  onSaved,
}: {
  page: AdminCmsPageRecord;
  canEdit: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [navLabel, setNavLabel] = useState(page.nav_label || "");
  const [routePath, setRoutePath] = useState(page.route_path || "/");
  const [eyebrow, setEyebrow] = useState(page.eyebrow || "");
  const [headline, setHeadline] = useState(page.headline || "");
  const [subtitle, setSubtitle] = useState(page.subtitle || "");
  const [seoTitle, setSeoTitle] = useState(page.seo_title || "");
  const [seoDescription, setSeoDescription] = useState(page.seo_description || "");
  const [checkedDate, setCheckedDate] = useState(page.checked_date || "");
  const [isActive, setIsActive] = useState<boolean>(Boolean(page.is_active));
  const [reason, setReason] = useState("");
  const [contentObj, setContentObj] = useState<Record<string, unknown>>(() => ({
    ...(page.content || {}),
  }));
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(page.content || {}, null, 2),
  );
  const [editorTab, setEditorTab] = useState<"visual" | "json">(
    page.page_type === "navigation" ||
      page.page_type === "faq" ||
      page.page_type === "seo_hub" ||
      page.page_type === "homepage"
      ? "visual"
      : "json",
  );
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [initialSnapshot] = useState(() =>
    JSON.stringify({
      navLabel: page.nav_label || "",
      routePath: page.route_path || "/",
      eyebrow: page.eyebrow || "",
      headline: page.headline || "",
      subtitle: page.subtitle || "",
      seoTitle: page.seo_title || "",
      seoDescription: page.seo_description || "",
      checkedDate: page.checked_date || "",
      isActive: Boolean(page.is_active),
      content: page.content || {},
    }),
  );
  const isDirty =
    canEdit &&
    JSON.stringify({
      navLabel,
      routePath,
      eyebrow,
      headline,
      subtitle,
      seoTitle,
      seoDescription,
      checkedDate,
      isActive,
      content: editorTab === "json" ? safeParseJson(jsonText) ?? jsonText : contentObj,
    }) !== initialSnapshot;
  const requestClose = () => {
    if (isDirty && !saving) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };
  const [formStep, setFormStep] = useState(0);
  const [formStepError, setFormStepError] = useState("");
  const CMS_STEPS = [
    { id: "basics", label: "Basics" },
    { id: "content", label: "Content sections" },
    { id: "review", label: "Review" },
  ];
  const validateCmsStep = (target: number): string => {
    if (target === 0) {
      if (!headline.trim()) return "Headline is required.";
      if (!routePath.trim().startsWith("/")) return "Route path must start with /.";
      if (checkedDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(checkedDate.trim())) return "Last checked date must use YYYY-MM-DD.";
    }
    if (target === 1 && editorTab === "json") {
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "Structured content must be a valid JSON object.";
      } catch { return "Structured JSON has a syntax error. Fix it before continuing."; }
    }
    return "";
  };
  const goNextCmsStep = () => {
    const error = validateCmsStep(formStep);
    if (error) { setFormStepError(error); toast.error(error); return; }
    setFormStepError("");
    setFormStep((value) => Math.min(2, value + 1));
  };

  const updateStructuredContent = (next: Record<string, unknown>) => {
    setContentObj(next);
    setJsonText(JSON.stringify(next, null, 2));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formStep < 2) { goNextCmsStep(); return; }
    const firstError = [0, 1].map((target) => ({ target, error: validateCmsStep(target) })).find((item) => item.error);
    if (firstError) {
      setFormStep(firstError.target);
      setFormStepError(firstError.error);
      toast.error(firstError.error);
      return;
    }
    if (!canEdit) return;
    let parsedContent = contentObj;
    if (editorTab === "json") {
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          toast.error("Structured content must be a valid JSON object.");
          return;
        }
        parsedContent = parsed as Record<string, unknown>;
        setContentObj(parsedContent);
      } catch {
        toast.error("Structured JSON has a syntax error. Fix it before saving.");
        return;
      }
    }

    setSaving(true);
    try {
      await adminApi.updateCmsPage(page.id, {
        nav_label: navLabel.trim(),
        route_path: routePath.trim(),
        eyebrow: eyebrow.trim(),
        headline: headline.trim(),
        subtitle: subtitle.trim(),
        seo_title: seoTitle.trim(),
        seo_description: seoDescription.trim(),
        checked_date: checkedDate.trim(),
        is_active: isActive,
        content: parsedContent,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      toast.success(`Saved '${page.page_key}' cleanly.`);
      await onSaved();
    } catch (err: unknown) {
      const errObj = err as { message?: string; data?: { error?: string } };
      toast.error(errObj?.data?.error || errObj?.message || "Failed to save CMS page.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
    <AccessibleModal
      isOpen
      onClose={requestClose}
      title={`${canEdit ? "Edit" : "View"} CMS Entry: ${page.page_key}`}
      maxWidth="max-w-4xl"
    >
      <form onSubmit={handleSave} noValidate className="space-y-4 text-xs font-sans">
        <FormSteps steps={CMS_STEPS} currentStep={formStep} onStepChange={(next) => { setFormStep(next); setFormStepError(""); }} />
        {formStepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{formStepError}</p>}
        {formStep === 0 && (<>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Admin Label</label>
            <input
              type="text"
              value={navLabel}
              disabled={!canEdit}
              onChange={(e) => setNavLabel(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Route Path</label>
            <input
              type="text"
              value={routePath}
              disabled={!canEdit}
              onChange={(e) => setRoutePath(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background font-mono text-foreground"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Last Checked Date (YYYY-MM-DD)</label>
            <input
              type="text"
              value={checkedDate}
              disabled={!canEdit}
              placeholder="2026-12-16"
              onChange={(e) => setCheckedDate(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background font-mono text-foreground"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Eyebrow</label>
            <input
              type="text"
              value={eyebrow}
              disabled={!canEdit}
              onChange={(e) => setEyebrow(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Headline (H1) *</label>
            <input
              type="text"
              required
              value={headline}
              disabled={!canEdit}
              onChange={(e) => setHeadline(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold text-muted-foreground mb-1">Subtitle / Intro Copy</label>
          <textarea
            rows={2}
            value={subtitle}
            disabled={!canEdit}
            onChange={(e) => setSubtitle(e.target.value)}
            className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
          />
        </div>

        {page.page_type !== "navigation" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-muted-foreground mb-1">SEO Title</label>
              <input
                type="text"
                value={seoTitle}
                disabled={!canEdit}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
              />
            </div>
            <div>
              <label className="block font-semibold text-muted-foreground mb-1">SEO Description</label>
              <input
                type="text"
                value={seoDescription}
                disabled={!canEdit}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
              />
            </div>
          </div>
        ) : null}

        </>)}
        {formStep === 1 && (
        <div className="border-t border-border pt-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  if (editorTab === "json") {
                    try {
                      const parsed = JSON.parse(jsonText);
                      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
                        setContentObj(parsed as Record<string, unknown>);
                      }
                    } catch {
                      toast.error("Fix JSON syntax before switching view.");
                      return;
                    }
                  }
                  setEditorTab("visual");
                }}
                className={cn(
                  "px-3 py-1.5 rounded-[6px] font-semibold cursor-pointer",
                  editorTab === "visual"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                Visual Sections
              </button>
              <button
                type="button"
                onClick={() => {
                  setJsonText(JSON.stringify(contentObj, null, 2));
                  setEditorTab("json");
                }}
                className={cn(
                  "px-3 py-1.5 rounded-[6px] font-semibold cursor-pointer",
                  editorTab === "json"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                Structured JSON
              </button>
            </div>

            <label className="inline-flex items-center gap-2 font-medium text-foreground">
              <input
                type="checkbox"
                checked={isActive}
                disabled={!canEdit}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Active on public site</span>
            </label>
          </div>

          {editorTab === "json" ? (
            <div>
              <textarea
                rows={14}
                value={jsonText}
                disabled={!canEdit}
                onChange={(e) => setJsonText(e.target.value)}
                spellCheck={false}
                className="w-full px-3 py-2 rounded-[8px] border border-border bg-muted/40 font-mono text-[11px] leading-relaxed text-foreground"
              />
            </div>
          ) : (
            <VisualCmsSectionEditor
              pageType={page.page_type}
              content={contentObj}
              canEdit={canEdit}
              onChange={updateStructuredContent}
            />
          )}
        </div>

        )}
        {formStep === 2 && (
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div><dt className="font-semibold text-muted-foreground">Entry</dt><dd>{page.page_key} ({page.page_type})</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Route</dt><dd className="break-all">{routePath}</dd></div>
            <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Headline</dt><dd>{headline || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">SEO title</dt><dd>{seoTitle || "Not entered"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Active</dt><dd>{isActive ? "Yes" : "No"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Content editor</dt><dd>{editorTab === "json" ? "Structured JSON" : "Visual sections"}</dd></div>
            <div><dt className="font-semibold text-muted-foreground">Last checked</dt><dd>{checkedDate || "Not entered"}</dd></div>
          </dl>
        )}
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border items-end ${formStep === 2 ? "" : "hidden"}`}>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Change Reason (Audit Note)</label>
            <input
              type="text"
              value={reason}
              disabled={!canEdit}
              placeholder="e.g., Updated FAQ closing-date wording or nav link order"
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-[6px] border border-border bg-background text-foreground"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="px-4 py-2 rounded-[6px] border border-border text-muted-foreground hover:text-foreground font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
        <FormStepFooter currentStep={formStep} totalSteps={CMS_STEPS.length} onBack={() => { setFormStep((value) => Math.max(0, value - 1)); setFormStepError(""); }} onNext={goNextCmsStep} submitLabel={canEdit ? "Save Changes" : "View only"} submitting={saving || !canEdit} />
      </form>
    </AccessibleModal>
    {confirmDiscard && (
      <ConfirmDialog
        title="Discard unsaved CMS changes?"
        description="You have edits in this CMS entry that have not been saved. Closing now will lose them."
        confirmLabel="Discard changes"
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onClose();
        }}
      />
    )}
    </>
  );
}

function VisualCmsSectionEditor({
  pageType,
  content,
  canEdit,
  onChange,
}: {
  pageType: AdminCmsPageRecord["page_type"];
  content: Record<string, unknown>;
  canEdit: boolean;
  onChange: (next: Record<string, unknown>) => void;
}) {
  if (pageType === "navigation") {
    const primaryLinks = Array.isArray(content.primaryLinks)
      ? (content.primaryLinks as CmsLinkItem[])
      : [];
    const footerColumns = Array.isArray(content.footerColumns)
      ? (content.footerColumns as CmsFooterColumn[])
      : [];

    const movePrimary = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= primaryLinks.length) return;
      const copy = [...primaryLinks];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      onChange({ ...content, primaryLinks: copy });
    };

    return (
      <div className="space-y-4">
        <div className="rounded-[8px] border border-border p-3 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-foreground">Header Navigation Links</h3>
            {canEdit ? (
              <button
                type="button"
                onClick={() =>
                  onChange({
                    ...content,
                    primaryLinks: [...primaryLinks, { label: "New Link", to: "/jobs" }],
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border hover:bg-muted text-primary font-semibold cursor-pointer"
              >
                <Plus className="size-3" /> Add link
              </button>
            ) : null}
          </div>
          <div className="space-y-2">
            {primaryLinks.map((link, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center rounded border border-border/50 sm:border-0 p-2 sm:p-0">
                <input
                  type="text"
                  value={link.label || ""}
                  disabled={!canEdit}
                  placeholder="Label"
                  onChange={(e) => {
                    const next = [...primaryLinks];
                    next[idx] = { ...next[idx], label: e.target.value };
                    onChange({ ...content, primaryLinks: next });
                  }}
                  className="px-2.5 py-1.5 rounded border border-border bg-background"
                />
                <input
                  type="text"
                  value={link.to || ""}
                  disabled={!canEdit}
                  placeholder="/jobs"
                  onChange={(e) => {
                    const next = [...primaryLinks];
                    next[idx] = { ...next[idx], to: e.target.value };
                    onChange({ ...content, primaryLinks: next });
                  }}
                  className="px-2.5 py-1.5 rounded border border-border bg-background font-mono"
                />
                {canEdit ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => movePrimary(idx, -1)}
                      disabled={idx === 0}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => movePrimary(idx, 1)}
                      disabled={idx === primaryLinks.length - 1}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          primaryLinks: primaryLinks.filter((_, i) => i !== idx),
                        })
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Footer Brand Tagline</label>
            <textarea
              rows={2}
              value={String(content.footerTagline || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, footerTagline: e.target.value })}
              className="w-full px-3 py-2 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Footer Logo Disclaimer</label>
            <textarea
              rows={2}
              value={String(content.footerLogoDisclaimer || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, footerLogoDisclaimer: e.target.value })}
              className="w-full px-3 py-2 rounded border border-border bg-background"
            />
          </div>
        </div>

        <div className="rounded-[8px] border border-border p-3 space-y-2">
          <p className="font-semibold text-foreground">
            Footer Columns ({footerColumns.length})
          </p>
          <p className="text-[11px] text-muted-foreground">
            Switch to <strong>Structured JSON</strong> above to add, rename, or reorder links inside each footer column cleanly.
          </p>
        </div>
      </div>
    );
  }

  if (pageType === "faq") {
    const faqs = Array.isArray(content.faqs) ? (content.faqs as CmsFaqItem[]) : [];
    const moveFaq = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= faqs.length) return;
      const copy = [...faqs];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      onChange({ ...content, faqs: copy });
    };

    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-foreground">FAQ Items ({faqs.length})</h3>
          {canEdit ? (
            <button
              type="button"
              onClick={() =>
                onChange({
                  ...content,
                  faqs: [...faqs, { q: "New question", a: "Answer details", hasContactLink: false }],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border hover:bg-muted text-primary font-semibold cursor-pointer"
            >
              <Plus className="size-3" /> Add FAQ item
            </button>
          ) : null}
        </div>
        <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
          {faqs.map((faq, idx) => (
            <div key={idx} className="rounded-[8px] border border-border p-3 space-y-2 bg-muted/20">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-muted-foreground">Q{idx + 1}</span>
                {canEdit ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveFaq(idx, -1)}
                      disabled={idx === 0}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveFaq(idx, 1)}
                      disabled={idx === faqs.length - 1}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          ...content,
                          faqs: faqs.filter((_, i) => i !== idx),
                        })
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[28px] sm:min-w-[28px] items-center justify-center p-1 rounded border border-border text-destructive hover:bg-destructive/10 cursor-pointer"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </div>
                ) : null}
              </div>
              <input
                type="text"
                value={faq.q || ""}
                disabled={!canEdit}
                placeholder="Question"
                onChange={(e) => {
                  const next = [...faqs];
                  next[idx] = { ...next[idx], q: e.target.value };
                  onChange({ ...content, faqs: next });
                }}
                className="w-full px-2.5 py-1.5 rounded border border-border bg-background font-medium"
              />
              <textarea
                rows={2}
                value={faq.a || ""}
                disabled={!canEdit}
                placeholder="Answer"
                onChange={(e) => {
                  const next = [...faqs];
                  next[idx] = { ...next[idx], a: e.target.value };
                  onChange({ ...content, faqs: next });
                }}
                className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
              />
              <label className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <input
                  type="checkbox"
                  checked={Boolean(faq.hasContactLink)}
                  disabled={!canEdit}
                  onChange={(e) => {
                    const next = [...faqs];
                    next[idx] = { ...next[idx], hasContactLink: e.target.checked };
                    onChange({ ...content, faqs: next });
                  }}
                />
                Show Contact page link under answer
              </label>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (pageType === "seo_hub") {
    const checks = Array.isArray(content.checks) ? (content.checks as string[]) : [];
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Keyword Alert Default</label>
            <input
              type="text"
              value={String(content.alertKeyword || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, alertKeyword: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Guide Link Label</label>
            <input
              type="text"
              value={String(content.guideLabel || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, guideLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Guide Slug</label>
            <input
              type="text"
              value={String(content.guideSlug || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, guideSlug: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background font-mono"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="font-semibold text-foreground">Before-You-Apply Checklist ({checks.length})</label>
            {canEdit ? (
              <button
                type="button"
                onClick={() => onChange({ ...content, checks: [...checks, "New verification check"] })}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-border text-primary font-semibold cursor-pointer"
              >
                <Plus className="size-3" /> Add check
              </button>
            ) : null}
          </div>
          {checks.map((c, idx) => (
            <div key={idx} className="flex gap-2 items-center">
              <input
                type="text"
                value={c}
                disabled={!canEdit}
                onChange={(e) => {
                  const next = [...checks];
                  next[idx] = e.target.value;
                  onChange({ ...content, checks: next });
                }}
                className="flex-1 px-2.5 py-1.5 rounded border border-border bg-background"
              />
              {canEdit ? (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...content,
                      checks: checks.filter((_, i) => i !== idx),
                    })
                  }
                  className="p-1.5 rounded border border-border text-destructive cursor-pointer"
                >
                  <Trash2 className="size-3.5" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (pageType === "homepage") {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Hero Headline</label>
            <input
              type="text"
              value={String(content.heroTitle || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, heroTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Primary CTA Label</label>
            <input
              type="text"
              value={String(content.primaryCtaLabel || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, primaryCtaLabel: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
        </div>
        <div>
          <label className="block font-semibold text-muted-foreground mb-1">Hero Subtitle</label>
          <textarea
            rows={2}
            value={String(content.heroSubtitle || "")}
            disabled={!canEdit}
            onChange={(e) => onChange({ ...content, heroSubtitle: e.target.value })}
            className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Closing Soon Title</label>
            <input
              type="text"
              value={String(content.closingSoonTitle || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, closingSoonTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Latest Jobs Title</label>
            <input
              type="text"
              value={String(content.latestJobsTitle || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, latestJobsTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
          <div>
            <label className="block font-semibold text-muted-foreground mb-1">Guides Title</label>
            <input
              type="text"
              value={String(content.guidesTitle || "")}
              disabled={!canEdit}
              onChange={(e) => onChange({ ...content, guidesTitle: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-border bg-background"
            />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">
          Use the <strong>Structured JSON</strong> tab to customize popular agency pills, agency crest grid, featured guide slugs, email capture wording, and the free-notice banner.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[8px] border border-border p-3 text-muted-foreground">
      Use the <strong>Structured JSON</strong> tab above to edit detailed section lists and links for this CMS page cleanly.
    </div>
  );
}
