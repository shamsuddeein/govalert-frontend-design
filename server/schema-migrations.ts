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
export async function reconcileAdditiveSchemaColumns(
  dbClient: Pick<Client, "execute">,
): Promise<SchemaReconciliationResult> {
  const addedColumns: string[] = [];
  const ensuredIndexes: string[] = [];

  const tablesRes = await dbClient.execute(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('email_deliveries', 'staff_mfa')",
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
        await dbClient.execute(col.ddl);
        addedColumns.push(`email_deliveries.${col.name}`);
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
      await dbClient.execute("ALTER TABLE staff_mfa ADD COLUMN pending_secret_encrypted TEXT");
      addedColumns.push("staff_mfa.pending_secret_encrypted");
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
