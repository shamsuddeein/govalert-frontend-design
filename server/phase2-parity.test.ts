import { describe, expect, it, vi } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { existsSync, statSync } from "node:fs";
import { rm } from "node:fs/promises";
import { applySqlMigrations } from "./schema-migrations";
import { TursoMediaStorageAdapter } from "./media-storage";
import { RedirectManager } from "./redirects";

async function setupIsolatedParityEnv(tag: string) {
  const dbPath = join(tmpdir(), `phase2-parity-${tag}-${process.pid}-${Date.now()}.db`);
  const dbUrl = `file:${dbPath}`;
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("TURSO_AUTH_TOKEN", "");
  vi.resetModules();

  const dbMod = await import("../db/index");
  await applySqlMigrations(dbMod.client);
  const contentMod = await import("./content-system");
  const parityMod = await import("./phase2-parity");
  const mediaStorage = new TursoMediaStorageAdapter(dbMod.client);
  const redirectManager = new RedirectManager(dbMod.client);

  return {
    dbPath,
    dbClient: dbMod.client,
    contentMod,
    parityMod,
    mediaStorage,
    redirectManager,
    async cleanup() {
      dbMod.client.close();
      vi.unstubAllEnvs();
      await Promise.all([
        rm(dbPath, { force: true }).catch(() => {}),
        rm(`${dbPath}-wal`, { force: true }).catch(() => {}),
        rm(`${dbPath}-shm`, { force: true }).catch(() => {}),
      ]);
    },
  };
}

