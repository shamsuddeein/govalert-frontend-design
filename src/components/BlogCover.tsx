// Blog cover visual for the blog index and article pages.
//
// Renders the post's real cover image when one is supplied. The
// blog_posts table has no cover column yet; the moment one exists and
// the API passes cover_image through, real covers appear with no
// redesign. Until then (and for any post without one) it renders a
// calm branded band — emerald, the RecruitmentAlert wordmark and the
// article's category. No stock imagery, ever.
export function BlogCover({
  categoryDisplay,
  coverImage,
  variant = "article",
  title,
}: {
  categoryDisplay: string;
  coverImage?: string | null;
  variant?: "article" | "index";
  title?: string;
}) {
  const url = (coverImage || "").trim();

  if (url) {
    return (
      <img
        src={url}
        alt={title ? `Cover image for ${title}` : `${categoryDisplay} article cover`}
        loading={variant === "article" ? "eager" : "lazy"}
        decoding="async"
        className={`w-full rounded-[18px] border border-border bg-[#f5f5f7] dark:bg-white/[0.06] object-cover ${
          variant === "index" ? "aspect-[16/9]" : "aspect-[2/1]"
        }`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex w-full items-center justify-between gap-4 rounded-[18px] bg-[#0a5c38] dark:bg-[#0e3d27] px-5 sm:px-7 ${
        variant === "article" ? "py-7 sm:py-9" : "py-5"
      }`}
    >
      <div className="min-w-0">
        <div className="font-sans text-[10px] font-bold uppercase tracking-[0.14em] text-white/70">
          {categoryDisplay}
        </div>
        <div className="mt-1 font-sans text-[17px] sm:text-[19px] font-bold text-white">
          Recruitment<span className="font-normal">Alert</span> Blog
        </div>
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/12">
        <svg className="size-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 13l4 4L19 7" />
        </svg>
      </span>
    </div>
  );
}
