import { describe, it, expect } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

describe("Admin UI accessible dialog policy", () => {
  it("forbids native browser window.confirm, window.prompt, and window.alert calls across admin routes and components", async () => {
    const routesDir = join(process.cwd(), "src", "routes");
    const adminComponentsDir = join(process.cwd(), "src", "components", "admin");

    const adminRouteFiles = (await readdir(routesDir))
      .filter((f) => f.startsWith("admin") && f.endsWith(".tsx"))
      .map((f) => join(routesDir, f));

    const adminComponentFiles = (await readdir(adminComponentsDir))
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => join(adminComponentsDir, f));

    const filesToCheck = [...adminRouteFiles, ...adminComponentFiles];
    expect(filesToCheck.length).toBeGreaterThan(0);

    const forbidden = /\bwindow\.(confirm|prompt|alert)\s*\(/g;
    const violations: string[] = [];

    for (const filePath of filesToCheck) {
      const content = await readFile(filePath, "utf8");
      const matches = content.match(forbidden);
      if (matches && matches.length > 0) {
        violations.push(`${filePath}: ${matches.join(", ")}`);
      }
    }

    expect(violations).toEqual([]);
  });
});
