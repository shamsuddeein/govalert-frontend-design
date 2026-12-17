import { useEffect, useState } from "react";
import {
  agencyLogoNeedsDarkChip,
  agencyLogoSlug,
  localAgencyLogoUrl,
} from "../lib/agencyLogos";

export interface AgencyLogoProps {
  short: string;
  name?: string;
  url?: string | null;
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
  size = 40,
  maxWidth,
  compact = false,
  className = "",
  rounded = "rounded-[8px]",
  uniform = false,
  priority = false,
}: AgencyLogoProps) {
  const [failed, setFailed] = useState(false);
  const dbUrl = (url || "").trim();
  const adminUrl = dbUrl && !isClearbitLogoUrl(dbUrl) ? dbUrl : "";
  const src = adminUrl || localAgencyLogoUrl(short);
  const labelTarget = (name || short || "Organisation").trim();
  const altText = `${labelTarget} logo`;
  const darkChip =
    agencyLogoNeedsDarkChip(short) &&
    (!adminUrl || isMigratedLibraryLogo(adminUrl, short));

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        aria-hidden="true"
        className={`inline-flex shrink-0 items-center justify-center text-center overflow-hidden bg-primary text-primary-foreground font-sans font-bold ${rounded} ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)) }}
      >
        {(short || name || "?").trim().slice(0, 4).toUpperCase()}
      </span>
    );
  }

  if (uniform) {
    return (
      <span
        className={`flex h-16 w-full items-center justify-center overflow-hidden rounded-[12px] border border-border bg-white dark:bg-white/92 dark:border-white/15 p-1.5 ${className}`}
      >
        <img
          src={src}
          alt={altText}
          width={96}
          height={48}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={`max-h-full max-w-full object-contain ${darkChip ? "brightness-0 opacity-85" : ""}`}
        />
      </span>
    );
  }

  // Cap horizontal banner logos in compact/feed rows so wide wordmarks
  // never crush long agency names on 320px screens or stagger desktop feeds.
  const resolvedMaxWidth =
    maxWidth ?? (compact ? Math.round(size * 1.45) : Math.round(size * 3));

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border px-2 py-1 ${
        darkChip ? "bg-[#0a5c38]" : "bg-white dark:bg-white/92"
      } ${rounded} ${className}`}
      style={{ height: size, width: compact ? size : "fit-content", minWidth: size, maxWidth: compact ? size : resolvedMaxWidth }}
    >
      <img
        src={src}
        alt={altText}
        width={compact ? size : resolvedMaxWidth}
        height={size}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFailed(true)}
        className="h-full w-auto max-w-full object-contain" style={{ maxWidth: compact ? size - 8 : resolvedMaxWidth - 16 }}
      />
    </span>
  );
}
