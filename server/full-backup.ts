import crypto from "node:crypto";
import type { Client } from "@libsql/client";
import { R2MediaHttpClient, type R2MediaConfig } from "./r2-media";

/**
 * Full encrypted database backup to a SEPARATE private R2 bucket.
 *
 * Unlike the redacted export (json_redacted_v1, content only, safe to
 * download), the full backup includes people/settings/auth tables and is
 * therefore always AES-256-GCM encrypted before it leaves the server and
 * only ever written to a private bucket that is not the public media
 * bucket. Disposable tables (sessions, rate limits, preview tokens) are
 * excluded; media image bytes stay in R2 and are covered by the
 * media_assets manifest rows (object_key/public_url/sha256), so
 * data_base64 is excluded to keep the backup small.
 *
 * Required env (server only, never logged):
 * - BACKUP_R2_BUCKET            private bucket, must differ from R2_BUCKET
 * - BACKUP_R2_ACCESS_KEY_ID     bucket-scoped Object Read & Write token
 * - BACKUP_R2_SECRET_ACCESS_KEY
 * - R2_ACCOUNT_ID               shared Cloudflare account id
 * - BACKUP_ENCRYPTION_KEY       base64-encoded 32-byte key. Losing it makes
 *                               every full backup unreadable; the owner
 *                               must keep an offline copy.
 */

export const FULL_BACKUP_FORMAT = "json_full_v1";
export const FULL_BACKUP_ENVELOPE_FORMAT = "json_full_encrypted_v1";

export const FULL_BACKUP_DISPOSABLE_TABLES = [
  "auth_sessions",
  "rate_limits",
  "preview_tokens",
  "sqlite_sequence",
] as const;

/** Columns excluded from the full backup (bytes live in R2, manifest kept). */
const EXCLUDED_COLUMNS: Record<string, string[]> = {
  media_assets: ["data_base64"],
};

export class FullBackupError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = "FULL_BACKUP_ERROR") {
    super(message);
    this.name = "FullBackupError";
    this.status = status;
    this.code = code;
  }
}

type EnvLike = Record<string, string | undefined>;

export interface FullBackupConfig {
  r2: R2MediaConfig;
  encryptionKey: Buffer;
  encryptionKeyId: string;
}

type ReadClient = Pick<Client, "execute"> & Partial<Pick<Client, "transaction">>;

/**
 * Run reads inside one read transaction when the client supports it, so a
 * parallel multi-table export is one consistent point in time instead of
 * 29 tables read at slightly different moments. Falls back to plain reads
 * for test doubles without transaction support.
 */
export async function withConsistentRead<T>(
  dbClient: ReadClient,
  fn: (reader: Pick<Client, "execute">) => Promise<T>,
): Promise<T> {
  if (typeof dbClient.transaction !== "function") return fn(dbClient);
  const tx = await dbClient.transaction("read");
  try {
    return await fn(tx);
  } finally {
    await tx.rollback().catch(() => {});
  }
}

export function fullBackupConfigStatus(env: EnvLike = process.env) {
  const bucket = String(env.BACKUP_R2_BUCKET || "").trim();
  const mediaBucket = String(env.R2_BUCKET || "recruitmentalert-media").trim();
  return {
    bucket_configured: Boolean(bucket),
    bucket_is_private_separate: Boolean(bucket) && bucket !== mediaBucket,
    credentials_configured: Boolean(
      String(env.BACKUP_R2_ACCESS_KEY_ID || "").trim() &&
        String(env.BACKUP_R2_SECRET_ACCESS_KEY || "").trim() &&
        String(env.R2_ACCOUNT_ID || "").trim(),
    ),
    encryption_key_configured: Boolean(parseEncryptionKey(env.BACKUP_ENCRYPTION_KEY)),
    ready: Boolean(fullBackupConfigFromEnv(env)),
  };
}

function parseEncryptionKey(raw: string | undefined): Buffer | null {
  const value = String(raw || "").trim();
  if (!value) return null;
  try {
    const key = Buffer.from(value, "base64");
    return key.length === 32 ? key : null;
  } catch {
    return null;
  }
}

