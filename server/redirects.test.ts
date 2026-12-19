import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "../src/lib/permanent-redirects";
import { applySqlMigrations } from "./schema-migrations";
import {
  RedirectConflictError,
  RedirectManager,
  RedirectValidationError,
  getLegacyRedirectSeeds,
  validateAndNormalizeRedirectPath,
} from "./redirects";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  return client;
}

describe("Redirect Manager (Gate 4)", () => {
  it("migrates all legacy redirects idempotently with 100% lookup parity before and after seeding", async () => {
    const seeds = getLegacyRedirectSeeds();
    const expectedCount =
      Object.keys(PATH_REDIRECTS).length + Object.keys(BLOG_SLUG_REDIRECTS).length;
    expect(expectedCount).toBeGreaterThanOrEqual(25);
    expect(seeds.length).toBe(expectedCount);

    const db = await createMigratedDb();
    const manager = new RedirectManager(db);

    // Pre-seed read-only fallback still resolves all static redirects with zero DB writes
    for (const [source, target] of Object.entries(PATH_REDIRECTS)) {
      const m = await manager.resolveHttpRedirect(source);
      expect(m).not.toBeNull();
      expect(m?.targetPath).toBe(target);
      expect(m?.statusCode).toBe(301);
    }
    for (const [oldSlug, newSlug] of Object.entries(BLOG_SLUG_REDIRECTS)) {
      const m = await manager.resolveHttpRedirect(`/blog/${oldSlug}`);
      expect(m).not.toBeNull();
      expect(m?.targetPath).toBe(`/blog/${newSlug}`);
      expect(m?.statusCode).toBe(301);
    }
    expect((await db.execute("SELECT COUNT(*) AS c FROM redirects")).rows[0].c).toBe(0);

    // Seed once and verify idempotent double-run
    const first = await manager.ensureLegacySeeded("test-migrator");
    const second = await manager.ensureLegacySeeded("test-migrator");
    expect(first).toEqual({ seeded: true, inserted: expectedCount, totalLegacy: expectedCount });
    expect(second).toEqual({ seeded: false, inserted: 0, totalLegacy: expectedCount });
    expect(Number((await db.execute("SELECT COUNT(*) AS c FROM redirects")).rows[0].c)).toBe(expectedCount);

    // Every single one of the 21 routes resolves identically from DB (including trailing slash + %24)
    for (const s of seeds) {
      const exact = await manager.resolveHttpRedirect(s.sourcePath);
      expect(exact?.targetPath).toBe(s.targetPath);
      expect(exact?.statusCode).toBe(301);

      const trailing = await manager.resolveHttpRedirect(`${s.sourcePath}/`);
      expect(trailing?.targetPath).toBe(s.targetPath);
    }

    // Malformed percent encoding at runtime never throws
    expect(await manager.resolveHttpRedirect("/%E0%A4%A")).toBeNull();

    db.close();
  });

  it("blocks external URLs, protocol-relative URLs, encoded open redirects, traversal, and protected routes", () => {
    const blockedTargets = [
      "https://evil.example/phish",
      "http://evil.example/phish",
      "//evil.example/phish",
      "///evil.example/phish",
      "/\\evil.example",
      "/%2f/evil.example",
      "/%2F%2Fevil.example",
      "/%252f/evil.example",
      "/%5cevil.example",
      "/javascript:alert(1)",
      "/java%73cript:alert(1)",
      "javascript:alert(1)",
      "/https://evil.example",
      "/jobs/../@evil.com",
      "/foo@evil.com",
      "/jobs#section",
      "/jobs\r\nLocation: https://evil.example",
      "/bad%ZZencoding",
      "",
    ];

    for (const bad of blockedTargets) {
      expect(() => validateAndNormalizeRedirectPath(bad, "target")).toThrow(RedirectValidationError);
    }

    const blockedSources = [
      "/",
      "/api/v1/jobs",
      "/admin",
      "/admin/login",
      "/sitemap.xml",
      "/robots.txt",
      "/jobs?q=1",
    ];
    for (const badSource of blockedSources) {
      expect(() => validateAndNormalizeRedirectPath(badSource, "source")).toThrow(RedirectValidationError);
    }

    // Legitimate internal targets normalize cleanly
    expect(validateAndNormalizeRedirectPath("/jobs/customs-2026/", "target")).toBe("/jobs/customs-2026");
    expect(validateAndNormalizeRedirectPath("/jobs?status=open", "target")).toBe("/jobs?status=open");
  });

  it("prevents duplicate sources, self-loops, multi-hop cycles, and redirect chains inside transactions", async () => {
    const db = await createMigratedDb();
    const manager = new RedirectManager(db);
    await manager.ensureLegacySeeded();

    // Self-loop rejected (409 REDIRECT_LOOP)
    await expect(
      manager.createRedirect({
        sourcePath: "/custom-loop",
        targetPath: "/custom-loop",
        actor: "admin",
      }),
    ).rejects.toMatchObject({ status: 409, code: "REDIRECT_LOOP" });

    // Create A -> /jobs
    const ruleA = await manager.createRedirect({
      sourcePath: "/old-hub",
      targetPath: "/jobs",
      statusCode: 301,
      actor: "admin",
    });

    // Duplicate source rejected (including normalized trailing slash)
    await expect(
      manager.createRedirect({
        sourcePath: "/old-hub/",
        targetPath: "/agencies",
        actor: "admin",
      }),
    ).rejects.toBeInstanceOf(RedirectConflictError);

    // Chained incoming target rejected (/jobs-alias -> /old-hub when /old-hub -> /jobs)
    await expect(
      manager.createRedirect({
        sourcePath: "/jobs-alias",
        targetPath: "/old-hub",
        actor: "admin",
      }),
    ).rejects.toMatchObject({ status: 409, code: "REDIRECT_CHAIN" });

    // 2-hop cycle rejected: first create /target-b -> /other, or edit /old-hub -> /target-b when /target-b -> /old-hub
    const ruleB = await manager.createRedirect({
      sourcePath: "/temp-b",
      targetPath: "/agencies",
      actor: "admin",
    });
    await expect(
      manager.updateRedirect(ruleB.id, { targetPath: "/old-hub", actor: "admin" }),
    ).rejects.toMatchObject({ status: 409, code: "REDIRECT_CHAIN" });

    // Pause ruleA, point ruleB -> /old-hub while ruleA is paused, then try to reactivate ruleA -> /temp-b => 409 REDIRECT_LOOP!
    await manager.updateRedirect(ruleA.id, { isActive: false, actor: "admin" });
    await manager.updateRedirect(ruleB.id, { targetPath: "/old-hub", actor: "admin" });
    await expect(
      manager.updateRedirect(ruleA.id, { targetPath: "/temp-b", isActive: true, actor: "admin" }),
    ).rejects.toMatchObject({ status: 409, code: "REDIRECT_LOOP" });

    // Clean toggle off/on & delete
    expect(await manager.resolveHttpRedirect("/temp-b")).toMatchObject({ targetPath: "/old-hub" });
    await manager.updateRedirect(ruleB.id, { isActive: false, actor: "admin" });
    expect(await manager.resolveHttpRedirect("/temp-b")).toBeNull();
    await manager.deleteRedirect(ruleB.id, "admin");
    expect(await manager.getById(ruleB.id)).toBeNull();

    db.close();
  });
});
