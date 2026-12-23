import { afterEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { rm } from "node:fs/promises";
import { applySqlMigrations } from "./schema-migrations";
import { JOB_COVER_ENTRIES } from "../src/lib/jobCovers";
import { BLOG_COVER_ENTRIES } from "../src/lib/blogCovers";
import { blogPosts as staticBlogPosts } from "../src/lib/blogData";
import { BLOG_SLUG_REDIRECTS } from "../src/lib/permanent-redirects";

const tempPaths: string[] = [];
const prevDbUrl = process.env.TURSO_DATABASE_URL;
const prevDbToken = process.env.TURSO_AUTH_TOKEN;

async function setupIsolatedBackfillModule(tag: string) {
  const dbPath = join(tmpdir(), `content-backfill-${tag}-${process.pid}-${Date.now()}.db`);
  tempPaths.push(dbPath);
  const dbUrl = `file:${dbPath.replace(/\\/g, "/")}`;
  process.env.TURSO_DATABASE_URL = dbUrl;
  delete process.env.TURSO_AUTH_TOKEN;

  vi.resetModules();
  const dbMod = await import("../db/index");
  await applySqlMigrations(dbMod.client);
  const contentMod = await import("./content-system");
  return { dbUrl, dbClient: dbMod.client, contentMod };
}

afterEach(async () => {
  vi.resetModules();
  if (prevDbUrl !== undefined) {
    process.env.TURSO_DATABASE_URL = prevDbUrl;
  } else {
    delete process.env.TURSO_DATABASE_URL;
  }
  if (prevDbToken !== undefined) {
    process.env.TURSO_AUTH_TOKEN = prevDbToken;
  } else {
    delete process.env.TURSO_AUTH_TOKEN;
  }
  while (tempPaths.length > 0) {
    const p = tempPaths.pop()!;
    await Promise.all([
      rm(p, { force: true }).catch(() => {}),
      rm(`${p}-wal`, { force: true }).catch(() => {}),
      rm(`${p}-shm`, { force: true }).catch(() => {}),
    ]);
  }
});

describe("Phase 2 Gate 1: Covers, Logos & Blogs Backfill v2", () => {
  it("backfills all 16+ job covers, 25+ canonical blog covers, 23+ blogs, and media_usages idempotently on a fresh DB", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("fresh");

    const res1 = await contentMod.ensureContentMigrated();
    expect(res1.migrated).toBe(true);

    const jobCoverCount = Number(
      (await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='job-cover' AND deleted_at IS NULL")).rows[0].c,
    );
    const blogCoverCount = Number(
      (await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='blog-cover' AND deleted_at IS NULL")).rows[0].c,
    );
    const logoCount = Number(
      (await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='logo' AND deleted_at IS NULL")).rows[0].c,
    );
    const blogCount = Number((await dbClient.execute("SELECT COUNT(*) AS c FROM blog_posts")).rows[0].c);
    const blogUsageCount = Number(
      (await dbClient.execute("SELECT COUNT(*) AS c FROM media_usages WHERE entity_type='blog_post' AND usage_role='blog_cover'")).rows[0].c,
    );
    const markerRow = await dbClient.execute({
      sql: "SELECT detail FROM content_migrations WHERE name = ? LIMIT 1",
      args: [contentMod.BACKFILL_V2_MARKER],
    });

    const expectedJobCovers = Object.keys(JOB_COVER_ENTRIES).length;
    const canonicalBlogCoverCount = Object.keys(BLOG_COVER_ENTRIES).filter((slug) => !BLOG_SLUG_REDIRECTS[slug]).length;
    expect(expectedJobCovers).toBeGreaterThanOrEqual(16);
    expect(canonicalBlogCoverCount).toBeGreaterThanOrEqual(25);
    expect(staticBlogPosts.length).toBeGreaterThanOrEqual(23);
    expect(jobCoverCount).toBe(expectedJobCovers);
    expect(blogCoverCount).toBe(canonicalBlogCoverCount);
    expect(logoCount).toBeGreaterThanOrEqual(60);
    expect(blogCount).toBe(staticBlogPosts.length);
    expect(blogUsageCount).toBeGreaterThanOrEqual(20);
    expect(markerRow.rows.length).toBe(1);

    // Every blog post with meta_description in static data got its meta_description persisted
    const techPost = await dbClient.execute({
      sql: "SELECT title, meta_description, cover_image_url FROM blog_posts WHERE slug = ? LIMIT 1",
      args: ["how-to-spot-a-fake-nnpc-recruitment"],
    });
    expect(techPost.rows.length).toBe(1);
    expect(String(techPost.rows[0].cover_image_url || "")).toContain("/api/v1/media/blog-cover/how-to-spot-a-fake-nnpc-recruitment");
    expect(String(techPost.rows[0].meta_description || "").length).toBeGreaterThan(20);

    // Repeat direct backfill call must make zero redundant writes
    const res2 = await contentMod.runCoversAndBlogsBackfill();
    expect(res2.logos).toBe(0);
    expect(res2.jobCovers).toBe(0);
    expect(res2.blogCovers).toBe(0);
    expect(res2.blogInserted).toBe(0);
    expect(res2.metaBackfilled).toBe(0);

    dbClient.close();
  }, 30000);

  it("upgrades an existing v1-migrated DB cleanly without overwriting customized blog copy or custom cover URLs", async () => {
    const { dbUrl, dbClient, contentMod } = await setupIsolatedBackfillModule("v1-upgrade");
    await contentMod.ensureContentSchema();

    // Seed v1 migration marker + customized DB blog post and custom cover URL
    await dbClient.execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, ?)",
      args: ["admin-system-v1", "seeded legacy v1", new Date().toISOString()],
    });
    const customBlogBody = "# Custom Admin Edited Content\n\nDo not overwrite this editorial copy.";
    await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date,
        reading_time, content, cover_image_url
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?, ?)`,
      args: [
        "Custom Editorial Title — Kept Intact",
        "how-to-spot-a-fake-nnpc-recruitment",
        "Custom admin excerpt kept intact.",
        "recruitment",
        "Shamsuddeen Yusuf",
        "3 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        customBlogBody,
        "Custom admin SEO meta description.",
        "2026-12-10",
        customBlogBody,
        "/api/v1/media/blog-cover/custom-operator-cover",
      ],
    });

    // Run ensureContentMigrated — should see v1 done, run v2 backfill, and preserve custom edits
    const migRes = await contentMod.ensureContentMigrated();
    expect(migRes.migrated).toBe(true);

    const verifyClient = createClient({ url: dbUrl });
    const preserved = await verifyClient.execute({
      sql: "SELECT title, excerpt, meta_description, content, cover_image_url FROM blog_posts WHERE slug = ? LIMIT 1",
      args: ["how-to-spot-a-fake-nnpc-recruitment"],
    });
    expect(preserved.rows[0].title).toBe("Custom Editorial Title — Kept Intact");
    expect(preserved.rows[0].excerpt).toBe("Custom admin excerpt kept intact.");
    expect(preserved.rows[0].meta_description).toBe("Custom admin SEO meta description.");
    expect(preserved.rows[0].content).toBe(customBlogBody);
    expect(preserved.rows[0].cover_image_url).toBe("/api/v1/media/blog-cover/custom-operator-cover");

    const totalBlogs = Number((await verifyClient.execute("SELECT COUNT(*) AS c FROM blog_posts")).rows[0].c);
    expect(totalBlogs).toBe(staticBlogPosts.length);

    verifyClient.close();
    dbClient.close();
  }, 20000);

  it("backfills twice with identical counts, skips extra keys when active custom /api/v1/media/ covers exist, and keeps media filter/pagination/picker counts identical", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("twice-and-filter");
    await contentMod.ensureContentSchema();

    // Seed an active uploaded blog-cover + attach it before v2 runs -> v2 must not create an unused duplicate
    const tinyPngB64 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
    const customUrl = await contentMod.storeMedia(
      "blog-cover",
      "how-to-spot-a-fake-nnpc-recruitment-0123456789abcdef",
      "image/png",
      tinyPngB64,
      { uploadedBy: "admin", markReconciled: true },
    );
    await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date,
        reading_time, content, cover_image_url
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?, ?)`,
      args: [
        "How to Spot a Fake NNPC Recruitment",
        "how-to-spot-a-fake-nnpc-recruitment",
        "Verify NNPC portals carefully.",
        "recruitment",
        "Shamsuddeen Yusuf",
        "4 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        "## Spot fake NNPC portals",
        "Verify NNPC portals carefully.",
        "2026-12-10",
        "## Spot fake NNPC portals",
        customUrl,
      ],
    });

    await contentMod.ensureContentMigrated();
    const snap1 = {
      blogs: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM blog_posts")).rows[0].c),
      logos: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='logo' AND deleted_at IS NULL")).rows[0].c),
      jobs: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='job-cover' AND deleted_at IS NULL")).rows[0].c),
      blogCovers: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='blog-cover' AND deleted_at IS NULL")).rows[0].c),
      usages: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_usages")).rows[0].c),
    };

    // Unused legacy duplicate slug must NOT have been inserted alongside the custom active cover
    const extraCover = await contentMod.getMedia("blog-cover", "how-to-spot-a-fake-nnpc-recruitment");
    expect(extraCover).toBeNull();

    // Run backfill a second time directly -> exact same counts, 0 writes
    const secondRun = await contentMod.runCoversAndBlogsBackfill();
    expect(secondRun).toEqual({ logos: 0, jobCovers: 0, blogCovers: 0, blogInserted: 0, metaBackfilled: 0 });
    const snap2 = {
      blogs: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM blog_posts")).rows[0].c),
      logos: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='logo' AND deleted_at IS NULL")).rows[0].c),
      jobs: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='job-cover' AND deleted_at IS NULL")).rows[0].c),
      blogCovers: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind='blog-cover' AND deleted_at IS NULL")).rows[0].c),
      usages: Number((await dbClient.execute("SELECT COUNT(*) AS c FROM media_usages")).rows[0].c),
    };
    expect(snap2).toEqual(snap1);

    // Media filter=picker parity: kind=blog-cover paginated (limit=24) must match picker (limit=200) and count === total
    const page1 = await contentMod.mediaStorage.list({ kind: "blog-cover", status: "active", limit: 24, offset: 0 });
    const page2 = await contentMod.mediaStorage.list({ kind: "blog-cover", status: "active", limit: 24, offset: 24 });
    const picker = await contentMod.mediaStorage.list({ kind: "blog-cover", status: "active", limit: 200, offset: 0 });
    expect(page1.count).toBe(picker.results.length);
    expect(page1.total).toBe(picker.results.length);
    expect(page2.total).toBe(picker.results.length);
    expect(page1.results.length).toBe(24);
    expect(page1.results.length + page2.results.length).toBe(picker.results.length);
    expect([...page1.results, ...page2.results].map((r) => r.id)).toEqual(picker.results.map((r) => r.id));

    dbClient.close();
  }, 20000);

  it("reports duplicate blog & media IDs on dry-run and dedupes keeping canonical + 301s without changing active URLs", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("dedupe-canonical");
    await contentMod.ensureContentMigrated();
    const dedupeMod = await import("./content-dedupe");
    const { RedirectManager } = await import("./redirects");
    const redirMgr = new RedirectManager(dbClient);

    // Seed legacy alias duplicate + title duplicate rows in blog_posts
    const aliasInsert = await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date, reading_time, content
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?) RETURNING id`,
      args: [
        "Spot Fake NNPC Recruitment Warning Signs",
        "spot-fake-nnpc-recruitment-warning-signs",
        "Duplicate alias copy",
        "recruitment",
        "Shamsuddeen Yusuf",
        "4 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        "Old duplicate alias body",
        "Old duplicate meta",
        "2026-12-01",
        "Old duplicate alias body",
      ],
    });
    const dupAliasId = Number(aliasInsert.rows[0].id);

    // Dry-run reports exact duplicate ID without deleting it
    const blogDry = await dedupeMod.dedupeBlogPosts({
      dryRun: true,
      actor: "audit-check",
      dbClient,
      redirectManager: redirMgr,
    });
    expect(blogDry.duplicateIds).toContain(dupAliasId);
    expect(blogDry.removedIds).toEqual([]);
    expect(blogDry.totalRows).toBe(blogDry.canonicalCount + blogDry.duplicateCount);

    // Apply cleanup -> removes duplicate ID, keeps canonical row, preserves 301 redirect, admin === public
    const blogClean = await dedupeMod.dedupeBlogPosts({
      dryRun: false,
      actor: "super_admin",
      dbClient,
      redirectManager: redirMgr,
    });
    expect(blogClean.removedIds).toContain(dupAliasId);
    const afterReport = await dedupeMod.inspectBlogDuplicates(dbClient);
    expect(afterReport.duplicateCount).toBe(0);
    expect(afterReport.totalRows).toBe(afterReport.canonicalCount);
    const preservedRedir = await redirMgr.resolveHttpRedirect("/blog/spot-fake-nnpc-recruitment-warning-signs");
    expect(preservedRedir?.targetPath).toBe("/blog/how-to-spot-a-fake-nnpc-recruitment");
    expect(preservedRedir?.statusCode).toBe(301);

    // Seed unused duplicate hashed media asset (same SHA + unused) -> dry-run reports ID, cleanup soft-quarantines without changing live URLs
    const canonRow = await dbClient.execute({
      sql: "SELECT data_base64, mime_type FROM media_assets WHERE kind='blog-cover' AND owner_key='how-to-spot-a-fake-nnpc-recruitment' LIMIT 1",
    });
    const b64 = String(canonRow.rows[0].data_base64);
    const mime = String(canonRow.rows[0].mime_type);
    await contentMod.storeMedia("blog-cover", "how-to-spot-a-fake-nnpc-recruitment-aaaaaaaaaaaaaaaa", mime, b64, {
      allowLegacyMigrationSvg: true,
      uploadedBy: "legacy-importer",
      markReconciled: true,
    });
    const dupMediaRow = await dbClient.execute({
      sql: "SELECT id FROM media_assets WHERE kind='blog-cover' AND owner_key='how-to-spot-a-fake-nnpc-recruitment-aaaaaaaaaaaaaaaa' LIMIT 1",
    });
    const dupMediaId = Number(dupMediaRow.rows[0].id);

    const mediaDry = await dedupeMod.quarantineDuplicateMedia({
      dryRun: true,
      actor: "audit-check",
      mediaStorage: contentMod.mediaStorage,
      dbClient,
    });
    expect(mediaDry.duplicateIds).toContain(dupMediaId);
    expect(mediaDry.quarantinedIds).toEqual([]);

    const mediaClean = await dedupeMod.quarantineDuplicateMedia({
      dryRun: false,
      actor: "super_admin",
      mediaStorage: contentMod.mediaStorage,
      dbClient,
    });
    expect(mediaClean.quarantinedIds).toContain(dupMediaId);
    const stillActive = await contentMod.getMedia("blog-cover", "how-to-spot-a-fake-nnpc-recruitment");
    expect(stillActive).not.toBeNull();

    dbClient.close();
  }, 25000);

  it("aborts/skips deleting duplicate blog row when redirect creation fails (failing RedirectManager)", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("redir-fail");
    await contentMod.ensureContentMigrated();
    const dedupeMod = await import("./content-dedupe");
    const { RedirectManager } = await import("./redirects");

    class FailingRedirectManager extends RedirectManager {
      override async createRedirect(): Promise<never> {
        throw new Error("Simulated redirect write failure");
      }
    }
    const failingMgr = new FailingRedirectManager(dbClient);

    // Seed a duplicate-title blog post whose slug has NO pre-existing 301 redirect
    const canon = await dbClient.execute({
      sql: "SELECT title FROM blog_posts WHERE slug = 'how-to-spot-a-fake-nnpc-recruitment' LIMIT 1",
    });
    const exactTitle = String(canon.rows[0].title);
    const dupInsert = await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date, reading_time, content
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?) RETURNING id`,
      args: [
        exactTitle,
        "dup-title-slug-no-redirect",
        "Duplicate excerpt",
        "recruitment",
        "Shamsuddeen Yusuf",
        "3 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        "Short dup",
        "Short dup",
        "2026-12-01",
        "Short dup",
      ],
    });
    const dupId = Number(dupInsert.rows[0].id);

    const res = await dedupeMod.dedupeBlogPosts({
      dryRun: false,
      actor: "super_admin",
      dbClient,
      redirectManager: failingMgr,
    });
    expect(res.removedIds).not.toContain(dupId);
    expect(res.skippedDuplicates.some((s) => s.duplicateId === dupId && s.reason.includes("redirect_creation_failed"))).toBe(true);

    // Confirm duplicate row was NOT deleted from DB when redirect failed
    const rowStillPresent = await dbClient.execute({
      sql: "SELECT id FROM blog_posts WHERE id = ? LIMIT 1",
      args: [dupId],
    });
    expect(rowStillPresent.rows.length).toBe(1);

    dbClient.close();
  }, 20000);

  it("refuses deleting a published duplicate when canonical alias sibling is unpublished (keeper must be published)", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("published-keeper");
    await contentMod.ensureContentMigrated();
    const dedupeMod = await import("./content-dedupe");
    const { RedirectManager } = await import("./redirects");
    const redirMgr = new RedirectManager(dbClient);

    // Turn canonical portals article into a draft (is_published = 0), then insert a published alias sibling (is_published = 1)
    await dbClient.execute({
      sql: "UPDATE blog_posts SET is_published = 0 WHERE slug = 'official-gov-ng-recruitment-portals-the-verified-list-for-2026'",
    });
    const pubAliasInsert = await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date, reading_time, content
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, 4, ?) RETURNING id`,
      args: [
        "Official gov.ng Recruitment Portals (Published Alias)",
        "official-gov-ng-recruitment-portals-2026-list",
        "Published alias summary",
        "recruitment",
        "Shamsuddeen Yusuf",
        "5 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        "Published alias body",
        "Published alias meta",
        "2026-12-01",
        "Published alias body",
      ],
    });
    const pubAliasId = Number(pubAliasInsert.rows[0].id);

    const guardRes = await dedupeMod.dedupeBlogPosts({
      dryRun: false,
      actor: "super_admin",
      dbClient,
      redirectManager: redirMgr,
    });
    expect(guardRes.removedIds).toEqual([]);
    expect(
      guardRes.skippedDuplicates.some((s) => s.reason === "keeper_must_be_published_non_alias"),
    ).toBe(true);

    const pubStillAlive = await dbClient.execute({
      sql: "SELECT is_published FROM blog_posts WHERE id = ? LIMIT 1",
      args: [pubAliasId],
    });
    expect(Number(pubStillAlive.rows[0].is_published)).toBe(1);

    // Also verify for non-alias title duplicate: published row always beats draft row cleanly
    await dbClient.execute({
      sql: "UPDATE blog_posts SET is_published = 1 WHERE slug = 'official-gov-ng-recruitment-portals-the-verified-list-for-2026'",
    });
    await dbClient.execute({
      sql: "DELETE FROM blog_posts WHERE id = ?",
      args: [pubAliasId],
    });
    const pubOriginal = await dbClient.execute({
      sql: "SELECT id, title, slug FROM blog_posts WHERE slug = 'how-to-spot-a-fake-nnpc-recruitment' LIMIT 1",
    });
    const draftTitleDupInsert = await dbClient.execute({
      sql: `INSERT INTO blog_posts (
        title, slug, excerpt, category, author, read_time, is_published,
        created_at, updated_at, body, meta_description, published_date, reading_time, content
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, 4, ?) RETURNING id`,
      args: [
        String(pubOriginal.rows[0].title),
        "draft-dup-same-title-older-copy",
        "Draft copy",
        "recruitment",
        "Shamsuddeen Yusuf",
        "4 min read",
        new Date().toISOString(),
        new Date().toISOString(),
        "## Longer draft content should NOT beat published keeper ".repeat(20),
        "Draft meta",
        "2026-12-01",
        "## Longer draft content should NOT beat published keeper ".repeat(20),
      ],
    });
    const draftDupId = Number(draftTitleDupInsert.rows[0].id);

    const cleanPublishedWin = await dedupeMod.dedupeBlogPosts({
      dryRun: false,
      actor: "super_admin",
      dbClient,
      redirectManager: redirMgr,
    });
    expect(cleanPublishedWin.removedIds).toContain(draftDupId);
    const pubOriginalStillThere = await dbClient.execute({
      sql: "SELECT id, is_published FROM blog_posts WHERE id = ? LIMIT 1",
      args: [Number(pubOriginal.rows[0].id)],
    });
    expect(Number(pubOriginalStillThere.rows[0].is_published)).toBe(1);

    dbClient.close();
  }, 25000);
});

describe("cold-start marker fast path", () => {
  it("skips schema ensures and backfills when every marker is already applied", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("fastpath");
    for (const marker of contentMod.CONTENT_MIGRATION_MARKERS) {
      await dbClient.execute({
        sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
        args: [marker, marker === contentMod.MIGRATION_NAME ? "already applied detail" : "done"],
      });
    }
    const res = await contentMod.ensureContentMigrated();
    expect(res.migrated).toBe(false);
    expect(res.detail).toBe("already applied detail");
    // Full path would have backfilled covers/blogs into media_assets.
    const mediaCount = Number(
      (await dbClient.execute("SELECT COUNT(*) AS c FROM media_assets")).rows[0].c,
    );
    expect(mediaCount).toBe(0);
    dbClient.close();
  }, 25000);

  it("ensureContentSchema fast path: marker present skips DDL entirely", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("schema-fastpath");
    await dbClient.execute("DROP TABLE IF EXISTS media_assets");
    await dbClient.execute({
      sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, 'done', CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
      args: [contentMod.CONTENT_SCHEMA_MARKER],
    });
    await contentMod.ensureContentSchema();
    const tables = await dbClient.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'media_assets'",
    );
    // Full path would have recreated media_assets; fast path must not.
    expect(tables.rows.length).toBe(0);
    dbClient.close();
  }, 25000);

  it("falls through to the full path when a marker is missing", async () => {
    const { dbClient, contentMod } = await setupIsolatedBackfillModule("fastpath-missing");
    for (const marker of contentMod.CONTENT_MIGRATION_MARKERS) {
      if (marker === contentMod.BACKFILL_V12_NYSC_GUIDE_LINK_MARKER) continue;
      await dbClient.execute({
        sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, 'done', CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
        args: [marker],
      });
    }
    const res = await contentMod.ensureContentMigrated();
    expect(res.migrated).toBe(true);
    const v12 = await dbClient.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [contentMod.BACKFILL_V12_NYSC_GUIDE_LINK_MARKER],
    });
    expect(v12.rows.length).toBe(1);
    dbClient.close();
  }, 25000);
});
