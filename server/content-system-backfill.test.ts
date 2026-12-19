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
      args: ["admin-system-v2-covers-and-blogs"],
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
  }, 20000);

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
});
