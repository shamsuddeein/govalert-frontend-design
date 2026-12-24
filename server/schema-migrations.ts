import type { Client } from "@libsql/client";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

// Migration SQL embedded at build time. The deployed serverless function
// does not contain the db/migrations directory (ENOENT in production
// backup dry-run, 2026-12-24), so filesystem reads alone are not enough.
// NOTE: Vite replaces import.meta.glob(...) with an object literal at
// build time, so a typeof guard would discard the embedded SQL in
// production. Outside Vite (tsx scripts) the call throws and we fall
// back to reading db/migrations from disk in applySqlMigrations.
function loadEmbeddedMigrations(): Record<string, string> {
  try {
    return import.meta.glob("../db/migrations/*.sql", {
      query: "?raw",
      import: "default",
      eager: true,
    }) as Record<string, string>;
  } catch {
    return {};
  }
}

const EMBEDDED_MIGRATIONS = loadEmbeddedMigrations();

export function embeddedMigrationFiles(): Array<{ file: string; sql: string }> {
  return Object.entries(EMBEDDED_MIGRATIONS)
    .map(([path, sql]) => ({ file: path.split("/").pop() || path, sql }))
    .filter((entry) => entry.file.endsWith(".sql"))
    .sort((a, b) => a.file.localeCompare(b.file));
}

export interface SchemaReconciliationResult {
  addedColumns: string[];
  ensuredIndexes: string[];
}

function isSqliteBusyError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || "");
  return /SQLITE_BUSY|database is locked|database table is locked/i.test(msg);
}

export async function withSqliteBusyRetry<T>(fn: () => Promise<T>, maxAttempts = 20): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: unknown) {
      attempt += 1;
      if (!isSqliteBusyError(err) || attempt >= maxAttempts) {
        throw err;
      }
      const delayMs = Math.min(250, 30 * attempt) + Math.floor(Math.random() * 25);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

const upgradeInFlightByClient = new WeakMap<object, Promise<{ upgraded: boolean }>>();

/**
 * Atomically upgrades `content_versions` CHECK constraint to include `'agency_status_hub'` and `'cms_page'`,
 * cleaning up any partial `content_versions__v2` table left behind by an interrupted run.
 * Serializes concurrent calls on the same `dbClient` handle and retries `SQLITE_BUSY`
 * across independent connections.
 */
export function upgradeContentVersionsCheckIfNeeded(
  dbClient: Pick<Client, "execute">,
): Promise<{ upgraded: boolean }> {
  const existing = upgradeInFlightByClient.get(dbClient as object);
  if (existing) return existing;

  const task = runContentVersionsUpgrade(dbClient).finally(() => {
    upgradeInFlightByClient.delete(dbClient as object);
  });
  upgradeInFlightByClient.set(dbClient as object, task);
  return task;
}

async function runContentVersionsUpgrade(
  dbClient: Pick<Client, "execute">,
): Promise<{ upgraded: boolean }> {
  const rebuildStatements = [
    "DROP TABLE IF EXISTS content_versions__v2",
    `CREATE TABLE content_versions__v2 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post', 'agency', 'agency_status_hub', 'cms_page')),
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
    )`,
    `INSERT INTO content_versions__v2 (
      id, entity_type, entity_id, version, action, actor, reason,
      snapshot_json, changed_fields_json, diff_json, created_at
    )
    SELECT id, entity_type, entity_id, version, action, actor, reason,
           snapshot_json, changed_fields_json, diff_json, created_at
    FROM content_versions`,
    "DROP TABLE content_versions",
    "ALTER TABLE content_versions__v2 RENAME TO content_versions",
  ];
  const indexAndTriggerStatements = [
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_content_versions_entity_ver ON content_versions(entity_type, entity_id, version)",
    "CREATE INDEX IF NOT EXISTS idx_content_versions_entity_id ON content_versions(entity_type, entity_id, id DESC)",
    `CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_update
      BEFORE UPDATE ON content_versions
      BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END`,
    `CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_delete
      BEFORE DELETE ON content_versions
      BEGIN
        SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
      END`,
  ];

  return withSqliteBusyRetry(async () => {
    // Read-only pre-check inside retry loop so once a peer commits, callers return immediately.
    const preSchemaRes = await dbClient.execute(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'content_versions' LIMIT 1",
    );
    const preTableSql = String((preSchemaRes.rows[0] as { sql?: unknown } | undefined)?.sql || "");
    const preTmpRes = await dbClient.execute(
      "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'content_versions__v2' LIMIT 1",
    );
    if (preTableSql && preTableSql.includes("'cms_page'") && preTmpRes.rows.length === 0) {
      return { upgraded: false };
    }

    if (typeof (dbClient as Partial<Client>).transaction === "function") {
      const tx = await (dbClient as Client).transaction("write");
      try {
        // Re-check inside write transaction so concurrent cold-starters never race or repeat work.
        const schemaRes = await tx.execute(
          "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'content_versions' LIMIT 1",
        );
        const tableSql = String((schemaRes.rows[0] as { sql?: unknown } | undefined)?.sql || "");
        if (!tableSql) {
          await tx.execute("DROP TABLE IF EXISTS content_versions__v2");
          await tx.commit();
          return { upgraded: false };
        }
        if (tableSql.includes("'cms_page'")) {
          await tx.execute("DROP TABLE IF EXISTS content_versions__v2");
          for (const stmt of indexAndTriggerStatements) {
            await tx.execute(stmt);
          }
          await tx.commit();
          return { upgraded: false };
        }
        for (const stmt of rebuildStatements) {
          await tx.execute(stmt);
        }
        for (const stmt of indexAndTriggerStatements) {
          await tx.execute(stmt);
        }
        await tx.commit();
        return { upgraded: true };
      } catch (err) {
        await tx.rollback().catch(() => {});
        throw err;
      }
    }

    const schemaRes = await dbClient.execute(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'content_versions' LIMIT 1",
    );
    const tableSql = String((schemaRes.rows[0] as { sql?: unknown } | undefined)?.sql || "");
    if (!tableSql || tableSql.includes("'cms_page'")) {
      await dbClient.execute("DROP TABLE IF EXISTS content_versions__v2");
      return { upgraded: false };
    }
    for (const stmt of rebuildStatements) {
      await dbClient.execute(stmt);
    }
    for (const stmt of indexAndTriggerStatements) {
      await dbClient.execute(stmt);
    }
    return { upgraded: true };
  });
}

/**
 * Idempotently adds missing additive columns to `email_deliveries` and `staff_mfa`.
 *
 * SQLite / libSQL does not support `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`.
 * Older databases may have been created by:
 *   1. `0000_complete_schema.sql` (`email_deliveries` missing `keyword`, `detail`)
 *   2. Runtime `ensureNotificationTables()` (`email_deliveries` missing `error_detail`, `attempts`, `updated_at`)
 *   3. `0001_admin_security_rbac_domains.sql` (`staff_mfa` missing `pending_secret_encrypted`)
 *
 * Inspecting `PRAGMA table_info(...)` before issuing each additive `ALTER TABLE`
 * preserves all existing rows and makes repeated runs safe and idempotent.
 */
async function addColumnIdempotent(
  dbClient: Pick<Client, "execute">,
  ddl: string,
): Promise<boolean> {
  try {
    await dbClient.execute(ddl);
    return true;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/duplicate column name/i.test(msg)) {
      return false;
    }
    throw err;
  }
}

