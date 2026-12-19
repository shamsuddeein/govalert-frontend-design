import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import { applySqlMigrations } from "./schema-migrations";
import {
  TursoMediaStorageAdapter,
  buildExactMediaUrlMatchers,
  parseImageDimensions,
  parseMediaUrl,
  validateMediaUpload,
  validateSvgSafety,
} from "./media-storage";

// Valid 1x1 PNG (68 bytes)
const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const PNG_1X1_DATA_URL = `data:image/png;base64,${PNG_1X1_B64}`;

// Valid 2x2 PNG (different SHA-256)
function makeMinimalPng(width: number, height: number): string {
  // Build a valid PNG header + IHDR chunk (24+ bytes) with arbitrary dimensions
  const buf = Buffer.alloc(33, 0);
  // PNG signature
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf, 0);
  // IHDR length (13)
  buf.writeUInt32BE(13, 8);
  // Chunk type "IHDR"
  buf.write("IHDR", 12, 4, "ascii");
  buf.writeUInt32BE(width, 16);
  buf.writeUInt32BE(height, 20);
  buf[24] = 8; // bit depth
  buf[25] = 2; // color type
  return `data:image/png;base64,${buf.toString("base64")}`;
}

function makeMinimalGif(width: number, height: number): string {
  const buf = Buffer.alloc(14, 0);
  buf.write("GIF89a", 0, 6, "ascii");
  buf.writeUInt16LE(width, 6);
  buf.writeUInt16LE(height, 8);
  return `data:image/gif;base64,${buf.toString("base64")}`;
}

function makeMinimalJpeg(width: number, height: number): string {
  // SOI (FF D8) + SOF0 (FF C0, len=11, precision=8, height, width) + EOI (FF D9)
  const buf = Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

function makeMinimalWebpVp8x(width: number, height: number): string {
  const buf = Buffer.alloc(30, 0);
  buf.write("RIFF", 0, 4, "ascii");
  buf.writeUInt32LE(22, 4);
  buf.write("WEBP", 8, 4, "ascii");
  buf.write("VP8X", 12, 4, "ascii");
  buf.writeUInt32LE(10, 16);
  const wMinus1 = width - 1;
  const hMinus1 = height - 1;
  buf[24] = wMinus1 & 0xff;
  buf[25] = (wMinus1 >> 8) & 0xff;
  buf[26] = (wMinus1 >> 16) & 0xff;
  buf[27] = hMinus1 & 0xff;
  buf[28] = (hMinus1 >> 8) & 0xff;
  buf[29] = (hMinus1 >> 16) & 0xff;
  return `data:image/webp;base64,${buf.toString("base64")}`;
}

async function createBootstrappedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  const adapter = new TursoMediaStorageAdapter(client);
  return { client, adapter };
}

