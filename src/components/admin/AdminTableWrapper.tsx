import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

/**
 * Shared classes for pinning the right-side Actions column at every width.
 * Wide tables can overflow on desktop too, so actions must stay reachable.
 */
export const STICKY_ACTIONS_TH_CLASS =
  "ra-sticky-actions-th sticky right-0 z-20 px-2.5 sm:px-3.5 py-2.5 bg-muted border-l border-border shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.22)]";

export const STICKY_ACTIONS_TD_CLASS =
  "ra-sticky-actions-td sticky right-0 z-10 px-2.5 sm:px-3.5 py-2.5 bg-card border-l border-border shadow-[-6px_0_12px_-8px_rgba(0,0,0,0.18)]";

/**
 * Wraps wide admin data tables with a subtle responsive scroll affordance
 * (`2xl:hidden`, covering phones, tablets, and 1024px-1440px laptops) and
 * contained horizontal scrolling (`overflow-x-auto overscroll-x-contain`)
 * so users discover extra columns without triggering page-level overflow.
 */
export function AdminTableScrollContainer({
  children,
  hint = "Scroll horizontally to view all columns",
}: {
  children: ReactNode;
  hint?: string;
}) {
  return (
    <div className="w-full min-w-0">
      <div
        aria-hidden="true"
        className="2xl:hidden flex items-center justify-between gap-2 px-3 py-1.5 bg-muted/50 border-b border-border text-[11px] text-muted-foreground"
      >
        <span>{hint}</span>
        <ArrowRight className="h-3 w-3 shrink-0" />
      </div>
      <div className="overflow-x-auto overscroll-x-contain touch-pan-x">{children}</div>
    </div>
  );
}
