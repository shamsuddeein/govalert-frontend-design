import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, useEffect } from "react";
import {
  FileText,
  Plus,
  Trash2,
  Edit,
  CheckCircle,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  History,
  ExternalLink,
  Link2,
  Send,
  CalendarClock,
  Monitor,
  Smartphone,
} from "lucide-react";
import { adminApi, getAdminUser, AdminBlogPostRecord } from "../lib/adminApi";
import { api } from "../lib/api";
import { jobSlug } from "../lib/jobSlug";
import { parseDateValue, safeFormatDateTime } from "../lib/formatDate";
import { AccessibleModal } from "../components/AccessibleModal";
import { ConfirmDialog } from "../components/admin/ConfirmDialog";
import { ContentHistoryModal } from "../components/admin/ContentHistoryModal";
import { SharePreviewModal } from "../components/admin/SharePreviewModal";
import { ImageUpload } from "../components/admin/ImageUpload";
import {
  AdminTableScrollContainer,
  STICKY_ACTIONS_TD_CLASS,
  STICKY_ACTIONS_TH_CLASS,
} from "../components/admin/AdminTableWrapper";
import { Pagination } from "../components/Pagination";
import { FormSteps, FormStepFooter } from "../components/FormSteps";
import { pageSlice } from "../lib/pagination";

export const Route = createFileRoute("/admin/blog")({
  component: AdminBlogManagementComponent,
});

