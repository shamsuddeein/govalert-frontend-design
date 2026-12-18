import { useRouter, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";

interface BackButtonProps {
  to?: string;
  label?: string;
  fallbackTo?: string;
  className?: string;
  params?: Record<string, any>;
}

export function BackButton({
  to,
  label = "Back",
  fallbackTo = "/",
  className = "",
  params,
}: BackButtonProps) {
  const router = useRouter();

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.history.back();
    } else {
      router.navigate({ to: fallbackTo as any });
    }
  };

  const baseClass = `inline-flex min-h-[44px] items-center gap-1.5 px-3 py-1.5 rounded-[8px] text-xs font-semibold text-muted-foreground hover:text-foreground bg-muted/60 hover:bg-muted border border-border/70 transition-colors cursor-pointer group select-none ${className}`;

  if (to) {
    return (
      <Link
        to={to as any}
        params={params as any}
        className={baseClass}
      >
        <ArrowLeft className="size-3.5 group-hover:-translate-x-0.5 transition-transform text-primary" aria-hidden="true" />
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      className={baseClass}
    >
      <ArrowLeft className="size-3.5 group-hover:-translate-x-0.5 transition-transform text-primary" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