describe("Phase 2 Gate 5: Parity Verification & Cutover Readiness", () => {
  it("keeps inspectPhase2Parity strictly read-only, supports dry-run without DB writes, reconciles missing items to READY_FOR_CUTOVER, and preserves Admin edits", async () => {
    const env = await setupIsolatedParityEnv("full");
    try {
      // Seed only an Admin-edited blog post, agency, status hub, and CMS page BEFORE reconciliation,
      // plus a placeholder junk redirect rule that must be cleaned up by reconcile.
      await env.dbClient.execute({
        sql: `INSERT INTO agencies (name, acronym, slug, official_domains, category, vetted_score, description, logo_needs_dark_chip, logo_is_wide, is_active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        args: [
          "Nigeria Customs Service",
          "NCS",
          "ncs",
          JSON.stringify(["customs.gov.ng"]),
          "Security",
          95,
          "Custom Admin-authored NCS profile description that must survive parity reconciliation.",
          1,
          0,
        ],
      });
      await env.dbClient.execute({
        sql: `INSERT INTO agency_status_hubs (agency_slug, checked_date, checked_label, headline, summary, official_portal_label, official_portal_url, updated_by, is_active)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        args: [
          "kaduna-subeb",
          "2026-12-20",
          "Verified 20 Dec 2026",
          "Admin Custom Hub Headline",
          "Admin-edited Kaduna SUBEB summary that must never be overwritten.",
          "Kaduna SUBEB Recruitment Portal",
          "https://tsb.kdsg.gov.ng",
          "owner_admin",
        ],
      });
      await env.dbClient.execute({
        sql: `INSERT INTO blog_posts (slug, title, category, excerpt, content, is_published, published_date)
              VALUES (?, ?, ?, ?, ?, 1, ?)`,
        args: [
          "nigerian-army-recruitment-guide",
          "Admin Custom Army Guide Title",
          "Guides",
          "Admin custom excerpt",
          "Admin custom body",
          "2026-12-20",
        ],
      });
      await env.dbClient.execute({
        sql: `INSERT INTO cms_pages (page_key, page_type, route_path, nav_label, eyebrow, headline, subtitle, seo_title, seo_description, content_json, is_active, checked_date, updated_by)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        args: [
          "faq",
          "faq",
          "/faq",
          "FAQ",
          "Support",
          "Admin Customized FAQ Headline",
          "Admin subtitle",
          "Admin FAQ SEO Title",
          "Admin FAQ SEO Desc",
          "{}",
          "2026-12-20",
          "owner_admin",
        ],
      });
      await env.dbClient.execute({
        sql: `INSERT INTO redirects (source_path, target_path, status_code, redirect_type, is_active, created_by)
              VALUES (?, ?, 301, 'path', 1, 'bad_seed')`,
        args: ["/agencies/$agencyShort", "/agencies"],
      });

      // 1. Read-only inspect detects missing Phase 2 records & markers without modifying DB
      const before = await env.parityMod.inspectPhase2Parity(env.dbClient, env.mediaStorage);
      expect(before.readiness).toBe("NEEDS_RECONCILIATION");
      expect(before.readyForCutover).toBe(false);
      expect(before.legacyCodePreserved).toBe(true);
      expect(before.blockers.length).toBeGreaterThan(0);
      expect(before.domains.cms_pages.parityOk).toBe(false);
      expect(before.domains.redirects.parityOk).toBe(false);

      const cmsCountBeforeDry = await env.dbClient.execute("SELECT COUNT(*) AS c FROM cms_pages");
      expect(Number(cmsCountBeforeDry.rows[0].c)).toBe(1);

      // 2. Dry run leaves DB completely untouched
      const dry = await env.parityMod.reconcilePhase2Parity(
        env.dbClient,
        env.mediaStorage,
        env.redirectManager,
        { dryRun: true, actor: "preview_admin" },
      );
      expect(dry.dryRun).toBe(true);
      expect(dry.actionsPerformed.length).toBeGreaterThan(0);
      expect(dry.after.readiness).toBe("NEEDS_RECONCILIATION");

      const cmsCountAfterDry = await env.dbClient.execute("SELECT COUNT(*) AS c FROM cms_pages");
      expect(Number(cmsCountAfterDry.rows[0].c)).toBe(1);

      // 3. Real reconciliation backfills everything missing & reaches READY_FOR_CUTOVER
      const firstRun = await env.parityMod.reconcilePhase2Parity(
        env.dbClient,
        env.mediaStorage,
        env.redirectManager,
        { dryRun: false, actor: "owner_admin" },
      );
      expect(firstRun.dryRun).toBe(false);
      expect(firstRun.after.blockers).toEqual([]);
      expect(firstRun.after.readiness).toBe("READY_FOR_CUTOVER");
      expect(firstRun.after.readyForCutover).toBe(true);
      expect(firstRun.after.legacyCodePreserved).toBe(true);
      expect(firstRun.after.domains.blogs.parityOk).toBe(true);
      expect(firstRun.after.domains.media.parityOk).toBe(true);
      expect(firstRun.after.domains.agencies.parityOk).toBe(true);
      expect(firstRun.after.domains.status_hubs.parityOk).toBe(true);
      expect(firstRun.after.domains.cms_pages.parityOk).toBe(true);
      expect(firstRun.after.domains.redirects.parityOk).toBe(true);
      expect(firstRun.after.markers.every((m) => m.applied)).toBe(true);

      // 4. Verify Admin edits were NEVER overwritten across all 4 editable tables + junk redirect was removed
      const agencyRow = await env.dbClient.execute({
        sql: "SELECT description FROM agencies WHERE slug = 'ncs'",
        args: [],
      });
      expect(agencyRow.rows[0].description).toBe(
        "Custom Admin-authored NCS profile description that must survive parity reconciliation.",
      );
      const hubRow = await env.dbClient.execute({
        sql: "SELECT headline, summary, agency_id FROM agency_status_hubs WHERE agency_slug = 'kaduna-subeb'",
        args: [],
      });
      expect(hubRow.rows[0].headline).toBe("Admin Custom Hub Headline");
      expect(hubRow.rows[0].summary).toBe("Admin-edited Kaduna SUBEB summary that must never be overwritten.");
      expect(Number(hubRow.rows[0].agency_id)).toBeGreaterThan(0);

      const blogRow = await env.dbClient.execute({
        sql: "SELECT title FROM blog_posts WHERE slug = 'nigerian-army-recruitment-guide'",
        args: [],
      });
      expect(blogRow.rows[0].title).toBe("Admin Custom Army Guide Title");

      const cmsRow = await env.dbClient.execute({
        sql: "SELECT headline, seo_title FROM cms_pages WHERE page_key = 'faq'",
        args: [],
      });
      expect(cmsRow.rows[0].headline).toBe("Admin Customized FAQ Headline");
      expect(cmsRow.rows[0].seo_title).toBe("Admin FAQ SEO Title");

      const junkRedirects = await env.dbClient.execute({
        sql: "SELECT COUNT(*) AS c FROM redirects WHERE source_path LIKE '%$%'",
        args: [],
      });
      expect(Number(junkRedirects.rows[0].c)).toBe(0);

      // 5. Second reconciliation is idempotent (same counts, zero regressions)
      const secondRun = await env.parityMod.reconcilePhase2Parity(
        env.dbClient,
        env.mediaStorage,
        env.redirectManager,
        { dryRun: false, actor: "owner_admin" },
      );
      expect(secondRun.after.readyForCutover).toBe(true);
      expect(secondRun.after.domains.blogs.dbCount).toBe(firstRun.after.domains.blogs.dbCount);
      expect(secondRun.after.domains.cms_pages.dbCount).toBe(firstRun.after.domains.cms_pages.dbCount);
      expect(secondRun.after.domains.redirects.dbCount).toBe(firstRun.after.domains.redirects.dbCount);
    } finally {
      await env.cleanup();
    }
  }, 30000);

  it("handles missing tables cleanly in read-only inspectPhase2Parity without throwing or writing", async () => {
    const mockEmptyDb = {
      async execute() {
        throw new Error("no such table: blog_posts");
      },
    };
    const mockMedia = {
      async isReconciled() {
        return false;
      },
    };
    const { inspectPhase2Parity } = await import("./phase2-parity");
    const report = await inspectPhase2Parity(mockEmptyDb, mockMedia);
    expect(report.readiness).toBe("NEEDS_RECONCILIATION");
    expect(report.readyForCutover).toBe(false);
    expect(report.blockers.length).toBeGreaterThanOrEqual(5);
  });

  it("verifies all Phase 2 legacy fallback registries remain intact on disk (not deleted)", () => {
    const requiredLegacyFiles = [
      "src/lib/blogData.ts",
      "src/lib/agencyProfiles.ts",
      "src/lib/agencyStatusUpdates.ts",
      "src/lib/agencyLogos.ts",
      "src/lib/jobCovers.ts",
      "src/lib/blogCovers.ts",
      "src/lib/cmsDefaults.ts",
      "src/lib/siteChromeDefaults.ts",
      "src/lib/permanent-redirects.ts",
    ];
    for (const rel of requiredLegacyFiles) {
      const full = join(process.cwd(), rel);
      expect(existsSync(full)).toBe(true);
      expect(statSync(full).size).toBeGreaterThan(100);
    }
  });
});
