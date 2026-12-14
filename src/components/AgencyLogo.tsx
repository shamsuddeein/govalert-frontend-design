import { useEffect, useState } from "react";
import {
  agencyLogoNeedsDarkChip,
  agencyLogoSlug,
  localAgencyLogoUrl,
} from "../lib/agencyLogos";

interface Props {
  short: string;
  url?: string;
  size?: number;
  className?: string;
  rounded?: string;
  priority?: boolean;
}

function isMigratedLibraryLogo(url: string, short: string): boolean {
  const slug = agencyLogoSlug(short);
  if (!slug) return false;
  return (
    url.startsWith(`/agencies/${slug}.svg`) ||
    url.startsWith(`/api/v1/media/logo/${slug}`)
  );
}

/**
 * The agency's genuine official logo, self-hosted in public/agencies/
 * (see src/lib/agencyLogos.ts). Falls back to a calm emerald monogram
 * tile when no local logo exists or the image fails to load. Never a
 * third-party favicon service, never a hotlinked guess.
 *
 * The box is fixed-height and widens for banner-shaped logos (up to
 * 2.6x the height) so wide wordmarks stay legible instead of being
 * crushed into a square.
 */
export function AgencyLogo({ short, url, size = 40, className = "", rounded = "rounded-[6px]", uniform = false, priority = false }: Props & { uniform?: boolean }) {
  const [failed, setFailed] = useState(false);
  // Database logo (uploaded/migrated in admin) wins; the self-hosted
  // registry file is only a fallback.
  const dbUrl = (url || "").trim();
  const adminUrl = dbUrl && !dbUrl.includes("logo.clearbit.com") ? dbUrl : "";
  const src = adminUrl || localAgencyLogoUrl(short);
  const altText = `${short} official logo`;
  const darkChip =
    agencyLogoNeedsDarkChip(short) &&
    (!adminUrl || isMigratedLibraryLogo(adminUrl, short));

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        role="img"
        aria-label={altText}
        className={`inline-flex shrink-0 items-center justify-center text-center overflow-hidden bg-[#0a5c38] text-white dark:bg-[#3fb68e] dark:text-[#0c1015] font-sans font-bold ${rounded} ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)) }}
      >
        {short.slice(0, 4).toUpperCase()}
      </span>
    );
  }

  if (uniform) {
    // Homepage crest panel: every tile the same size on the same
    // white background. White wordmarks (dark-chip logos) render as
    // a dark silhouette so they stay visible on the uniform tile.
    return (
      <span className={`flex h-16 w-full items-center justify-center overflow-hidden rounded-[12px] border border-border bg-white p-2 ${className}`}>
        <img
          src={src}
          alt={altText}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
          onError={() => setFailed(true)}
          className={`max-h-full max-w-full object-contain ${darkChip ? "brightness-0 opacity-80" : ""}`}
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border p-1 ${darkChip ? "bg-[#0a5c38]" : "bg-[#f5f5f7] dark:bg-white/[0.06]"} ${rounded} ${className}`}
      style={{ height: size, minWidth: size, maxWidth: Math.round(size * 2.6) }}
    >
      <img
        src={src}
        alt={altText}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        onError={() => setFailed(true)}
        className="max-h-full max-w-full object-contain"
      />
    </span>
  );
}
