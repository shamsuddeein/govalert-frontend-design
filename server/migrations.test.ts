import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

describe("database SQL migrations", () => {
  it("bootstraps a brand-new database with all runtime and admin security tables idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const migrationsDir = join(process.cwd(), "db", "migrations");
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    expect(files.length).toBeGreaterThanOrEqual(2);

    // Run twice to prove idempotency
    for (let pass = 0; pass < 2; pass++) {
      for (const file of files) {
        const sqlText = await readFile(join(migrationsDir, file), "utf8");
        await client.executeMultiple(sqlText);
      }
    }

    const res = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
    const tableNames = new Set((res.rows as any[]).map((r) => String(r.name)));

    const requiredTables = [
      "agencies",
      "portals",
      "alerts",
      "recruitment_events",
      "snapshots",
      "blog_posts",
      "media_assets",
      "keyword_subscriptions",
      "audit_logs",
      "institutions",
      "auth_user",
      "web_users",
      "web_users_saved_jobs",
      "web_notifications",
      "push_subscriptions",
      "users",
      "email_deliveries",
      "analytics_events",
      "content_migrations",
      "auth_sessions",
      "staff_mfa",
      "staff_roles",
      "agency_domain_verifications",
      "rate_limits",
    ];

    for (const table of requiredTables) {
      expect(tableNames.has(table), `Missing table ${table}`).toBe(true);
    }

    client.close();
  });
});
