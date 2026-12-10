import { useState } from "react";

// Agency crest for detail-page headers (job page, agency page).
//
// Renders the agency's real crest when agencies.logo_url is populated
// (the admin agencies screen already maintains that field); otherwise a
// calm emerald monogram tile carrying the agency acronym — so the day a
// real crest URL is added, it drops in with no redesign. A broken image
// URL also falls back to the monogram instead of a torn-image icon.
// Never a stock photo, never a hotlinked guess.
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
  const url = (logoUrl || "").trim();

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={`${name} crest`}
        width={size}
        height={size}
        loading="lazy"
        onError={() => setFailed(true)}
        className="shrink-0 rounded-[10px] border border-border bg-white object-contain"
        style={{ width: size, height: size }}
      />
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
