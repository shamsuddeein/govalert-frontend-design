import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createClient } from "@libsql/client";
import { MEDIA_SCHEMA_MARKER, TursoMediaStorageAdapter } from "./media-storage";
import {
  R2MediaHttpClient,
  buildR2ObjectKey,
  mediaDeliveryMode,
  mediaStorageMode,
  r2ConfigFromEnv,
  type R2MediaClient,
} from "./r2-media";

const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

function fakeR2(overrides?: Partial<R2MediaClient>): R2MediaClient & {
  puts: Array<{ kind: string; ownerKey: string; sha256: string }>;
} {
  const puts: Array<{ kind: string; ownerKey: string; sha256: string }> = [];
  return {
    puts,
    async putObject(input) {
      puts.push({ kind: input.kind, ownerKey: input.ownerKey, sha256: input.sha256 });
      const objectKey = buildR2ObjectKey(input);
      return {
        objectKey,
        publicUrl: `https://media.recruitmentalert.com.ng/${objectKey}`,
        byteSize: input.bytes.length,
        mimeType: input.mimeType,
        sha256: input.sha256,
      };
    },
    async putRawObject(input) {
      return {
        objectKey: input.objectKey,
        byteSize: input.bytes.length,
        sha256: "0".repeat(64),
      };
    },
    async headObject() {
      return null;
    },
    ...overrides,
  };
}

describe("R2 media config and modes", () => {
  it("defaults storage and delivery to turso (off)", () => {
    expect(mediaStorageMode({})).toBe("turso");
    expect(mediaDeliveryMode({})).toBe("turso");
    expect(mediaStorageMode({ MEDIA_STORAGE_MODE: "bogus" })).toBe("turso");
    expect(mediaStorageMode({ MEDIA_STORAGE_MODE: "dual" })).toBe("dual");
    expect(mediaDeliveryMode({ MEDIA_DELIVERY_MODE: "r2" })).toBe("r2");
  });

  it("requires complete credentials and an https public base", () => {
    expect(r2ConfigFromEnv({})).toBeNull();
    expect(
      r2ConfigFromEnv({
        R2_ACCOUNT_ID: "acct",
        R2_ACCESS_KEY_ID: "key",
        R2_SECRET_ACCESS_KEY: "secret",
        R2_PUBLIC_BASE_URL: "http://media.example.com",
      }),
    ).toBeNull();
    const config = r2ConfigFromEnv({
      R2_ACCOUNT_ID: "acct",
      R2_ACCESS_KEY_ID: "key",
      R2_SECRET_ACCESS_KEY: "secret",
    });
    expect(config?.bucket).toBe("recruitmentalert-media");
    expect(config?.publicBaseUrl).toBe("https://media.recruitmentalert.com.ng");
    expect(config?.endpoint).toBe("https://acct.r2.cloudflarestorage.com");
  });

  it("builds content-addressed object keys", () => {
    const sha = "a".repeat(64);
    expect(
      buildR2ObjectKey({ kind: "job-cover", ownerKey: "0064-GA", mimeType: "image/webp", sha256: sha }),
    ).toBe(`job-cover/0064-GA/${sha}.webp`);
    expect(() =>
      buildR2ObjectKey({ kind: "logo", ownerKey: "x", mimeType: "image/png", sha256: "no" }),
    ).toThrow(/SHA-256/);
  });
});

