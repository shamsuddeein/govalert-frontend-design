import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { BLOG_SLUG_REDIRECTS, PATH_REDIRECTS } from "../src/lib/permanent-redirects";
import { applySqlMigrations } from "./schema-migrations";
import {
  REDIRECTS_SEED_MARKER,
  RedirectConflictError,
  RedirectManager,
  RedirectValidationError,
  getLegacyRedirectSeeds,
  isPlaceholderRedirectPath,
  validateAndNormalizeRedirectPath,
} from "./redirects";

async function createMigratedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  return client;
}

describe("Redirect Manager (Gate 4)", () => {
  it("migrates all clean legacy redirects idempotently with 100% lookup parity and excludes placeholder junk", async () => {
    const seeds = getLegacyRedirectSeeds();
    const expectedCount =
      Object.keys(PATH_REDIRECTS).length + Object.keys(BLOG_SLUG_REDIRECTS).length;
    expect(expectedCount).toBeGreaterThanOrEqual(29);
    expect(seeds.length).toBe(expectedCount);
    expect(
      seeds.some((s) => isPlaceholderRedirectPath(s.sourcePath) || isPlaceholderRedirectPath(s.targetPath)),
    ).toBe(false);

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

    // Every single one of the 29 routes resolves identically from DB (including trailing slash + %24)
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

  it("resolves newly shipped static redirects when production DB was seeded with an older list", async () => {
    const db = await createMigratedDb();
    const now = new Date().toISOString();
    await db.execute({
      sql: `INSERT INTO redirects (source_path, target_path, status_code, redirect_type, is_active, is_legacy_seed, notes, created_by, updated_by, created_at, updated_at)
            VALUES (?, ?, 301, 'path', 1, 1, 'old seed', 'test', 'test', ?, ?)`,
      args: ["/jobs/cdcfib-recruitment-2025", "/agencies/cdcfib", now, now],
    });
    await db.execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, 'seeded:21/21', ?)",
      args: [REDIRECTS_SEED_MARKER, now],
    });
    const manager = new RedirectManager(db);
    const m = await manager.resolveHttpRedirect(
      "/jobs/nnamdi-azikiwe-university-awka-recruitment-2026-unizik",
    );
    expect(m?.targetPath).toBe("/jobs/unizik-awka-recruitment-2026-0038-ga");
    expect(m?.statusCode).toBe(301);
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
    // Real words starting with 'null'/'undefined' are not confused with placeholder segments
    expect(validateAndNormalizeRedirectPath("/blog/nullable-types-guide", "source")).toBe("/blog/nullable-types-guide");
  });

  it("rejects $agencyShort, %24agencyShort, undefined, null placeholders and purges legacy junk on backfill", async () => {
    const placeholderPaths = [
      "/agencies/$agencyShort",
      "/agencies/%24agencyShort",
      "/agencies/%2524agencyShort",
      "/agencies/undefined",
      "/agencies/null",
      "/jobs/undefined",
      "/jobs/null",
      "/jobs/NULL",
      "/jobs/Undefined",
      "/jobs/$jobId",
      "/agencies/:agencyShort",
      "/blog/[slug]",
    ];

    for (const badPath of placeholderPaths) {
      expect(isPlaceholderRedirectPath(badPath), `Expected placeholder: ${badPath}`).toBe(true);
      expect(() => validateAndNormalizeRedirectPath(badPath, "source")).toThrow(RedirectValidationError);
      expect(() => validateAndNormalizeRedirectPath(badPath, "target")).toThrow(RedirectValidationError);
    }

    const db = await createMigratedDb();
    const manager = new RedirectManager(db);

    // Simulate legacy DB previously seeded with v1 marker + 6 junk placeholder rows + 1 valid custom rule
    await db.execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES ('redirects_v1_seeded', 'seeded:25/25', '2026-12-18T00:00:00Z')",
      args: [],
    });
    for (const junkSource of [
      "/agencies/$agencyShort",
      "/agencies/%24agencyShort",
      "/agencies/undefined",
      "/agencies/null",
      "/jobs/undefined",
      "/jobs/null",
    ]) {
      await db.execute({
        sql: `INSERT INTO redirects (source_path, target_path, status_code, redirect_type, is_active, is_legacy_seed, notes)
              VALUES (?, '/jobs', 301, 'path', 1, 1, 'Legacy placeholder seed')`,
        args: [junkSource],
      });
    }
    await db.execute({
      sql: `INSERT INTO redirects (source_path, target_path, status_code, redirect_type, is_active, is_legacy_seed, notes)
            VALUES ('/valid-custom-hub', '/agencies', 301, 'path', 1, 0, 'Keep me')`,
      args: [],
    });

    // Even before backfill mutates anything, read-only runtime lookup refuses to serve junk placeholders
    expect(await manager.resolveHttpRedirect("/agencies/$agencyShort")).toBeNull();
    expect(await manager.resolveHttpRedirect("/jobs/undefined")).toBeNull();
    expect(await manager.resolveHttpRedirect("/valid-custom-hub")).toMatchObject({ targetPath: "/agencies" });

    // Backfill cleans all 6 placeholder rows, preserves custom valid rule, backfills all clean seeds, and writes clean marker
    const expectedLegacy =
      Object.keys(PATH_REDIRECTS).length + Object.keys(BLOG_SLUG_REDIRECTS).length;
    const seedRes = await manager.ensureLegacySeeded("cleanup-test");
    expect(seedRes.seeded).toBe(true);
    expect(seedRes.totalLegacy).toBe(expectedLegacy);

    const listing = await manager.listRedirects();
    expect(listing.total).toBe(expectedLegacy + 1); // clean seeds + 1 valid custom rule
    expect(listing.legacyCount).toBe(expectedLegacy);
    for (const junkSource of [
      "/agencies/$agencyShort",
      "/agencies/%24agencyShort",
      "/agencies/undefined",
      "/agencies/null",
      "/jobs/undefined",
      "/jobs/null",
    ]) {
      expect(listing.results.some((r) => r.sourcePath === junkSource)).toBe(false);
    }
    expect(listing.results.some((r) => r.sourcePath === "/valid-custom-hub")).toBe(true);

    // Marker updated to v2 clean seeded and repeat run is idempotent
    const marker = await db.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ?",
      args: [REDIRECTS_SEED_MARKER],
    });
    expect(marker.rows.length).toBe(1);
    const repeat = await manager.ensureLegacySeeded("cleanup-test");
    expect(repeat.seeded).toBe(false);

    // Creating junk via RedirectManager is rejected with 400 PLACEHOLDER_PATH_FORBIDDEN
    await expect(
      manager.createRedirect({
        sourcePath: "/jobs/undefined",
        targetPath: "/jobs",
        actor: "admin",
      }),
    ).rejects.toMatchObject({ status: 400, code: "PLACEHOLDER_PATH_FORBIDDEN" });
    await expect(
      manager.createRedirect({
        sourcePath: "/valid-src",
        targetPath: "/agencies/$agencyShort",
        actor: "admin",
      }),
    ).rejects.toMatchObject({ status: 400, code: "PLACEHOLDER_PATH_FORBIDDEN" });

    db.close();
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
