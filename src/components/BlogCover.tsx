import { blogCover } from "../lib/blogCovers";

// Blog cover visual for the blog index and article pages.
// Respects natural aspect ratios so 3:1 (1200x400) panoramic editorial
// covers never slice subjects' faces inside 16:9 cards or 2:1 headers.
export function BlogCover({
  categoryDisplay,
  coverImage,
  slug,
  variant = "article",
  title,
  decorative = false,
}: {
  categoryDisplay: string;
  coverImage?: string | null;
  slug?: string | null;
  variant?: "article" | "index";
  title?: string;
  decorative?: boolean;
}) {
  const url = (coverImage || "").trim();
  const meta = slug ? blogCover(slug) : null;
  const imgWidth = meta?.width ?? 1200;
  const imgHeight = meta?.height ?? 600;
  const isPanoramic = imgWidth / imgHeight >= 2.4;

  if (url) {
    if (variant === "index") {
      return (
        <div className="w-full aspect-[16/9] overflow-hidden rounded-[14px] border border-border bg-[#f8f9fa] dark:bg-white/[0.06] flex items-center justify-center">
          <img
            src={url}
            alt={decorative ? "" : title || `${categoryDisplay} article illustration`}
            aria-hidden={decorative ? "true" : undefined}
            width={imgWidth}
            height={imgHeight}
            loading="lazy"
            decoding="async"
            className={
              isPanoramic
                ? "w-full h-full object-contain p-1.5"
                : "w-full h-full object-cover"
            }
          />
        </div>
      );
    }

    return (
      <div
        className={`w-full overflow-hidden rounded-[16px] border border-border bg-[#f8f9fa] dark:bg-white/[0.06] ${
          isPanoramic ? "aspect-[3/1]" : "aspect-[2/1]"
        }`}
      >
        <img
          src={url}
          alt={decorative ? "" : title || `${categoryDisplay} article illustration`}
          aria-hidden={decorative ? "true" : undefined}
          width={imgWidth}
          height={imgHeight}
          loading="eager"
          decoding="async"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex w-full items-center justify-between gap-4 rounded-[16px] bg-[#0a5c38] dark:bg-[#0e3d27] px-5 sm:px-7 ${
        variant === "article" ? "py-7 sm:py-9" : "py-5"
      }`}
    >
      <div className="min-w-0">
        <div className="font-sans text-[10px] font-bold uppercase tracking-[0.14em] text-white/80">
          {categoryDisplay}
        </div>
        <div className="mt-1 font-sans text-[17px] sm:text-[19px] font-bold text-white">
          Recruitment<span className="font-normal">Alert</span> Blog
        </div>
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/15">
        <svg className="size-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 13l4 4L19 7" />
        </svg>
      </span>
    </div>
  );
}