describe("R2 SigV4 HTTP client", () => {
  it("PUTs then HEAD-verifies size, type, and sha metadata without leaking secret", async () => {
    const bytes = Buffer.from(PNG_1X1_B64, "base64");
    const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetchImpl = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (init?.method === "PUT") return new Response(null, { status: 200 });
      return new Response(null, {
        status: 200,
        headers: {
          "content-length": String(bytes.length),
          "content-type": "image/png",
          "x-amz-meta-sha256": sha256,
        },
      });
    });
    const client = new R2MediaHttpClient(
      {
        accountId: "acct",
        accessKeyId: "access-key",
        secretAccessKey: "super-secret-value",
        bucket: "recruitmentalert-media",
        publicBaseUrl: "https://media.recruitmentalert.com.ng",
        endpoint: "https://acct.r2.cloudflarestorage.com",
      },
      { fetchImpl: fetchImpl as typeof fetch, now: () => new Date("2026-12-23T20:00:00Z") },
    );

    const stored = await client.putObject({
      kind: "logo",
      ownerKey: "ncs",
      mimeType: "image/png",
      bytes,
      sha256,
    });

    expect(stored.publicUrl).toBe(
      `https://media.recruitmentalert.com.ng/logo/ncs/${sha256}.png`,
    );
    expect(calls.map((call) => call.init?.method)).toEqual(["PUT", "HEAD"]);
    const putHeaders = calls[0].init?.headers as Record<string, string>;
    expect(putHeaders.Authorization).toContain("AWS4-HMAC-SHA256 Credential=access-key/");
    expect(putHeaders.Authorization).not.toContain("super-secret-value");
    expect(putHeaders["cache-control"]).toContain("immutable");
    expect(putHeaders["x-amz-meta-sha256"]).toBe(sha256);
    // HEAD verification must not accept gzip: compressed content-length on
    // text objects (SVG) would not match the stored byte length.
    const headHeaders = calls[1].init?.headers as Record<string, string>;
    expect(headHeaders["accept-encoding"]).toBe("identity");
  });

  it("refuses upload when bytes do not match metadata sha", async () => {
    const client = new R2MediaHttpClient(
      {
        accountId: "acct",
        accessKeyId: "key",
        secretAccessKey: "secret",
        bucket: "recruitmentalert-media",
        publicBaseUrl: "https://media.recruitmentalert.com.ng",
        endpoint: "https://acct.r2.cloudflarestorage.com",
      },
      { fetchImpl: vi.fn() as unknown as typeof fetch },
    );
    await expect(
      client.putObject({
        kind: "logo",
        ownerKey: "ncs",
        mimeType: "image/png",
        bytes: Buffer.from("x"),
        sha256: "b".repeat(64),
      }),
    ).rejects.toThrow(/does not match/);
  });
});