/**
 * Written after a full additive-schema reconciliation completes. Request-path
 * callers (media ensure, phase4 schema, redirects, settings) run this on the
 * first request of every cold instance; with the marker present one SELECT
 * replaces dozens of sequential PRAGMA/CREATE INDEX Turso round trips.
 * Bump the version whenever the additive columns/indexes below change.
 */
export const SCHEMA_RECONCILE_MARKER = "schema-reconcile-v1-2026-12-23";

export async function reconcileAdditiveSchemaColumns(
  dbClient: Pick<Client, "execute">,
  options?: { force?: boolean },
): Promise<SchemaReconciliationResult> {
  if (!options?.force) {
    const marker = await dbClient
      .execute({
        sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
        args: [SCHEMA_RECONCILE_MARKER],
      })
      .catch(() => ({ rows: [] as Array<Record<string, unknown>> }));
    if (marker.rows.length > 0) {
      return { addedColumns: [], ensuredIndexes: [] };
    }
  }
  const addedColumns: string[] = [];
  const ensuredIndexes: string[] = [];

  const tablesRes = await dbClient.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('alerts', 'blog_posts', 'email_deliveries', 'web_users', 'push_subscriptions', 'staff_mfa', 'media_assets', 'media_usages', 'audit_logs', 'redirects', 'agencies', 'agency_status_hubs', 'cms_pages', 'content_versions', 'analytics_events', 'institutions')",
  );
  const existingTables = new Set((tablesRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

  if (existingTables.has("email_deliveries")) {
    const colRes = await dbClient.execute("PRAGMA table_info(email_deliveries)");
    const cols = new Set((colRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

    const emailAdditiveColumns: Array<{ name: string; ddl: string }> = [
      { name: "keyword", ddl: "ALTER TABLE email_deliveries ADD COLUMN keyword TEXT" },
      { name: "detail", ddl: "ALTER TABLE email_deliveries ADD COLUMN detail TEXT" },
      { name: "error_detail", ddl: "ALTER TABLE email_deliveries ADD COLUMN error_detail TEXT" },
      { name: "attempts", ddl: "ALTER TABLE email_deliveries ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0" },
      { name: "updated_at", ddl: "ALTER TABLE email_deliveries ADD COLUMN updated_at TEXT" },
    ];

    for (const col of emailAdditiveColumns) {
      if (!cols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`email_deliveries.${col.name}`);
        }
      }
    }

    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_email_deliveries_status ON email_deliveries(status, alert_id)",
    );
    ensuredIndexes.push("idx_email_deliveries_status");

    await dbClient.execute(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_email_deliveries_alert_email ON email_deliveries(alert_id, email) WHERE alert_id IS NOT NULL",
    );
    ensuredIndexes.push("idx_email_deliveries_alert_email");
  }

  if (existingTables.has("staff_mfa")) {
    const mfaColRes = await dbClient.execute("PRAGMA table_info(staff_mfa)");
    const mfaCols = new Set((mfaColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

    if (!mfaCols.has("pending_secret_encrypted")) {
      if (await addColumnIdempotent(dbClient, "ALTER TABLE staff_mfa ADD COLUMN pending_secret_encrypted TEXT")) {
        addedColumns.push("staff_mfa.pending_secret_encrypted");
      }
    }
  }

  if (existingTables.has("media_assets")) {
    const mediaColRes = await dbClient.execute("PRAGMA table_info(media_assets)");
    const mediaCols = new Set((mediaColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));

    const mediaAdditiveColumns: Array<{ name: string; ddl: string }> = [
      { name: "sha256", ddl: "ALTER TABLE media_assets ADD COLUMN sha256 TEXT" },
      { name: "width", ddl: "ALTER TABLE media_assets ADD COLUMN width INTEGER" },
      { name: "height", ddl: "ALTER TABLE media_assets ADD COLUMN height INTEGER" },
      { name: "alt_text", ddl: "ALTER TABLE media_assets ADD COLUMN alt_text TEXT" },
      { name: "source_url", ddl: "ALTER TABLE media_assets ADD COLUMN source_url TEXT" },
      {
        name: "verification_status",
        ddl: "ALTER TABLE media_assets ADD COLUMN verification_status TEXT NOT NULL DEFAULT 'unverified'",
      },
      { name: "uploaded_by", ddl: "ALTER TABLE media_assets ADD COLUMN uploaded_by TEXT" },
      {
        name: "storage_provider",
        ddl: "ALTER TABLE media_assets ADD COLUMN storage_provider TEXT NOT NULL DEFAULT 'turso'",
      },
      { name: "object_key", ddl: "ALTER TABLE media_assets ADD COLUMN object_key TEXT" },
      { name: "public_url", ddl: "ALTER TABLE media_assets ADD COLUMN public_url TEXT" },
      { name: "migrated_at", ddl: "ALTER TABLE media_assets ADD COLUMN migrated_at TEXT" },
      {
        name: "migration_verified_at",
        ddl: "ALTER TABLE media_assets ADD COLUMN migration_verified_at TEXT",
      },
      { name: "reconciled_at", ddl: "ALTER TABLE media_assets ADD COLUMN reconciled_at TEXT" },
      { name: "deleted_at", ddl: "ALTER TABLE media_assets ADD COLUMN deleted_at TEXT" },
      { name: "deleted_by", ddl: "ALTER TABLE media_assets ADD COLUMN deleted_by TEXT" },
      { name: "delete_reason", ddl: "ALTER TABLE media_assets ADD COLUMN delete_reason TEXT" },
    ];

    for (const col of mediaAdditiveColumns) {
      if (!mediaCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`media_assets.${col.name}`);
        }
      }
    }

    // Enforce unique (kind, owner_key) on pre-existing legacy media_assets tables.
    // Fail closed if duplicate keys already exist so media bytes are never silently deleted.
    const dupAssetsRes = await dbClient.execute(
      `SELECT kind, owner_key, COUNT(*) AS c
       FROM media_assets
       GROUP BY kind, owner_key
       HAVING COUNT(*) > 1`,
    );
    if (dupAssetsRes.rows.length > 0) {
      const sample = (dupAssetsRes.rows as Array<{ kind?: unknown; owner_key?: unknown; c?: unknown }>)
        .slice(0, 5)
        .map((r) => `${String(r.kind)}/${String(r.owner_key)} (x${Number(r.c)})`)
        .join(", ");
      throw new Error(
        `Cannot enforce unique (kind, owner_key) index on legacy media_assets: found ${dupAssetsRes.rows.length} duplicate key group(s) [${sample}]. Resolve duplicates manually without losing media bytes before retrying migration.`,
      );
    }
    await dbClient.execute(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_media_kind_key ON media_assets(kind, owner_key)",
    );
    ensuredIndexes.push("idx_media_kind_key");

    await dbClient.execute("CREATE INDEX IF NOT EXISTS idx_media_assets_deleted_at ON media_assets(deleted_at)");
    ensuredIndexes.push("idx_media_assets_deleted_at");

    await dbClient.execute("CREATE INDEX IF NOT EXISTS idx_media_assets_sha256 ON media_assets(sha256)");
    ensuredIndexes.push("idx_media_assets_sha256");
  }

  if (!existingTables.has("media_usages")) {
    await dbClient.execute(`CREATE TABLE IF NOT EXISTS media_usages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      media_kind TEXT NOT NULL,
      media_key TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      usage_role TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(media_kind, media_key, entity_type, entity_id, usage_role)
    )`);
  } else {
    // Deduplicate any legacy rows created before the unique index existed so
    // CREATE UNIQUE INDEX IF NOT EXISTS always succeeds safely without data loss.
    await dbClient.execute(`DELETE FROM media_usages
      WHERE id NOT IN (
        SELECT MIN(id) FROM media_usages
        GROUP BY media_kind, media_key, entity_type, entity_id, usage_role
      )`);
  }
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_media_usages_unique ON media_usages(media_kind, media_key, entity_type, entity_id, usage_role)",
  );
  ensuredIndexes.push("idx_media_usages_unique");
  await dbClient.execute("CREATE INDEX IF NOT EXISTS idx_media_usages_asset ON media_usages(media_kind, media_key)");
  ensuredIndexes.push("idx_media_usages_asset");
  await dbClient.execute("CREATE INDEX IF NOT EXISTS idx_media_usages_entity ON media_usages(entity_type, entity_id)");
  ensuredIndexes.push("idx_media_usages_entity");

  // Ensure DB-level media integrity triggers exist on both fresh and upgraded DBs.
  if (existingTables.has("media_assets") || !existingTables.has("media_usages")) {
    const mediaNow = await dbClient.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'media_assets'",
    );
    if (mediaNow.rows.length > 0) {
      await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_media_usages_require_active_asset_ins
        BEFORE INSERT ON media_usages
        BEGIN
          SELECT RAISE(ABORT, 'MEDIA_ASSET_INACTIVE_OR_MISSING')
          WHERE NOT EXISTS (
            SELECT 1 FROM media_assets
            WHERE kind = NEW.media_kind
              AND owner_key = NEW.media_key
              AND deleted_at IS NULL
          );
        END`);
      await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_media_usages_require_active_asset_upd
        BEFORE UPDATE ON media_usages
        BEGIN
          SELECT RAISE(ABORT, 'MEDIA_ASSET_INACTIVE_OR_MISSING')
          WHERE NOT EXISTS (
            SELECT 1 FROM media_assets
            WHERE kind = NEW.media_kind
              AND owner_key = NEW.media_key
              AND deleted_at IS NULL
          );
        END`);
      await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_media_assets_block_quarantine_in_use
        BEFORE UPDATE OF deleted_at ON media_assets
        WHEN NEW.deleted_at IS NOT NULL
        BEGIN
          SELECT RAISE(ABORT, 'MEDIA_ASSET_IN_USE')
          WHERE EXISTS (
            SELECT 1 FROM media_usages
            WHERE media_kind = OLD.kind AND media_key = OLD.owner_key
          );
        END`);
    }
  }

  // Gate 3: Ensure typed settings, feature flags, and immutable version history tables/triggers exist.
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS app_settings (
    setting_key TEXT PRIMARY KEY,
    category TEXT NOT NULL,
    value_type TEXT NOT NULL,
    value_json TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT,
    update_reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS app_setting_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    setting_key TEXT NOT NULL,
    version INTEGER NOT NULL,
    value_type TEXT NOT NULL,
    value_json TEXT NOT NULL,
    previous_value_json TEXT,
    changed_by TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(setting_key, version)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_app_setting_versions_key_ver ON app_setting_versions(setting_key, version)",
  );
  ensuredIndexes.push("idx_app_setting_versions_key_ver");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_app_setting_versions_key ON app_setting_versions(setting_key, id DESC)",
  );
  ensuredIndexes.push("idx_app_setting_versions_key");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS feature_flags (
    flag_key TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 0,
    rollout_mode TEXT NOT NULL DEFAULT 'off',
    description TEXT NOT NULL DEFAULT '',
    version INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT,
    update_reason TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS feature_flag_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    flag_key TEXT NOT NULL,
    version INTEGER NOT NULL,
    enabled INTEGER NOT NULL,
    rollout_mode TEXT NOT NULL,
    previous_enabled INTEGER,
    previous_rollout_mode TEXT,
    changed_by TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(flag_key, version)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_feature_flag_versions_key_ver ON feature_flag_versions(flag_key, version)",
  );
  ensuredIndexes.push("idx_feature_flag_versions_key_ver");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_feature_flag_versions_key ON feature_flag_versions(flag_key, id DESC)",
  );
  ensuredIndexes.push("idx_feature_flag_versions_key");

  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_app_setting_versions_no_update
    BEFORE UPDATE ON app_setting_versions
    BEGIN
      SELECT RAISE(ABORT, 'SETTING_VERSION_HISTORY_IMMUTABLE');
    END`);
  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_app_setting_versions_no_delete
    BEFORE DELETE ON app_setting_versions
    BEGIN
      SELECT RAISE(ABORT, 'SETTING_VERSION_HISTORY_IMMUTABLE');
    END`);
  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_feature_flag_versions_no_update
    BEFORE UPDATE ON feature_flag_versions
    BEGIN
      SELECT RAISE(ABORT, 'FLAG_VERSION_HISTORY_IMMUTABLE');
    END`);
  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_feature_flag_versions_no_delete
    BEFORE DELETE ON feature_flag_versions
    BEGIN
      SELECT RAISE(ABORT, 'FLAG_VERSION_HISTORY_IMMUTABLE');
    END`);

  // Gate 4: Ensure Redirect Manager table and indexes exist cleanly on both fresh and legacy DBs.
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS redirects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_path TEXT NOT NULL UNIQUE,
    target_path TEXT NOT NULL,
    status_code INTEGER NOT NULL DEFAULT 301,
    redirect_type TEXT NOT NULL DEFAULT 'path',
    is_active INTEGER NOT NULL DEFAULT 1,
    is_legacy_seed INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT,
    updated_by TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_redirects_source_path ON redirects(source_path)",
  );
  ensuredIndexes.push("idx_redirects_source_path");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_redirects_active_type ON redirects(is_active, redirect_type)",
  );
  ensuredIndexes.push("idx_redirects_active_type");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_redirects_target_path ON redirects(target_path)",
  );
  ensuredIndexes.push("idx_redirects_target_path");

  // Gate 5: Ensure permanent staff invitations table (with DB CHECK forbidding super_admin) and indexes exist cleanly.
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS staff_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('administrator', 'editor', 'content_manager', 'read_only')),
    token_hash TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
    invited_by_id INTEGER NOT NULL,
    invited_by_username TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL,
    accepted_user_id INTEGER,
    accepted_at TEXT,
    revoked_by_id INTEGER,
    revoked_by_username TEXT,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_staff_invitations_email_status ON staff_invitations(email, status)",
  );
  ensuredIndexes.push("idx_staff_invitations_email_status");
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_invitations_token_hash ON staff_invitations(token_hash)",
  );
  ensuredIndexes.push("idx_staff_invitations_token_hash");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_staff_invitations_status_expires ON staff_invitations(status, expires_at)",
  );
  ensuredIndexes.push("idx_staff_invitations_status_expires");

  // Gate 6: Content version history, structured before/after audit diffs, and append-only triggers.
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS content_versions (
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
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_content_versions_entity_ver ON content_versions(entity_type, entity_id, version)",
  );
  ensuredIndexes.push("idx_content_versions_entity_ver");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_content_versions_entity_id ON content_versions(entity_type, entity_id, id DESC)",
  );
  ensuredIndexes.push("idx_content_versions_entity_id");
  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_update
    BEFORE UPDATE ON content_versions
    BEGIN
      SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
    END`);
  await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_content_versions_no_delete
    BEFORE DELETE ON content_versions
    BEGIN
      SELECT RAISE(ABORT, 'CONTENT_VERSION_HISTORY_IMMUTABLE');
    END`);

  if (existingTables.has("audit_logs")) {
    const auditColRes = await dbClient.execute("PRAGMA table_info(audit_logs)");
    const auditCols = new Set((auditColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const auditAdditions: Array<{ name: string; ddl: string }> = [
      { name: "entity_type", ddl: "ALTER TABLE audit_logs ADD COLUMN entity_type TEXT" },
      { name: "entity_id", ddl: "ALTER TABLE audit_logs ADD COLUMN entity_id TEXT" },
      { name: "before_json", ddl: "ALTER TABLE audit_logs ADD COLUMN before_json TEXT" },
      { name: "after_json", ddl: "ALTER TABLE audit_logs ADD COLUMN after_json TEXT" },
      { name: "diff_json", ddl: "ALTER TABLE audit_logs ADD COLUMN diff_json TEXT" },
    ];
    for (const col of auditAdditions) {
      if (!auditCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`audit_logs.${col.name}`);
        }
      }
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id, id DESC)",
    );
    ensuredIndexes.push("idx_audit_logs_entity");
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action, id DESC)",
    );
    ensuredIndexes.push("idx_audit_logs_action");
    await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
      BEFORE UPDATE ON audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE');
      END`);
    await dbClient.execute(`CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
      BEFORE DELETE ON audit_logs
      BEGIN
        SELECT RAISE(ABORT, 'AUDIT_LOG_IMMUTABLE');
      END`);
  }

  // Gate 7: Durable background jobs & scheduled tasks foundation
  await dbClient.execute(`CREATE TABLE IF NOT EXISTS scheduled_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    job_type TEXT NOT NULL,
    interval_minutes INTEGER NOT NULL DEFAULT 60,
    enabled INTEGER NOT NULL DEFAULT 1,
    payload_json TEXT NOT NULL DEFAULT '{}',
    last_run_at TEXT,
    next_run_at TEXT,
    last_job_id INTEGER,
    last_status TEXT NOT NULL DEFAULT 'never',
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS background_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_type TEXT NOT NULL,
    scheduled_task_key TEXT,
    idempotency_key TEXT UNIQUE,
    payload_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'queued',
    priority INTEGER NOT NULL DEFAULT 100,
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    run_after TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    locked_by TEXT,
    locked_at TEXT,
    lease_expires_at TEXT,
    started_at TEXT,
    finished_at TEXT,
    result_json TEXT,
    last_error TEXT,
    triggered_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);

  const bgIndexes: Array<[string, string]> = [
    [
      "idx_scheduled_tasks_due",
      "CREATE INDEX IF NOT EXISTS idx_scheduled_tasks_due ON scheduled_tasks(enabled, next_run_at)",
    ],
    [
      "idx_background_jobs_idempotency",
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_background_jobs_idempotency ON background_jobs(idempotency_key)",
    ],
    [
      "idx_background_jobs_due",
      "CREATE INDEX IF NOT EXISTS idx_background_jobs_due ON background_jobs(status, run_after, priority, id)",
    ],
    [
      "idx_background_jobs_lease",
      "CREATE INDEX IF NOT EXISTS idx_background_jobs_lease ON background_jobs(status, lease_expires_at)",
    ],
    [
      "idx_background_jobs_task",
      "CREATE INDEX IF NOT EXISTS idx_background_jobs_task ON background_jobs(scheduled_task_key, created_at)",
    ],
  ];
  for (const [idxName, ddl] of bgIndexes) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  // Clean up any legacy template/placeholder junk redirects from redirects table
  if (existingTables.has("agencies")) {
    const agencyColRes = await dbClient.execute("PRAGMA table_info(agencies)");
    const agencyCols = new Set((agencyColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const agencyAdditiveColumns: Array<{ name: string; ddl: string }> = [
      {
        name: "logo_needs_dark_chip",
        ddl: "ALTER TABLE agencies ADD COLUMN logo_needs_dark_chip INTEGER NOT NULL DEFAULT 0",
      },
      {
        name: "logo_is_wide",
        ddl: "ALTER TABLE agencies ADD COLUMN logo_is_wide INTEGER NOT NULL DEFAULT 0",
      },
    ];
    for (const col of agencyAdditiveColumns) {
      if (!agencyCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`agencies.${col.name}`);
        }
      }
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_agencies_active_slug ON agencies(is_active, slug)",
    );
    if (!ensuredIndexes.includes("idx_agencies_active_slug")) {
      ensuredIndexes.push("idx_agencies_active_slug");
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_agencies_active ON agencies(is_active, name)",
    );
    if (!ensuredIndexes.includes("idx_agencies_active")) {
      ensuredIndexes.push("idx_agencies_active");
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_agencies_acronym ON agencies(acronym)",
    );
    if (!ensuredIndexes.includes("idx_agencies_acronym")) {
      ensuredIndexes.push("idx_agencies_acronym");
    }
  }

  // Upgrade content_versions CHECK constraint to allow 'agency_status_hub' atomically without losing history rows
  if (existingTables.has("content_versions")) {
    await upgradeContentVersionsCheckIfNeeded(dbClient);
    if (!ensuredIndexes.includes("idx_content_versions_entity_ver")) {
      ensuredIndexes.push("idx_content_versions_entity_ver");
    }
    if (!ensuredIndexes.includes("idx_content_versions_entity_id")) {
      ensuredIndexes.push("idx_content_versions_entity_id");
    }
  }

  if (existingTables.has("agency_status_hubs")) {
    const hubIndexes: Array<[string, string]> = [
      [
        "idx_agency_status_hubs_slug",
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_agency_status_hubs_slug ON agency_status_hubs(agency_slug)",
      ],
      [
        "idx_agency_status_hubs_active",
        "CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_active ON agency_status_hubs(is_active, agency_slug)",
      ],
      [
        "idx_agency_status_hubs_agency_id",
        "CREATE INDEX IF NOT EXISTS idx_agency_status_hubs_agency_id ON agency_status_hubs(agency_id)",
      ],
    ];
    for (const [idxName, ddl] of hubIndexes) {
      await dbClient.execute(ddl);
      if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
    }
  }

  if (existingTables.has("cms_pages")) {
    const cmsIndexes: Array<[string, string]> = [
      [
        "idx_cms_pages_key",
        "CREATE UNIQUE INDEX IF NOT EXISTS idx_cms_pages_key ON cms_pages(page_key)",
      ],
      [
        "idx_cms_pages_type_active",
        "CREATE INDEX IF NOT EXISTS idx_cms_pages_type_active ON cms_pages(page_type, is_active, page_key)",
      ],
    ];
    for (const [idxName, ddl] of cmsIndexes) {
      await dbClient.execute(ddl);
      if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
    }
  }

  // Phase 3 Gate 1: additive workflow, attribution, verification evidence & signed preview tokens
  if (existingTables.has("alerts")) {
    const alertsColRes = await dbClient.execute("PRAGMA table_info(alerts)");
    const alertCols = new Set((alertsColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const alertAdditions: Array<{ name: string; ddl: string }> = [
      { name: "workflow_status", ddl: "ALTER TABLE alerts ADD COLUMN workflow_status TEXT NOT NULL DEFAULT 'draft'" },
      { name: "created_by_id", ddl: "ALTER TABLE alerts ADD COLUMN created_by_id INTEGER" },
      { name: "created_by", ddl: "ALTER TABLE alerts ADD COLUMN created_by TEXT" },
      { name: "reviewed_by_id", ddl: "ALTER TABLE alerts ADD COLUMN reviewed_by_id INTEGER" },
      { name: "reviewed_by", ddl: "ALTER TABLE alerts ADD COLUMN reviewed_by TEXT" },
      { name: "reviewed_at", ddl: "ALTER TABLE alerts ADD COLUMN reviewed_at TEXT" },
      { name: "published_by_id", ddl: "ALTER TABLE alerts ADD COLUMN published_by_id INTEGER" },
      { name: "published_by", ddl: "ALTER TABLE alerts ADD COLUMN published_by TEXT" },
      { name: "scheduled_publish_at", ddl: "ALTER TABLE alerts ADD COLUMN scheduled_publish_at TEXT" },
      { name: "evidence_notes", ddl: "ALTER TABLE alerts ADD COLUMN evidence_notes TEXT" },
      { name: "evidence_snapshot", ddl: "ALTER TABLE alerts ADD COLUMN evidence_snapshot TEXT" },
      { name: "verification_checklist_json", ddl: "ALTER TABLE alerts ADD COLUMN verification_checklist_json TEXT" },
      { name: "exception_reason", ddl: "ALTER TABLE alerts ADD COLUMN exception_reason TEXT" },
      { name: "application_tracks_json", ddl: "ALTER TABLE alerts ADD COLUMN application_tracks_json TEXT" },
      { name: "cloned_from_alert_id", ddl: "ALTER TABLE alerts ADD COLUMN cloned_from_alert_id INTEGER" },
      { name: "seo_title", ddl: "ALTER TABLE alerts ADD COLUMN seo_title TEXT" },
      { name: "seo_description", ddl: "ALTER TABLE alerts ADD COLUMN seo_description TEXT" },
    ];
    let addedAlertWorkflowStatus = false;
    for (const col of alertAdditions) {
      if (!alertCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`alerts.${col.name}`);
          if (col.name === "workflow_status") addedAlertWorkflowStatus = true;
        }
      }
    }
    if (addedAlertWorkflowStatus) {
      await dbClient.execute(`
        UPDATE alerts
        SET workflow_status = CASE
          WHEN status = 'APPROVED' THEN 'published'
          WHEN status = 'REJECTED' THEN 'archived'
          WHEN status = 'HELD' THEN 'in_review'
          ELSE 'draft'
        END
      `);
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_alerts_workflow_status ON alerts(workflow_status, status)",
    );
    if (!ensuredIndexes.includes("idx_alerts_workflow_status")) {
      ensuredIndexes.push("idx_alerts_workflow_status");
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_alerts_scheduled_publish ON alerts(workflow_status, scheduled_publish_at)",
    );
    if (!ensuredIndexes.includes("idx_alerts_scheduled_publish")) {
      ensuredIndexes.push("idx_alerts_scheduled_publish");
    }
  }

  if (existingTables.has("blog_posts")) {
    const blogColRes = await dbClient.execute("PRAGMA table_info(blog_posts)");
    const blogCols = new Set((blogColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const blogAdditions: Array<{ name: string; ddl: string }> = [
      { name: "workflow_status", ddl: "ALTER TABLE blog_posts ADD COLUMN workflow_status TEXT NOT NULL DEFAULT 'draft'" },
      { name: "created_by_id", ddl: "ALTER TABLE blog_posts ADD COLUMN created_by_id INTEGER" },
      { name: "created_by", ddl: "ALTER TABLE blog_posts ADD COLUMN created_by TEXT" },
      { name: "reviewed_by_id", ddl: "ALTER TABLE blog_posts ADD COLUMN reviewed_by_id INTEGER" },
      { name: "reviewed_by", ddl: "ALTER TABLE blog_posts ADD COLUMN reviewed_by TEXT" },
      { name: "reviewed_at", ddl: "ALTER TABLE blog_posts ADD COLUMN reviewed_at TEXT" },
      { name: "scheduled_publish_at", ddl: "ALTER TABLE blog_posts ADD COLUMN scheduled_publish_at TEXT" },
    ];
    let addedBlogWorkflowStatus = false;
    for (const col of blogAdditions) {
      if (!blogCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`blog_posts.${col.name}`);
          if (col.name === "workflow_status") addedBlogWorkflowStatus = true;
        }
      }
    }
    if (addedBlogWorkflowStatus) {
      await dbClient.execute(`
        UPDATE blog_posts
        SET workflow_status = CASE
          WHEN is_published = 1 THEN 'published'
          ELSE 'draft'
        END
      `);
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_blog_scheduled_publish ON blog_posts(workflow_status, scheduled_publish_at)",
    );
    if (!ensuredIndexes.includes("idx_blog_scheduled_publish")) {
      ensuredIndexes.push("idx_blog_scheduled_publish");
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_blog_posts_published_created ON blog_posts(is_published, created_at DESC)",
    );
    if (!ensuredIndexes.includes("idx_blog_posts_published_created")) {
      ensuredIndexes.push("idx_blog_posts_published_created");
    }
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS notification_reminder_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    user_id INTEGER,
    recipient_key TEXT NOT NULL,
    window_days INTEGER NOT NULL,
    channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
    status TEXT NOT NULL DEFAULT 'queued',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  const reminderIndexes: Array<[string, string]> = [
    [
      "idx_reminder_receipts_unique",
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_reminder_receipts_unique ON notification_reminder_receipts(alert_id, recipient_key, window_days, channel)",
    ],
    [
      "idx_reminder_receipts_alert",
      "CREATE INDEX IF NOT EXISTS idx_reminder_receipts_alert ON notification_reminder_receipts(alert_id, window_days)",
    ],
  ];
  for (const [idxName, ddl] of reminderIndexes) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS preview_tokens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash TEXT NOT NULL UNIQUE,
    entity_type TEXT NOT NULL CHECK (entity_type IN ('alert', 'blog_post')),
    entity_id INTEGER NOT NULL,
    created_by_id INTEGER,
    created_by TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    last_accessed_at TEXT,
    access_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  const previewIndexes: Array<[string, string]> = [
    ["idx_preview_tokens_hash", "CREATE UNIQUE INDEX IF NOT EXISTS idx_preview_tokens_hash ON preview_tokens(token_hash)"],
    ["idx_preview_tokens_entity", "CREATE INDEX IF NOT EXISTS idx_preview_tokens_entity ON preview_tokens(entity_type, entity_id, created_at DESC)"],
    ["idx_preview_tokens_expires", "CREATE INDEX IF NOT EXISTS idx_preview_tokens_expires ON preview_tokens(expires_at, revoked_at)"],
  ];
  for (const [idxName, ddl] of previewIndexes) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  // Phase 3 Gate 3 & Phase 5 Gate 1: web_users preferences, push_subscriptions columns,
  // email_deliveries backoff/dead-letter, notification_deliveries, telegram_queue, social_drafts
  if (existingTables.has("web_users")) {
    const wuColRes = await dbClient.execute("PRAGMA table_info(web_users)");
    const wuCols = new Set((wuColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const wuAdditions: Array<{ name: string; ddl: string }> = [
      { name: "email_alerts_enabled", ddl: "ALTER TABLE web_users ADD COLUMN email_alerts_enabled INTEGER NOT NULL DEFAULT 1" },
      { name: "in_app_alerts_enabled", ddl: "ALTER TABLE web_users ADD COLUMN in_app_alerts_enabled INTEGER NOT NULL DEFAULT 1" },
      { name: "preferred_agencies_json", ddl: "ALTER TABLE web_users ADD COLUMN preferred_agencies_json TEXT NOT NULL DEFAULT '[]'" },
      { name: "preferred_states_json", ddl: "ALTER TABLE web_users ADD COLUMN preferred_states_json TEXT NOT NULL DEFAULT '[]'" },
    ];
    for (const col of wuAdditions) {
      if (!wuCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`web_users.${col.name}`);
        }
      }
    }
  }

  if (existingTables.has("push_subscriptions")) {
    const psColRes = await dbClient.execute("PRAGMA table_info(push_subscriptions)");
    const psCols = new Set((psColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const psAdditions: Array<{ name: string; ddl: string }> = [
      { name: "is_active", ddl: "ALTER TABLE push_subscriptions ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1" },
      { name: "user_agent", ddl: "ALTER TABLE push_subscriptions ADD COLUMN user_agent TEXT DEFAULT ''" },
      { name: "updated_at", ddl: "ALTER TABLE push_subscriptions ADD COLUMN updated_at TEXT" },
    ];
    for (const col of psAdditions) {
      if (!psCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`push_subscriptions.${col.name}`);
        }
      }
    }
  } else if (existingTables.has("web_users")) {
    await dbClient.execute(`CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES web_users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      user_agent TEXT DEFAULT '',
      created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
      updated_at TEXT DEFAULT (CURRENT_TIMESTAMP)
    )`);
  }
  if (existingTables.has("push_subscriptions") || existingTables.has("web_users")) {
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_active ON push_subscriptions(user_id, is_active)",
    );
    if (!ensuredIndexes.includes("idx_push_subscriptions_user_active")) {
      ensuredIndexes.push("idx_push_subscriptions_user_active");
    }
  }

  if (existingTables.has("email_deliveries")) {
    const edColRes = await dbClient.execute("PRAGMA table_info(email_deliveries)");
    const edCols = new Set((edColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const edAdditions: Array<{ name: string; ddl: string }> = [
      { name: "max_attempts", ddl: "ALTER TABLE email_deliveries ADD COLUMN max_attempts INTEGER NOT NULL DEFAULT 5" },
      { name: "next_retry_at", ddl: "ALTER TABLE email_deliveries ADD COLUMN next_retry_at TEXT" },
      { name: "last_error", ddl: "ALTER TABLE email_deliveries ADD COLUMN last_error TEXT" },
      { name: "match_reasons_json", ddl: "ALTER TABLE email_deliveries ADD COLUMN match_reasons_json TEXT NOT NULL DEFAULT '[]'" },
      { name: "dead_lettered_at", ddl: "ALTER TABLE email_deliveries ADD COLUMN dead_lettered_at TEXT" },
    ];
    for (const col of edAdditions) {
      if (!edCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`email_deliveries.${col.name}`);
        }
      }
    }
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS notification_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    user_id INTEGER,
    recipient_key TEXT NOT NULL,
    email TEXT,
    channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email')),
    match_reasons_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'queued'
      CHECK (status IN ('queued', 'paused', 'sending', 'sent', 'failed', 'dead_letter', 'skipped_opt_out')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    next_retry_at TEXT,
    last_error TEXT,
    detail TEXT,
    provider_message_id TEXT,
    sent_at TEXT,
    dead_lettered_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  for (const [idxName, ddl] of [
    ["idx_notif_deliveries_dedupe", "CREATE UNIQUE INDEX IF NOT EXISTS idx_notif_deliveries_dedupe ON notification_deliveries(alert_id, recipient_key, channel)"],
    ["idx_notif_deliveries_due", "CREATE INDEX IF NOT EXISTS idx_notif_deliveries_due ON notification_deliveries(status, channel, next_retry_at, id)"],
    ["idx_notif_deliveries_alert", "CREATE INDEX IF NOT EXISTS idx_notif_deliveries_alert ON notification_deliveries(alert_id, channel, status)"],
  ] as const) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS telegram_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    idempotency_key TEXT NOT NULL UNIQUE,
    channel_handle TEXT NOT NULL DEFAULT '@RecruitmentAlertch',
    message_text TEXT NOT NULL,
    target_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'approved', 'sending', 'sent', 'failed', 'cancelled')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    next_retry_at TEXT,
    telegram_message_id INTEGER,
    last_error TEXT,
    created_by_id INTEGER,
    created_by TEXT,
    approved_by_id INTEGER,
    approved_by TEXT,
    approved_at TEXT,
    sent_by TEXT,
    sent_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  for (const [idxName, ddl] of [
    ["idx_telegram_queue_status", "CREATE INDEX IF NOT EXISTS idx_telegram_queue_status ON telegram_queue(status, next_retry_at, id)"],
    ["idx_telegram_queue_alert", "CREATE INDEX IF NOT EXISTS idx_telegram_queue_alert ON telegram_queue(alert_id, status)"],
  ] as const) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS social_drafts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
    platform TEXT NOT NULL CHECK (platform IN ('facebook', 'linkedin', 'x')),
    copy_text TEXT NOT NULL,
    target_url TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'approved', 'posted', 'rejected', 'archived')),
    verified_snapshot_json TEXT NOT NULL DEFAULT '{}',
    created_by_id INTEGER,
    created_by TEXT,
    approved_by_id INTEGER,
    approved_by TEXT,
    approved_at TEXT,
    rejection_reason TEXT,
    posted_url TEXT,
    posted_by TEXT,
    posted_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  for (const [idxName, ddl] of [
    ["idx_social_drafts_platform_status", "CREATE INDEX IF NOT EXISTS idx_social_drafts_platform_status ON social_drafts(platform, status, created_at DESC)"],
    ["idx_social_drafts_alert", "CREATE INDEX IF NOT EXISTS idx_social_drafts_alert ON social_drafts(alert_id, platform, status)"],
  ] as const) {
    await dbClient.execute(ddl);
    if (!ensuredIndexes.includes(idxName)) ensuredIndexes.push(idxName);
  }

  // Clean up any legacy template/placeholder junk redirects from redirects table
  if (existingTables.has("redirects")) {
    await dbClient.execute(`DELETE FROM redirects
      WHERE source_path IN (
        '/agencies/$agencyShort',
        '/agencies/%24agencyShort',
        '/agencies/undefined',
        '/agencies/null',
        '/jobs/undefined',
        '/jobs/null'
      )
         OR source_path LIKE '%$%'
         OR LOWER(source_path) LIKE '%\\%24%' ESCAPE '\\'
         OR LOWER(source_path) LIKE '%/undefined'
         OR LOWER(source_path) LIKE '%/undefined/%'
         OR LOWER(source_path) LIKE '%/null'
         OR LOWER(source_path) LIKE '%/null/%'
         OR target_path LIKE '%$%'
         OR LOWER(target_path) LIKE '%\\%24%' ESCAPE '\\'
         OR LOWER(target_path) LIKE '%/undefined'
         OR LOWER(target_path) LIKE '%/undefined/%'
         OR LOWER(target_path) LIKE '%/null'
         OR LOWER(target_path) LIKE '%/null/%'`);
  }

  if (existingTables.has("analytics_events")) {
    const aeColRes = await dbClient.execute("PRAGMA table_info(analytics_events)");
    const aeCols = new Set((aeColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    if (!aeCols.has("search_term")) {
      if (await addColumnIdempotent(dbClient, "ALTER TABLE analytics_events ADD COLUMN search_term TEXT")) {
        addedColumns.push("analytics_events.search_term");
      }
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_analytics_events_search_term ON analytics_events(search_term, created_at)",
    );
    if (!ensuredIndexes.includes("idx_analytics_events_search_term")) {
      ensuredIndexes.push("idx_analytics_events_search_term");
    }
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS ceo_revenue_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    period_date TEXT NOT NULL,
    source_label TEXT NOT NULL,
    amount_ngn REAL NOT NULL DEFAULT 0 CHECK (amount_ngn >= 0),
    notes TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_by_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_ceo_revenue_period ON ceo_revenue_entries(period_date DESC, id DESC)",
  );
  if (!ensuredIndexes.includes("idx_ceo_revenue_period")) ensuredIndexes.push("idx_ceo_revenue_period");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS backup_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_key TEXT NOT NULL UNIQUE,
    trigger_mode TEXT NOT NULL CHECK (trigger_mode IN ('manual', 'scheduled')),
    status TEXT NOT NULL DEFAULT 'recorded' CHECK (status IN ('recorded', 'verified', 'failed')),
    format TEXT NOT NULL DEFAULT 'json_redacted_v1',
    table_count INTEGER NOT NULL DEFAULT 0,
    total_rows INTEGER NOT NULL DEFAULT 0,
    byte_size INTEGER NOT NULL DEFAULT 0,
    sha256 TEXT NOT NULL,
    row_counts_json TEXT NOT NULL DEFAULT '{}',
    excluded_tables_json TEXT NOT NULL DEFAULT '[]',
    redacted_columns_json TEXT NOT NULL DEFAULT '[]',
    last_dry_run_at TEXT,
    last_dry_run_ok INTEGER,
    last_dry_run_detail TEXT,
    created_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_backup_snapshots_created ON backup_snapshots(created_at DESC, id DESC)",
  );
  if (!ensuredIndexes.includes("idx_backup_snapshots_created")) ensuredIndexes.push("idx_backup_snapshots_created");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS seo_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    robots_txt TEXT NOT NULL,
    llms_txt TEXT NOT NULL,
    sitemap_include_jobs INTEGER NOT NULL DEFAULT 1,
    sitemap_include_agencies INTEGER NOT NULL DEFAULT 1,
    sitemap_include_blog INTEGER NOT NULL DEFAULT 1,
    sitemap_include_state_hubs INTEGER NOT NULL DEFAULT 1,
    sitemap_excluded_paths_json TEXT NOT NULL DEFAULT '[]',
    sitemap_priorities_json TEXT NOT NULL DEFAULT '{"home":"1.0","jobs":"0.9","agencies":"0.8","blog":"0.85","state_hubs":"0.8","static":"0.6"}',
    sitemap_changefreqs_json TEXT NOT NULL DEFAULT '{"home":"daily","jobs":"daily","agencies":"weekly","blog":"weekly","state_hubs":"daily","static":"monthly"}',
    last_sitemap_generated_at TEXT,
    last_sitemap_url_count INTEGER NOT NULL DEFAULT 0,
    indexnow_enabled INTEGER NOT NULL DEFAULT 0,
    indexnow_host TEXT NOT NULL DEFAULT 'www.recruitmentalert.com.ng',
    indexnow_last_submitted_at TEXT,
    indexnow_last_status TEXT,
    indexnow_last_url_count INTEGER NOT NULL DEFAULT 0,
    google_verification_code TEXT NOT NULL DEFAULT 'kR7UcDpncxOJecVqCmw0GrzlmRq77nWrG8Nd_UsTjjk',
    bing_verification_code TEXT NOT NULL DEFAULT '',
    updated_by TEXT NOT NULL DEFAULT 'System',
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);

  if (existingTables.has("institutions")) {
    const instColRes = await dbClient.execute("PRAGMA table_info(institutions)");
    const instCols = new Set((instColRes.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")));
    const instAdditions: Array<{ name: string; ddl: string }> = [
      { name: "accreditation_notes", ddl: "ALTER TABLE institutions ADD COLUMN accreditation_notes TEXT" },
      { name: "is_published", ddl: "ALTER TABLE institutions ADD COLUMN is_published INTEGER NOT NULL DEFAULT 0" },
    ];
    for (const col of instAdditions) {
      if (!instCols.has(col.name)) {
        if (await addColumnIdempotent(dbClient, col.ddl)) {
          addedColumns.push(`institutions.${col.name}`);
        }
      }
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_institutions_published ON institutions(is_published, review_status)",
    );
    if (!ensuredIndexes.includes("idx_institutions_published")) {
      ensuredIndexes.push("idx_institutions_published");
    }
    await dbClient.execute(
      "CREATE INDEX IF NOT EXISTS idx_institutions_review_order ON institutions(review_status, category_order, name)",
    );
    if (!ensuredIndexes.includes("idx_institutions_review_order")) {
      ensuredIndexes.push("idx_institutions_review_order");
    }
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS taxonomies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    taxonomy_type TEXT NOT NULL CHECK (
      taxonomy_type IN (
        'job_category',
        'agency_category',
        'state',
        'lga',
        'qualification',
        'job_type',
        'blog_category',
        'blog_tag'
      )
    ),
    slug TEXT NOT NULL,
    name TEXT NOT NULL,
    parent_slug TEXT,
    description TEXT NOT NULL DEFAULT '',
    seo_title TEXT NOT NULL DEFAULT '',
    seo_description TEXT NOT NULL DEFAULT '',
    hub_intro TEXT NOT NULL DEFAULT '',
    icon_name TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 100,
    is_active INTEGER NOT NULL DEFAULT 1,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_taxonomies_type_slug ON taxonomies(taxonomy_type, slug)",
  );
  if (!ensuredIndexes.includes("idx_taxonomies_type_slug")) {
    ensuredIndexes.push("idx_taxonomies_type_slug");
  }
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_taxonomies_type_active_order ON taxonomies(taxonomy_type, is_active, sort_order, name)",
  );
  if (!ensuredIndexes.includes("idx_taxonomies_type_active_order")) {
    ensuredIndexes.push("idx_taxonomies_type_active_order");
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS admin_api_keys (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key_prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    scopes_json TEXT NOT NULL DEFAULT '[]',
    allowed_ips_json TEXT NOT NULL DEFAULT '[]',
    rate_limit_per_min INTEGER NOT NULL DEFAULT 60,
    created_by TEXT NOT NULL,
    revoked_at TEXT,
    revoked_by TEXT,
    expires_at TEXT,
    last_used_at TEXT,
    last_used_ip TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_admin_api_keys_prefix ON admin_api_keys(key_prefix, revoked_at)",
  );
  if (!ensuredIndexes.includes("idx_admin_api_keys_prefix")) ensuredIndexes.push("idx_admin_api_keys_prefix");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS outbound_webhooks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    target_url TEXT NOT NULL,
    events_json TEXT NOT NULL DEFAULT '[]',
    secret_encrypted TEXT NOT NULL,
    secret_prefix TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_by TEXT NOT NULL,
    updated_by TEXT NOT NULL,
    last_triggered_at TEXT,
    last_status TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_outbound_webhooks_active ON outbound_webhooks(is_active, id)",
  );
  if (!ensuredIndexes.includes("idx_outbound_webhooks_active")) ensuredIndexes.push("idx_outbound_webhooks_active");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    webhook_id INTEGER NOT NULL REFERENCES outbound_webhooks(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL CHECK (
      event_type IN ('job.published', 'job.expired', 'blog.published', 'agency.status_changed')
    ),
    idempotency_key TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    signature_header TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'delivered', 'failed', 'dead_letter')),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 5,
    response_status INTEGER,
    response_body TEXT,
    last_error TEXT,
    next_retry_at TEXT,
    delivered_at TEXT,
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_deliveries_idem ON webhook_deliveries(webhook_id, idempotency_key)",
  );
  if (!ensuredIndexes.includes("idx_webhook_deliveries_idem")) ensuredIndexes.push("idx_webhook_deliveries_idem");
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_status ON webhook_deliveries(status, next_retry_at, id DESC)",
  );
  if (!ensuredIndexes.includes("idx_webhook_deliveries_status")) ensuredIndexes.push("idx_webhook_deliveries_status");

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS notification_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_key TEXT NOT NULL UNIQUE,
    channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'push', 'telegram', 'whatsapp')),
    name TEXT NOT NULL,
    subject_template TEXT NOT NULL DEFAULT '',
    body_template TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_notification_templates_channel ON notification_templates(channel, is_active, template_key)",
  );
  if (!ensuredIndexes.includes("idx_notification_templates_channel")) {
    ensuredIndexes.push("idx_notification_templates_channel");
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS cover_prompt_templates (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    template_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    target_kind TEXT NOT NULL CHECK (target_kind IN ('job-cover', 'blog-cover', 'both')),
    style_preset TEXT NOT NULL DEFAULT 'clean-flat-editorial',
    prompt_template TEXT NOT NULL,
    title_template TEXT NOT NULL DEFAULT '{{agency_name}} Recruitment {{year}}',
    accent_color TEXT NOT NULL DEFAULT '#0a5c38',
    bg_color TEXT NOT NULL DEFAULT '#f8f9fa',
    is_active INTEGER NOT NULL DEFAULT 1,
    updated_by TEXT NOT NULL DEFAULT 'System',
    created_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP),
    updated_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_cover_prompt_templates_kind ON cover_prompt_templates(target_kind, is_active, template_key)",
  );
  if (!ensuredIndexes.includes("idx_cover_prompt_templates_kind")) {
    ensuredIndexes.push("idx_cover_prompt_templates_kind");
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content_hash TEXT NOT NULL,
    raw_content TEXT,
    status_code INTEGER NOT NULL DEFAULT 200,
    response_time_ms INTEGER NOT NULL DEFAULT 0,
    scrape_method_used TEXT DEFAULT 'REQUESTS',
    has_change INTEGER NOT NULL DEFAULT 0,
    triggered_alert INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (CURRENT_TIMESTAMP),
    portal_id INTEGER REFERENCES portals(id) ON DELETE CASCADE
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_snapshots_portal ON snapshots(portal_id, created_at, id)",
  );
  if (!ensuredIndexes.includes("idx_snapshots_portal")) {
    ensuredIndexes.push("idx_snapshots_portal");
  }

  await dbClient.execute(`CREATE TABLE IF NOT EXISTS link_checks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT NOT NULL DEFAULT 'alert',
    entity_id INTEGER NOT NULL,
    target_url TEXT NOT NULL,
    check_kind TEXT NOT NULL DEFAULT 'official_link',
    status TEXT NOT NULL,
    http_status INTEGER,
    final_url TEXT,
    redirect_count INTEGER NOT NULL DEFAULT 0,
    response_time_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    checked_by TEXT NOT NULL DEFAULT 'system',
    checked_at TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
  )`);
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_link_checks_entity ON link_checks(entity_type, entity_id, checked_at, id)",
  );
  if (!ensuredIndexes.includes("idx_link_checks_entity")) {
    ensuredIndexes.push("idx_link_checks_entity");
  }
  await dbClient.execute(
    "CREATE INDEX IF NOT EXISTS idx_link_checks_status ON link_checks(status, checked_at, id)",
  );
  if (!ensuredIndexes.includes("idx_link_checks_status")) {
    ensuredIndexes.push("idx_link_checks_status");
  }

  await dbClient
    .execute(
      "CREATE TABLE IF NOT EXISTS content_migrations (name TEXT PRIMARY KEY, detail TEXT, applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    )
    .then(() =>
      dbClient.execute({
        sql: "INSERT INTO content_migrations (name, detail, applied_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(name) DO NOTHING",
        args: [SCHEMA_RECONCILE_MARKER, "additive schema reconciled"],
      }),
    )
    .catch(() => undefined);

  return { addedColumns, ensuredIndexes };
}

/**
 * Applies all numbered SQL migrations in `db/migrations/*.sql` in lexical order,
 * followed by idempotent SQLite additive-column reconciliation.
 */
