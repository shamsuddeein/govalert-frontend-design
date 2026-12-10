import { useState } from "react";
import {
  agencyLogoNeedsDarkChip,
  localAgencyLogoUrl,
} from "../lib/agencyLogos";

// Agency crest for detail-page headers (job page, agency page).
//
// Resolution order: an explicit agencies.logo_url maintained in admin
// (Clearbit URLs count as unset — a third-party logo service this
// site does not control), then the genuine official logo self-hosted
// in public/agencies/ (see src/lib/agencyLogos.ts), then a calm
// emerald monogram tile. A broken image URL falls through to the
// monogram instead of a torn-image icon. Never a stock photo, never
// a hotlinked guess.
//
// The box is fixed-height and widens for banner-shaped logos (up to
// 2.6x the height) so wide wordmarks stay legible. White wordmarks
// sit on a dark emerald chip.

function isClearbitLogoUrl(url: string): boolean {
  try {
    return new URL(url).hostname.toLowerCase() === "logo.clearbit.com";
  } catch {
    return false;
  }
}

export function AgencyCrest({
  name,
  acronym,
  logoUrl,
  size = 44,
}: {
  name: string;
  acronym: string;
  logoUrl?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const initials = (acronym || name || "?").trim().slice(0, 4).toUpperCase();
  const rawUrl = (logoUrl || "").trim();
  const adminUrl = isClearbitLogoUrl(rawUrl) ? "" : rawUrl;
  const url = adminUrl || localAgencyLogoUrl(acronym) || "";
  const darkChip = !adminUrl && agencyLogoNeedsDarkChip(acronym);

  if (url && !failed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-border p-1 ${darkChip ? "bg-[#0a5c38]" : "bg-[#f5f5f7] dark:bg-white/[0.06]"}`}
        style={{ height: size, minWidth: size, maxWidth: Math.round(size * 2.6) }}
      >
        <img
          src={url}
          alt={`${name} crest`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain"
        />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[#0a5c38] font-sans font-bold text-white dark:bg-[#3fb68e] dark:text-[#0c1015]"
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.3)) }}
    >
      {initials}
    </span>
  );
}