export function fullBackupConfigFromEnv(env: EnvLike = process.env): FullBackupConfig | null {
  const accountId = String(env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = String(env.BACKUP_R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = String(env.BACKUP_R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = String(env.BACKUP_R2_BUCKET || "").trim();
  const mediaBucket = String(env.R2_BUCKET || "recruitmentalert-media").trim();
  const encryptionKey = parseEncryptionKey(env.BACKUP_ENCRYPTION_KEY);
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !encryptionKey) return null;
  // Hard guard: a full backup must never land in the public media bucket.
  if (bucket === mediaBucket) return null;
  if (!/^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(bucket)) return null;
  return {
    encryptionKey,
    encryptionKeyId: String(env.BACKUP_ENCRYPTION_KEY_ID || "v1").trim() || "v1",
    r2: {
      accountId,
      accessKeyId,
      secretAccessKey,
      bucket,
      // No public base: private bucket objects are never served by URL.
      publicBaseUrl: "https://private.invalid",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    },
  };
}

export interface FullBackupPayload {
  format: typeof FULL_BACKUP_FORMAT;
  exported_at: string;
  excluded_tables: readonly string[];
  excluded_columns: Record<string, string[]>;
  schema: Array<{ type: string; name: string; tbl_name: string; sql: string | null }>;
  row_counts: Record<string, number>;
  table_count: number;
  total_rows: number;
  sha256: string;
  tables: Record<string, Array<Record<string, unknown>>>;
}

export async function buildFullBackupPayload(
  dbClient: ReadClient,
  now = new Date(),
): Promise<FullBackupPayload> {
  return withConsistentRead(dbClient, (reader) => buildFullBackupPayloadInner(reader, now));
}

async function buildFullBackupPayloadInner(
  dbClient: Pick<Client, "execute">,
  now: Date,
): Promise<FullBackupPayload> {
  const schemaRes = await dbClient.execute(
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type, name",
  );
  const schema = (schemaRes.rows as Array<Record<string, unknown>>).map((r) => ({
    type: String(r.type || ""),
    name: String(r.name || ""),
    tbl_name: String(r.tbl_name || ""),
    sql: r.sql ? String(r.sql) : null,
  }));
  const tableNames = schema
    .filter((s) => s.type === "table")
    .map((s) => s.name)
    .filter((name) => !(FULL_BACKUP_DISPOSABLE_TABLES as readonly string[]).includes(name));

  const perTable = await Promise.all(
    tableNames.map(async (table) => {
      const colRes = await dbClient.execute(`PRAGMA table_info("${table}")`);
      const excluded = new Set(EXCLUDED_COLUMNS[table] || []);
      const cols = (colRes.rows as Array<{ name?: unknown }>)
        .map((r) => String(r.name || ""))
        .filter((col) => col && !excluded.has(col));
      if (cols.length === 0) return { table, rows: [] as Array<Record<string, unknown>> };
      const dataRes = await dbClient.execute(
        `SELECT ${cols.map((c) => `"${c}"`).join(", ")} FROM "${table}" ORDER BY rowid ASC`,
      );
      const rows = (dataRes.rows as Array<Record<string, unknown>>).map((row) => {
        const clean: Record<string, unknown> = {};
        for (const col of cols) clean[col] = row[col] ?? null;
        return clean;
      });
      return { table, rows };
    }),
  );

  const tables: Record<string, Array<Record<string, unknown>>> = {};
  const rowCounts: Record<string, number> = {};
  let totalRows = 0;
  for (const { table, rows } of perTable) {
    tables[table] = rows;
    rowCounts[table] = rows.length;
    totalRows += rows.length;
  }

  const canonical = JSON.stringify({
    format: FULL_BACKUP_FORMAT,
    excluded_tables: FULL_BACKUP_DISPOSABLE_TABLES,
    excluded_columns: EXCLUDED_COLUMNS,
    schema,
    row_counts: rowCounts,
    tables,
  });
  const sha256 = crypto.createHash("sha256").update(canonical).digest("hex");

  return {
    format: FULL_BACKUP_FORMAT,
    exported_at: now.toISOString(),
    excluded_tables: FULL_BACKUP_DISPOSABLE_TABLES,
    excluded_columns: EXCLUDED_COLUMNS,
    schema,
    row_counts: rowCounts,
    table_count: Object.keys(tables).length,
    total_rows: totalRows,
    sha256,
    tables,
  };
}

export interface FullBackupEnvelope {
  format: typeof FULL_BACKUP_ENVELOPE_FORMAT;
  created_at: string;
  key_id: string;
  plaintext_sha256: string;
  table_count: number;
  total_rows: number;
  iv: string;
  tag: string;
  ciphertext: string;
}

export function encryptFullBackup(
  payload: FullBackupPayload,
  key: Buffer,
  now = new Date(),
  keyId = "v1",
): FullBackupEnvelope {
  if (key.length !== 32) {
    throw new FullBackupError("Backup encryption key must be 32 bytes.", 500, "BAD_BACKUP_KEY");
  }
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), "utf8");
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  return {
    format: FULL_BACKUP_ENVELOPE_FORMAT,
    created_at: now.toISOString(),
    key_id: keyId,
    plaintext_sha256: payload.sha256,
    table_count: payload.table_count,
    total_rows: payload.total_rows,
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

export function decryptFullBackup(envelope: FullBackupEnvelope, key: Buffer): FullBackupPayload {
  if (envelope.format !== FULL_BACKUP_ENVELOPE_FORMAT) {
    throw new FullBackupError("Not a full encrypted backup envelope.", 400, "BAD_ENVELOPE");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(envelope.iv, "base64"),
  );
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, "base64")),
    decipher.final(),
  ]);
  const payload = JSON.parse(plaintext.toString("utf8")) as FullBackupPayload;
  if (payload.format !== FULL_BACKUP_FORMAT || payload.sha256 !== envelope.plaintext_sha256) {
    throw new FullBackupError("Decrypted backup checksum mismatch.", 422, "CHECKSUM_MISMATCH");
  }
  return payload;
}

