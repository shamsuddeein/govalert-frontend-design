import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Globe,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Plus,
  Trash2,
  CheckCircle2,
  ExternalLink,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import {
  adminApi,
  getAdminUser,
  type AdminCoverGenerateResponse,
  type AdminCoverTemplate,
  type AdminSeoConfig,
} from "../lib/adminApi";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";

export const Route = createFileRoute("/admin/seo")({
  component: AdminSeoPage,
});

type SeoTab = "sitemap" | "crawlers" | "covers";

const CHANGEFREQ_OPTIONS = ["always", "hourly", "daily", "weekly", "monthly", "yearly", "never"] as const;

function AdminSeoPage() {
  const user = getAdminUser();
  const perms = new Set(user?.permissions ?? []);
  const canEditSeo =
    user?.role === "super_admin" ||
    user?.role === "administrator" ||
    perms.has("seo:write");
  const canWriteCovers =
    canEditSeo ||
    user?.role === "editor" ||
    user?.role === "content_manager" ||
    perms.has("media:write");

  const [tab, setTab] = useState<SeoTab>("sitemap");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [config, setConfig] = useState<AdminSeoConfig | null>(null);
  const [templates, setTemplates] = useState<AdminCoverTemplate[]>([]);

  // Sitemap / Crawler draft fields
  const [excludedText, setExcludedText] = useState("");
  const [savingSeo, setSavingSeo] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  // IndexNow
  const [indexNowUrlsText, setIndexNowUrlsText] = useState("/");
  const [submittingIndexNow, setSubmittingIndexNow] = useState(false);

  // Cover Generator
  const [covKind, setCovKind] = useState<"job-cover" | "blog-cover">("job-cover");
  const [covTemplateKey, setCovTemplateKey] = useState("federal-agency-civic");
  const [covEmployer, setCovEmployer] = useState("");
  const [covHeadline, setCovHeadline] = useState("");
  const [covYear, setCovYear] = useState(() => String(new Date().getUTCFullYear()));
  const [covMode, setCovMode] = useState<"preset" | "ai">("preset");
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState<AdminCoverGenerateResponse | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [saveOwnerKey, setSaveOwnerKey] = useState("");
  const [saveAltText, setSaveAltText] = useState("");
  const [savingCover, setSavingCover] = useState(false);
  const [lastSavedCoverUrl, setLastSavedCoverUrl] = useState("");

  // New cover template form
  const [newTplKey, setNewTplKey] = useState("");
  const [newTplName, setNewTplName] = useState("");
  const [newTplKind, setNewTplKind] = useState<"job-cover" | "blog-cover" | "both">("job-cover");
  const [newTplPrompt, setNewTplPrompt] = useState("");
  const [newTplTitle, setNewTplTitle] = useState("{{agency_name}} Recruitment {{year}}");
  const [newTplAccent, setNewTplAccent] = useState("#0a5c38");
  const [creatingTpl, setCreatingTpl] = useState(false);
  const [deleteTplId, setDeleteTplId] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cfg, tpls] = await Promise.all([
        adminApi.getSeoConfig(),
        adminApi.getCoverTemplates(),
      ]);
      if (cfg) {
        setConfig(cfg);
        setExcludedText(cfg.sitemap_excluded_paths.join("\n"));
      }
      setTemplates(tpls);
      setCovTemplateKey((prev) =>
        tpls.length > 0 && !tpls.some((t) => t.template_key === prev)
          ? tpls[0].template_key
          : prev,
      );
    } catch {
      setError("Could not load SEO settings and cover templates.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Scoped save: the sitemap tab sends only sitemap/verification fields
  // and the crawlers tab only robots/llms/IndexNow fields, so saving one
  // tab never commits the other tab's unsaved drafts. Server PATCH is
  // partial (absent fields keep stored values).
  const handleSaveSeo = async (scope: "sitemap" | "crawlers", e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!config || !canEditSeo) return;
    setSavingSeo(true);
    try {
      const excludedPaths = excludedText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const payload =
        scope === "sitemap"
          ? {
              sitemap_include_jobs: config.sitemap_include_jobs,
              sitemap_include_agencies: config.sitemap_include_agencies,
              sitemap_include_blog: config.sitemap_include_blog,
              sitemap_include_state_hubs: config.sitemap_include_state_hubs,
              sitemap_excluded_paths: excludedPaths,
              sitemap_priorities: config.sitemap_priorities,
              sitemap_changefreqs: config.sitemap_changefreqs,
              google_verification_code: config.google_verification_code,
              bing_verification_code: config.bing_verification_code,
            }
          : {
              robots_txt: config.robots_txt,
              llms_txt: config.llms_txt,
              indexnow_enabled: config.indexnow_enabled,
              indexnow_host: config.indexnow_host,
            };
      const updated = await adminApi.updateSeoConfig(payload);
      if (updated) {
        // Merge only this scope back, preserving the other tab's drafts.
        setConfig((prev) => {
          if (!prev) return updated;
          const merged = { ...prev };
          for (const key of Object.keys(payload) as Array<keyof typeof payload>) {
            (merged as Record<string, unknown>)[key] = (
              updated as unknown as Record<string, unknown>
            )[key];
          }
          return merged;
        });
        if (scope === "sitemap") {
          setExcludedText(updated.sitemap_excluded_paths.join("\n"));
        }
      }
      toast.success(
        scope === "sitemap" ? "Sitemap settings saved." : "Crawler settings saved.",
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update SEO configuration.");
    } finally {
      setSavingSeo(false);
    }
  };

  const handleRegenerateSitemap = async () => {
    if (!canEditSeo) return;
    setRegenerating(true);
    try {
      const res = await adminApi.regenerateSitemap();
      if (res?.ok) {
        toast.success(`Sitemap regenerated (${res.url_count} URLs).`);
        await loadData();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to regenerate sitemap.");
    } finally {
      setRegenerating(false);
    }
  };

  const handleSubmitIndexNow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSeo) return;
    const urls = indexNowUrlsText
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (urls.length === 0) {
      toast.error("Enter at least one public path or URL.");
      return;
    }
    setSubmittingIndexNow(true);
    try {
      const res = await adminApi.submitIndexNow(urls);
      if (res?.ok) {
        toast.success(`IndexNow ping sent for ${res.submitted_count} URL(s): ${res.status_label}.`);
        await loadData();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "IndexNow submission failed.");
    } finally {
      setSubmittingIndexNow(false);
    }
  };

  const handleGenerateCovers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWriteCovers) return;
    setGenerating(true);
    setLastSavedCoverUrl("");
    try {
      const res = await adminApi.generateCoverVariants({
        template_key: covTemplateKey,
        target_kind: covKind,
        employer_name: covEmployer.trim() || undefined,
        headline_text: covHeadline.trim() || undefined,
        year: Number(covYear) || new Date().getUTCFullYear(),
        mode: covMode,
      });
      if (res && res.variants.length > 0) {
        setGenerated(res);
        setSelectedVariantId(res.variants[0].variant_id);
        setSaveAltText(res.variants[0].alt_text);
        toast.success(`Generated ${res.variants.length} clean editorial cover variants.`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Cover generation failed validation.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveSelectedCover = async () => {
    if (!generated || !canWriteCovers) return;
    const chosen = generated.variants.find((v) => v.variant_id === selectedVariantId) || generated.variants[0];
    if (!chosen) return;
    setSavingCover(true);
    try {
      const res = await adminApi.saveGeneratedCover({
        target_kind: generated.target_kind,
        owner_key: saveOwnerKey.trim(),
        template_key: generated.template_key,
        alt_text: saveAltText.trim() || chosen.alt_text,
        data_url: chosen.data_url,
      });
      if (res?.ok) {
        setLastSavedCoverUrl(res.url);
        toast.success(`Saved to Media Library (${res.asset.kind}/${res.asset.ownerKey}).`);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save cover to Media Library.");
    } finally {
      setSavingCover(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSeo) return;
    setCreatingTpl(true);
    try {
      const tpl = await adminApi.createCoverTemplate({
        template_key: newTplKey.trim(),
        name: newTplName.trim(),
        target_kind: newTplKind,
        prompt_template: newTplPrompt.trim(),
        title_template: newTplTitle.trim(),
        accent_color: newTplAccent,
        bg_color: "#f8f9fa",
      });
      if (tpl) {
        toast.success(`Created cover template "${tpl.name}".`);
        setNewTplKey("");
        setNewTplName("");
        setNewTplPrompt("");
        await loadData();
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not create cover template.");
    } finally {
      setCreatingTpl(false);
    }
  };

  const handleDeleteTemplate = async () => {
    if (deleteTplId === null) return;
    try {
      await adminApi.deleteCoverTemplate(deleteTplId);
      toast.success("Cover template deleted.");
      setDeleteTplId(null);
      await loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Delete failed.");
    }
  };

  return (
    <main className="mx-auto w-full min-w-0 max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            <Globe className="size-3.5" /> Search & Editorial Discovery
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            SEO, Sitemap, Robots & Cover Generator
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Manage `sitemap.xml` inclusion & priorities, `robots.txt`, `llms.txt`, IndexNow pings, and clean
            flat-illustration cover templates without a code deployment.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
        >
          <RefreshCw className="size-3.5" /> Refresh
        </button>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-border pb-3" role="tablist" aria-label="SEO and cover modules">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "sitemap"}
          onClick={() => setTab("sitemap")}
          className={`rounded-full px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "sitemap" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
          }`}
        >
          Sitemap & Verification
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "crawlers"}
          onClick={() => setTab("crawlers")}
          className={`rounded-full px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "crawlers" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
          }`}
        >
          robots.txt, llms.txt & IndexNow
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "covers"}
          onClick={() => setTab("covers")}
          className={`rounded-full px-4 py-2 text-sm font-medium cursor-pointer ${
            tab === "covers" ? "bg-primary text-primary-foreground" : "bg-muted text-foreground hover:bg-muted/80"
          }`}
        >
          Cover Generator & Templates
        </button>
      </div>

      {error && <p className="text-sm text-red-700 dark:text-red-300">{error}</p>}
      {loading && <p className="text-sm text-muted-foreground">Loading SEO settings…</p>}

      {!loading && config && tab === "sitemap" && (
        <form onSubmit={(e) => void handleSaveSeo("sitemap", e)} className="space-y-6">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <div className="rounded-2xl border border-border bg-card p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Sitemap URLs</p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{config.last_sitemap_generated_at ? config.last_sitemap_url_count : "—"}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Last generated:{" "}
                {config.last_sitemap_generated_at
                  ? new Date(config.last_sitemap_generated_at).toLocaleString()
                  : "Not generated from admin yet"}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 flex flex-col justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Private `/admin`, `/api`, `/dashboard`, and expired jobs are always excluded automatically.
              </p>
              <div className="flex flex-wrap gap-2">
                {canEditSeo && (
                  <button
                    type="button"
                    disabled={regenerating}
                    onClick={() => void handleRegenerateSitemap()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" />
                    {regenerating ? "Regenerating…" : "Regenerate Sitemap"}
                  </button>
                )}
                <a
                  href="/sitemap.xml"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-2 text-xs font-medium hover:bg-muted"
                >
                  Open sitemap.xml <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-card p-4 space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Search Console & Bing Meta</p>
              <input
                type="text"
                disabled={!canEditSeo}
                placeholder="Google verification code"
                value={config.google_verification_code}
                onChange={(e) => setConfig({ ...config, google_verification_code: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
              />
              <input
                type="text"
                disabled={!canEditSeo}
                placeholder="Bing msvalidate.01 code (optional)"
                value={config.bing_verification_code}
                onChange={(e) => setConfig({ ...config, bing_verification_code: e.target.value })}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-mono"
              />
              <p className="text-[11px] text-muted-foreground">
                Bing env fallback VITE_BING_SITE_VERIFICATION:{" "}
                <strong>{config.bing_env_configured ? "configured" : "not set"}</strong>.
                A code saved here takes precedence over env. Env changes need a redeploy.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <h2 className="text-base font-semibold">Content Type Inclusion</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              {(
                [
                  ["sitemap_include_jobs", "Open Job Listings"],
                  ["sitemap_include_agencies", "Agency & Status Hubs"],
                  ["sitemap_include_blog", "Blog Posts & Guides"],
                  ["sitemap_include_state_hubs", "Active Jobs-by-State Hubs"],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="flex items-center gap-2 rounded-xl border border-border p-3 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditSeo}
                    checked={Boolean(config[field])}
                    onChange={(e) => setConfig({ ...config, [field]: e.target.checked })}
                  />
                  <span className="font-medium">{label}</span>
                </label>
              ))}
            </div>

            <h3 className="text-sm font-semibold pt-2">Priorities & Change Frequencies</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(["home", "jobs", "agencies", "blog", "state_hubs", "static"] as const).map((group) => (
                <div key={group} className="rounded-xl border border-border p-3 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    {group.replace("_", " ")}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="1"
                      disabled={!canEditSeo}
                      value={config.sitemap_priorities[group]}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          sitemap_priorities: { ...config.sitemap_priorities, [group]: e.target.value },
                        })
                      }
                      className="w-24 rounded border border-border bg-background px-2 py-1 text-xs"
                    />
                    <select
                      disabled={!canEditSeo}
                      value={config.sitemap_changefreqs[group]}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          sitemap_changefreqs: { ...config.sitemap_changefreqs, [group]: e.target.value },
                        })
                      }
                      className="flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
                    >
                      {CHANGEFREQ_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label htmlFor="sitemap-excluded" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">
                Excluded Relative Paths (one per line)
              </label>
              <textarea
                id="sitemap-excluded"
                rows={3}
                disabled={!canEditSeo}
                placeholder="/privacy"
                value={excludedText}
                onChange={(e) => setExcludedText(e.target.value)}
                className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs"
              />
            </div>

            {canEditSeo && (
              <button
                type="submit"
                disabled={savingSeo}
                className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
              >
                <Save className="size-4" /> {savingSeo ? "Saving…" : "Save Sitemap Settings"}
              </button>
            )}
          </div>
        </form>
      )}

      {!loading && config && tab === "crawlers" && (
        <div className="space-y-6">
          <form onSubmit={(e) => void handleSaveSeo("crawlers", e)} className="rounded-2xl border border-border bg-card p-5 space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="robots-editor" className="text-sm font-semibold">
                    robots.txt
                  </label>
                  <a href="/robots.txt" target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
                    View live ›
                  </a>
                </div>
                <textarea
                  id="robots-editor"
                  rows={14}
                  disabled={!canEditSeo}
                  value={config.robots_txt}
                  onChange={(e) => setConfig({ ...config, robots_txt: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Guardrail: must keep `User-agent:` and `Disallow: /api/`, `/admin/`, and `/dashboard/`.
                </p>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="llms-editor" className="text-sm font-semibold">
                    llms.txt
                  </label>
                  <a href="/llms.txt" target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline">
                    View live ›
                  </a>
                </div>
                <textarea
                  id="llms-editor"
                  rows={14}
                  disabled={!canEditSeo}
                  value={config.llms_txt}
                  onChange={(e) => setConfig({ ...config, llms_txt: e.target.value })}
                  className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Plain Markdown only; HTML/scripts are rejected.
                </p>
              </div>
            </div>

            <div className="border-t border-border pt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!canEditSeo}
                    checked={config.indexnow_enabled}
                    onChange={(e) => setConfig({ ...config, indexnow_enabled: e.target.checked })}
                  />
                  Enable IndexNow notifications & dynamic `/&lt;INDEXNOW_KEY&gt;.txt` verification
                </label>
                <p className="text-xs text-muted-foreground">
                  `INDEXNOW_KEY` env secret:{" "}
                  <strong className={config.indexnow_key_configured ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}>
                    {config.indexnow_key_configured ? "Configured (protected in env)" : "Not configured, or key invalid (needs 8-128 letters, digits or hyphens)"}
                  </strong>
                  {config.indexnow_last_status ? ` · Last ping: ${config.indexnow_last_status} (${config.indexnow_last_url_count} URLs)` : ""}
                </p>
              </div>

              {canEditSeo && (
                <button
                  type="submit"
                  disabled={savingSeo}
                  className="inline-flex items-center gap-1.5 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Save className="size-4" /> {savingSeo ? "Saving…" : "Save Crawler Files"}
                </button>
              )}
            </div>
          </form>

          {canEditSeo && (
            <form onSubmit={handleSubmitIndexNow} className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <h2 className="text-base font-semibold">Ping IndexNow Search Engines</h2>
              <p className="text-xs text-muted-foreground">
                Submit newly published public paths or URLs on `www.recruitmentalert.com.ng` (one per line).
              </p>
              <textarea
                rows={3}
                value={indexNowUrlsText}
                onChange={(e) => setIndexNowUrlsText(e.target.value)}
                placeholder={"/\n/jobs/nysc-portal"}
                className="w-full rounded-xl border border-border bg-background p-3 font-mono text-xs"
              />
              <button
                type="submit"
                disabled={submittingIndexNow}
                className="inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-muted cursor-pointer"
              >
                <Send className="size-3.5" /> {submittingIndexNow ? "Submitting…" : "Submit to IndexNow"}
              </button>
            </form>
          )}
        </div>
      )}

      {!loading && tab === "covers" && (
        <div className="space-y-6">
          <form onSubmit={handleGenerateCovers} className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Flat-Editorial Cover Generator</h2>
                <p className="text-xs text-muted-foreground">
                  Clean light-ground editorial covers (`job-cover` or `blog-cover` only — never treated as official agency logos).
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Cover Kind</label>
                <select
                  value={covKind}
                  onChange={(e) => setCovKind(e.target.value as "job-cover" | "blog-cover")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="job-cover">Job Cover (3:1)</option>
                  <option value="blog-cover">Blog Guide Cover (2:1)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Style Preset</label>
                <select
                  value={covTemplateKey}
                  onChange={(e) => setCovTemplateKey(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  {templates.map((t) => (
                    <option key={t.template_key} value={t.template_key}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Employer Name</label>
                <input
                  type="text"
                  placeholder="e.g. Nigeria Customs Service"
                  value={covEmployer}
                  onChange={(e) => setCovEmployer(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Year</label>
                <input
                  type="number"
                  min={2024}
                  max={2035}
                  value={covYear}
                  onChange={(e) => setCovYear(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Title / Alt Copy (optional override — defaults to `&lt;Agency&gt; Recruitment &lt;Year&gt;`)
                </label>
                <input
                  type="text"
                  maxLength={90}
                  placeholder="Leave blank for '<Employer> Recruitment <Year>'"
                  value={covHeadline}
                  onChange={(e) => setCovHeadline(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Generation Mode</label>
                <select
                  value={covMode}
                  onChange={(e) => setCovMode(e.target.value as "preset" | "ai")}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                >
                  <option value="preset">Editorial Vector Preset (Offline PNG)</option>
                  <option value="ai">Gemini AI Provider (Requires GEMINI_API_KEY)</option>
                </select>
              </div>
              <div className="sm:col-span-2 flex items-end">
                <button
                  type="submit"
                  disabled={!canWriteCovers || generating}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="size-4" /> {generating ? "Generating…" : "Generate 3 Variants"}
                </button>
              </div>
            </div>
          </form>

          {generated && (
            <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">
                  Preview Variants for &ldquo;{generated.validated_title}&rdquo; ({generated.template_name})
                </h3>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {generated.generation_mode === "gemini_ai_image"
                    ? "Gemini AI Illustration"
                    : "Editorial Vector Illustration (Offline Preset)"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground font-mono bg-muted/60 rounded-lg p-2.5">
                {generated.resolved_prompt}
              </p>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {generated.variants.map((v) => {
                  const selected = selectedVariantId === v.variant_id;
                  return (
                    <button
                      type="button"
                      key={v.variant_id}
                      onClick={() => {
                        setSelectedVariantId(v.variant_id);
                        setSaveAltText(v.alt_text);
                      }}
                      className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        selected ? "border-primary ring-2 ring-primary/30" : "border-border hover:bg-muted/40"
                      }`}
                    >
                      <img
                        src={v.data_url}
                        alt={v.alt_text}
                        width={v.width}
                        height={v.height}
                        className="w-full rounded-lg border border-border object-cover"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs font-medium">
                        <span>{v.label}</span>
                        {selected && <CheckCircle2 className="size-4 text-primary" />}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 border-t border-border pt-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Media Owner Key (job ref e.g. `0065-GA` or blog slug)
                  </label>
                  <input
                    type="text"
                    placeholder="0065-GA"
                    value={saveOwnerKey}
                    onChange={(e) => setSaveOwnerKey(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    Required Alt Text
                  </label>
                  <input
                    type="text"
                    value={saveAltText}
                    onChange={(e) => setSaveAltText(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="button"
                  disabled={!canWriteCovers || savingCover}
                  onClick={() => void handleSaveSelectedCover()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
                >
                  <Save className="size-4" /> {savingCover ? "Saving…" : "Save to Media Library"}
                </button>
              </div>

              {lastSavedCoverUrl && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
                  <span className="font-mono break-all">Saved Media URL: {lastSavedCoverUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(lastSavedCoverUrl).catch(() => {});
                      toast.success("Copied Media URL.");
                    }}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-2.5 py-1 font-medium cursor-pointer"
                  >
                    <Copy className="size-3" /> Copy URL
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <h3 className="text-base font-semibold">Saved Cover Prompt Templates ({templates.length})</h3>
            <div className="space-y-2">
              {templates.map((tpl) => (
                <div key={tpl.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border p-3 text-xs sm:text-sm">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{tpl.name}</span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-mono">{tpl.template_key}</span>
                      <span className="rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[11px]">{tpl.target_kind}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{tpl.prompt_template}</p>
                  </div>
                  {canEditSeo && (
                    <button
                      type="button"
                      onClick={() => setDeleteTplId(tpl.id)}
                      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-red-700 hover:bg-red-500/10 dark:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="size-3.5" /> Remove
                    </button>
                  )}
                </div>
              ))}
            </div>

            {canEditSeo && (
              <form onSubmit={handleCreateTemplate} className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-2 xl:grid-cols-4 items-end">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Template Key</label>
                  <input
                    type="text"
                    required
                    placeholder="state-hospital-cover"
                    value={newTplKey}
                    onChange={(e) => setNewTplKey(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Name</label>
                  <input
                    type="text"
                    required
                    placeholder="State Hospital Nursing"
                    value={newTplName}
                    onChange={(e) => setNewTplName(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Kind</label>
                  <select
                    value={newTplKind}
                    onChange={(e) => setNewTplKind(e.target.value as "job-cover" | "blog-cover" | "both")}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  >
                    <option value="job-cover">job-cover</option>
                    <option value="blog-cover">blog-cover</option>
                    <option value="both">both</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Accent Hex</label>
                  <input
                    type="text"
                    value={newTplAccent}
                    onChange={(e) => setNewTplAccent(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2 xl:col-span-3">
                  <label className="block text-xs font-medium text-muted-foreground mb-1">Prompt Template</label>
                  <input
                    type="text"
                    required
                    placeholder="Clean flat editorial illustration..."
                    value={newTplPrompt}
                    onChange={(e) => setNewTplPrompt(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  disabled={creatingTpl}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 cursor-pointer"
                >
                  <Plus className="size-3.5" /> {creatingTpl ? "Adding…" : "Add Template"}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {deleteTplId !== null ? (
        <ConfirmDialog
          title="Delete cover template?"
          description="Removes this preset from Admin Cover Generator templates."
          confirmLabel="Delete Template"
          variant="destructive"
          onClose={() => setDeleteTplId(null)}
          onConfirm={handleDeleteTemplate}
        />
      ) : null}
    </main>
  );
}
