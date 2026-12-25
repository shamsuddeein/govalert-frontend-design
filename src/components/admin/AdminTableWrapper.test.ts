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
    // Mobile/tablet top bar is lg:hidden; desktop header toggle is hidden lg:inline-flex
    expect(adminLayoutSrc).toContain("lg:hidden sticky top-0");
    expect(adminLayoutSrc).toContain('<span className="hidden lg:inline-flex">');
    const toggleMatches = adminLayoutSrc.match(/<ThemeToggle\s*\/>/g) || [];
    expect(toggleMatches).toHaveLength(2);
  });

  it("wraps wide admin tables with AdminTableScrollContainer and sticky right actions", () => {
    const routeFiles = [
      "admin.alerts.tsx",
      "admin.agencies.tsx",
      "admin.institutions.tsx",
      "admin.users.tsx",
      "admin.analytics.tsx",
      "admin.automation.tsx",
      "admin.audit.tsx",
      "admin.redirects.tsx",
    ];
    for (const file of routeFiles) {
      const src = fs.readFileSync(path.join(process.cwd(), "src", "routes", file), "utf8");
      expect(src, `${file} should use AdminTableScrollContainer`).toContain("<AdminTableScrollContainer");
      expect(src, `${file} should use STICKY_ACTIONS_TH_CLASS`).toContain("STICKY_ACTIONS_TH_CLASS");
      expect(src, `${file} should use STICKY_ACTIONS_TD_CLASS`).toContain("STICKY_ACTIONS_TD_CLASS");
    }
  });

  it("scopes table sticky-action constraints and keeps mobile drawer accessible", () => {
    expect(STICKY_ACTIONS_TH_CLASS).toContain("ra-sticky-actions-th");
    expect(STICKY_ACTIONS_TD_CLASS).toContain("ra-sticky-actions-td");

    const stylesSrc = fs.readFileSync(path.join(process.cwd(), "src", "styles.css"), "utf8");
    expect(stylesSrc).toContain(".ra-sticky-actions-td button");
    expect(stylesSrc).toContain("width: 1%;");
    expect(stylesSrc).not.toContain('td:first-child {\r\n    min-width: 132px;');
    expect(stylesSrc).not.toContain('td:first-child {\n    min-width: 132px;');

    const adminLayoutSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "routes", "admin.tsx"),
      "utf8",
    );
    expect(adminLayoutSrc).toContain('aria-controls="admin-sidebar-drawer"');
    expect(adminLayoutSrc).toContain("asideEl.inert = !isDesktopViewport && !mobileMenuOpen");
    expect(adminLayoutSrc).toContain("[isDesktopViewport, mobileMenuOpen, authReady, isLoginPage]");
    expect(adminLayoutSrc).toContain("lg:inset-auto lg:sticky lg:top-0");
    expect(adminLayoutSrc).toContain("sr-only sm:not-sr-only");

    const analyticsSrc = fs.readFileSync(
      path.join(process.cwd(), "src", "routes", "admin.analytics.tsx"),
      "utf8",
    );
    expect(analyticsSrc).not.toContain("<main ");
  });
});
