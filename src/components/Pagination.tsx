import { clampPage, pageRange, totalPagesFor, windowedPages } from "../lib/pagination";

interface PaginationProps {
  page: number;
  total: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  label?: string;
  itemLabel?: string;
  pageSizeOptions?: number[];
  onPageSizeChange?: (pageSize: number) => void;
  disabled?: boolean;
  className?: string;
}

const buttonClass =
  "inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 cursor-pointer";

export function Pagination({
  page,
  total,
  pageSize,
  onPageChange,
  label = "Pagination",
  itemLabel = "items",
  pageSizeOptions,
  onPageSizeChange,
  disabled = false,
  className = "",
}: PaginationProps) {
  const totalPages = totalPagesFor(total, pageSize);
  const current = clampPage(page, total, pageSize);
  const range = pageRange(total, current, pageSize);
  if (total <= pageSize && !pageSizeOptions?.length) return null;

  return (
    <nav
      aria-label={label}
      className={`mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span aria-live="polite">
          {total === 0
            ? `0 ${itemLabel}`
            : `Showing ${range.from.toLocaleString()} to ${range.to.toLocaleString()} of ${total.toLocaleString()} ${itemLabel}`}
        </span>
        {pageSizeOptions && onPageSizeChange ? (
          <label className="inline-flex items-center gap-2">
            <span>Per page</span>
            <select
              aria-label={`${label} items per page`}
              value={pageSize}
              disabled={disabled}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              className="min-h-[44px] rounded-full border border-border bg-card px-3 text-xs font-semibold text-foreground"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={disabled || current <= 1}
          onClick={() => onPageChange(current - 1)}
          className={buttonClass}
        >
          <span aria-hidden="true" className="mr-1">‹</span> Previous
        </button>
        <span className="px-2 text-xs font-semibold text-muted-foreground sm:hidden">
          Page {current} of {totalPages}
        </span>
        <span className="hidden items-center gap-1.5 sm:flex">
          {windowedPages(current, totalPages).map((item, index) =>
            item === "ellipsis" ? (
              <span key={`ellipsis-${index}`} aria-hidden="true" className="px-1 text-xs text-muted-foreground">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={disabled}
                aria-current={current === item ? "page" : undefined}
                aria-label={`Page ${item}`}
                onClick={() => onPageChange(item)}
                className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  current === item
                    ? "bg-primary text-primary-foreground"
                    : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {item}
              </button>
            ),
          )}
        </span>
        <button
          type="button"
          disabled={disabled || current >= totalPages}
          onClick={() => onPageChange(current + 1)}
          className={buttonClass}
        >
          Next <span aria-hidden="true" className="ml-1">›</span>
        </button>
      </div>
    </nav>
  );
}