export async function runFullBackupUpload(
  dbClient: Pick<Client, "execute">,
  options: {
    env?: EnvLike;
    now?: Date;
    client?: Pick<R2MediaHttpClient, "putRawObject">;
  } = {},
) {
  const env = options.env ?? process.env;
  const config = fullBackupConfigFromEnv(env);
  if (!config) {
    throw new FullBackupError(
      "Full backup is not configured. Set BACKUP_R2_BUCKET (private, separate from media bucket), BACKUP_R2_ACCESS_KEY_ID, BACKUP_R2_SECRET_ACCESS_KEY, R2_ACCOUNT_ID and BACKUP_ENCRYPTION_KEY.",
      503,
      "FULL_BACKUP_NOT_CONFIGURED",
    );
  }
  const now = options.now ?? new Date();
  const payload = await buildFullBackupPayload(dbClient, now);
  const envelope = encryptFullBackup(payload, config.encryptionKey, now, config.encryptionKeyId);
  const bytes = Buffer.from(JSON.stringify(envelope), "utf8");
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const objectKey = `backups/${now.toISOString().slice(0, 7)}/recruitmentalert-full-${stamp}-${payload.sha256.slice(0, 8)}.json.enc`;
  const client = options.client ?? new R2MediaHttpClient(config.r2);
  const stored = await client.putRawObject({
    objectKey,
    bytes,
    contentType: "application/octet-stream",
    cacheControl: "private, no-store",
  });
  return {
    ok: true,
    object_key: stored.objectKey,
    byte_size: stored.byteSize,
    envelope_sha256: stored.sha256,
    plaintext_sha256: payload.sha256,
    table_count: payload.table_count,
    total_rows: payload.total_rows,
    created_at: envelope.created_at,
  };
}