export async function applySqlMigrations(
  dbClient: Pick<Client, "execute" | "executeMultiple">,
  migrationsDir?: string,
): Promise<{ filesApplied: string[]; reconciliation: SchemaReconciliationResult }> {
  // Explicit directory (tests/tools) reads from disk; default uses the
  // embedded SQL so the deployed function works without db/migrations.
  let entries: Array<{ file: string; sql: string }>;
  if (migrationsDir) {
    const files = (await readdir(migrationsDir))
      .filter((f) => f.endsWith(".sql"))
      .sort();
    entries = await Promise.all(
      files.map(async (file) => ({
        file,
        sql: await readFile(join(migrationsDir, file), "utf8"),
      })),
    );
  } else {
    entries = embeddedMigrationFiles();
    if (entries.length === 0) {
      const dir = join(process.cwd(), "db", "migrations");
      const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
      entries = await Promise.all(
        files.map(async (file) => ({
          file,
          sql: await readFile(join(dir, file), "utf8"),
        })),
      );
    }
  }

  for (const { sql } of entries) {
    await withSqliteBusyRetry(() => dbClient.executeMultiple(sql));
  }
  const files = entries.map((entry) => entry.file);

  const reconciliation = await withSqliteBusyRetry(() =>
    reconcileAdditiveSchemaColumns(dbClient, { force: true }),
  );
  return { filesApplied: files, reconciliation };
}
