import { useState } from "react";
import {
  agencyLogoNeedsDarkChip,
  localAgencyLogoUrl,
} from "../lib/agencyLogos";

interface Props {
  short: string;
  url?: string;
  size?: number;
  className?: string;
  rounded?: string;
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
export function AgencyLogo({ short, size = 40, className = "", rounded = "rounded-[6px]" }: Props) {
  const [failed, setFailed] = useState(false);
  const src = localAgencyLogoUrl(short);
  const altText = `${short} official logo`;
  const darkChip = agencyLogoNeedsDarkChip(short);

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

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-border p-1 ${darkChip ? "bg-[#0a5c38]" : "bg-[#f5f5f7] dark:bg-white/[0.06]"} ${rounded} ${className}`}
      style={{ height: size, minWidth: size, maxWidth: Math.round(size * 2.6) }}
    >
      <img
        src={src}
        alt={altText}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="max-h-full max-w-full object-contain"
      />
    </span>
  );
}
