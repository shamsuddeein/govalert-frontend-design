/**
 * External restore verifier. Runs outside the production server bundle so
 * native libsql does not need to ship to visitors.
 *
 * Usage:
 *   npx tsx scripts/verify-backup-restore.mts <backup.json>
 *   BACKUP_ENCRYPTION_KEY=<base64-32-byte> npx tsx scripts/verify-backup-restore.mts <backup.json.enc>
 *
 * Accepts redacted export (json_redacted_v1) or full encrypted envelope
 * (json_full_encrypted_v1). Restores into an isolated :memory: database and
 * exits non-zero on any failure. Never touches the live database.
 */
import { readFile } from "node:fs/promises";
import { createClient, type InValue } from "@libsql/client";
import { dryRunBackupRestore } from "../server/analytics-scorecard-backups";
import {
  decryptFullBackup,
  type FullBackupEnvelope,
  type FullBackupPayload,
} from "../server/full-backup";

async function verifyFullPayload(payload: FullBackupPayload) {
  const sandbox = createClient({ url: ":memory:" });
  const errors: string[] = [];
  let restoredRows = 0;
  let restoredTables = 0;
  try {
    await sandbox.execute("PRAGMA foreign_keys = OFF");
    // Tables first, then indexes/triggers/views from the captured schema.
    for (const entry of payload.schema.filter((s) => s.type === "table" && s.sql)) {
      try {
        await sandbox.execute(entry.sql as string);
      } catch (err) {
        errors.push(`schema ${entry.name}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }
    for (const [table, rows] of Object.entries(payload.tables)) {
      restoredTables++;
      const colInfo = await sandbox.execute(`PRAGMA table_info("${table}")`);
      const validCols = new Set(
        (colInfo.rows as Array<{ name?: unknown }>).map((r) => String(r.name || "")),
      );
      const statements = rows
        .map((row) => {
          const cols = Object.keys(row).filter((c) => validCols.has(c));
          if (cols.length === 0) return null;
          return {
            sql: `INSERT OR REPLACE INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
            args: cols.map((c) => (row[c] ?? null) as InValue),
          };
        })
        .filter((s): s is { sql: string; args: InValue[] } => Boolean(s));
      for (let i = 0; i < statements.length; i += 200) {
        const chunk = statements.slice(i, i + 200);
        try {
          await sandbox.batch(chunk, "write");
          restoredRows += chunk.length;
        } catch {
          for (const stmt of chunk) {
            try {
              await sandbox.execute(stmt);
              restoredRows++;
            } catch (err) {
              errors.push(`${table}: ${err instanceof Error ? err.message : "insert failed"}`);
            }
          }
        }
      }
      const expected = payload.row_counts[table] ?? rows.length;
      const countRes = await sandbox.execute(`SELECT COUNT(*) AS c FROM "${table}"`);
      const actual = Number((countRes.rows[0] as { c?: unknown })?.c || 0);
      if (actual !== expected) {
        errors.push(`${table}: restored ${actual} rows, expected ${expected}`);
      }
    }
    for (const entry of payload.schema.filter((s) => s.type !== "table" && s.sql)) {
      try {
        await sandbox.execute(entry.sql as string);
      } catch (err) {
        errors.push(`schema ${entry.name}: ${err instanceof Error ? err.message : "failed"}`);
      }
    }
    const quick = await sandbox.execute("PRAGMA quick_check");
    const quickValue = String(
      (quick.rows[0] as { quick_check?: unknown })?.quick_check || "unknown",
    );
    if (quickValue !== "ok") errors.push(`quick_check=${quickValue}`);
  } finally {
    sandbox.close();
  }
  return {
    ok: errors.length === 0,
    restored_tables: restoredTables,
    restored_rows: restoredRows,
    errors: errors.slice(0, 20),
  };
}

async function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: verify-backup-restore.mts <backup-file>");
    process.exit(2);
  }
  const parsed = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;

  if (parsed.format === "json_full_encrypted_v1") {
    const keyRaw = String(process.env.BACKUP_ENCRYPTION_KEY || "").trim();
    const key = Buffer.from(keyRaw, "base64");
    if (key.length !== 32) {
      console.error("BACKUP_ENCRYPTION_KEY must be base64-encoded 32 bytes.");
      process.exit(2);
    }
    const payload = decryptFullBackup(parsed as unknown as FullBackupEnvelope, key);
    const result = await verifyFullPayload(payload);
    console.log(JSON.stringify({ format: payload.format, sha256: payload.sha256, ...result }, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  if (parsed.format === "json_redacted_v1") {
    const memory = createClient({ url: ":memory:" });
    try {
      const result = await dryRunBackupRestore(memory, { backupPayload: parsed });
      console.log(JSON.stringify(result, null, 2));
      process.exit(result.ok ? 0 : 1);
    } finally {
      memory.close();
    }
  }

  console.error(`Unknown backup format: ${String(parsed.format || "missing")}`);
  process.exit(2);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
