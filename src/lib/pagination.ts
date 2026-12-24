export function totalPagesFor(total: number, pageSize: number): number {
  if (!Number.isFinite(total) || total <= 0) return 1;
  const size = Math.max(1, Math.floor(pageSize) || 1);
  return Math.max(1, Math.ceil(total / size));
}

export function clampPage(page: number, total: number, pageSize: number): number {
  const pages = totalPagesFor(total, pageSize);
  const value = Math.floor(page) || 1;
  return Math.min(pages, Math.max(1, value));
}

export function pageSlice<T>(items: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const current = clampPage(page, items.length, size);
  return items.slice((current - 1) * size, current * size);
}

export function pageRange(total: number, page: number, pageSize: number): { from: number; to: number } {
  if (!Number.isFinite(total) || total <= 0) return { from: 0, to: 0 };
  const size = Math.max(1, Math.floor(pageSize) || 1);
  const current = clampPage(page, total, size);
  return { from: (current - 1) * size + 1, to: Math.min(total, current * size) };
}

export function windowedPages(current: number, totalPages: number): Array<number | "ellipsis"> {
  const total = Math.max(1, Math.floor(totalPages) || 1);
  const page = Math.min(total, Math.max(1, Math.floor(current) || 1));
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages: Array<number | "ellipsis"> = [1];
  const start = page <= 3 ? 2 : page >= total - 2 ? total - 2 : page - 1;
  const end = page <= 3 ? 3 : page >= total - 2 ? total - 1 : page + 1;
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}