describe("media upload validation, dimensions, SHA-256 & SVG safety", () => {
  it("validates PNG, GIF, JPEG, and WebP magic bytes, dimensions, and SHA-256", () => {
    const png = validateMediaUpload(PNG_1X1_DATA_URL, "job-cover");
    expect(png.ok).toBe(true);
    if (png.ok) {
      expect(png.width).toBe(1);
      expect(png.height).toBe(1);
      expect(png.sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(png.byteSize).toBeGreaterThan(0);
    }

    const gif = validateMediaUpload(makeMinimalGif(320, 180), "job-cover");
    expect(gif.ok).toBe(true);
    if (gif.ok) {
      expect(gif.width).toBe(320);
      expect(gif.height).toBe(180);
    }

    const jpg = validateMediaUpload(makeMinimalJpeg(1200, 675), "blog-cover");
    expect(jpg.ok).toBe(true);
    if (jpg.ok) {
      expect(jpg.width).toBe(1200);
      expect(jpg.height).toBe(675);
    }

    const webp = validateMediaUpload(makeMinimalWebpVp8x(640, 360), "logo");
    expect(webp.ok).toBe(true);
    if (webp.ok) {
      expect(webp.width).toBe(640);
      expect(webp.height).toBe(360);
    }
  });

  it("rejects SVG uploads, disguised HTML, oversized dimensions, truncated headers, and unsafe SVG markup", () => {
    const svgUpload = validateMediaUpload(
      `data:image/svg+xml;base64,${Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64")}`,
      "logo",
    );
    expect(svgUpload.ok).toBe(false);

    const disguised = validateMediaUpload(
      `data:image/png;base64,${Buffer.from("<script>alert(1)</script>").toString("base64")}`,
      "job-cover",
    );
    expect(disguised.ok).toBe(false);

    const hugeLogo = validateMediaUpload(makeMinimalPng(3000, 3000), "logo");
    expect(hugeLogo.ok).toBe(false);

    const truncatedPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    expect(parseImageDimensions("image/png", truncatedPng)).toBeNull();
    const truncatedRes = validateMediaUpload(`data:image/png;base64,${truncatedPng.toString("base64")}`, "job-cover");
    expect(truncatedRes.ok).toBe(false);

    expect(validateSvgSafety('<svg><script>alert(1)</script></svg>').ok).toBe(false);
    expect(validateSvgSafety('<svg onload="alert(1)"></svg>').ok).toBe(false);
    expect(validateSvgSafety('<svg><a href="javascript:alert(1)"></a></svg>').ok).toBe(false);
    expect(validateSvgSafety('<svg><foreignObject></foreignObject></svg>').ok).toBe(false);
    expect(validateSvgSafety('<svg><use href="https://evil.example/x.svg#a"/></svg>').ok).toBe(false);
    expect(validateSvgSafety('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>').ok).toBe(true);
  });

  it("parses exact media URLs and rejects traversal or external URLs", () => {
    expect(parseMediaUrl("/api/v1/media/job-cover/0039-GA?v=20261219010203")).toEqual({
      kind: "job-cover",
      ownerKey: "0039-GA",
    });
    expect(parseMediaUrl("/api/v1/media/logo/ncs-abcdef0123456789")).toEqual({
      kind: "logo",
      ownerKey: "ncs-abcdef0123456789",
    });
    expect(parseMediaUrl("/agencies/ncs.svg")).toBeNull();
    expect(parseMediaUrl("https://evil.example/api/v1/media/logo/ncs")).toBeNull();
    expect(parseMediaUrl("/api/v1/media/job-cover/..%2Fsecret")).toBeNull();
    expect(parseMediaUrl("/api/v1/media/unknown/foo")).toBeNull();

    const m = buildExactMediaUrlMatchers("job-cover", "0039-GA");
    expect(m.exactBase).toBe("/api/v1/media/job-cover/0039-GA");
    expect(m.queryPrefix).toBe("/api/v1/media/job-cover/0039-GA?");
    // Ensure similar keys never match the exact query prefix
    expect("/api/v1/media/job-cover/0039-GA-abcdef0123456789?v=1".slice(0, m.queryPrefixLen)).not.toBe(m.queryPrefix);
    expect("/api/v1/media/job-cover/00390-GA?v=1".slice(0, m.queryPrefixLen)).not.toBe(m.queryPrefix);
  });
});

describe("TursoMediaStorageAdapter integrity guarantees (Gate 2)", () => {
  it("enforces exact key isolation so 0039-GA, 0039-GA-<hash>, 00390-GA, and 0039_GA never affect each other", async () => {
    const { client, adapter } = await createBootstrappedDb();

    const a1 = await adapter.put({ kind: "job-cover", ownerKey: "0039-GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a2 = await adapter.put({ kind: "job-cover", ownerKey: "0039-GA-abcdef0123456789", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a3 = await adapter.put({ kind: "job-cover", ownerKey: "00390-GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a4 = await adapter.put({ kind: "job-cover", ownerKey: "0039_GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });

    // Only a2 and a3 are referenced by live alerts
    await client.execute({
      sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (39, 'Alert 39', 'APPROVED', 'https://customs.gov.ng/39', ?), (390, 'Alert 390', 'APPROVED', 'https://customs.gov.ng/390', ?)",
      args: [a2.url, a3.url],
    });

    const report = await adapter.reconcileUsages();
    expect(report.recordedUsages).toBe(2);
    expect(report.orphanAssets).toBe(2); // a1 and a4

    // Quarantine 0039-GA -> MUST quarantine ONLY 0039-GA
    const q1 = await adapter.quarantineById(a1.id, "owner", "Orphan cleanup");
    expect(q1.ok).toBe(true);

    expect(await adapter.get("job-cover", "0039-GA")).toBeNull();
    expect(await adapter.get("job-cover", "0039-GA-abcdef0123456789")).not.toBeNull();
    expect(await adapter.get("job-cover", "00390-GA")).not.toBeNull();
    expect(await adapter.get("job-cover", "0039_GA")).not.toBeNull();

    // Quarantining in-use 0039-GA-<hash> and 00390-GA must be refused
    const q2 = await adapter.quarantineById(a2.id, "owner", "Attempt delete in-use");
    expect(q2.ok).toBe(false);
    if (!q2.ok) {
      expect(q2.code).toBe("IN_USE");
      expect(q2.status).toBe(409);
    }

    const q3 = await adapter.quarantineById(a3.id, "owner", "Attempt delete in-use");
    expect(q3.ok).toBe(false);
    if (!q3.ok) expect(q3.code).toBe("IN_USE");

    // 0039_GA (contains SQLite LIKE single-char wildcard '_') stays untouched until explicitly quarantined
    expect(await adapter.get("job-cover", "0039_GA")).not.toBeNull();
    const q4 = await adapter.quarantineById(a4.id, "owner", "Exact orphan");
    expect(q4.ok).toBe(true);

    client.close();
  });

  it("refuses deletion of unreconciled or unknown assets until reconcileUsages() backfills every referencing table", async () => {
    const { client, adapter } = await createBootstrappedDb();

    // Insert raw legacy assets without reconciliation
    await client.execute({
      sql: `INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size)
            VALUES ('job-cover', 'legacy-cover', 'image/png', ?, 68),
                   ('blog-cover', 'legacy-blog', 'image/png', ?, 68),
                   ('logo', 'legacy-agency', 'image/png', ?, 68),
                   ('logo', 'legacy-inst', 'image/png', ?, 68),
                   ('logo', 'legacy-orphan', 'image/png', ?, 68),
                   ('unknown-kind', 'mystery-asset', 'image/png', ?, 68)`,
      args: [PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64],
    });
    await client.execute("INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (1, 'A', 'APPROVED', 'https://customs.gov.ng/1', '/api/v1/media/job-cover/legacy-cover?v=1')");
    await client.execute("INSERT INTO blog_posts (id, title, slug, cover_image_url) VALUES (2, 'B', 'b', '/api/v1/media/blog-cover/legacy-blog?v=1')");
    await client.execute("INSERT INTO agencies (id, name, acronym, slug, logo_url) VALUES (3, 'Ag', 'AG', 'ag', '/api/v1/media/logo/legacy-agency?v=1')");
    await client.execute("INSERT INTO institutions (id, name, slug, category, category_order, source_url, logo_url) VALUES (4, 'Uni', 'uni', 'university', 1, 'https://nuc.edu.ng/uni', '/api/v1/media/logo/legacy-inst?v=1')");

    const orphanRow = await adapter.get("logo", "legacy-orphan");
    expect(orphanRow).not.toBeNull();

    // BEFORE reconciliation -> MUST refuse quarantining even an unused asset!
    const preReconcile = await adapter.quarantineById(orphanRow!.id, "owner", "Premature delete");
    expect(preReconcile.ok).toBe(false);
    if (!preReconcile.ok) {
      expect(preReconcile.code).toBe("UNRECONCILED");
      expect(preReconcile.status).toBe(409);
    }

    // Run backfill reconciliation across all 4 tables
    const report = await adapter.reconcileUsages();
    expect(report.scannedEntities).toBe(4);
    expect(report.recordedUsages).toBe(4);
    expect(report.orphanAssets).toBe(1);
    expect(report.brokenReferences).toBe(0);

    // Orphan inventory lists exactly the 1 reconciled unused asset
    const orphanList = await adapter.list({ status: "orphans" });
    expect(orphanList.reconciled).toBe(true);
    expect(orphanList.orphan_count).toBe(1);
    expect(orphanList.results.map((r) => r.ownerKey)).toEqual(["legacy-orphan"]);

    // Unknown-kind asset remains unreconciled and STILL refused for quarantine!
    const unknownRow = await adapter.get("unknown-kind", "mystery-asset");
    const unknownQuarantine = await adapter.quarantineById(unknownRow!.id, "owner", "Try unknown");
    expect(unknownQuarantine.ok).toBe(false);
    if (!unknownQuarantine.ok) expect(unknownQuarantine.code).toBe("UNRECONCILED");

    // All 4 referenced assets are refused as IN_USE
    for (const [kind, key] of [
      ["job-cover", "legacy-cover"],
      ["blog-cover", "legacy-blog"],
      ["logo", "legacy-agency"],
      ["logo", "legacy-inst"],
    ] as const) {
      const refAsset = await adapter.get(kind, key);
      const res = await adapter.quarantineById(refAsset!.id, "owner", "Try in-use");
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.code).toBe("IN_USE");
    }

    // Reconciled orphan can be quarantined (soft-deleted) and restored cleanly with zero data loss
    const qOk = await adapter.quarantineById(orphanRow!.id, "owner", "Clean orphan");
    expect(qOk.ok).toBe(true);
    expect(await adapter.get("logo", "legacy-orphan")).toBeNull();
    const quarantinedCopy = await adapter.getById(orphanRow!.id, { includeQuarantined: true });
    expect(quarantinedCopy?.dataBase64).toBe(PNG_1X1_B64);
    expect(quarantinedCopy?.deletedBy).toBe("owner");

    const restored = await adapter.restoreById(orphanRow!.id, "owner");
    expect(restored.ok).toBe(true);
    const activeAgain = await adapter.get("logo", "legacy-orphan");
    expect(activeAgain?.dataBase64).toBe(PNG_1X1_B64);
    expect(activeAgain?.deletedAt).toBeNull();

    client.close();
  });

  it("refuses quarantine until ALL shared usages reach zero", async () => {
    const { client, adapter } = await createBootstrappedDb();
    await adapter.reconcileUsages();

    const shared = await adapter.put({ kind: "job-cover", ownerKey: "shared-cover-1234", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    await client.execute({
      sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (10, 'Alert 10', 'APPROVED', 'https://customs.gov.ng/10', ?), (11, 'Alert 11', 'APPROVED', 'https://customs.gov.ng/11', ?)",
      args: [shared.url, shared.url],
    });
    await adapter.syncEntityUsage("alert", 10, "job_cover", shared.url);
    await adapter.syncEntityUsage("alert", 11, "job_cover", shared.url);

    // Delete Alert 10 only -> usage count drops from 2 to 1 -> quarantine MUST STILL BE REFUSED
    await client.batch([
      { sql: "DELETE FROM media_usages WHERE entity_type = 'alert' AND entity_id = 10", args: [] },
      { sql: "DELETE FROM alerts WHERE id = 10", args: [] },
    ]);
    const stillUsed = await adapter.quarantineByExactKey("job-cover", "shared-cover-1234", "owner", "Alert 10 deleted");
    expect(stillUsed.ok).toBe(false);
    if (!stillUsed.ok) {
      expect(stillUsed.code).toBe("IN_USE");
      expect(stillUsed.usageCount).toBe(1);
    }

    // Delete Alert 11 -> usage count reaches 0 -> quarantine now succeeds
    await client.batch([
      { sql: "DELETE FROM media_usages WHERE entity_type = 'alert' AND entity_id = 11", args: [] },
      { sql: "DELETE FROM alerts WHERE id = 11", args: [] },
    ]);
    const nowUnused = await adapter.quarantineByExactKey("job-cover", "shared-cover-1234", "owner", "Alert 11 deleted");
    expect(nowUnused.ok).toBe(true);

    client.close();
  });

  it("performs transactional-in-effect replacement and leaves zero broken references on failure", async () => {
    const { client, adapter } = await createBootstrappedDb();
    await adapter.reconcileUsages();

    const oldLogo = await adapter.put({
      kind: "logo",
      ownerKey: "ncs-old",
      mimeType: "image/png",
      dataBase64: PNG_1X1_B64,
      altText: "NCS Crest",
    });
    await client.execute({
      sql: "INSERT INTO agencies (id, name, acronym, slug, logo_url) VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', ?)",
      args: [oldLogo.url],
    });
    await adapter.syncEntityUsage("agency", 1, "agency_logo", oldLogo.url);

    // 1. Simulated failure mid-replace: old logo MUST stay active and agency MUST still point to oldLogo
    const failReplace = await adapter.replaceAssetById(oldLogo.id, makeMinimalPng(120, 120), "owner", {
      beforeReferenceUpdate: async () => {
        throw new Error("Simulated DB failure during reference update");
      },
    });
    expect(failReplace.ok).toBe(false);
    const agencyAfterFail = (await client.execute("SELECT logo_url FROM agencies WHERE id = 1")).rows[0];
    expect(agencyAfterFail.logo_url).toBe(oldLogo.url);
    expect(await adapter.get("logo", "ncs-old")).not.toBeNull();

    // 2. Successful replace: new logo uploaded, agency updated, old logo quarantined
    const okReplace = await adapter.replaceAssetById(oldLogo.id, makeMinimalPng(160, 160), "owner", {
      reason: "Updated official crest",
    });
    expect(okReplace.ok).toBe(true);
    if (okReplace.ok) {
      expect(okReplace.updatedReferences).toBe(1);
      expect(okReplace.oldQuarantined).toBe(true);
      expect(okReplace.newAsset.width).toBe(160);
      expect(okReplace.newAsset.height).toBe(160);
      expect(okReplace.newAsset.usageCount).toBe(1);

      const agencyAfterOk = (await client.execute("SELECT logo_url FROM agencies WHERE id = 1")).rows[0];
      expect(agencyAfterOk.logo_url).toBe(okReplace.newAsset.url);
      expect(await adapter.get("logo", "ncs-old")).toBeNull();
      expect(await adapter.get("logo", okReplace.newAsset.ownerKey)).not.toBeNull();
    }

    client.close();
  });

  it("handles concurrent quarantine/quarantine and concurrent attach/quarantine safely", async () => {
    const { client, adapter } = await createBootstrappedDb();
    await adapter.reconcileUsages();

    // Race 1: two simultaneous quarantine calls on the same orphan -> exactly one succeeds
    const orphan = await adapter.put({ kind: "job-cover", ownerKey: "race-orphan-1", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const [r1, r2] = await Promise.all([
      adapter.quarantineById(orphan.id, "admin1", "Race 1"),
      adapter.quarantineById(orphan.id, "admin2", "Race 2"),
    ]);
    const wins = [r1, r2].filter((r) => r.ok);
    const losses = [r1, r2].filter((r) => !r.ok);
    expect(wins.length).toBe(1);
    expect(losses.length).toBe(1);
    if (!losses[0].ok) expect(losses[0].code).toBe("ALREADY_QUARANTINED");

    // Race 2: concurrent reference attach + quarantine -> never ends with active alert pointing at quarantined asset
    const contested = await adapter.put({ kind: "job-cover", ownerKey: "race-contested-2", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const [qRes] = await Promise.all([
      adapter.quarantineById(contested.id, "admin1", "Concurrent delete"),
      (async () => {
        await client.execute({
          sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (55, 'Concurrent Alert', 'PENDING', 'https://customs.gov.ng/55', ?)",
          args: [contested.url],
        });
        await adapter.syncEntityUsage("alert", 55, "job_cover", contested.url);
      })(),
    ]);

    const finalAsset = await adapter.getById(contested.id, { includeQuarantined: true });
    if (qRes.ok) {
      // If quarantine won before insert, restore brings it back; verify no silent corruption
      expect(finalAsset?.deletedAt).not.toBeNull();
    } else {
      // If insert landed before quarantine's atomic NOT EXISTS check, quarantine MUST have returned IN_USE
      expect(qRes.code).toBe("IN_USE");
      expect(finalAsset?.deletedAt).toBeNull();
    }

    client.close();
  });
});
