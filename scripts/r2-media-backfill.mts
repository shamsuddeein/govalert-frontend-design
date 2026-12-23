/**
 * R2 media backfill.
 *
 * Default: dry-run metadata manifest only. No object upload, no DB write.
 * Apply:   npx tsx scripts/r2-media-backfill.mts --apply --limit 5
 *
 * Apply requires MEDIA_STORAGE_MODE=dual|r2 and R2_* credentials in env.
 * Database bytes are retained. Delivery is not changed by this script;
 * MEDIA_DELIVERY_MODE remains a separate explicit cutover.
 */
import { createClient } from "@libsql/client";
import { TursoMediaStorageAdapter } from "../server/media-storage";
import { mediaStorageMode, r2ClientFromEnv } from "../server/r2-media";

const args = new Set(process.argv.slice(2));
const apply = args.has("--apply");
const limitArg = process.argv.find((arg) => arg.startsWith("--limit="));
const kindArg = process.argv.find((arg) => arg.startsWith("--kind="));
const keyArg = process.argv.find((arg) => arg.startsWith("--key="));
const limit = Math.max(1, Math.min(500, Number(limitArg?.split("=")[1] || 500)));
const kind = kindArg?.split("=")[1] || null;
const key = keyArg?.split("=")[1] || null;

const url = process.env.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url) throw new Error("TURSO_DATABASE_URL is not set.");
if ((url.startsWith("libsql:") || url.startsWith("https:")) && !authToken) {
  throw new Error("TURSO_AUTH_TOKEN is not set.");
}

const client = createClient({ url, authToken });
const adapter = new TursoMediaStorageAdapter(client, {
  storageMode: mediaStorageMode(),
  r2Client: r2ClientFromEnv(),
});
await adapter.ensureSchema();

const clauses = ["deleted_at IS NULL"];
const params: Array<string | number> = [];
if (kind) {
  clauses.push("kind = ?");
  params.push(kind);
}
if (key) {
  clauses.push("owner_key = ?");
  params.push(key);
}

const manifest = await client.execute({
  sql: `SELECT id, kind, owner_key, mime_type, byte_size, sha256,
               LENGTH(data_base64) AS base64_chars, storage_provider,
               object_key, public_url, migration_verified_at
        FROM media_assets
        WHERE ${clauses.join(" AND ")}
        ORDER BY kind, owner_key
        LIMIT ?`,
  args: [...params, limit],
});

const rows = manifest.rows as Array<Record<string, unknown>>;
const totalBytes = rows.reduce((sum, row) => sum + Number(row.byte_size || 0), 0);
const alreadyVerified = rows.filter((row) => row.migration_verified_at && row.public_url).length;
console.log(
  JSON.stringify(
    {
      mode: apply ? "apply" : "dry-run",
      storageMode: mediaStorageMode(),
      assets: rows.length,
      totalBytes,
      alreadyVerified,
      pending: rows.length - alreadyVerified,
      items: rows.map((row) => ({
        id: Number(row.id),
        kind: String(row.kind),
        ownerKey: String(row.owner_key),
        mimeType: String(row.mime_type),
        byteSize: Number(row.byte_size || 0),
        sha256: row.sha256 ? String(row.sha256) : null,
        storageProvider: String(row.storage_provider || "turso"),
        objectKey: row.object_key ? String(row.object_key) : null,
        publicUrl: row.public_url ? String(row.public_url) : null,
        migrationVerifiedAt: row.migration_verified_at
          ? String(row.migration_verified_at)
          : null,
      })),
    },
    null,
    2,
  ),
);

if (!apply) {
  console.log("Dry run only. Re-run with --apply after owner approval and R2 env setup.");
  process.exit(0);
}

if (mediaStorageMode() === "turso") {
  throw new Error("Refusing apply: set MEDIA_STORAGE_MODE=dual or r2 first.");
}
if (!r2ClientFromEnv()) {
  throw new Error("Refusing apply: R2 credentials are not configured in env.");
}

let migrated = 0;
let skipped = 0;
const failures: Array<{ kind: string; ownerKey: string; error: string }> = [];
for (const row of rows) {
  const rowKind = String(row.kind);
  const ownerKey = String(row.owner_key);
  if (row.migration_verified_at && row.public_url) {
    skipped += 1;
    continue;
  }
  try {
    const asset = await adapter.migrateExistingToR2(rowKind, ownerKey);
    migrated += 1;
    console.log(`MIGRATED ${rowKind}/${ownerKey} -> ${asset.publicUrl}`);
  } catch (err) {
    failures.push({
      kind: rowKind,
      ownerKey,
      error: err instanceof Error ? err.message : "unknown error",
    });
    console.error(`FAILED ${rowKind}/${ownerKey}: ${failures[failures.length - 1].error}`);
  }
}

console.log(JSON.stringify({ migrated, skipped, failures }, null, 2));
if (failures.length > 0) process.exit(1);
