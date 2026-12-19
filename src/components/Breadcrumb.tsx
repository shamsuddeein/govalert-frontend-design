import { Link } from "@tanstack/react-router";

export interface BreadcrumbItem {
  label: string;
  to?: string;
  params?: Record<string, string>;
}

export function Breadcrumb({
  items,
  className = "",
}: {
  items: BreadcrumbItem[];
  className?: string;
}) {
  return (
    <nav aria-label="Breadcrumb" className={`mb-5 font-sans ${className}`}>
      <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground break-words">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1 min-w-0">
              {idx > 0 && (
                <span aria-hidden="true" className="text-muted-foreground/60 select-none px-0.5">
                  ›
                </span>
              )}
              {item.to && !isLast ? (
                <Link
                  to={item.to as any}
                  params={item.params as any}
                  className="inline-flex min-h-[44px] items-center rounded px-1 py-1 hover:text-foreground hover:underline underline-offset-2 transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  aria-current={isLast ? "page" : undefined}
                  className="inline-flex min-h-[44px] items-center px-1 py-1 text-foreground font-medium break-words"
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
