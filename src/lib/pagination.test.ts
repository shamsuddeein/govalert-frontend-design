import { describe, expect, it } from "vitest";
import { clampPage, pageRange, pageSlice, totalPagesFor, windowedPages } from "./pagination";

describe("pagination helpers", () => {
  it("calculates pages for large admin lists", () => {
    expect(totalPagesFor(774, 50)).toBe(16);
    expect(totalPagesFor(4361, 50)).toBe(88);
    expect(totalPagesFor(0, 25)).toBe(1);
  });

  it("clamps page when filters shrink results", () => {
    expect(clampPage(99, 33, 20)).toBe(2);
    expect(clampPage(0, 33, 20)).toBe(1);
    expect(clampPage(3, 0, 20)).toBe(1);
  });

  it("slices only the current page", () => {
    const items = Array.from({ length: 774 }, (_, i) => i + 1);
    expect(pageSlice(items, 1, 50)).toHaveLength(50);
    expect(pageSlice(items, 16, 50)).toEqual(Array.from({ length: 24 }, (_, i) => 751 + i));
    expect(pageSlice(items, 99, 50)).toHaveLength(24);
  });

  it("reports visible range", () => {
    expect(pageRange(774, 16, 50)).toEqual({ from: 751, to: 774 });
    expect(pageRange(0, 1, 50)).toEqual({ from: 0, to: 0 });
  });

  it("windows page numbers", () => {
    expect(windowedPages(1, 3)).toEqual([1, 2, 3]);
    expect(windowedPages(10, 88)).toEqual([1, "ellipsis", 9, 10, 11, "ellipsis", 88]);
    expect(windowedPages(88, 88)).toEqual([1, "ellipsis", 86, 87, 88]);
  });
});
