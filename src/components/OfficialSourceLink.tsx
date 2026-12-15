import React from "react";

export interface OfficialSourceLinkProps {
  url?: string | null;
  agencyShort?: string;
  className?: string;
  label?: string;
}

export function OfficialSourceLink({
  url,
  agencyShort,
  className = "",
  label = "Official source",
}: OfficialSourceLinkProps) {
  const isValidUrl =
    typeof url === "string" &&
    url.trim() !== "" &&
    url.trim() !== "#" &&
    (url.startsWith("http://") || url.startsWith("https://"));

  if (!isValidUrl) {
    return (
      <span
        title="Official direct portal URL is not provided in source notice"
        className={`inline-flex min-h-[28px] items-center gap-1 py-1 font-sans text-xs font-medium text-muted-foreground cursor-not-allowed select-none ${className}`}
      >
        <svg
          className="size-3.5 shrink-0"
          fill="none"
          viewBox="0 0 16 16"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 4.5a2 2 0 0 1 2-2h1a2 2 0 0 1 2 2v.5" />
          <path d="M10 11.5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-.5" />
          <path d="M3.5 3.5l9 9" />
        </svg>
        <span>No direct link</span>
      </span>
    );
  }

  const cleanLabel = label.replace(/\s*[›↗]+$/u, "").trim();
  const hostname = (() => {
    try {
      return new URL(url.trim()).hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  const targetName = agencyShort || hostname || "portal";
  const accessibleLabel = `${cleanLabel} for ${targetName} (opens in new tab)`;

  return (
    <a
      href={url.trim()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={accessibleLabel}
      className={`inline-flex min-h-[28px] items-center gap-1 py-1 font-sans text-xs font-semibold text-primary hover:underline underline-offset-2 transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary rounded-[4px] ${className}`}
    >
      <span>{cleanLabel}</span>
      <svg
        className="size-3 shrink-0"
        fill="none"
        viewBox="0 0 16 16"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 13 L13 3" />
        <path d="M6 3h7v7" />
      </svg>
    </a>
  );
}
