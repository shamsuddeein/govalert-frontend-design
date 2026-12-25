import { useState } from "react";
import { mediaSrc } from "../lib/mediaSrc";

// Blog cover visual for the blog index and article pages.
// Respects natural aspect ratios so 3:1 (1200x400) panoramic editorial
// covers never slice subjects' faces inside 16:9 cards or 2:1 headers.
// A muted placeholder with the title initial sits behind the image, so a
// pending/failed cover never leaves a blank box.
export function BlogCover({
  categoryDisplay,
  coverImage,
  slug,
  variant = "article",
  title,
  decorative = false,
  priority = false,
}: {
  categoryDisplay: string;
  coverImage?: string | null;
  slug?: string | null;
  variant?: "article" | "index";
  title?: string;
  decorative?: boolean;
  /** Eager-load with high fetch priority (article hero / first index cards). */
  priority?: boolean;
}) {
  const url = mediaSrc(coverImage);
  // Cutover stage 3: dimensions come from the loaded DB media image
  // itself, not the blogCovers registry. Default 2:1 until load; a
  // panoramic (3:1) cover switches to contain/3:1 on load.
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const imgWidth = natural?.w ?? 1200;
  const imgHeight = natural?.h ?? 675;
  const ratio = imgWidth / imgHeight;
  const isPanoramic = ratio >= 2.4;
  const isSixteenNine = ratio <= 1.85;
  const onImgLoad = (e: { currentTarget: HTMLImageElement }) => {
    const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
    if (w > 0 && h > 0) setNatural((prev) => (prev?.w === w && prev?.h === h ? prev : { w, h }));
  };
  const initial = (title || categoryDisplay || "R").trim().charAt(0).toUpperCase() || "R";
  const eager = priority || variant === "article";

  if (url) {
    if (variant === "index") {
      return (
        <div className="relative w-full aspect-[16/9] overflow-hidden rounded-[14px] border border-border bg-muted dark:bg-white/[0.06] flex items-center justify-center">
          <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-4xl font-bold text-muted-foreground/40">
            {initial}
          </span>
          <img
            src={url}
            alt={decorative ? "" : title || `${categoryDisplay} article illustration`}
            aria-hidden={decorative ? "true" : undefined}
            width={imgWidth}
            height={imgHeight}
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 380px"
            loading={eager ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : undefined}
            decoding="async"
            onLoad={onImgLoad}
            className={
              isPanoramic
                ? "relative z-10 w-full h-full object-contain p-1.5 bg-[#f8f9fa] dark:bg-white/[0.06]"
                : "relative z-10 w-full h-full object-cover bg-[#f8f9fa] dark:bg-white/[0.06]"
            }
          />
        </div>
      );
    }

    return (
      <div
        className={`relative w-full overflow-hidden rounded-[16px] border border-border bg-muted dark:bg-white/[0.06] ${
          isPanoramic ? "aspect-[3/1]" : isSixteenNine ? "aspect-[16/9]" : "aspect-[2/1]"
        }`}
      >
        <span aria-hidden="true" className="absolute inset-0 grid place-items-center text-5xl font-bold text-muted-foreground/40">
          {initial}
        </span>
        <img
          src={url}
          alt={decorative ? "" : title || `${categoryDisplay} article illustration`}
          aria-hidden={decorative ? "true" : undefined}
          width={imgWidth}
          height={imgHeight}
          sizes="(max-width: 640px) 100vw, 760px"
          loading="eager"
          fetchPriority="high"
          decoding="async"
          onLoad={onImgLoad}
          className="relative z-10 w-full h-full object-cover bg-[#f8f9fa] dark:bg-white/[0.06]"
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
