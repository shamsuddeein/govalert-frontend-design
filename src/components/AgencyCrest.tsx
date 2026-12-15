import { AgencyLogo } from "./AgencyLogo";

// Thin semantic wrapper around AgencyLogo for detail-page headers
// (job page, agency page) so logo resolution, dark-chip framing,
// dimensions, and accessibility stay in one single source of truth.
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
  return (
    <AgencyLogo
      short={acronym}
      name={name}
      url={logoUrl}
      size={size}
      rounded="rounded-[10px]"
      priority
    />
  );
}
