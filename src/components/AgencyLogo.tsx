import { useEffect, useState } from "react";
import {
  agencyLogoIsWide,
  agencyLogoNeedsDarkChip,
  agencyLogoSlug,
  localAgencyLogoUrl,
} from "../lib/agencyLogos";

export interface AgencyLogoProps {
  short: string;
  name?: string;
  url?: string | null;
  logoNeedsDarkChip?: boolean | null;
  logoIsWide?: boolean | null;
  size?: number;
  maxWidth?: number;
  compact?: boolean;
  className?: string;
  rounded?: string;
  uniform?: boolean;
  priority?: boolean;
}

export function isClearbitLogoUrl(url: string): boolean {
  try {
    return new URL(url).hostname.toLowerCase() === "logo.clearbit.com";
  } catch {
    return url.toLowerCase().includes("logo.clearbit.com");
  }
}

export function isMigratedLibraryLogo(url: string, short: string): boolean {
  const slug = agencyLogoSlug(short);
  if (!slug) return false;
  return (
    url.startsWith(`/agencies/${slug}.svg`) ||
    url.startsWith(`/api/v1/media/logo/${slug}`)
  );
}

/**
 * Genuine official organisation logo (self-hosted or admin-uploaded).
 * Shown for identification only — does not imply endorsement.
 * Falls back to an aria-hidden monogram tile if unavailable or broken.
 */
export function AgencyLogo({
  short,
  name,
  url,
  logoNeedsDarkChip,
  logoIsWide,
  size = 40,
  maxWidth,
  compact = false,
  className = "",
  rounded = "rounded-[8px]",
  uniform = false,
  priority = false,
}: AgencyLogoProps) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const dbUrl = (url || "").trim();
  const adminUrl = dbUrl && !isClearbitLogoUrl(dbUrl) ? dbUrl : "";
  const src = adminUrl || localAgencyLogoUrl(short);
  const labelTarget = (name || short || "Organisation").trim();
  const altText = `${labelTarget} logo`;
  const fallbackDarkChip =
    agencyLogoNeedsDarkChip(short) &&
    (!adminUrl || isMigratedLibraryLogo(adminUrl, short));
  const darkChip =
    typeof logoNeedsDarkChip === "boolean"
      ? logoNeedsDarkChip
      : fallbackDarkChip;

  useEffect(() => {
    setFailed(false);
    // Do not reset loaded here: cached images fire onLoad/ref before
    // effects run, and resetting left logos stuck at opacity-0.
  }, [src]);

  // Cached images can finish before React attaches onLoad; the ref check
  // keeps the opacity transition from leaving a blank white box.
  const imgRef = (img: HTMLImageElement | null) => {
    if (img && img.complete && img.naturalWidth > 0) setLoaded(true);
  };
  const imgClass = (extra = "") =>
    `h-auto w-auto max-h-full max-w-full object-contain transition-opacity duration-200 ${
      loaded ? "opacity-100" : "opacity-0"
    } ${extra}`;

  if (!src || failed) {
    const rawShort = (short || "").trim();
    const fallbackLabel =
      rawShort && rawShort.length <= 8
        ? rawShort.toUpperCase()
        : (name || rawShort || "?")
            .trim()
            .split(/\s+/)
            .slice(0, 4)
            .map((word) => word[0])
            .join("")
            .toUpperCase() || "?";
    const fallbackFontSize = Math.max(
      9,
      Math.min(Math.round(size * 0.3), Math.floor((size * 1.7) / Math.max(fallbackLabel.length, 1))),
    );
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center text-center overflow-hidden bg-primary text-primary-foreground font-sans font-bold ${rounded} ${className}`}
        style={{
          width: Math.max(size, Math.ceil(fallbackLabel.length * fallbackFontSize * 0.68) + 14),
          height: size,
          fontSize: fallbackFontSize,
        }}
      >
        {fallbackLabel}
      </span>
    );
  }

  if (uniform) {
    return (
      <span
        className={`flex h-16 w-full items-center justify-center overflow-hidden rounded-[12px] border border-border bg-white dark:bg-white/92 dark:border-white/15 p-1.5 ${className}`}
      >
        <img
          ref={imgRef}
          src={src}
          alt={altText}
          width={96}
          height={48}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className={imgClass(darkChip ? "brightness-0" : "")}
        />
      </span>
    );
  }

  // Cap horizontal banner logos in compact/feed rows so wide wordmarks
  // never crush long agency names on 320px screens or stagger desktop feeds.
  // Exception: known very-wide wordmarks (WFP, FPE, AUN) get a much wider
  // tile — at the normal 1.45x cap they render only a few pixels tall
  // (FPE is ~8.3:1) and are illegible. The vw guard keeps the tile from
  // crushing the agency name beside it on narrow phones.
  const wide =
    typeof logoIsWide === "boolean" ? logoIsWide : agencyLogoIsWide(short);
  const resolvedMaxWidth =
    maxWidth ??
    (wide
      ? Math.round(size * (compact ? 3.8 : 3.4))
      : compact
        ? Math.round(size * 1.45)
        : Math.round(size * 3));
  const tileMaxWidth = wide
    ? `min(${resolvedMaxWidth}px, 58vw)`
    : resolvedMaxWidth;

  // Compact tiles may grow to resolvedMaxWidth so wide wordmarks are
  // contained at a readable height instead of being squeezed into a
  // square sliver; height stays fixed at `size` and the image is
  // centred with object-contain, never cropped or stretched.
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border ${
        wide ? "px-2.5 py-1.5" : "px-2 py-1"
      } ${
        darkChip ? "bg-[#0a5c38]" : "bg-white dark:bg-white/92"
      } ${rounded} ${className}`}
      style={{ height: size, width: "fit-content", minWidth: size, maxWidth: tileMaxWidth }}
    >
      <img
        ref={imgRef}
        src={src}
        alt={altText}
        width={resolvedMaxWidth}
        height={size}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={imgClass()}
        style={{
          maxWidth: wide
            ? `min(${resolvedMaxWidth - 20}px, calc(58vw - 20px))`
            : resolvedMaxWidth - 16,
          maxHeight: wide ? size - 8 : size - 4,
        }}
      />
    </span>
  );
}
