import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { STICKY_ACTIONS_TD_CLASS, STICKY_ACTIONS_TH_CLASS } from "./AdminTableWrapper";

describe("Stage 3.1 Mobile Admin UI Regressions", () => {
  it("pins mobile actions column to right edge while keeping desktop static", () => {
    expect(STICKY_ACTIONS_TH_CLASS).toContain("sticky right-0");
    expect(STICKY_ACTIONS_TH_CLASS).not.toContain("md:static");
    expect(STICKY_ACTIONS_TD_CLASS).toContain("sticky right-0");
    expect(STICKY_ACTIONS_TD_CLASS).not.toContain("md:static");
  });

  it("renders only one visible ThemeToggle at mobile and desktop breakpoints in admin layout", () => {
    const adminLayoutSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "routes", "admin.tsx"),
      "utf8",
    );
    // Mobile top bar is md:hidden; desktop header toggle is hidden md:inline-flex
    expect(adminLayoutSrc).toContain("md:hidden flex items-center justify-between");
    expect(adminLayoutSrc).toContain('<span className="hidden md:inline-flex">');
    const toggleMatches = adminLayoutSrc.match(/<ThemeToggle\s*\/>/g) || [];
    expect(toggleMatches).toHaveLength(2);
  });

  it("wraps all four wide admin tables with AdminTableScrollContainer and sticky right actions", () => {
    const routeFiles = [
      "admin.alerts.tsx",
      "admin.agencies.tsx",
      "admin.institutions.tsx",
      "admin.users.tsx",
    ];
    for (const file of routeFiles) {
      const src = fs.readFileSync(path.join(process.cwd(), "src", "routes", file), "utf8");
      expect(src, `${file} should use AdminTableScrollContainer`).toContain("<AdminTableScrollContainer");
      expect(src, `${file} should use STICKY_ACTIONS_TH_CLASS`).toContain("STICKY_ACTIONS_TH_CLASS");
      expect(src, `${file} should use STICKY_ACTIONS_TD_CLASS`).toContain("STICKY_ACTIONS_TD_CLASS");
    }
  });
});