// Converts a stored publish timestamp to the YYYY-MM-DD value a date input needs.
function toDateInputValue(val?: string): string {
  if (!val) return "";
  const d = parseDateValue(val);
  if (isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

function AdminBlogManagementComponent() {
  const currentStaff = getAdminUser();
  const perms = new Set(currentStaff?.permissions || []);
  const isSuper = currentStaff?.role === "super_admin";
  const canWriteBlog = isSuper || perms.has("blog:write");
  const canDeleteBlog = isSuper || perms.has("blog:delete");
  const [posts, setPosts] = useState<AdminBlogPostRecord[]>([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Form State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<AdminBlogPostRecord | null>(null);
  const [postToDelete, setPostToDelete] = useState<AdminBlogPostRecord | null>(null);
  const [historyPost, setHistoryPost] = useState<AdminBlogPostRecord | null>(null);
  const [previewPost, setPreviewPost] = useState<AdminBlogPostRecord | null>(null);
  const [formTitle, setFormTitle] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formExcerpt, setFormExcerpt] = useState("");
  const [formMetaDescription, setFormMetaDescription] = useState("");
  const [formContent, setFormContent] = useState("");
  const [formCategory, setFormCategory] = useState("Scam Prevention");
  const [formAuthor, setFormAuthor] = useState("Shamsuddeen Yusuf");
  const [formReadTime, setFormReadTime] = useState("5 min read");
  const [formPublishDate, setFormPublishDate] = useState("");
  const [formIsPublished, setFormIsPublished] = useState(true);
  const [formCoverDataUrl, setFormCoverDataUrl] = useState<string | null>(null);
  const [formCoverImage, setFormCoverImage] = useState("");
  const [coverDirty, setCoverDirty] = useState(false);
  const [formCreateRedirect, setFormCreateRedirect] = useState(true);
  const [libraryCovers, setLibraryCovers] = useState<Array<{ id: number; ownerKey: string; url: string; altText: string | null }>>([]);
  const [loadingCovers, setLoadingCovers] = useState(false);
  const [blogDuplicates, setBlogDuplicates] = useState<
    Array<{
      duplicateId: number;
      duplicateSlug: string;
      canonicalId: number;
      canonicalSlug: string;
      reason: string;
      redirectPath: string | null;
    }>
  >([]);
  const [dedupeConfirmOpen, setDedupeConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formStep, setFormStep] = useState(0);
  const [formStepError, setFormStepError] = useState("");
  const BLOG_STEPS = [
    { id: "meta", label: "Title and meta" },
    { id: "content", label: "Content" },
    { id: "cover", label: "Cover and publish" },
    { id: "review", label: "Review" },
  ];
  const validateBlogStep = (target: number): string => {
    if (target === 0) {
      if (!formTitle.trim()) return "Title is required.";
      if (formSlug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(formSlug.trim())) return "URL slug must use lowercase letters, numbers and hyphens only.";
      if ([formTitle, formExcerpt, formMetaDescription, formCategory].some((v) => v.includes("\u2014"))) return "Remove em dashes before publishing.";
    }
    if (target === 1) {
      if (!formContent.trim()) return "Article content is required.";
      if (formContent.includes("\u2014")) return "Remove em dashes from the article content before publishing.";
    }
    return "";
  };
  const goNextBlogStep = () => {
    const error = validateBlogStep(formStep);
    if (error) { setFormStepError(error); setModalError(error); return; }
    setFormStepError("");
    setModalError(null);
    setFormStep((value) => Math.min(3, value + 1));
  };
  const [previewMode, setPreviewMode] = useState<"write" | "desktop" | "mobile">("write");
  const [internalLinks, setInternalLinks] = useState<Array<{ label: string; path: string }>>([]);
  const [selectedInternalLink, setSelectedInternalLink] = useState("");
  const [schedulePost, setSchedulePost] = useState<AdminBlogPostRecord | null>(null);
  const [scheduleDateTime, setScheduleDateTime] = useState("");
  const [schedulingBusy, setSchedulingBusy] = useState(false);

  const loadInternalLinks = async () => {
    if (internalLinks.length > 0) return;
    try {
      const [jobsRes, agenciesRes] = await Promise.all([
        api.getJobs({ page_size: 40 }).catch(() => null),
        api.getAgencies().catch(() => null),
      ]);
      const items: Array<{ label: string; path: string }> = [];
      for (const j of jobsRes?.results || []) {
        items.push({ label: `Job: ${j.title}`, path: `/jobs/${jobSlug(j.title, j.ref)}` });
      }
      for (const a of agenciesRes?.results || []) {
        items.push({ label: `Agency: ${a.name} (${a.acronym})`, path: `/agencies/${a.slug}` });
      }
      setInternalLinks(items);
    } catch {
      // Non-fatal
    }
  };

  const loadLibraryCovers = async () => {
    setLoadingCovers(true);
    try {
      const res = await adminApi.getMedia({ kind: "blog-cover", status: "active", limit: 200 });
      setLibraryCovers(
        (res?.results || []).map((item) => ({
          id: item.id,
          ownerKey: item.ownerKey,
          url: item.url,
          altText: item.altText,
        })),
      );
    } catch {
      // Non-fatal: upload input still works
    } finally {
      setLoadingCovers(false);
    }
  };

  const fetchPosts = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getBlogPosts();
      if (res && res.results) {
        setPosts(res.results);
        setBlogDuplicates(res.duplicates || []);
      }
    } catch (err: any) {
      setError("Failed to load blog posts from API.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPosts();
  }, []);

  const openCreateModal = () => {
    setModalError(null);
    setEditingPost(null);
    setFormTitle("");
    setFormSlug("");
    setFormExcerpt("");
    setFormMetaDescription("");
    setFormContent("");
    setFormCategory("Scam Prevention");
    setFormAuthor("Shamsuddeen Yusuf");
    setFormReadTime("5 min read");
    setFormPublishDate(toDateInputValue(new Date().toISOString()));
    setFormIsPublished(true);
    setFormCoverDataUrl(null);
    setFormCoverImage("");
    setCoverDirty(false);
    setFormCreateRedirect(true);
    setPreviewMode("write");
    setSelectedInternalLink("");
    void loadLibraryCovers();
    void loadInternalLinks();
    setFormStep(0);
    setFormStepError("");
    setIsModalOpen(true);
  };

  const openEditModal = (post: AdminBlogPostRecord) => {
    setModalError(null);
    setEditingPost(post);
    setFormTitle(post.title);
    setFormSlug(post.slug);
    setFormExcerpt(post.excerpt);
    setFormMetaDescription(post.meta_description || "");
    setFormContent(post.content);
    setFormCategory(post.category);
    setFormAuthor(post.author);
    setFormReadTime(post.read_time);
    setFormPublishDate(toDateInputValue(post.published_date || post.created_at));
    setFormIsPublished(post.is_published);
    setFormCoverDataUrl(null);
    setFormCoverImage(post.cover_image || "");
    setCoverDirty(false);
    setFormCreateRedirect(true);
    setPreviewMode("write");
    setSelectedInternalLink("");
    void loadLibraryCovers();
    void loadInternalLinks();
    setFormStep(0);
    setFormStepError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (formStep < 3) { goNextBlogStep(); return; }
    const firstError = [0, 1].map((target) => ({ target, error: validateBlogStep(target) })).find((item) => item.error);
    if (firstError) {
      setFormStep(firstError.target);
      setFormStepError(firstError.error);
      setModalError(firstError.error);
      return;
    }
    if (!canWriteBlog) return;
    if (!formTitle.trim() || !formContent.trim()) {
      setModalError("Title and content markdown are required.");
      return;
    }

    setSubmitting(true);
    setModalError(null);
    setError(null);

    try {
      if (editingPost) {
        const payload: Partial<AdminBlogPostRecord> = {
          title: formTitle.trim(),
          slug: formSlug.trim(),
          excerpt: formExcerpt.trim(),
          meta_description: formMetaDescription.trim(),
          content: formContent.trim(),
          category: formCategory.trim(),
          author: formAuthor.trim(),
          read_time: formReadTime.trim(),
          published_date: formPublishDate ? formPublishDate + "T12:00:00.000Z" : undefined,
          is_published: formIsPublished,
        };
        if (formCoverDataUrl) {
          payload.cover_data_url = formCoverDataUrl;
        } else if (coverDirty) {
          payload.cover_image = formCoverImage.trim();
        }
        const slugChanged = formSlug.trim() && formSlug.trim() !== editingPost.slug;
        if (editingPost.is_published && slugChanged) {
          payload.create_redirect = formCreateRedirect;
        }
        const updated = await adminApi.updateBlogPost(editingPost.id, payload);
        if (updated.redirect_created) {
          setSuccessMessage(
            `Blog post updated and 301 redirect created (${updated.redirect_created.sourcePath} -> ${updated.redirect_created.targetPath}).`,
          );
        } else {
          setSuccessMessage("Blog post updated successfully!");
        }
      } else {
        await adminApi.createBlogPost({
          title: formTitle.trim(),
          slug: formSlug.trim(),
          excerpt: formExcerpt.trim(),
          meta_description: formMetaDescription.trim() || undefined,
          content: formContent.trim(),
          category: formCategory.trim(),
          author: formAuthor.trim(),
          read_time: formReadTime.trim(),
          published_date: formPublishDate ? formPublishDate + "T12:00:00.000Z" : undefined,
          cover_image: !formCoverDataUrl && formCoverImage.trim() ? formCoverImage.trim() : undefined,
          cover_data_url: formCoverDataUrl || undefined,
          is_published: formIsPublished,
        });
        setSuccessMessage("New blog post created successfully!");
      }

      setIsModalOpen(false);
      fetchPosts();
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err && typeof err.message === "string"
          ? err.message
          : "Failed to save blog post.";
      setModalError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = (post: AdminBlogPostRecord) => {
    setPostToDelete(post);
  };

  const confirmDeletePost = async () => {
    if (!postToDelete) return;
    try {
      await adminApi.deleteBlogPost(postToDelete.id);
      setSuccessMessage("Blog post deleted.");
      setPostToDelete(null);
      fetchPosts();
    } catch (err: any) {
      setError("Failed to delete blog post.");
    }
  };

  const handleTogglePublish = async (post: AdminBlogPostRecord) => {
    try {
      await adminApi.updateBlogPost(post.id, {
        is_published: !post.is_published,
      });
      setSuccessMessage(`Post "${post.title}" ${!post.is_published ? "published" : "unpublished"}.`);
      fetchPosts();
    } catch (err: any) {
      setError("Failed to update status.");
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-lg sm:text-xl font-bold font-sans tracking-tight text-foreground flex items-center gap-2.5">
            <FileText className="h-6 w-6 text-[#0a5c38] dark:text-[#3fb68e]" />
            Scam Awareness Blog Posts
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Create, edit, and publish anti-scam guides and educational articles for Nigerian job seekers.
          </p>
        </div>

        {canWriteBlog && (
        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 bg-[#0a5c38] hover:bg-[#0f7a4a] text-white dark:bg-[#3fb68e] dark:hover:bg-[#3fb68e]/90 dark:text-[#0c1015] px-4 py-2 rounded-[6px] text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <Plus className="size-4" />
          Create New Article
        </button>
        )}
      </div>

      {/* Messages */}
      {successMessage && (
        <div className="p-3.5 rounded-[6px] bg-[#0a5c38]/10 text-[#0a5c38] dark:bg-[#3fb68e]/10 dark:text-[#3fb68e] border border-[#0a5c38]/30 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle className="size-4" />
            <span>{successMessage}</span>
          </div>
          <button onClick={() => setSuccessMessage(null)} className="text-xs underline font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-[6px] bg-destructive/10 text-destructive border border-destructive/30 text-xs font-semibold flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertCircle className="size-4" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-xs underline font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {blogDuplicates.length > 0 && (
        <div className="p-3.5 rounded-[6px] bg-amber-500/10 text-amber-900 dark:text-amber-200 border border-amber-500/30 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="font-semibold">
              {blogDuplicates.length} duplicate blog row(s) detected (IDs: #{blogDuplicates.map((d) => d.duplicateId).join(", #")}).
            </p>
            <p className="text-[11px] opacity-90">
              {blogDuplicates
                .map((d) => `#${d.duplicateId} (${d.duplicateSlug}) -> canonical #${d.canonicalId} (${d.canonicalSlug})`)
                .join("; ")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDedupeConfirmOpen(true)}
            className="shrink-0 px-3 py-1.5 rounded-[6px] bg-amber-600 text-white font-semibold hover:bg-amber-700 cursor-pointer"
          >
            Deduplicate (Keep Canonical &amp; 301)
          </button>
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="p-12 text-center border border-border bg-card rounded-[8px] space-y-3">
          <Loader2 className="size-6 animate-spin text-[#0a5c38] dark:text-[#3fb68e] mx-auto" />
          <p className="text-xs text-muted-foreground">Loading blog articles...</p>
        </div>
      ) : posts.length === 0 ? (
        <div className="p-12 text-center border border-border bg-card rounded-[8px] space-y-3">
          <FileText className="size-8 text-muted-foreground mx-auto" />
          <p className="text-sm font-semibold text-foreground">No blog posts found</p>
          <p className="text-xs text-muted-foreground">Click "Create New Article" to publish your first post.</p>
        </div>
      ) : (
        <div className="rounded-[8px] border border-border bg-card shadow-xs overflow-hidden">
          <AdminTableScrollContainer>
          <table className="w-full min-w-[1024px] text-left border-collapse font-sans">
            <thead>
              <tr className="border-b border-border bg-muted/20 text-[11px] font-semibold text-muted-foreground uppercase font-mono tracking-wider">
                <th className="p-3.5">Article Title</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Author</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5">Created Date</th>
                <th className={`p-3.5 text-right ${STICKY_ACTIONS_TH_CLASS}`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {pageSlice(posts, page, 25).map((post) => (
                <tr key={post.id} className="hover:bg-muted/10 transition-colors">
                  <td className="p-3.5 font-semibold text-foreground max-w-[280px]">
                    <div className="truncate font-bold">{post.title}</div>
                    <div className="font-mono text-[11px] text-muted-foreground truncate">/blog/{post.slug}</div>
                  </td>
                  <td className="p-3.5">
                    <span className="bg-muted px-2 py-0.5 rounded text-[11px] font-medium text-foreground">
                      {post.category}
                    </span>
                  </td>
                  <td className="p-3.5 text-muted-foreground font-medium">
                    <div>{post.author}</div>
                    {post.reviewed_by ? (
                      <div className="text-[10px] text-muted-foreground/80">Reviewed: {post.reviewed_by}</div>
                    ) : null}
                  </td>
                  <td className="p-3.5">
                    <button
                      onClick={() => handleTogglePublish(post)}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] text-[11px] font-bold font-mono uppercase cursor-pointer ${
                        post.is_published
                          ? "bg-[#15803D]/10 text-[#15803D] dark:bg-[#15803D]/20 dark:text-[#3fb68e]"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {post.is_published ? (
                        <>
                          <Eye className="size-3" /> Published
                        </>
                      ) : post.workflow_status === "scheduled" ? (
                        <>
                          <CalendarClock className="size-3" /> Scheduled
                        </>
                      ) : (
                        <>
                          <EyeOff className="size-3" /> {post.workflow_status === "in_review" ? "In Review" : post.workflow_status === "approved" ? "Approved" : post.workflow_status === "archived" ? "Archived" : "Draft"}
                        </>
                      )}
                    </button>
                    {!post.is_published && post.scheduled_publish_at ? (
                      <div className="mt-1 text-[10px] font-mono text-muted-foreground">
                        {safeFormatDateTime(post.scheduled_publish_at, post.scheduled_publish_at)}
                      </div>
                    ) : null}
                  </td>
                  <td className="p-3.5 font-mono text-muted-foreground">
                    {safeFormatDateTime(post.created_at, "Recent")}
                  </td>
                  <td className={`text-right whitespace-nowrap ${STICKY_ACTIONS_TD_CLASS}`}>
                    <div className="inline-flex items-center justify-end gap-1.5">
                    {!post.is_published && post.workflow_status !== "in_review" && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await adminApi.submitBlogForReview(post.id);
                            setSuccessMessage(`"${post.title}" submitted for review.`);
                            await fetchPosts();
                          } catch (err: unknown) {
                            const msg =
                              err && typeof err === "object" && "message" in err
                                ? String((err as { message: unknown }).message)
                                : "Failed to submit for review.";
                            setError(msg);
                          }
                        }}
                        className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors cursor-pointer"
                        title="Submit draft for review"
                        aria-label={`Submit ${post.title} for review`}
                      >
                        <Send className="size-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSchedulePost(post);
                        setScheduleDateTime(
                          post.scheduled_publish_at
                            ? String(post.scheduled_publish_at).slice(0, 16)
                            : "",
                        );
                      }}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors cursor-pointer"
                      title="Schedule publication"
                      aria-label={`Schedule publication for ${post.title}`}
                    >
                      <CalendarClock className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPost(post)}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors cursor-pointer"
                      title="Generate signed expiring preview link"
                      aria-label={`Share preview link for ${post.title}`}
                    >
                      <Link2 className="size-4" />
                    </button>
                    <Link
                      to="/blog/$slug"
                      params={{ slug: post.slug }}
                      search={post.is_published ? undefined : { preview: "1" }}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors"
                      title={post.is_published ? "View public article" : "Preview draft (staff-only)"}
                      aria-label={post.is_published ? `View ${post.title}` : `Preview draft ${post.title}`}
                    >
                      <ExternalLink className="size-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setHistoryPost(post)}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors cursor-pointer"
                      title="Version history"
                      aria-label={`Version history for ${post.title}`}
                    >
                      <History className="size-4" />
                    </button>
                    {canWriteBlog && (
                    <button
                      onClick={() => openEditModal(post)}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-border hover:bg-muted rounded text-foreground transition-colors cursor-pointer"
                      title="Edit article"
                    >
                      <Edit className="size-4" />
                    </button>
                    )}
                    {canDeleteBlog && (
                    <button
                      onClick={() => handleDelete(post)}
                      className="inline-flex min-h-[44px] min-w-[44px] sm:min-h-[32px] sm:min-w-[32px] items-center justify-center p-1.5 bg-background border border-destructive/30 hover:bg-destructive/10 text-destructive rounded transition-colors cursor-pointer"
                      title="Delete article"
                    >
                      <Trash2 className="size-4" />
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

      <Pagination label="Blog posts pagination" itemLabel="posts" page={page} total={posts.length} pageSize={25} onPageChange={setPage} disabled={loading} />

      {/* Modal Form */}
      <AccessibleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingPost ? "Edit Blog Article" : "Create New Blog Article"}
        description="Write or update an anti-scam guide or editorial article for RecruitmentAlert."
        maxWidth="max-w-2xl"
      >
            <form onSubmit={handleSubmit} noValidate className="space-y-4 text-xs font-sans pt-1">
              <FormSteps steps={BLOG_STEPS} currentStep={formStep} onStepChange={(next) => { setFormStep(next); setFormStepError(""); }} />
              {formStepError && <p role="alert" className="rounded-[6px] bg-destructive/10 px-3 py-2 text-destructive">{formStepError}</p>}
              {formStep === 0 && (<>
              {modalError && (
                <div role="alert" className="p-3 rounded-[6px] bg-destructive/10 text-destructive border border-destructive/30 text-xs font-semibold flex items-center justify-between gap-2">
                  <span>{modalError}</span>
                  <button type="button" onClick={() => setModalError(null)} className="text-xs underline font-bold cursor-pointer shrink-0">
                    Dismiss
                  </button>
                </div>
              )}
              <div className="space-y-1">
                <label htmlFor="blog-title" className="font-semibold text-foreground uppercase tracking-wider font-mono">Title</label>
                <input
                  id="blog-title"
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. How to spot a fake NNPC recruitment..."
                  className="w-full p-2.5 bg-background border border-border rounded-[6px] text-sm text-foreground focus:outline-none focus:border-primary font-sans"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="blog-slug" className="font-semibold text-foreground uppercase tracking-wider font-mono">URL Slug</label>
                  <input
                    id="blog-slug"
                    type="text"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    placeholder="spot-fake-nnpc-recruitment"
                    className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs font-mono text-foreground focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="blog-category" className="font-semibold text-foreground uppercase tracking-wider font-mono">Category</label>
                  <input
                    id="blog-category"
                    type="text"
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value)}
                    placeholder="Scam Prevention"
                    className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="blog-author" className="font-semibold text-foreground uppercase tracking-wider font-mono">Author</label>
                  <input
                    id="blog-author"
                    type="text"
                    value={formAuthor}
                    onChange={(e) => setFormAuthor(e.target.value)}
                    placeholder="Shamsuddeen Yusuf"
                    className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                  />
                </div>

                <div className="space-y-1">
                  <label htmlFor="blog-read-time" className="font-semibold text-foreground uppercase tracking-wider font-mono">Read Time</label>
                  <input
                    id="blog-read-time"
                    type="text"
                    value={formReadTime}
                    onChange={(e) => setFormReadTime(e.target.value)}
                    placeholder="5 min read"
                    className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="blog-publish-date" className="font-semibold text-foreground uppercase tracking-wider font-mono">Publish Date</label>
                <input
                  id="blog-publish-date"
                  type="date"
                  value={formPublishDate}
                  onChange={(e) => setFormPublishDate(e.target.value)}
                  className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="blog-excerpt" className="font-semibold text-foreground uppercase tracking-wider font-mono">Short Excerpt</label>
                <textarea
                  id="blog-excerpt"
                  rows={2}
                  value={formExcerpt}
                  onChange={(e) => setFormExcerpt(e.target.value)}
                  placeholder="Short article summary shown on guide listings..."
                  className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="blog-meta-description" className="font-semibold text-foreground uppercase tracking-wider font-mono">
                  SEO Meta Description (optional)
                </label>
                <input
                  id="blog-meta-description"
                  type="text"
                  maxLength={200}
                  value={formMetaDescription}
                  onChange={(e) => setFormMetaDescription(e.target.value)}
                  placeholder="Defaults to excerpt if left blank (~140-160 characters ideal for Google snippets)..."
                  className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                />
              </div>

              {editingPost && editingPost.is_published && formSlug.trim() && formSlug.trim() !== editingPost.slug && (
                <div className="flex items-start gap-2 rounded-[6px] border border-amber-500/30 bg-amber-500/10 p-2.5">
                  <input
                    type="checkbox"
                    id="create-blog-redirect"
                    checked={formCreateRedirect}
                    onChange={(e) => setFormCreateRedirect(e.target.checked)}
                    className="mt-0.5 size-4 rounded accent-[#0a5c38]"
                  />
                  <label htmlFor="create-blog-redirect" className="text-xs text-foreground cursor-pointer font-sans leading-snug">
                    Create a <strong>301 redirect</strong> from <code className="font-mono">/blog/{editingPost.slug}</code> to{" "}
                    <code className="font-mono">/blog/{formSlug.trim()}</code> to prevent broken links (requires <code className="font-mono">redirects:write</code> permission).
                  </label>
                </div>
              )}

              </>)}
              {formStep === 1 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="blog-content" className="font-semibold text-foreground uppercase tracking-wider font-mono">
                    Article Content (Markdown supported)
                  </label>
                  <div className="inline-flex rounded-[6px] border border-border bg-muted/40 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("write")}
                      className={`px-2.5 py-1 rounded cursor-pointer ${previewMode === "write" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      Write
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("desktop")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer ${previewMode === "desktop" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      <Monitor className="size-3" /> Desktop Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("mobile")}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded cursor-pointer ${previewMode === "mobile" ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                    >
                      <Smartphone className="size-3" /> Mobile 375px
                    </button>
                  </div>
                </div>

                {previewMode === "write" ? (
                  <>
                    {internalLinks.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-border bg-muted/20 p-2">
                        <label htmlFor="blog-internal-link-picker" className="text-[11px] font-semibold text-muted-foreground">
                          Internal Job / Agency Link Picker:
                        </label>
                        <select
                          id="blog-internal-link-picker"
                          value={selectedInternalLink}
                          onChange={(e) => setSelectedInternalLink(e.target.value)}
                          className="flex-1 min-w-[200px] p-1.5 bg-background border border-border rounded text-xs text-foreground"
                        >
                          <option value="">Select job or agency page to insert...</option>
                          {internalLinks.map((item) => (
                            <option key={item.path} value={`${item.label}|||${item.path}`}>
                              {item.label} ({item.path})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={!selectedInternalLink}
                          onClick={() => {
                            if (!selectedInternalLink) return;
                            const [rawLabel, path] = selectedInternalLink.split("|||");
                            const cleanLabel = rawLabel.replace(/^(Job|Agency):\s*/i, "").trim();
                            setFormContent((prev) => `${prev ? `${prev.trimEnd()}\n\n` : ""}[${cleanLabel}](${path})`);
                            setSelectedInternalLink("");
                          }}
                          className="px-2.5 py-1.5 rounded border border-border bg-background text-xs font-semibold text-primary hover:bg-muted disabled:opacity-40 cursor-pointer"
                        >
                          Insert Link
                        </button>
                      </div>
                    )}
                    <textarea
                      id="blog-content"
                      rows={10}
                      value={formContent}
                      onChange={(e) => setFormContent(e.target.value)}
                      placeholder="Write your article in Markdown..."
                      className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs font-mono text-foreground focus:outline-none focus:border-primary"
                      required
                    />
                  </>
                ) : (
                  <div
                    className={`rounded-[10px] border border-border bg-background p-4 mx-auto overflow-y-auto max-h-[340px] space-y-3 ${
                      previewMode === "mobile" ? "max-w-[375px] shadow-md" : "w-full"
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {formCategory || "Recruitment Guides"} · {previewMode === "mobile" ? "375px Mobile Preview" : "Desktop Preview"}
                    </p>
                    <h3 className="text-lg font-bold text-foreground leading-snug">
                      {formTitle || "Untitled Article"}
                    </h3>
                    {formExcerpt ? <p className="text-xs text-muted-foreground">{formExcerpt}</p> : null}
                    <div className="border-t border-border pt-3 whitespace-pre-wrap text-xs leading-relaxed text-foreground font-sans">
                      {formContent || "Nothing written yet."}
                    </div>
                  </div>
                )}

                {[formTitle, formExcerpt, formMetaDescription, formContent, formCategory].some((v) => v.includes("\u2014")) ? (
                  <p className="text-[11px] text-destructive font-medium">
                    Remove em dashes (—) before publishing. Editorial rules forbid em dashes in public articles.
                  </p>
                ) : null}
              </div>

              )}
              {formStep === 2 && (<>
              <ImageUpload
                kind="cover"
                label="Cover image"
                currentUrl={formCoverImage || null}
                onChange={(val) => {
                  setFormCoverDataUrl(val);
                  if (val) setCoverDirty(true);
                }}
                hint="Clean flat illustration, Nigerian people, white background, emerald accent, no text or logos."
              />

              <div className="rounded-[6px] border border-border bg-muted/20 p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="blog-cover-library" className="font-semibold text-foreground uppercase tracking-wider font-mono text-[11px]">
                    Or Pick Active Cover from Media Library
                  </label>
                  {(formCoverImage || formCoverDataUrl) && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormCoverDataUrl(null);
                        setFormCoverImage("");
                        setCoverDirty(true);
                      }}
                      className="text-[11px] font-semibold text-destructive hover:underline cursor-pointer"
                    >
                      Clear Cover (Use Branded Band)
                    </button>
                  )}
                </div>
                <select
                  id="blog-cover-library"
                  value={formCoverDataUrl ? "" : formCoverImage}
                  disabled={loadingCovers}
                  onChange={(e) => {
                    setFormCoverDataUrl(null);
                    setFormCoverImage(e.target.value);
                    setCoverDirty(true);
                  }}
                  className="w-full p-2 bg-background border border-border rounded-[6px] text-xs text-foreground focus:outline-none focus:border-primary font-sans"
                >
                  <option value="">{loadingCovers ? "Loading media library covers..." : "— No custom cover (use branded band fallback) —"}</option>
                  {libraryCovers.map((asset) => (
                    <option key={asset.id} value={asset.url}>
                      {asset.ownerKey} ({asset.url})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="is_published"
                  checked={formIsPublished}
                  onChange={(e) => setFormIsPublished(e.target.checked)}
                  className="size-4 rounded accent-[#0a5c38]"
                />
                <label htmlFor="is_published" className="font-semibold text-foreground cursor-pointer font-sans">
                  Publish article immediately to public website (/blog)
                </label>
              </div>

              </>)}
              {formStep === 3 && (
                <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Title</dt><dd>{formTitle || "Not entered"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Slug</dt><dd className="break-all">{formSlug || "Generated on save"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Category</dt><dd>{formCategory || "Not entered"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Author</dt><dd>{formAuthor || "Not entered"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Publish date</dt><dd>{formPublishDate || "On save"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Cover</dt><dd>{formCoverDataUrl ? "New cover attached" : formCoverImage ? "Media library cover selected" : "Branded band fallback"}</dd></div>
                  <div><dt className="font-semibold text-muted-foreground">Visibility</dt><dd>{formIsPublished ? "Publish immediately" : "Save unpublished"}</dd></div>
                  <div className="sm:col-span-2"><dt className="font-semibold text-muted-foreground">Excerpt</dt><dd>{formExcerpt || "Not entered"}</dd></div>
                </dl>
              )}
              <div className="flex justify-end gap-3 pt-4 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-[6px] border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <FormStepFooter currentStep={formStep} totalSteps={BLOG_STEPS.length} onBack={() => { setFormStep((value) => Math.max(0, value - 1)); setFormStepError(""); }} onNext={goNextBlogStep} submitLabel={editingPost ? "Save Changes" : "Create Post"} submitting={submitting} />
            </form>
      </AccessibleModal>

      {postToDelete && (
        <ConfirmDialog
          title="Delete blog post?"
          description="Are you sure you want to delete this blog post?"
          confirmLabel="Delete Permanently"
          onConfirm={confirmDeletePost}
          onClose={() => setPostToDelete(null)}
          details={
            <div className="font-semibold text-foreground">{postToDelete.title}</div>
          }
        />
      )}

      {dedupeConfirmOpen && blogDuplicates.length > 0 && (
        <ConfirmDialog
          title="Deduplicate legacy blog rows?"
          description="Removes duplicate rows while preserving canonical articles and active 301 redirects so no URL returns 404."
          confirmLabel="Remove Duplicates & Keep 301s"
          onConfirm={async () => {
            try {
              const res = await adminApi.dedupeBlogPosts(false);
              if (res.removedIds.length > 0) {
                setSuccessMessage(
                  `Removed duplicate blog IDs: #${res.removedIds.join(", #")}. Preserved 301 redirects: ${res.ensuredRedirects.join(", ") || "existing canonical rules"}.`,
                );
              }
              if (res.skippedDuplicates && res.skippedDuplicates.length > 0) {
                setError(
                  `Skipped ${res.skippedDuplicates.length} duplicate(s) for safety: ${res.skippedDuplicates
                    .map((s) => `#${s.duplicateId} (${s.reason})`)
                    .join("; ")}`,
                );
              }
              setDedupeConfirmOpen(false);
              await fetchPosts();
            } catch (err: unknown) {
              const msg =
                err && typeof err === "object" && "message" in err && typeof err.message === "string"
                  ? err.message
                  : "Failed to deduplicate blog posts.";
              setError(msg);
              setDedupeConfirmOpen(false);
            }
          }}
          onClose={() => setDedupeConfirmOpen(false)}
          details={
            <div className="space-y-1 text-xs">
              {blogDuplicates.map((d) => (
                <div key={d.duplicateId}>
                  Remove <strong>#{d.duplicateId}</strong> ({d.duplicateSlug}) — keep canonical{" "}
                  <strong>#{d.canonicalId}</strong> ({d.canonicalSlug})
                </div>
              ))}
            </div>
          }
        />
      )}

      {historyPost && (
        <ContentHistoryModal
          isOpen={Boolean(historyPost)}
          entityType="blog_post"
          entityId={historyPost.id}
          entityLabel={historyPost.title}
          onClose={() => setHistoryPost(null)}
          onRestored={() => void fetchPosts()}
        />
      )}

      {previewPost && (
        <SharePreviewModal
          isOpen={Boolean(previewPost)}
          entityType="blog_post"
          entityId={previewPost.id}
          entityLabel={previewPost.title}
          onClose={() => setPreviewPost(null)}
        />
      )}

      {schedulePost && (
        <AccessibleModal
          isOpen={Boolean(schedulePost)}
          onClose={() => setSchedulePost(null)}
          title={`Schedule Blog Publish — ${schedulePost.title}`}
        >
          <div className="space-y-4 text-xs">
            <p className="text-muted-foreground">
              Scheduled blog posts must pass em-dash, cover, and independent reviewer gates. The background worker publishes due articles without overwriting editorial history.
            </p>
            <div className="space-y-1">
              <label htmlFor="blog-schedule-dt" className="font-semibold text-foreground block">
                Publish Date &amp; Time (Local Browser Time)
              </label>
              <input
                id="blog-schedule-dt"
                type="datetime-local"
                value={scheduleDateTime}
                onChange={(e) => setScheduleDateTime(e.target.value)}
                className="w-full p-2.5 bg-background border border-border rounded-[6px] text-xs text-foreground"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-border">
              {schedulePost.workflow_status === "scheduled" && (
                <button
                  type="button"
                  disabled={schedulingBusy}
                  onClick={async () => {
                    setSchedulingBusy(true);
                    try {
                      await adminApi.scheduleBlogPost(schedulePost.id, { cancel: true });
                      setSuccessMessage(`Cancelled schedule for "${schedulePost.title}".`);
                      setSchedulePost(null);
                      await fetchPosts();
                    } catch (err: any) {
                      setError(err?.message || "Failed to cancel schedule.");
                    } finally {
                      setSchedulingBusy(false);
                    }
                  }}
                  className="px-3 py-2 rounded-[6px] border border-destructive/40 text-destructive font-semibold hover:bg-destructive/10 cursor-pointer"
                >
                  Cancel Schedule
                </button>
              )}
              <button
                type="button"
                onClick={() => setSchedulePost(null)}
                className="px-3 py-2 rounded-[6px] border border-border bg-card font-semibold cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                disabled={schedulingBusy || !scheduleDateTime}
                onClick={async () => {
                  setSchedulingBusy(true);
                  try {
                    const iso = new Date(scheduleDateTime).toISOString();
                    await adminApi.scheduleBlogPost(schedulePost.id, { scheduled_publish_at: iso });
                    setSuccessMessage(`Scheduled "${schedulePost.title}" for ${iso}.`);
                    setSchedulePost(null);
                    await fetchPosts();
                  } catch (err: any) {
                    setError(err?.message || "Failed to schedule blog post.");
                  } finally {
                    setSchedulingBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-[6px] bg-[#0a5c38] text-white font-semibold hover:bg-[#0f7a4a] disabled:opacity-50 cursor-pointer"
              >
                {schedulingBusy ? "Saving..." : "Save Schedule"}
              </button>
            </div>
          </div>
        </AccessibleModal>
      )}
    </div>
  );
}

