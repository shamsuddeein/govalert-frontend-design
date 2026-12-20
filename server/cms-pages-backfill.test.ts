import { describe, expect, it, vi } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import {
  ALL_DEFAULT_CMS_PAGES,
  getDefaultCmsPage,
  isSafeCmsLinkUrl,
  mergeCmsPageWithFallback,
} from "../src/lib/cmsDefaults";
import { applySqlMigrations } from "./schema-migrations";
import {
  ContentVersionError,
  ensureContentVersioningSchema,
  recordContentVersion,
  restoreContentVersion,
  snapshotCmsPageRecord,
} from "./content-versions";
import { TursoMediaStorageAdapter } from "./media-storage";

async function setupIsolatedCmsModule(tag: string) {
  const dbPath = join(tmpdir(), `cms-pages-${tag}-${process.pid}-${Date.now()}.db`);
  const dbUrl = `file:${dbPath}`;
  vi.stubEnv("TURSO_DATABASE_URL", dbUrl);
  vi.stubEnv("TURSO_AUTH_TOKEN", "");
  vi.resetModules();

  const dbMod = await import("../db/index");
  await applySqlMigrations(dbMod.client);
  const contentMod = await import("./content-system");
  const sitemapMod = await import("./sitemap");

  return {
    dbPath,
    dbUrl,
    dbClient: dbMod.client,
    contentMod,
    sitemapMod,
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

describe("Phase 2 Gate 4: CMS Pages, FAQ, Homepage, SEO Hubs & Navigation/Footer", () => {
  it("provides safe code fallbacks when DB is empty and blocks unsafe navigation URLs", () => {
    expect(ALL_DEFAULT_CMS_PAGES.length).toBe(13);
    const faqFallback = mergeCmsPageWithFallback("faq", null);
    expect(faqFallback).toBeTruthy();
    expect(faqFallback?.headline).toBe("Frequently Asked Questions");

    const chromeMerged = mergeCmsPageWithFallback("site_chrome", {
      headline: "Custom Chrome Headline",
      content_json: JSON.stringify({
        footerTagline: "Custom footer copy from DB.",
      }),
    });
    expect(chromeMerged?.headline).toBe("Custom Chrome Headline");
    expect((chromeMerged?.content as Record<string, unknown>)?.footerTagline).toBe(
      "Custom footer copy from DB.",
    );
    expect(Array.isArray((chromeMerged?.content as Record<string, unknown>)?.primaryLinks)).toBe(
      true,
    );

    expect(isSafeCmsLinkUrl("/jobs", false)).toBe(true);
    expect(isSafeCmsLinkUrl("https://t.me/RecruitmentAlertch", true)).toBe(true);
    expect(isSafeCmsLinkUrl("javascript:alert(1)", true)).toBe(false);
    expect(isSafeCmsLinkUrl("data:text/html,<script>", true)).toBe(false);
    expect(isSafeCmsLinkUrl("//evil.example/phish", true)).toBe(false);
    expect(isSafeCmsLinkUrl("/\\evil.example/phish", true)).toBe(false);
    expect(isSafeCmsLinkUrl("\\\\evil.example/phish", true)).toBe(false);
    expect(isSafeCmsLinkUrl("/jobs\\evil", false)).toBe(false);
    expect(getDefaultCmsPage("nonexistent-page")).toBeNull();
  });

  it("backfills all 13 canonical CMS entries idempotently without overwriting existing Admin edits", async () => {
    const iso = await setupIsolatedCmsModule("idempotent");
    try {
      const client = iso.dbClient;

      // Pre-seed Admin edit to FAQ before backfill runs -> must NOT be overwritten
      await client.execute({
        sql: `INSERT INTO cms_pages (
                page_key, page_type, route_path, nav_label, eyebrow, headline, subtitle,
                seo_title, seo_description, content_json, checked_date, updated_by
              ) VALUES (
                'faq', 'faq', '/faq', 'FAQ', 'FAQ',
                'Admin Edited FAQ Headline',
                'Custom FAQ intro preserved over code.',
                'Admin Edited FAQ SEO Title',
                'Admin Edited FAQ SEO Description',
                '{"faqs":[{"q":"Custom Q?","a":"Custom A."}]}',
                '2026-12-28',
                'owner'
              )`,
        args: [],
      });

      const first = await iso.contentMod.runCmsPagesBackfill(client);
      expect(first.total).toBe(ALL_DEFAULT_CMS_PAGES.length);
      expect(first.inserted).toBe(ALL_DEFAULT_CMS_PAGES.length - 1);

      const faqRow = (
        await client.execute(
          "SELECT headline, seo_title, checked_date, updated_by FROM cms_pages WHERE page_key = 'faq' LIMIT 1",
        )
      ).rows[0];
      expect(faqRow?.headline).toBe("Admin Edited FAQ Headline");
      expect(faqRow?.seo_title).toBe("Admin Edited FAQ SEO Title");
      expect(faqRow?.checked_date).toBe("2026-12-28");
      expect(faqRow?.updated_by).toBe("owner");

      const chromeRow = (
        await client.execute("SELECT content_json FROM cms_pages WHERE page_key = 'site_chrome' LIMIT 1")
      ).rows[0];
      const chromeJson = JSON.parse(String(chromeRow?.content_json || "{}"));
      expect(chromeJson.primaryLinks?.length).toBeGreaterThanOrEqual(5);
      expect(chromeJson.footerColumns?.length).toBe(3);

      // Repeat runs do zero inserts and leave Admin edits intact
      const second = await iso.contentMod.runCmsPagesBackfill(client);
      expect(second).toEqual({ inserted: 0, total: ALL_DEFAULT_CMS_PAGES.length });
    } finally {
      await iso.cleanup();
    }
  }, 25000);

  it("records v6 backfill marker once, updates sitemap lastmod without changing static URLs, and versions/restores cms_page cleanly", async () => {
    const iso = await setupIsolatedCmsModule("sitemap-versions");
    try {
      const mig = await iso.contentMod.ensureContentMigrated();
      expect(mig.migrated).toBe(true);

      const markerRes = await iso.dbClient.execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [iso.contentMod.BACKFILL_V6_CMS_PAGES_MARKER],
      });
      expect(markerRes.rows.length).toBe(1);

      await ensureContentVersioningSchema(iso.dbClient);
      const aboutRowRes = await iso.dbClient.execute(
        "SELECT * FROM cms_pages WHERE page_key = 'about' LIMIT 1",
      );
      const aboutRow = aboutRowRes.rows[0] as Record<string, unknown>;
      const aboutId = Number(aboutRow.id);
      const v1Snap = snapshotCmsPageRecord(aboutRow);

      await recordContentVersion(iso.dbClient, {
        entityType: "cms_page",
        entityId: aboutId,
        action: "CREATED",
        actor: "owner",
        afterSnapshot: v1Snap,
      });

      await iso.dbClient.execute({
        sql: "UPDATE cms_pages SET headline = ?, checked_date = '2026-12-27', updated_by = 'owner' WHERE id = ?",
        args: ["About RecruitmentAlert — Updated by Admin", aboutId],
      });
      const v2Row = (
        await iso.dbClient.execute({ sql: "SELECT * FROM cms_pages WHERE id = ? LIMIT 1", args: [aboutId] })
      ).rows[0] as Record<string, unknown>;
      await recordContentVersion(iso.dbClient, {
        entityType: "cms_page",
        entityId: aboutId,
        action: "UPDATED",
        actor: "owner",
        beforeSnapshot: v1Snap,
        afterSnapshot: snapshotCmsPageRecord(v2Row),
      });

      // Sitemap preserves /about URL and picks up DB checked_date floor
      const xml = await (await iso.sitemapMod.handleSitemapRequest()).text();
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/about</loc>\n    <lastmod>2026-12-27</lastmod>");
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/faq</loc>");
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/university-jobs</loc>");
      expect(xml).toContain("<loc>https://www.recruitmentalert.com.ng/healthcare-jobs</loc>");

      // Restore v1 safely via restoreContentVersion
      const media = new TursoMediaStorageAdapter(iso.dbClient);
      const restored = await restoreContentVersion(iso.dbClient, {
        entityType: "cms_page",
        entityId: aboutId,
        targetVersion: 1,
        actor: "owner",
        reason: "Restore about headline",
        mediaStorage: media,
        requireCoverForPublish: false,
        verifiedTrustThreshold: 70,
      });
      expect(restored.version.version).toBe(3);

      const restoredRow = (
        await iso.dbClient.execute({ sql: "SELECT headline, checked_date FROM cms_pages WHERE id = ?", args: [aboutId] })
      ).rows[0];
      expect(restoredRow?.headline).toBe("About RecruitmentAlert");
      expect(restoredRow?.checked_date).toBe("2026-12-16");

      // Invalid snapshot with javascript: URI must fail closed
      await iso.dbClient.execute({
        sql: `INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json)
              VALUES ('cms_page', ?, 4, 'UPDATED', 'owner', ?)`,
        args: [
          aboutId,
          JSON.stringify({
            page_key: "about",
            page_type: "page",
            route_path: "/about",
            headline: "Broken",
            content: { badUrl: "javascript:alert(1)" },
          }),
        ],
      });
      await expect(
        restoreContentVersion(iso.dbClient, {
          entityType: "cms_page",
          entityId: aboutId,
          targetVersion: 4,
          actor: "owner",
          reason: "Attempt unsafe restore",
          mediaStorage: media,
          requireCoverForPublish: false,
          verifiedTrustThreshold: 70,
        }),
      ).rejects.toBeInstanceOf(ContentVersionError);

      // Snapshot with backslash route_path must also fail closed on restore
      await iso.dbClient.execute({
        sql: `INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json)
              VALUES ('cms_page', ?, 5, 'UPDATED', 'owner', ?)`,
        args: [
          aboutId,
          JSON.stringify({
            page_key: "about",
            page_type: "page",
            route_path: "/\\evil.example",
            headline: "Broken",
            content: {},
          }),
        ],
      });
      await expect(
        restoreContentVersion(iso.dbClient, {
          entityType: "cms_page",
          entityId: aboutId,
          targetVersion: 5,
          actor: "owner",
          reason: "Attempt backslash route_path restore",
          mediaStorage: media,
          requireCoverForPublish: false,
          verifiedTrustThreshold: 70,
        }),
      ).rejects.toBeInstanceOf(ContentVersionError);
    } finally {
      await iso.cleanup();
    }
  }, 25000);
});