describe("media adapter R2 modes", () => {
  it("turso mode never calls R2", async () => {
    const db = createClient({ url: ":memory:" });
    const r2 = fakeR2();
    const adapter = new TursoMediaStorageAdapter(db, { storageMode: "turso", r2Client: r2 });
    const asset = await adapter.put({
      kind: "logo",
      ownerKey: "turso-only",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    expect(r2.puts).toHaveLength(0);
    expect(asset.storageProvider).toBe("turso");
    expect(asset.objectKey).toBeNull();
    expect(asset.publicUrl).toBeNull();
  });

  it("dual mode mirrors to R2, records verified object, keeps turso provider", async () => {
    const db = createClient({ url: ":memory:" });
    const r2 = fakeR2();
    const adapter = new TursoMediaStorageAdapter(db, { storageMode: "dual", r2Client: r2 });
    const asset = await adapter.put({
      kind: "job-cover",
      ownerKey: "0064-GA",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    expect(r2.puts).toHaveLength(1);
    expect(asset.storageProvider).toBe("turso");
    expect(asset.objectKey).toContain("job-cover/0064-GA/");
    expect(asset.publicUrl).toContain("https://media.recruitmentalert.com.ng/job-cover/0064-GA/");
    expect(asset.migrationVerifiedAt).toBeTruthy();
    expect(asset.dataBase64).toBe(PNG_1X1_B64);
  });

  it("dual mode R2 failure still returns safely stored turso asset for backfill retry", async () => {
    const db = createClient({ url: ":memory:" });
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r2 = fakeR2({
      async putObject() {
        throw new Error("R2 PUT failed with HTTP 503.");
      },
    });
    const adapter = new TursoMediaStorageAdapter(db, { storageMode: "dual", r2Client: r2 });
    const asset = await adapter.put({
      kind: "blog-cover",
      ownerKey: "dual-fail",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    expect(asset.storageProvider).toBe("turso");
    expect(asset.objectKey).toBeNull();
    expect(asset.dataBase64).toBe(PNG_1X1_B64);
    spy.mockRestore();
  });

  it("r2 mode uploads first and marks provider r2 while retaining rollback bytes", async () => {
    const db = createClient({ url: ":memory:" });
    const r2 = fakeR2();
    const adapter = new TursoMediaStorageAdapter(db, { storageMode: "r2", r2Client: r2 });
    const asset = await adapter.put({
      kind: "logo",
      ownerKey: "r2-first",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    expect(asset.storageProvider).toBe("r2");
    expect(asset.publicUrl).toContain("media.recruitmentalert.com.ng/logo/r2-first/");
    expect(asset.dataBase64).toBe(PNG_1X1_B64);
  });

  it("backfill migrates existing asset and getMeta exposes verified public URL", async () => {
    const db = createClient({ url: ":memory:" });
    const r2 = fakeR2();
    const turso = new TursoMediaStorageAdapter(db, { storageMode: "turso", r2Client: r2 });
    await turso.put({
      kind: "logo",
      ownerKey: "backfill-me",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    const dual = new TursoMediaStorageAdapter(db, { storageMode: "dual", r2Client: r2 });
    const migrated = await dual.migrateExistingToR2("logo", "backfill-me");
    expect(migrated.publicUrl).toContain("/logo/backfill-me/");
    expect(migrated.migrationVerifiedAt).toBeTruthy();
    const meta = await dual.getMeta("logo", "backfill-me");
    expect(meta?.publicUrl).toBe(migrated.publicUrl);
    expect(meta?.byteSize).toBe(Buffer.from(PNG_1X1_B64, "base64").length);
  });

  it("backfill repairs wrong byte-size metadata from stored bytes but still refuses recorded SHA mismatch", async () => {
    const db = createClient({ url: ":memory:" });
    const r2 = fakeR2();
    const turso = new TursoMediaStorageAdapter(db, { storageMode: "turso", r2Client: r2 });
    await turso.put({
      kind: "blog-cover",
      ownerKey: "legacy-svg-wrapper",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    const actualBytes = Buffer.from(PNG_1X1_B64, "base64");
    const actualSha = crypto.createHash("sha256").update(actualBytes).digest("hex");
    // Legacy row: byte_size held a different (served) size and sha was absent.
    await db.execute({
      sql: "UPDATE media_assets SET byte_size = ?, sha256 = NULL WHERE kind = ? AND owner_key = ?",
      args: [actualBytes.length + 5000, "blog-cover", "legacy-svg-wrapper"],
    });
    const dual = new TursoMediaStorageAdapter(db, { storageMode: "dual", r2Client: r2 });
    const migrated = await dual.migrateExistingToR2("blog-cover", "legacy-svg-wrapper");
    expect(migrated.byteSize).toBe(actualBytes.length);
    expect(migrated.sha256).toBe(actualSha);
    expect(migrated.migrationVerifiedAt).toBeTruthy();

    await turso.put({
      kind: "blog-cover",
      ownerKey: "sha-mismatch",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
    });
    await db.execute({
      sql: "UPDATE media_assets SET sha256 = ? WHERE kind = ? AND owner_key = ?",
      args: ["0".repeat(64), "blog-cover", "sha-mismatch"],
    });
    const putsBefore = r2.puts.length;
    await expect(dual.migrateExistingToR2("blog-cover", "sha-mismatch")).rejects.toThrow(
      /SHA-256 metadata mismatch/,
    );
    expect(r2.puts).toHaveLength(putsBefore);
  });

  it("ensureSchema fast path: second cold instance runs one marker SELECT, no DDL", async () => {
    const db = createClient({ url: ":memory:" });
    const first = new TursoMediaStorageAdapter(db, { storageMode: "turso", r2Client: null });
    await first.ensureSchema();
    const marker = await db.execute({
      sql: "SELECT name FROM content_migrations WHERE name = ? LIMIT 1",
      args: [MEDIA_SCHEMA_MARKER],
    });
    expect(marker.rows.length).toBe(1);

    const sqls: string[] = [];
    const counting = {
      execute: async (arg: any) => {
        sqls.push(typeof arg === "string" ? arg : String(arg.sql));
        return db.execute(arg);
      },
      batch: db.batch.bind(db),
      transaction: db.transaction.bind(db),
    };
    const second = new TursoMediaStorageAdapter(counting as any, {
      storageMode: "turso",
      r2Client: null,
    });
    await second.ensureSchema();
    expect(sqls).toHaveLength(1);
    expect(sqls[0]).toContain("content_migrations");
    expect(sqls[0]).not.toMatch(/CREATE|PRAGMA|ALTER/i);
  });
});
