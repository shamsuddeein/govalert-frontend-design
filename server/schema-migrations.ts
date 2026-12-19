import type { Client } from "@libsql/client";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export interface SchemaReconciliationResult {
  addedColumns: string[];
  ensuredIndexes: string[];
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

export async function reconcileAdditiveSchemaColumns(
  dbClient: Pick<Client, "execute">,
): Promise<SchemaReconciliationResult> {
  const addedColumns: string[] = [];
  const ensuredIndexes: string[] = [];

  const tablesRes = await dbClient.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('email_deliveries', 'staff_mfa', 'media_assets', 'media_usages')",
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

  return { addedColumns, ensuredIndexes };
}

/**
 * Applies all numbered SQL migrations in `db/migrations/*.sql` in lexical order,
 * followed by idempotent SQLite additive-column reconciliation.
 */
export async function applySqlMigrations(
  dbClient: Pick<Client, "execute" | "executeMultiple">,
  migrationsDir = join(process.cwd(), "db", "migrations"),
): Promise<{ filesApplied: string[]; reconciliation: SchemaReconciliationResult }> {
  const files = (await readdir(migrationsDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of files) {
    const sqlText = await readFile(join(migrationsDir, file), "utf8");
    await dbClient.executeMultiple(sqlText);
  }

  const reconciliation = await reconcileAdditiveSchemaColumns(dbClient);
  return { filesApplied: files, reconciliation };
}
