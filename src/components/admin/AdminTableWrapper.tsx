import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

/**
 * Shared responsive classes for pinning the right-side Actions column on mobile
 * while restoring normal static table flow on desktop (md+).
 */
export const STICKY_ACTIONS_TH_CLASS =
  "sticky right-0 z-20 bg-muted border-l border-border shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.22)] md:static md:z-auto md:border-l-0 md:shadow-none";

export const STICKY_ACTIONS_TD_CLASS =
  "sticky right-0 z-10 bg-card border-l border-border shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.18)] md:static md:z-auto md:bg-transparent md:border-l-0 md:shadow-none";

/**
 * Wraps wide admin data tables with a subtle mobile-only scroll affordance
 * and contained horizontal scrolling (`overflow-x-auto overscroll-x-contain`)
 * so mobile users discover extra columns without ever triggering page-level overflow.
 */
export function AdminTableScrollContainer({
  children,
  hint = "Swipe horizontally to view all columns",
}: {
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="w-full min-w-0">
      <div
        aria-hidden="true"
        className="md:hidden flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 border-b border-border text-[11px] text-muted-foreground"
      >
        <span>{hint}</span>
        <ArrowRight className="h-3 w-3 shrink-0" />
      </div>
      <div className="overflow-x-auto overscroll-x-contain touch-pan-x">{children}</div>
    </div>
  );
}
