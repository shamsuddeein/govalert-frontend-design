import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  SCHEMA_RECONCILE_MARKER,
  applySqlMigrations,
  embeddedMigrationFiles,
  reconcileAdditiveSchemaColumns,
} from "./schema-migrations";
import { MediaKeyConflictError, TursoMediaStorageAdapter } from "./media-storage";

async function getColumnNames(client: ReturnType<typeof createClient>, table: string): Promise<Set<string>> {
  const res = await client.execute(`PRAGMA table_info(${table})`);
  return new Set((res.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
}

describe("database SQL migrations", () => {
  it("embeds every migration file for the deployed function (no db/migrations on disk)", async () => {
    const diskFiles = (await readdir(join(process.cwd(), "db", "migrations")))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    const embedded = embeddedMigrationFiles();
    expect(embedded.map((e) => e.file)).toEqual(diskFiles);
    expect(embedded.every((e) => e.sql.length > 0)).toBe(true);
  });

  it("bootstraps a brand-new database with all runtime and admin security tables idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const migrationsDir = join(process.cwd(), "db", "migrations");
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();

    expect(files.length).toBeGreaterThanOrEqual(4);

    // Raw SQL files alone must be idempotent when executed twice
    for (let pass = 0; pass < 2; pass++) {
      for (const file of files) {
        const sqlText = await readFile(join(migrationsDir, file), "utf8");
        await client.executeMultiple(sqlText);
      }
    }

    const res = await client.execute("SELECT name FROM sqlite_master WHERE type = 'table'");
    const tableNames = new Set((res.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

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
      "media_usages",
      "cms_pages",
    ];

    for (const table of requiredTables) {
      expect(tableNames.has(table), `Missing table ${table}`).toBe(true);
    }

    client.close();
  });

  it("reconciles email_deliveries and staff_mfa columns cleanly via applySqlMigrations on a fresh database", async () => {
    const client = createClient({ url: ":memory:" });

    const first = await applySqlMigrations(client);
    expect(first.filesApplied.length).toBeGreaterThanOrEqual(4);
    expect(first.reconciliation.addedColumns).toContain("email_deliveries.keyword");
    expect(first.reconciliation.addedColumns).toContain("email_deliveries.detail");
    expect(first.reconciliation.addedColumns).toContain("staff_mfa.pending_secret_encrypted");

    // Second run must be a complete no-op for additive columns
    const second = await applySqlMigrations(client);
    expect(second.reconciliation.addedColumns).toEqual([]);

    const emailCols = await getColumnNames(client, "email_deliveries");
    for (const col of [
      "id",
      "alert_id",
      "email",
      "keyword",
      "status",
      "detail",
      "error_detail",
      "attempts",
      "sent_at",
      "created_at",
      "updated_at",
    ]) {
      expect(emailCols.has(col), `Missing email_deliveries.${col}`).toBe(true);
    }

    const mfaCols = await getColumnNames(client, "staff_mfa");
    for (const col of [
      "user_id",
      "secret_encrypted",
      "pending_secret_encrypted",
      "is_enabled",
      "recovery_codes_json",
      "enabled_at",
      "last_used_step",
      "updated_at",
    ]) {
      expect(mfaCols.has(col), `Missing staff_mfa.${col}`).toBe(true);
    }

    client.close();
  });

  it("upgrades legacy 0000/0001 tables without losing existing email_deliveries or staff_mfa rows", async () => {
    const client = createClient({ url: ":memory:" });
    const migrationsDir = join(process.cwd(), "db", "migrations");

    // Simulate pre-0003 database bootstrapped only from 0000 + 0001
    await client.executeMultiple(await readFile(join(migrationsDir, "0000_complete_schema.sql"), "utf8"));
    await client.executeMultiple(await readFile(join(migrationsDir, "0001_admin_security_rbac_domains.sql"), "utf8"));

    await client.execute({
      sql: "INSERT INTO email_deliveries (alert_id, email, status, error_detail, attempts) VALUES (42, 'legacy@example.com', 'pending', 'temporary error', 2)",
      args: [],
    });
    await client.execute({
      sql: "INSERT INTO staff_mfa (user_id, secret_encrypted, is_enabled, recovery_codes_json) VALUES (7, 'enc:v1:abc', 1, '[]')",
      args: [],
    });

    const pass1 = await applySqlMigrations(client);
    expect(pass1.reconciliation.addedColumns).toEqual(
      expect.arrayContaining(["email_deliveries.keyword", "email_deliveries.detail", "staff_mfa.pending_secret_encrypted"]),
    );

    const pass2 = await applySqlMigrations(client);
    expect(pass2.reconciliation.addedColumns).toEqual([]);

    const savedEmail = await client.execute("SELECT alert_id, email, status, error_detail, attempts, keyword, detail FROM email_deliveries WHERE alert_id = 42");
    expect(savedEmail.rows.length).toBe(1);
    expect(savedEmail.rows[0].email).toBe("legacy@example.com");
    expect(savedEmail.rows[0].status).toBe("pending");
    expect(savedEmail.rows[0].error_detail).toBe("temporary error");
    expect(Number(savedEmail.rows[0].attempts)).toBe(2);

    const savedMfa = await client.execute("SELECT user_id, secret_encrypted, pending_secret_encrypted, is_enabled FROM staff_mfa WHERE user_id = 7");
    expect(savedMfa.rows.length).toBe(1);
    expect(savedMfa.rows[0].secret_encrypted).toBe("enc:v1:abc");
    expect(savedMfa.rows[0].pending_secret_encrypted).toBeNull();
    expect(Number(savedMfa.rows[0].is_enabled)).toBe(1);

    client.close();
  });

  it("upgrades legacy runtime-created email_deliveries table without losing rows", async () => {
    const client = createClient({ url: ":memory:" });

    // Simulate table originally created by runtime ensureNotificationTables()
    await client.execute(`CREATE TABLE email_deliveries (
      id integer NOT NULL PRIMARY KEY AUTOINCREMENT,
      alert_id integer NOT NULL,
      email text NOT NULL,
      keyword text,
      status text NOT NULL DEFAULT 'queued',
      detail text,
      created_at datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
      sent_at datetime,
      UNIQUE(alert_id, email)
    )`);
    await client.execute({
      sql: "INSERT INTO email_deliveries (alert_id, email, keyword, status, detail) VALUES (99, 'runtime@example.com', 'customs', 'queued', 'RESEND_API_KEY not set')",
      args: [],
    });

    const first = await reconcileAdditiveSchemaColumns(client);
    expect(first.addedColumns).toEqual(
      expect.arrayContaining([
        "email_deliveries.error_detail",
        "email_deliveries.attempts",
        "email_deliveries.updated_at",
      ]),
    );

    const second = await reconcileAdditiveSchemaColumns(client);
    expect(second.addedColumns).toEqual([]);

    // Cold-start fast path: marker written by the full reconcile, later
    // calls run exactly one marker SELECT and no DDL/PRAGMA round trips.
    const marker = await client.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [SCHEMA_RECONCILE_MARKER],
    });
    expect(marker.rows.length).toBe(1);
    const sqls: string[] = [];
    const counting = {
      execute: async (arg: any) => {
        sqls.push(typeof arg === "string" ? arg : String(arg.sql));
        return client.execute(arg);
      },
    };
    const third = await reconcileAdditiveSchemaColumns(counting as any);
    expect(third).toEqual({ addedColumns: [], ensuredIndexes: [] });
    expect(sqls).toHaveLength(1);
    expect(sqls[0]).toContain("content_migrations");

    const row = (await client.execute("SELECT alert_id, email, keyword, status, detail, attempts FROM email_deliveries WHERE alert_id = 99")).rows[0];
    expect(row.email).toBe("runtime@example.com");
    expect(row.keyword).toBe("customs");
    expect(row.detail).toBe("RESEND_API_KEY not set");
    expect(Number(row.attempts)).toBe(0);

    client.close();
  });

  it("upgrades legacy pre-0004 media_assets table with additive columns and media_usages idempotently with zero data loss", async () => {
    const client = createClient({ url: ":memory:" });
    const migrationsDir = join(process.cwd(), "db", "migrations");

    // Simulate pre-0004 database created from 0000 + 0001 + 0002 + 0003
    for (const file of [
      "0000_complete_schema.sql",
      "0001_admin_security_rbac_domains.sql",
      "0002_security_audit_hardening.sql",
      "0003_reconcile_email_deliveries_and_mfa.sql",
    ]) {
      await client.executeMultiple(await readFile(join(migrationsDir, file), "utf8"));
    }

    await client.execute({
      sql: "INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size) VALUES ('logo', 'ncs', 'image/png', 'QUJDRA==', 4)",
      args: [],
    });

    const first = await applySqlMigrations(client);
    expect(first.filesApplied).toContain("0004_media_library_foundation.sql");
    expect(first.reconciliation.addedColumns).toEqual(
      expect.arrayContaining([
        "media_assets.sha256",
        "media_assets.width",
        "media_assets.height",
        "media_assets.storage_provider",
        "media_assets.reconciled_at",
        "media_assets.deleted_at",
      ]),
    );

    const second = await applySqlMigrations(client);
    expect(second.reconciliation.addedColumns).toEqual([]);

    const mediaCols = await getColumnNames(client, "media_assets");
    for (const col of [
      "sha256",
      "width",
      "height",
      "alt_text",
      "source_url",
      "verification_status",
      "uploaded_by",
      "storage_provider",
      "reconciled_at",
      "deleted_at",
      "deleted_by",
      "delete_reason",
    ]) {
      expect(mediaCols.has(col), `Missing media_assets.${col}`).toBe(true);
    }

    const usageCols = await getColumnNames(client, "media_usages");
    for (const col of ["id", "media_kind", "media_key", "entity_type", "entity_id", "usage_role", "created_at"]) {
      expect(usageCols.has(col), `Missing media_usages.${col}`).toBe(true);
    }

    const saved = (await client.execute("SELECT kind, owner_key, data_base64, storage_provider, deleted_at FROM media_assets WHERE owner_key = 'ncs'")).rows[0];
    expect(saved.kind).toBe("logo");
    expect(saved.data_base64).toBe("QUJDRA==");
    expect(saved.storage_provider).toBe("turso");
    expect(saved.deleted_at).toBeNull();

    // Verify all 3 DB-level media integrity triggers exist after migration
    const triggersRes = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'trg_media_%'",
    );
    const triggerNames = new Set((triggersRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name)));
    expect(triggerNames.has("trg_media_usages_require_active_asset_ins")).toBe(true);
    expect(triggerNames.has("trg_media_usages_require_active_asset_upd")).toBe(true);
    expect(triggerNames.has("trg_media_assets_block_quarantine_in_use")).toBe(true);

    client.close();
  });

  it("repairs legacy media_usages missing unique index (with duplicate rows) and handles concurrent migrations safely", async () => {
    const dbFile = join(tmpdir(), `migrations-concurrent-${process.pid}-${Date.now()}.db`);
    const fileUrl = `file:${dbFile.replace(/\\/g, "/")}`;
    const connA = createClient({ url: fileUrl });
    const connB = createClient({ url: fileUrl });

    try {
      await connA.execute("PRAGMA journal_mode = WAL");
      await connA.execute("PRAGMA busy_timeout = 5000");
      await connB.execute("PRAGMA busy_timeout = 5000");

      // Create legacy media_usages table WITHOUT a UNIQUE constraint and insert duplicate rows
      await connA.execute(`CREATE TABLE media_usages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        media_kind TEXT NOT NULL,
        media_key TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id INTEGER NOT NULL,
        usage_role TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      )`);
      await connA.execute(
        "INSERT INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role) VALUES ('logo', 'ncs', 'agency', 1, 'agency_logo'), ('logo', 'ncs', 'agency', 1, 'agency_logo')",
      );

      // Concurrent migrations across two independent connections must succeed cleanly
      await Promise.all([applySqlMigrations(connA), applySqlMigrations(connB)]);

      const rowsRes = await connA.execute("SELECT COUNT(*) AS c FROM media_usages");
      expect(Number(rowsRes.rows[0].c)).toBe(1);

      const idxRes = await connA.execute(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_media_usages_unique'",
      );
      expect(idxRes.rows.length).toBe(1);
    } finally {
      connA.close();
      connB.close();
      await Promise.all([
        rm(dbFile, { force: true }).catch(() => {}),
        rm(`${dbFile}-wal`, { force: true }).catch(() => {}),
        rm(`${dbFile}-shm`, { force: true }).catch(() => {}),
      ]);
    }
  });

  it("enforces unique (kind, owner_key) index on legacy media_assets without unique constraint, and fails closed on pre-existing duplicates without deleting bytes", async () => {
    // Case A: Legacy media_assets table created WITHOUT UNIQUE(kind, owner_key) and clean rows
    const cleanClient = createClient({ url: ":memory:" });
    await cleanClient.execute(`CREATE TABLE media_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      owner_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      byte_size INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await cleanClient.execute(
      "INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size) VALUES ('logo', 'legacy-clean', 'image/png', 'QUJDRA==', 4)",
    );

    const cleanRes = await applySqlMigrations(cleanClient);
    expect(cleanRes.reconciliation.ensuredIndexes).toContain("idx_media_kind_key");

    const idxList = await cleanClient.execute("PRAGMA index_list(media_assets)");
    const uniqueIdx = (idxList.rows as Array<{ name?: unknown; unique?: unknown }>).find(
      (r) => String(r.name) === "idx_media_kind_key",
    );
    expect(uniqueIdx).toBeDefined();
    expect(Number(uniqueIdx?.unique)).toBe(1);

    // Existing row preserved intact
    const preserved = await cleanClient.execute("SELECT owner_key, data_base64 FROM media_assets WHERE owner_key = 'legacy-clean'");
    expect(preserved.rows.length).toBe(1);
    expect(preserved.rows[0].data_base64).toBe("QUJDRA==");

    // Duplicate (kind, owner_key) insert MUST now be rejected at both raw SQL and adapter put() levels
    let dupRejected = false;
    try {
      await cleanClient.execute(
        "INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size) VALUES ('logo', 'legacy-clean', 'image/png', 'WVlZWQ==', 4)",
      );
    } catch (err: unknown) {
      dupRejected = /UNIQUE constraint failed/i.test(err instanceof Error ? err.message : String(err));
    }
    expect(dupRejected).toBe(true);

    const adapter = new TursoMediaStorageAdapter(cleanClient);
    await expect(
      adapter.put({
        kind: "logo",
        ownerKey: "legacy-clean",
        mimeType: "image/png",
        dataBase64: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      }),
    ).rejects.toBeInstanceOf(MediaKeyConflictError);

    const countAfterPut = await cleanClient.execute("SELECT COUNT(*) AS c FROM media_assets WHERE kind = 'logo' AND owner_key = 'legacy-clean'");
    expect(Number(countAfterPut.rows[0].c)).toBe(1);
    cleanClient.close();

    // Case B: Legacy media_assets table created WITHOUT UNIQUE(kind, owner_key) and pre-existing duplicate rows -> MUST fail closed & keep all rows intact
    const dupClient = createClient({ url: ":memory:" });
    await dupClient.execute(`CREATE TABLE media_assets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      owner_key TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      data_base64 TEXT NOT NULL,
      byte_size INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await dupClient.execute(
      "INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size) VALUES ('logo', 'dup-key', 'image/png', 'QUJDRA==', 4), ('logo', 'dup-key', 'image/png', 'WVlZWQ==', 4)",
    );

    await expect(reconcileAdditiveSchemaColumns(dupClient)).rejects.toThrow(/duplicate key group/i);
    await expect(applySqlMigrations(dupClient)).rejects.toThrow(/UNIQUE constraint failed|duplicate key group/i);

    // Zero silent deletion: both original media rows must remain untouched for operator resolution
    const remaining = await dupClient.execute("SELECT id, data_base64 FROM media_assets WHERE owner_key = 'dup-key' ORDER BY id ASC");
    expect(remaining.rows.length).toBe(2);
    expect(remaining.rows[0].data_base64).toBe("QUJDRA==");
    expect(remaining.rows[1].data_base64).toBe("WVlZWQ==");
    dupClient.close();
  });

  it("applies 0005 settings and feature flags tables, indexes, and append-only history triggers idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(client);
    const second = await applySqlMigrations(client);

    expect(first.filesApplied).toContain("0005_settings_and_feature_flags.sql");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_app_setting_versions_key_ver");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_feature_flag_versions_key_ver");

    const triggersRes = await client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'trigger' AND (name LIKE 'trg_app_setting_%' OR name LIKE 'trg_feature_flag_%')",
    );
    const triggerNames = new Set((triggersRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name)));
    expect(triggerNames.has("trg_app_setting_versions_no_update")).toBe(true);
    expect(triggerNames.has("trg_app_setting_versions_no_delete")).toBe(true);
    expect(triggerNames.has("trg_feature_flag_versions_no_update")).toBe(true);
    expect(triggerNames.has("trg_feature_flag_versions_no_delete")).toBe(true);

    client.close();
  });

  it("applies 0006 redirects table and indexes idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(client);
    const second = await applySqlMigrations(client);

    expect(first.filesApplied).toContain("0006_redirects_manager.sql");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_redirects_source_path");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_redirects_active_type");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_redirects_target_path");

    client.close();
  });

  it("applies 0007 staff_invitations table, indexes, and non-super_admin CHECK constraint idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(client);
    const second = await applySqlMigrations(client);

    expect(first.filesApplied).toContain("0007_staff_invitations_and_reauth.sql");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_staff_invitations_email_status");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_staff_invitations_token_hash");
    expect(second.reconciliation.ensuredIndexes).toContain("idx_staff_invitations_status_expires");

    await expect(
      client.execute({
        sql: `INSERT INTO staff_invitations (email, role, token_hash, status, invited_by_id, invited_by_username, expires_at)
              VALUES ('bad@example.com', 'super_admin', 'h1', 'pending', 1, 'owner', '2099-01-01T00:00:00.000Z')`,
        args: [],
      }),
    ).rejects.toThrow(/CHECK constraint/i);

    client.close();
  });

  it("applies 0008 content_versions, audit_logs diff columns, and append-only triggers cleanly on fresh and legacy DBs", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      details TEXT,
      actor TEXT DEFAULT 'System',
      ip_address TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);
    await legacy.execute("INSERT INTO audit_logs (action, details, actor) VALUES ('LEGACY_ACTION', 'old entry', 'owner')");

    const res = await applySqlMigrations(legacy);
    expect(res.filesApplied).toContain("0008_content_versions_and_audit_diffs.sql");
    expect(res.reconciliation.addedColumns).toEqual(
      expect.arrayContaining([
        "audit_logs.entity_type",
        "audit_logs.entity_id",
        "audit_logs.before_json",
        "audit_logs.after_json",
        "audit_logs.diff_json",
      ]),
    );
    expect(res.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_content_versions_entity_ver",
        "idx_content_versions_entity_id",
        "idx_audit_logs_entity",
        "idx_audit_logs_action",
      ]),
    );

    const legacyRow = (await legacy.execute("SELECT action, details FROM audit_logs WHERE id = 1")).rows[0];
    expect(legacyRow.action).toBe("LEGACY_ACTION");

    await expect(legacy.execute("UPDATE audit_logs SET details = 'tampered' WHERE id = 1")).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/i);
    await expect(legacy.execute("DELETE FROM audit_logs WHERE id = 1")).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/i);

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies 0009 scheduled_tasks and background_jobs tables and indexes idempotently", async () => {
    const client = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(client);
    const second = await applySqlMigrations(client);

    expect(first.filesApplied).toContain("0009_background_jobs_foundation.sql");
    expect(second.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_scheduled_tasks_due",
        "idx_background_jobs_idempotency",
        "idx_background_jobs_due",
        "idx_background_jobs_lease",
        "idx_background_jobs_task",
      ]),
    );

    const jobCols = await getColumnNames(client, "background_jobs");
    expect(jobCols.has("idempotency_key")).toBe(true);
    expect(jobCols.has("locked_by")).toBe(true);
    expect(jobCols.has("lease_expires_at")).toBe(true);

    expect(first.filesApplied).toContain("0010_clean_placeholder_redirects.sql");
    await client.execute({
      sql: `INSERT INTO redirects (source_path, target_path, status_code, redirect_type, is_active, is_legacy_seed)
            VALUES ('/agencies/$agencyShort', '/agencies', 301, 'path', 1, 1),
                   ('/jobs/undefined', '/jobs', 301, 'path', 1, 1),
                   ('/good-legacy-path', '/jobs', 301, 'path', 1, 1)`,
      args: [],
    });
    await applySqlMigrations(client);
    const rem = await client.execute("SELECT source_path FROM redirects ORDER BY id ASC");
    expect(rem.rows.map((r) => r.source_path)).toEqual(["/good-legacy-path"]);

    client.close();
  });

  it("applies 0011 agency appearance hints cleanly on fresh and legacy agencies tables", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE agencies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      acronym TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      category TEXT NOT NULL DEFAULT 'Federal',
      description TEXT,
      official_domains TEXT NOT NULL DEFAULT '[]',
      logo_url TEXT,
      subscriber_count INTEGER NOT NULL DEFAULT 0,
      total_alerts_sent INTEGER NOT NULL DEFAULT 0,
      slug TEXT NOT NULL UNIQUE
    )`);
    await legacy.execute(
      "INSERT INTO agencies (name, acronym, slug, description) VALUES ('Federal Polytechnic Ede', 'FPE', 'fpe', 'Test desc')",
    );

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0011_agency_logo_appearance_hints.sql");
    expect(first.reconciliation.addedColumns).toEqual(
      expect.arrayContaining(["agencies.logo_needs_dark_chip", "agencies.logo_is_wide"]),
    );
    expect(first.reconciliation.ensuredIndexes).toContain("idx_agencies_active_slug");

    const row = (
      await legacy.execute(
        "SELECT name, description, logo_needs_dark_chip, logo_is_wide FROM agencies WHERE slug = 'fpe'",
      )
    ).rows[0];
    expect(row?.name).toBe("Federal Polytechnic Ede");
    expect(row?.description).toBe("Test desc");
    expect(Number(row?.logo_needs_dark_chip)).toBe(0);
    expect(Number(row?.logo_is_wide)).toBe(0);

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies 0012 agency_status_hubs table and upgrades content_versions CHECK idempotently with zero row loss", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.executeMultiple(`
      CREATE TABLE agencies (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        acronym TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        category TEXT NOT NULL DEFAULT 'Federal',
        description TEXT,
        official_domains TEXT NOT NULL DEFAULT '[]',
        logo_url TEXT,
        subscriber_count INTEGER NOT NULL DEFAULT 0,
        total_alerts_sent INTEGER NOT NULL DEFAULT 0,
        slug TEXT NOT NULL UNIQUE
      );
      CREATE TABLE content_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency')),
        entity_id INTEGER NOT NULL,
        version INTEGER NOT NULL,
        action TEXT NOT NULL,
        actor TEXT NOT NULL DEFAULT 'System',
        reason TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT NOT NULL,
        changed_fields_json TEXT NOT NULL DEFAULT '[]',
        diff_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(entity_type, entity_id, version)
      );
      CREATE TRIGGER trg_content_versions_no_update BEFORE UPDATE ON content_versions BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END;
      CREATE TRIGGER trg_content_versions_no_delete BEFORE DELETE ON content_versions BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END;
    `);
    await legacy.execute({
      sql: `INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json)
            VALUES ('agency', 1, 1, 'CREATED', 'owner', '{"name":"NCS"}')`,
      args: [],
    });

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0012_agency_status_hubs.sql");
    expect(first.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_agency_status_hubs_slug",
        "idx_agency_status_hubs_active",
        "idx_agency_status_hubs_agency_id",
        "idx_content_versions_entity_ver",
      ]),
    );

    const existingVer = (
      await legacy.execute("SELECT entity_type, snapshot_json FROM content_versions WHERE id = 1")
    ).rows[0];
    expect(existingVer?.entity_type).toBe("agency");
    expect(existingVer?.snapshot_json).toBe('{"name":"NCS"}');

    await legacy.execute({
      sql: `INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json)
            VALUES ('agency_status_hub', 99, 1, 'CREATED', 'owner', '{"agency_slug":"efcc"}')`,
      args: [],
    });

    await expect(
      legacy.execute("UPDATE content_versions SET reason = 'tamper' WHERE id = 1"),
    ).rejects.toThrow(/CONTENT_VERSION_HISTORY_IMMUTABLE/i);
    await expect(
      legacy.execute("DELETE FROM content_versions WHERE id = 1"),
    ).rejects.toThrow(/CONTENT_VERSION_HISTORY_IMMUTABLE/i);

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("recovers cleanly from partial content_versions__v2 crash state and handles concurrent cold-start upgrades", async () => {
    // Part A: Simulate interrupted rebuild where stale content_versions__v2 exists alongside legacy 0008 content_versions
    const partial = createClient({ url: ":memory:" });
    await partial.executeMultiple(`
      CREATE TABLE content_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency')),
        entity_id INTEGER NOT NULL,
        version INTEGER NOT NULL,
        action TEXT NOT NULL,
        actor TEXT NOT NULL DEFAULT 'System',
        reason TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT NOT NULL,
        changed_fields_json TEXT NOT NULL DEFAULT '[]',
        diff_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(entity_type, entity_id, version)
      );
      CREATE TABLE content_versions__v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency', 'agency_status_hub')),
        entity_id INTEGER NOT NULL,
        version INTEGER NOT NULL,
        action TEXT NOT NULL,
        actor TEXT NOT NULL DEFAULT 'System',
        reason TEXT NOT NULL DEFAULT '',
        snapshot_json TEXT NOT NULL,
        changed_fields_json TEXT NOT NULL DEFAULT '[]',
        diff_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(entity_type, entity_id, version)
      );
    `);
    await partial.execute({
      sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('agency', 10, 1, 'CREATED', 'owner', '{\"ok\":true}')",
      args: [],
    });
    // Leftover stale duplicate row in content_versions__v2 from aborted run before DROP TABLE
    await partial.execute({
      sql: "INSERT INTO content_versions__v2 (id, entity_type, entity_id, version, action, actor, snapshot_json) VALUES (1, 'agency', 10, 1, 'CREATED', 'owner', '{\"stale\":true}')",
      args: [],
    });

    const { ensureContentVersioningSchema } = await import("./content-versions");
    await ensureContentVersioningSchema(partial);

    const tmpExists = await partial.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'content_versions__v2'",
    );
    expect(tmpExists.rows.length).toBe(0);

    const restoredReal = (await partial.execute("SELECT snapshot_json FROM content_versions WHERE id = 1")).rows[0];
    expect(restoredReal?.snapshot_json).toBe('{"ok":true}');

    await partial.execute({
      sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('agency_status_hub', 55, 1, 'CREATED', 'owner', '{\"slug\":\"kaduna-subeb\"}')",
      args: [],
    });
    await partial.execute({
      sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('cms_page', 12, 1, 'CREATED', 'owner', '{\"page_key\":\"faq\"}')",
      args: [],
    });
    partial.close();

    // Part B: Concurrent cold-start upgrade across independent file-backed connections (and same-connection serialization)
    const dbPath = join(tmpdir(), `migrations-cv-concurrent-${process.pid}-${Date.now()}.db`);
    const conn1 = createClient({ url: `file:${dbPath}` });
    const conn2 = createClient({ url: `file:${dbPath}` });
    const conn3 = createClient({ url: `file:${dbPath}` });
    const conn4 = createClient({ url: `file:${dbPath}` });
    try {
      await conn1.execute("PRAGMA journal_mode = WAL");
      for (const c of [conn1, conn2, conn3, conn4]) {
        await c.execute("PRAGMA busy_timeout = 5000");
      }
      await conn1.executeMultiple(`
        CREATE TABLE content_versions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency')),
          entity_id INTEGER NOT NULL,
          version INTEGER NOT NULL,
          action TEXT NOT NULL,
          actor TEXT NOT NULL DEFAULT 'System',
          reason TEXT NOT NULL DEFAULT '',
          snapshot_json TEXT NOT NULL,
          changed_fields_json TEXT NOT NULL DEFAULT '[]',
          diff_json TEXT NOT NULL DEFAULT '{}',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(entity_type, entity_id, version)
        );
      `);
      await conn1.execute({
        sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('blog_post', 3, 1, 'CREATED', 'owner', '{\"title\":\"Keep\"}')",
        args: [],
      });

      await Promise.all([
        applySqlMigrations(conn1),
        applySqlMigrations(conn2),
        ensureContentVersioningSchema(conn3),
        ensureContentVersioningSchema(conn4),
      ]);

      const countRes = await conn1.execute("SELECT COUNT(*) AS c FROM content_versions");
      expect(Number(countRes.rows[0]?.c)).toBe(1);
      await conn2.execute({
        sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('agency_status_hub', 7, 1, 'CREATED', 'owner', '{\"slug\":\"inec\"}')",
        args: [],
      });
      await conn3.execute({
        sql: "INSERT INTO content_versions (entity_type, entity_id, version, action, actor, snapshot_json) VALUES ('cms_page', 9, 1, 'CREATED', 'owner', '{\"page_key\":\"home\"}')",
        args: [],
      });
    } finally {
      conn1.close();
      conn2.close();
      conn3.close();
      conn4.close();
      await Promise.all([
        rm(dbPath, { force: true }).catch(() => {}),
        rm(`${dbPath}-wal`, { force: true }).catch(() => {}),
        rm(`${dbPath}-shm`, { force: true }).catch(() => {}),
      ]);
    }
  }, 20000);

  it("applies 0017 Phase 4 migration cleanly and adds analytics_events.search_term idempotently on legacy tables", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE analytics_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event TEXT NOT NULL,
      path TEXT NOT NULL,
      session_hash TEXT,
      visitor_hash TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await legacy.execute(
      "INSERT INTO analytics_events (event, path, session_hash, visitor_hash) VALUES ('page_view', '/', 's1', 'v1')",
    );

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0017_phase4_analytics_scorecard_backups.sql");
    expect(first.reconciliation.addedColumns).toContain("analytics_events.search_term");
    expect(first.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_analytics_events_search_term",
        "idx_ceo_revenue_period",
        "idx_backup_snapshots_created",
      ]),
    );

    const existingRows = await legacy.execute("SELECT event, path FROM analytics_events");
    expect(existingRows.rows.length).toBe(1);

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies 0018 Phase 4 Gate 2 seo_config and cover_prompt_templates idempotently", async () => {
    const db = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(db);
    expect(first.filesApplied).toContain("0018_phase4_gate2_seo_sitemap_cover.sql");
    expect(first.reconciliation.ensuredIndexes).toContain("idx_cover_prompt_templates_kind");

    const second = await applySqlMigrations(db);
    expect(second.reconciliation.addedColumns).toEqual([]);
    db.close();
  });

  it("applies 0019 Phase 4 Gate 2A taxonomies table & additive institutions governance columns idempotently", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE institutions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      abbreviation TEXT,
      slug TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      category_order INTEGER NOT NULL,
      ownership TEXT,
      institution_type TEXT,
      state TEXT,
      lga TEXT,
      city TEXT,
      official_website TEXT,
      recruitment_url TEXT,
      recruitment_status TEXT NOT NULL DEFAULT 'unknown',
      source_url TEXT NOT NULL,
      source_name TEXT,
      last_checked_at TEXT,
      agency_slug TEXT,
      logo_url TEXT,
      review_status TEXT NOT NULL DEFAULT 'pending',
      quality_score INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )`);
    await legacy.execute(
      `INSERT INTO institutions (name, slug, category, category_order, source_url, review_status, quality_score)
       VALUES ('Legacy Federal College', 'legacy-federal-college', 'college-of-education', 3, 'https://ncce.gov.ng', 'approved', 65)`,
    );

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0019_phase4_gate2a_institutions_taxonomies.sql");
    expect(first.reconciliation.addedColumns).toEqual(
      expect.arrayContaining(["institutions.accreditation_notes", "institutions.is_published"]),
    );
    expect(first.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_institutions_published",
        "idx_taxonomies_type_slug",
        "idx_taxonomies_type_active_order",
      ]),
    );

    // Existing row preserved cleanly & defaults to unpublished (0)
    const rowRes = await legacy.execute(
      "SELECT name, is_published, review_status FROM institutions WHERE slug = 'legacy-federal-college'",
    );
    expect(rowRes.rows.length).toBe(1);
    expect(Number(rowRes.rows[0].is_published)).toBe(0);
    expect(rowRes.rows[0].review_status).toBe("approved");

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies 0020 Phase 4 Gate 3 API keys, webhooks, deliveries, and notification_templates idempotently", async () => {
    const db = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(db);
    expect(first.filesApplied).toContain("0020_phase4_gate3_automation_comms_ops.sql");
    expect(first.reconciliation.ensuredIndexes).toEqual(
      expect.arrayContaining([
        "idx_admin_api_keys_prefix",
        "idx_outbound_webhooks_active",
        "idx_webhook_deliveries_idem",
        "idx_webhook_deliveries_status",
        "idx_notification_templates_channel",
      ]),
    );

    const second = await applySqlMigrations(db);
    expect(second.reconciliation.addedColumns).toEqual([]);
    db.close();
  });

  it("applies 0021 reconciliation on pre-0000 legacy web_users & fresh push_subscriptions idempotently", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE auth_user (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_staff INTEGER NOT NULL DEFAULT 0,
      is_superuser INTEGER NOT NULL DEFAULT 0
    )`);
    await legacy.execute(`CREATE TABLE web_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      phone TEXT DEFAULT '',
      categories_of_interest TEXT DEFAULT '[]',
      auth_provider TEXT DEFAULT 'email',
      google_sub TEXT DEFAULT ''
    )`);
    await legacy.execute(`CREATE TABLE push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at TEXT DEFAULT (CURRENT_TIMESTAMP)
    )`);
    await legacy.execute(
      "INSERT INTO auth_user (id, username, email, password) VALUES (1, 'legacyuser', 'legacy@test.ng', 'hash')",
    );
    await legacy.execute("INSERT INTO web_users (id, user_id, phone) VALUES (1, 1, '0800')");

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0021_phase5_gate1_schema_reconcile.sql");
    expect(first.reconciliation.addedColumns).toEqual(
      expect.arrayContaining([
        "web_users.email_alerts_enabled",
        "web_users.in_app_alerts_enabled",
        "push_subscriptions.is_active",
        "push_subscriptions.user_agent",
        "push_subscriptions.updated_at",
      ]),
    );

    const wuCols = await getColumnNames(legacy, "web_users");
    expect(wuCols.has("email_alerts_enabled")).toBe(true);
    const psCols = await getColumnNames(legacy, "push_subscriptions");
    expect(psCols.has("is_active")).toBe(true);
    expect(psCols.has("user_agent")).toBe(true);
    expect(psCols.has("updated_at")).toBe(true);

    const row = (await legacy.execute("SELECT email_alerts_enabled FROM web_users WHERE id = 1")).rows[0];
    expect(Number(row.email_alerts_enabled)).toBe(1);

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies Gate 4 alerts.seo_title and alerts.seo_description reconciliation idempotently on legacy alerts tables", async () => {
    const legacy = createClient({ url: ":memory:" });
    await legacy.execute(`CREATE TABLE alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ref_code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      agency_id INTEGER NOT NULL DEFAULT 1,
      apply_url TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'APPROVED',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`);
    await legacy.execute(
      "INSERT INTO alerts (id, ref_code, title, summary, agency_id, apply_url, status) VALUES (1, '0999-GA', 'Legacy Job', 'Legacy Summary', 1, 'https://example.gov.ng/apply', 'APPROVED')",
    );

    const first = await applySqlMigrations(legacy);
    expect(first.filesApplied).toContain("0022_phase5_gate4_alert_seo.sql");
    expect(first.reconciliation.addedColumns).toEqual(
      expect.arrayContaining(["alerts.seo_title", "alerts.seo_description"]),
    );

    const cols = await getColumnNames(legacy, "alerts");
    expect(cols.has("seo_title")).toBe(true);
    expect(cols.has("seo_description")).toBe(true);

    const preserved = (await legacy.execute("SELECT title, seo_title, seo_description FROM alerts WHERE id = 1")).rows[0];
    expect(String(preserved.title)).toBe("Legacy Job");
    expect(preserved.seo_title).toBeNull();
    expect(preserved.seo_description).toBeNull();

    const second = await applySqlMigrations(legacy);
    expect(second.reconciliation.addedColumns).toEqual([]);
    legacy.close();
  });

  it("applies 0023 link_checks table and indexes idempotently across fresh and repeated runs", async () => {
    const db = createClient({ url: ":memory:" });
    const first = await applySqlMigrations(db);
    expect(first.filesApplied).toContain("0023_phase5_gate5_link_checks.sql");

    const cols = await getColumnNames(db, "link_checks");
    expect(cols.has("entity_type")).toBe(true);
    expect(cols.has("entity_id")).toBe(true);
    expect(cols.has("target_url")).toBe(true);
    expect(cols.has("check_kind")).toBe(true);
    expect(cols.has("status")).toBe(true);
    expect(cols.has("final_url")).toBe(true);
    expect(cols.has("redirect_count")).toBe(true);

    const idxRes = await db.execute("PRAGMA index_list(link_checks)");
    const idxNames = idxRes.rows.map((r) => String(r.name || ""));
    expect(idxNames).toEqual(
      expect.arrayContaining(["idx_link_checks_entity", "idx_link_checks_status"]),
    );

    const second = await applySqlMigrations(db);
    expect(second.reconciliation.addedColumns).toEqual([]);
    db.close();
  });
});
