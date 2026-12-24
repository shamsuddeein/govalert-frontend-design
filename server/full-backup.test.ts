import crypto from "node:crypto";
import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import {
  buildFullBackupPayload,
  decryptFullBackup,
  encryptFullBackup,
  fullBackupConfigFromEnv,
  fullBackupConfigStatus,
  runFullBackupUpload,
} from "./full-backup";

async function seedDb() {
  const db = createClient({ url: ":memory:" });
  await db.batch(
    [
      "CREATE TABLE agencies (id INTEGER PRIMARY KEY, name TEXT)",
      "CREATE TABLE web_users (id INTEGER PRIMARY KEY, email TEXT, password_hash TEXT)",
      "CREATE TABLE keyword_subscriptions (id INTEGER PRIMARY KEY, email TEXT, keyword TEXT)",
      "CREATE TABLE auth_sessions (id INTEGER PRIMARY KEY, token TEXT)",
      "CREATE TABLE media_assets (id INTEGER PRIMARY KEY, kind TEXT, owner_key TEXT, data_base64 TEXT, object_key TEXT, sha256 TEXT)",
      "INSERT INTO agencies VALUES (1, 'NNPC')",
      "INSERT INTO web_users VALUES (1, 'a@example.com', 'hash')",
      "INSERT INTO keyword_subscriptions VALUES (1, 'b@example.com', 'customs')",
      "INSERT INTO auth_sessions VALUES (1, 'secret-session')",
      "INSERT INTO media_assets VALUES (1, 'logo', 'nnpc', 'AAAA', 'logo/nnpc/abc.png', 'abc')",
    ],
    "write",
  );
  return db;
}

const KEY = crypto.randomBytes(32);
const ENV = {
  R2_ACCOUNT_ID: "acct",
  R2_BUCKET: "recruitmentalert-media",
  BACKUP_R2_BUCKET: "recruitmentalert-backups-private",
  BACKUP_R2_ACCESS_KEY_ID: "key",
  BACKUP_R2_SECRET_ACCESS_KEY: "secret",
  BACKUP_ENCRYPTION_KEY: KEY.toString("base64"),
};

describe("full encrypted backup", () => {
  it("includes people tables, excludes disposable tables and media bytes", async () => {
    const db = await seedDb();
    const payload = await buildFullBackupPayload(db);
    expect(payload.tables.web_users).toHaveLength(1);
    expect(payload.tables.keyword_subscriptions).toHaveLength(1);
    expect(payload.tables.auth_sessions).toBeUndefined();
    expect(payload.tables.media_assets[0]).not.toHaveProperty("data_base64");
    expect(payload.tables.media_assets[0].object_key).toBe("logo/nnpc/abc.png");
    expect(payload.schema.some((s) => s.name === "web_users")).toBe(true);
    db.close();
  });

  it("encrypts and decrypts round-trip; wrong key fails", async () => {
    const db = await seedDb();
    const payload = await buildFullBackupPayload(db);
    const envelope = encryptFullBackup(payload, KEY);
    expect(envelope.ciphertext).not.toContain("a@example.com");
    const restored = decryptFullBackup(envelope, KEY);
    expect(restored.sha256).toBe(payload.sha256);
    expect(restored.tables.web_users[0].email).toBe("a@example.com");
    expect(() => decryptFullBackup(envelope, crypto.randomBytes(32))).toThrow();
    db.close();
  });

  it("refuses the public media bucket and missing config", () => {
    expect(fullBackupConfigFromEnv(ENV)).not.toBeNull();
    expect(
      fullBackupConfigFromEnv({ ...ENV, BACKUP_R2_BUCKET: "recruitmentalert-media" }),
    ).toBeNull();
    expect(fullBackupConfigFromEnv({})).toBeNull();
    const status = fullBackupConfigStatus({
      ...ENV,
      BACKUP_R2_BUCKET: "recruitmentalert-media",
    });
    expect(status.bucket_is_private_separate).toBe(false);
    expect(status.ready).toBe(false);
  });

  it("uploads encrypted envelope through injected client", async () => {
    const db = await seedDb();
    const puts: Array<{ objectKey: string; bytes: Buffer; contentType: string }> = [];
    const result = await runFullBackupUpload(db, {
      env: ENV,
      client: {
        async putRawObject(input) {
          puts.push(input);
          return {
            objectKey: input.objectKey,
            byteSize: input.bytes.length,
            sha256: crypto.createHash("sha256").update(input.bytes).digest("hex"),
          };
        },
      },
    });
    expect(result.ok).toBe(true);
    expect(result.object_key).toMatch(/^backups\/\d{4}-\d{2}\/recruitmentalert-full-.*\.json\.enc$/);
    expect(puts).toHaveLength(1);
    expect(puts[0].bytes.toString("utf8")).not.toContain("a@example.com");
    const envelope = JSON.parse(puts[0].bytes.toString("utf8"));
    expect(decryptFullBackup(envelope, KEY).total_rows).toBe(result.total_rows);
    db.close();
  });
});
