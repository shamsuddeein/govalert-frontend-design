import { describe, it, expect } from "vitest";
import { createClient } from "@libsql/client";
import zlib from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rm } from "node:fs/promises";
import { Worker } from "node:worker_threads";
import { applySqlMigrations } from "./schema-migrations";
import {
  MediaKeyConflictError,
  MediaValidationError,
  ReconciliationSchemaError,
  TursoMediaStorageAdapter,
  buildEntityUsageSyncStatements,
  buildExactMediaUrlMatchers,
  extractAllMediaRefsFromText,
  parseImageDimensions,
  parseMediaUrl,
  replaceExactMediaRefsInText,
  validateMediaUpload,
  validateSvgSafety,
} from "./media-storage";

// Valid 1x1 RGBA PNG (70 bytes, real IHDR + IDAT + IEND with valid CRC-32 checksums)
const PNG_1X1_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const PNG_1X1_DATA_URL = `data:image/png;base64,${PNG_1X1_B64}`;

// Pure-Node CRC-32 to build REAL, fully decodable PNGs of arbitrary dimensions/color for tests
const TEST_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function testCrc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = TEST_CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(testCrc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function makeRealValidPngBuffer(width: number, height: number, fillByte = 0x7f): Buffer {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Raw scanlines: 1 filter byte (0) + width * 3 RGB bytes per row
  const rowLen = 1 + width * 3;
  const raw = Buffer.alloc(height * rowLen, fillByte);
  for (let y = 0; y < height; y += 1) raw[y * rowLen] = 0;
  const idatData = zlib.deflateSync(raw);

  return Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", idatData),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function makeRealValidPngDataUrl(width: number, height: number, fillByte = 0x7f): string {
  return `data:image/png;base64,${makeRealValidPngBuffer(width, height, fillByte).toString("base64")}`;
}

function makeRealValidGifDataUrl(width: number, height: number): string {
  const header = Buffer.alloc(13, 0);
  header.write("GIF89a", 0, 6, "ascii");
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0x80; // 2-entry GCT
  const gct = Buffer.from([0x00, 0x00, 0x00, 0xff, 0xff, 0xff]);
  const imgDesc = Buffer.alloc(10, 0);
  imgDesc[0] = 0x2c;
  imgDesc.writeUInt16LE(width, 5);
  imgDesc.writeUInt16LE(height, 7);
  // LZW min code size = 2, 1 sub-block of 2 bytes, terminator 0x00, trailer 0x3b
  const lzwAndTrailer = Buffer.from([0x02, 0x02, 0x4c, 0x01, 0x00, 0x3b]);
  return `data:image/gif;base64,${Buffer.concat([header, gct, imgDesc, lzwAndTrailer]).toString("base64")}`;
}

function makeRealValidJpegDataUrl(width: number, height: number): string {
  // SOI + SOF0 (precision=8, height, width, 1 component) + SOS + non-empty scan data + EOI
  const buf = Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x0b, 0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x01, 0x01, 0x11, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    0x7f, 0x00, 0xaa, 0x55,
    0xff, 0xd9,
  ]);
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

function makeRealValidWebpDataUrl(width: number, height: number): string {
  // Valid RIFF WEBP with VP8L lossless bitstream chunk
  const vp8lPayload = Buffer.alloc(10, 0);
  vp8lPayload[0] = 0x2f; // VP8L signature
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  vp8lPayload.writeUInt32LE(bits >>> 0, 1);
  vp8lPayload[5] = 0x10;
  const vp8lChunk = Buffer.concat([
    Buffer.from("VP8L", "ascii"),
    Buffer.from([vp8lPayload.length, 0, 0, 0]),
    vp8lPayload,
  ]);
  const riffSize = 4 + vp8lChunk.length;
  const riffHeader = Buffer.alloc(12);
  riffHeader.write("RIFF", 0, 4, "ascii");
  riffHeader.writeUInt32LE(riffSize, 4);
  riffHeader.write("WEBP", 8, 4, "ascii");
  return `data:image/webp;base64,${Buffer.concat([riffHeader, vp8lChunk]).toString("base64")}`;
}

async function createBootstrappedDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  const adapter = new TursoMediaStorageAdapter(client);
  return { client, adapter };
}

describe("media upload validation, full decoding, SHA-256 & SVG bypass corpus", () => {
  it("decodes and validates real PNG, GIF, JPEG, and WebP images with exact dimensions and SHA-256", () => {
    const png1 = validateMediaUpload(PNG_1X1_DATA_URL, "job-cover");
    expect(png1.ok).toBe(true);
    if (png1.ok) {
      expect(png1.width).toBe(1);
      expect(png1.height).toBe(1);
      expect(png1.sha256).toMatch(/^[a-f0-9]{64}$/);
    }

    const pngReal = validateMediaUpload(makeRealValidPngDataUrl(64, 48, 0x33), "job-cover");
    expect(pngReal.ok).toBe(true);
    if (pngReal.ok) {
      expect(pngReal.width).toBe(64);
      expect(pngReal.height).toBe(48);
    }

    const gif = validateMediaUpload(makeRealValidGifDataUrl(120, 80), "job-cover");
    expect(gif.ok).toBe(true);
    if (gif.ok) {
      expect(gif.width).toBe(120);
      expect(gif.height).toBe(80);
    }

    const jpg = validateMediaUpload(makeRealValidJpegDataUrl(1200, 675), "blog-cover");
    expect(jpg.ok).toBe(true);
    if (jpg.ok) {
      expect(jpg.width).toBe(1200);
      expect(jpg.height).toBe(675);
    }

    const webp = validateMediaUpload(makeRealValidWebpDataUrl(640, 360), "logo");
    expect(webp.ok).toBe(true);
    if (webp.ok) {
      expect(webp.width).toBe(640);
      expect(webp.height).toBe(360);
    }
  });

  it("rejects header-only fake PNGs, corrupted CRCs, truncated JPEGs/GIFs/WebPs, and oversized images", () => {
    // 33-byte fake PNG header without IDAT/IEND or valid CRC MUST FAIL
    const fakeHeaderPng = Buffer.alloc(33, 0);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(fakeHeaderPng, 0);
    fakeHeaderPng.writeUInt32BE(13, 8);
    fakeHeaderPng.write("IHDR", 12, 4, "ascii");
    fakeHeaderPng.writeUInt32BE(100, 16);
    fakeHeaderPng.writeUInt32BE(100, 20);
    expect(parseImageDimensions("image/png", fakeHeaderPng)).toBeNull();
    expect(validateMediaUpload(`data:image/png;base64,${fakeHeaderPng.toString("base64")}`, "job-cover").ok).toBe(false);

    // Corrupted CRC on a real PNG MUST FAIL
    const badCrcPng = makeRealValidPngBuffer(8, 8);
    badCrcPng[badCrcPng.length - 1] ^= 0xff;
    expect(validateMediaUpload(`data:image/png;base64,${badCrcPng.toString("base64")}`, "job-cover").ok).toBe(false);

    // Header-only JPEG (SOI + SOF0 + EOI, no SOS scan data) MUST FAIL
    const headerOnlyJpg = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x10, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
    expect(validateMediaUpload(`data:image/jpeg;base64,${headerOnlyJpg.toString("base64")}`, "job-cover").ok).toBe(false);

    // Header-only GIF (no image descriptor / trailer) MUST FAIL
    const headerOnlyGif = Buffer.alloc(14, 0);
    headerOnlyGif.write("GIF89a", 0, 6, "ascii");
    headerOnlyGif.writeUInt16LE(10, 6);
    headerOnlyGif.writeUInt16LE(10, 8);
    expect(validateMediaUpload(`data:image/gif;base64,${headerOnlyGif.toString("base64")}`, "job-cover").ok).toBe(false);

    // WebP with mismatched RIFF length MUST FAIL
    const badWebp = Buffer.from(makeRealValidWebpDataUrl(10, 10).split(",")[1], "base64");
    badWebp.writeUInt32LE(9999, 4);
    expect(validateMediaUpload(`data:image/webp;base64,${badWebp.toString("base64")}`, "job-cover").ok).toBe(false);

    // Oversized logo dimension (> 2048 px) MUST FAIL
    expect(validateMediaUpload(makeRealValidJpegDataUrl(2500, 100), "logo").ok).toBe(false);
  });

  it("blocks SVG bypass corpus payloads while allowing safe static SVG wrappers", () => {
    const bypassCorpus = [
      '<svg><ScRiPt>alert(1)</ScRiPt></svg>',
      '<svg><a href="java&#x73;cript:alert(1)">x</a></svg>',
      '<svg><a href="java&#10;script:alert(1)">x</a></svg>',
      '<svg><a href="javascript&colon;alert(1)">x</a></svg>',
      '<svg onload="alert(1)"></svg>',
      '<svg><rect onpointerenter="alert(1)"/></svg>',
      '<svg><animate attributeName="href" values="javascript:alert(1)"/></svg>',
      '<svg><set attributeName="onmouseover" to="alert(1)"/></svg>',
      '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>',
      '<svg><foreignObject><body xmlns="http://www.w3.org/1999/xhtml"><img src=x onerror=alert(1)></body></foreignObject></svg>',
      '<svg><style>@import url("https://evil.example/a.css");</style></svg>',
      '<svg><rect style="fill:url(https://evil.example/x.svg#p)"/></svg>',
      '<svg><use href="https://evil.example/x.svg#a"/></svg>',
      '<svg><image href="data:text/html;base64,PHNjcmlwdD4="/></svg>',
      '<svg><scr<!--comment-->ipt>alert(1)</script></svg>',
    ];
    for (const payload of bypassCorpus) {
      expect(validateSvgSafety(payload).ok, `Expected rejection for: ${payload}`).toBe(false);
    }

    const safeSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><image href="data:image/png;base64,${PNG_1X1_B64}" width="100" height="100"/></svg>`;
    expect(validateSvgSafety(safeSvg).ok).toBe(true);
  });

  it("parses relative, same-site absolute, query, fragment, and embedded content URLs while rejecting external/traversal paths", () => {
    expect(parseMediaUrl("/api/v1/media/job-cover/0039-GA?v=20261219010203#top")).toEqual({
      kind: "job-cover",
      ownerKey: "0039-GA",
    });
    expect(parseMediaUrl("https://www.recruitmentalert.com.ng/api/v1/media/blog-cover/my-post?v=1#hero")).toEqual({
      kind: "blog-cover",
      ownerKey: "my-post",
    });
    expect(parseMediaUrl("https://recruitmentalert.com.ng/api/v1/media/logo/ncs-1234")).toEqual({
      kind: "logo",
      ownerKey: "ncs-1234",
    });
    expect(parseMediaUrl("https://evil.example/api/v1/media/logo/ncs")).toBeNull();
    expect(parseMediaUrl("/api/v1/media/job-cover/..%2Fsecret")).toBeNull();

    const embedded = extractAllMediaRefsFromText(
      "Intro ![a](/api/v1/media/job-cover/0039-GA?v=1#x) and [b](https://www.recruitmentalert.com.ng/api/v1/media/logo/ncs-crest?v=2) and https://evil.example/api/v1/media/logo/bad",
    );
    expect(embedded.map((r) => `${r.kind}:${r.ownerKey}`)).toEqual([
      "job-cover:0039-GA",
      "logo:ncs-crest",
    ]);

    // Replacing 0039-GA in embedded text must NOT alter 0039-GA-hash or 00390-GA
    const replaced = replaceExactMediaRefsInText(
      "![1](/api/v1/media/job-cover/0039-GA?v=1#a) ![2](/api/v1/media/job-cover/0039-GA-abcdef0123456789?v=1) ![3](/api/v1/media/job-cover/00390-GA?v=1)",
      "job-cover",
      "0039-GA",
      "/api/v1/media/job-cover/0039-GA-newkey?v=9",
    );
    expect(replaced.changed).toBe(true);
    expect(replaced.text).toContain("/api/v1/media/job-cover/0039-GA-newkey?v=9#a");
    expect(replaced.text).toContain("/api/v1/media/job-cover/0039-GA-abcdef0123456789?v=1");
    expect(replaced.text).toContain("/api/v1/media/job-cover/00390-GA?v=1");

    const m = buildExactMediaUrlMatchers("job-cover", "0039-GA");
    expect(m.queryPrefix).toBe("/api/v1/media/job-cover/0039-GA?");
  });
});

describe("TursoMediaStorageAdapter DB invariants, immutability, reconciliation & multi-connection concurrency (Gate 2)", () => {
  it("enforces validation and immutability at put() boundary (never overwrites or silently restores existing keys)", async () => {
    const { client, adapter } = await createBootstrappedDb();
    await adapter.reconcileUsages();

    // Fake PNG rejected directly at put() storage boundary
    await expect(
      adapter.put({
        kind: "job-cover",
        ownerKey: "bad-png",
        mimeType: "image/png",
        dataBase64: Buffer.from("not-a-png").toString("base64"),
      }),
    ).rejects.toThrow(MediaValidationError);

    // SVG rejected at put() without explicit internal legacy migration flag
    await expect(
      adapter.put({
        kind: "logo",
        ownerKey: "svg-attempt",
        mimeType: "image/svg+xml",
        dataBase64: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>").toString("base64"),
      }),
    ).rejects.toThrow(MediaValidationError);

    // Valid put succeeds and computes real width/height/sha256 from bytes
    const first = await adapter.put({
      kind: "job-cover",
      ownerKey: "immutable-key-1",
      mimeType: "image/png",
      dataBase64: makeRealValidPngBuffer(20, 10, 0x11).toString("base64"),
    });
    expect(first.width).toBe(20);
    expect(first.height).toBe(10);

    // Attempting to overwrite same key MUST throw MediaKeyConflictError (409)
    await expect(
      adapter.put({
        kind: "job-cover",
        ownerKey: "immutable-key-1",
        mimeType: "image/png",
        dataBase64: makeRealValidPngBuffer(30, 30, 0x22).toString("base64"),
      }),
    ).rejects.toThrow(MediaKeyConflictError);

    // Quarantine then attempt put() on same key -> MUST NOT silently restore or overwrite!
    const q = await adapter.quarantineById(first.id, "owner", "Quarantine test");
    expect(q.ok).toBe(true);
    await expect(
      adapter.put({
        kind: "job-cover",
        ownerKey: "immutable-key-1",
        mimeType: "image/png",
        dataBase64: makeRealValidPngBuffer(40, 40, 0x33).toString("base64"),
      }),
    ).rejects.toThrow(MediaKeyConflictError);

    // Original quarantined bytes remain untouched
    const stillQuarantined = await adapter.getById(first.id, { includeQuarantined: true });
    expect(stillQuarantined?.deletedAt).not.toBeNull();
    expect(stillQuarantined?.sha256).toBe(first.sha256);

    client.close();
  });

  it("enforces exact key isolation across 0039-GA, 0039-GA-<hash>, 00390-GA, and 0039_GA", async () => {
    const { client, adapter } = await createBootstrappedDb();

    const a1 = await adapter.put({ kind: "job-cover", ownerKey: "0039-GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a2 = await adapter.put({ kind: "job-cover", ownerKey: "0039-GA-abcdef0123456789", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a3 = await adapter.put({ kind: "job-cover", ownerKey: "00390-GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
    const a4 = await adapter.put({ kind: "job-cover", ownerKey: "0039_GA", mimeType: "image/png", dataBase64: PNG_1X1_B64 });

    await client.execute({
      sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (39, 'Alert 39', 'APPROVED', 'https://customs.gov.ng/39', ?), (390, 'Alert 390', 'APPROVED', 'https://customs.gov.ng/390', ?)",
      args: [a2.url, a3.url],
    });

    const report = await adapter.reconcileUsages();
    expect(report.recordedUsages).toBe(2);
    expect(report.orphanAssets).toBe(2);

    const q1 = await adapter.quarantineById(a1.id, "owner", "Orphan cleanup");
    expect(q1.ok).toBe(true);

    expect(await adapter.get("job-cover", "0039-GA")).toBeNull();
    expect(await adapter.get("job-cover", "0039-GA-abcdef0123456789")).not.toBeNull();
    expect(await adapter.get("job-cover", "00390-GA")).not.toBeNull();
    expect(await adapter.get("job-cover", "0039_GA")).not.toBeNull();

    const q2 = await adapter.quarantineById(a2.id, "owner", "Try in-use");
    expect(q2.ok).toBe(false);
    if (!q2.ok) expect(q2.code).toBe("IN_USE");

    const q3 = await adapter.quarantineById(a3.id, "owner", "Try in-use");
    expect(q3.ok).toBe(false);
    if (!q3.ok) expect(q3.code).toBe("IN_USE");

    client.close();
  });

  it("reconciles absolute same-site URLs, fragments, embedded content refs, and fails closed when schema is incomplete", async () => {
    // Part A: Incomplete schema MUST fail closed and NOT stamp reconciliation marker
    const partialClient = createClient({ url: ":memory:" });
    const partialAdapter = new TursoMediaStorageAdapter(partialClient);
    await partialAdapter.ensureSchema();
    await expect(partialAdapter.reconcileUsages()).rejects.toThrow(ReconciliationSchemaError);
    expect(await partialAdapter.isReconciled()).toBe(false);
    partialClient.close();

    // Part B: Full schema scans all 4 dedicated columns + embedded content + absolute/fragment URLs
    const { client, adapter } = await createBootstrappedDb();

    await client.execute({
      sql: `INSERT INTO media_assets (kind, owner_key, mime_type, data_base64, byte_size)
            VALUES ('job-cover', 'abs-cover', 'image/png', ?, 68),
                   ('blog-cover', 'embedded-blog-img', 'image/png', ?, 68),
                   ('logo', 'embedded-agency-img', 'image/png', ?, 68),
                   ('logo', 'inst-logo', 'image/png', ?, 68),
                   ('logo', 'true-orphan', 'image/png', ?, 68),
                   ('unknown-kind', 'mystery', 'image/png', ?, 68)`,
      args: [PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64, PNG_1X1_B64],
    });
    await client.execute(
      "INSERT INTO alerts (id, title, status, source_url, cover_image_url, description) VALUES (1, 'A', 'APPROVED', 'https://customs.gov.ng/1', 'https://www.recruitmentalert.com.ng/api/v1/media/job-cover/abs-cover?v=1#top', 'See ![pic](https://recruitmentalert.com.ng/api/v1/media/blog-cover/embedded-blog-img?v=2#frag)')",
    );
    await client.execute(
      "INSERT INTO blog_posts (id, title, slug, content, body) VALUES (2, 'B', 'b', 'Check ![crest](/api/v1/media/logo/embedded-agency-img?v=3)', '')",
    );
    await client.execute("INSERT INTO agencies (id, name, acronym, slug, logo_url, description) VALUES (3, 'Ag', 'AG', 'ag', '', 'No logo')");
    await client.execute(
      "INSERT INTO institutions (id, name, slug, category, category_order, source_url, logo_url) VALUES (4, 'Uni', 'uni', 'university', 1, 'https://nuc.edu.ng/uni', '/api/v1/media/logo/inst-logo?v=1')",
    );

    // Pre-reconcile delete refused
    const orphan = await adapter.get("logo", "true-orphan");
    const pre = await adapter.quarantineById(orphan!.id, "owner", "Too early");
    expect(pre.ok).toBe(false);
    if (!pre.ok) expect(pre.code).toBe("UNRECONCILED");

    const report = await adapter.reconcileUsages();
    expect(report.recordedUsages).toBe(4);
    expect(report.orphanAssets).toBe(1);
    expect(report.brokenReferences).toBe(0);

    // Every absolute/embedded reference is protected from quarantine
    for (const [k, key] of [
      ["job-cover", "abs-cover"],
      ["blog-cover", "embedded-blog-img"],
      ["logo", "embedded-agency-img"],
      ["logo", "inst-logo"],
    ] as const) {
      const a = await adapter.get(k, key);
      const q = await adapter.quarantineById(a!.id, "owner", "Try delete referenced");
      expect(q.ok).toBe(false);
      if (!q.ok) expect(q.code).toBe("IN_USE");
    }

    // Usage count computes exact UNION (not max) when same asset is in both media_usages AND unindexed embedded ref
    await client.execute(
      "INSERT INTO agencies (id, name, acronym, slug, logo_url, description) VALUES (5, 'Ag2', 'AG2', 'ag2', '', 'Embedded /api/v1/media/logo/inst-logo?v=9')",
    );
    expect(await adapter.countExactLiveUsages("logo", "inst-logo")).toBe(2);

    // Unknown kind stays refused
    const unk = await adapter.get("unknown-kind", "mystery");
    const qUnk = await adapter.quarantineById(unk!.id, "owner", "Try unknown");
    expect(qUnk.ok).toBe(false);
    if (!qUnk.ok) expect(qUnk.code).toBe("UNRECONCILED");

    client.close();
  });

  it("handles pre-existing deterministic key during replace without overwriting bytes, and rolls back cleanly on failure", async () => {
    const { client, adapter } = await createBootstrappedDb();
    await adapter.reconcileUsages();

    const oldLogo = await adapter.put({
      kind: "logo",
      ownerKey: "ncs-old",
      mimeType: "image/png",
      dataBase64: makeRealValidPngBuffer(16, 16, 0x10).toString("base64"),
      altText: "NCS Crest",
    });

    const newPngUrl = makeRealValidPngDataUrl(24, 24, 0x20);
    const validatedNew = validateMediaUpload(newPngUrl, "logo");
    expect(validatedNew.ok).toBe(true);
    const deterministicCollisionKey = `ncs-old-${validatedNew.ok ? validatedNew.sha256.slice(0, 16) : ""}`;

    // Pre-seed a DIFFERENT asset at the exact deterministic collision key!
    const preExistingOther = await adapter.put({
      kind: "logo",
      ownerKey: deterministicCollisionKey,
      mimeType: "image/png",
      dataBase64: makeRealValidPngBuffer(12, 12, 0x99).toString("base64"),
    });

    await client.execute({
      sql: "INSERT INTO agencies (id, name, acronym, slug, logo_url, description) VALUES (1, 'NCS', 'NCS', 'ncs', ?, ?)",
      args: [oldLogo.url, `Official crest: ${oldLogo.url}`],
    });
    await adapter.syncEntityUsage("agency", 1, "agency_logo", oldLogo.url);

    // 1. Failure injection mid-replace: oldLogo AND preExistingOther MUST remain 100% untouched!
    const failed = await adapter.replaceAssetById(oldLogo.id, newPngUrl, "owner", {
      quarantineOld: true,
      beforeReferenceUpdate: async () => {
        throw new Error("Simulated write failure");
      },
    });
    expect(failed.ok).toBe(false);
    expect((await client.execute("SELECT logo_url FROM agencies WHERE id = 1")).rows[0].logo_url).toBe(oldLogo.url);
    expect((await adapter.get("logo", "ncs-old"))?.sha256).toBe(oldLogo.sha256);
    expect((await adapter.get("logo", deterministicCollisionKey))?.sha256).toBe(preExistingOther.sha256);

    // 2. Replace with quarantineOld: false (editor without media:delete) -> updates dedicated + embedded refs, leaves oldLogo active
    const editorReplace = await adapter.replaceAssetById(oldLogo.id, newPngUrl, "editor_staff", {
      quarantineOld: false,
    });
    expect(editorReplace.ok).toBe(true);
    if (editorReplace.ok) {
      expect(editorReplace.oldQuarantined).toBe(false);
      expect(editorReplace.newAsset.ownerKey).not.toBe(deterministicCollisionKey);
      expect(await adapter.get("logo", "ncs-old")).not.toBeNull();
      expect((await adapter.get("logo", deterministicCollisionKey))?.sha256).toBe(preExistingOther.sha256);
      const agRow = (await client.execute("SELECT logo_url, description FROM agencies WHERE id = 1")).rows[0];
      expect(agRow.logo_url).toBe(editorReplace.newAsset.url);
      expect(String(agRow.description)).toContain(editorReplace.newAsset.url);
    }

    // 3. Admin with media:delete can now quarantine the unreferenced oldLogo and restore it
    const qOld = await adapter.quarantineById(oldLogo.id, "owner", "Cleanup replaced crest");
    expect(qOld.ok).toBe(true);
    expect(await adapter.get("logo", "ncs-old")).toBeNull();
    const restored = await adapter.restoreById(oldLogo.id, "owner");
    expect(restored.ok).toBe(true);
    expect((await adapter.get("logo", "ncs-old"))?.sha256).toBe(oldLogo.sha256);

    client.close();
  });

  it("proves genuine multi-connection attach/quarantine and reconcile/attach invariants on file-backed SQLite", async () => {
    const dbFile = join(tmpdir(), `media-concurrency-${process.pid}-${Date.now()}.db`);
    const fileUrl = `file:${dbFile.replace(/\\/g, "/")}`;
    const connA = createClient({ url: fileUrl });
    const connB = createClient({ url: fileUrl });

    try {
      await connA.execute("PRAGMA journal_mode = WAL");
      await connA.execute("PRAGMA busy_timeout = 5000");
      await connB.execute("PRAGMA busy_timeout = 5000");

      // Spawn a genuine OS worker thread opening an independent SQLite connection to the
      // same WAL file so concurrent writes genuinely contend across threads with busy_timeout=5000
      // (avoiding single-thread event-loop stalls and libsql's local SQLITE_BUSY driver quirk).
      const runWorkerAttach = (params: {
        alertId: number;
        title: string;
        sourceUrl: string;
        coverUrl: string;
        mediaKind: string;
        mediaKey: string;
      }): Promise<{ committed: boolean; error?: string }> =>
        new Promise((resolve, reject) => {
          const workerCode = `
            const { workerData, parentPort } = require("node:worker_threads");
            import("@libsql/client").then(async ({ createClient }) => {
              const client = createClient({ url: workerData.fileUrl });
              try {
                await client.execute("PRAGMA busy_timeout = 5000");
                const tx = await client.transaction("write");
                try {
                  await tx.execute({
                    sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (?, ?, 'PENDING', ?, ?)",
                    args: [workerData.alertId, workerData.title, workerData.sourceUrl, workerData.coverUrl],
                  });
                  await tx.execute({
                    sql: "DELETE FROM media_usages WHERE entity_type = 'alert' AND entity_id = ? AND usage_role = 'job_cover'",
                    args: [workerData.alertId],
                  });
                  await tx.execute({
                    sql: "INSERT OR IGNORE INTO media_usages (media_kind, media_key, entity_type, entity_id, usage_role, created_at) VALUES (?, ?, 'alert', ?, 'job_cover', ?)",
                    args: [workerData.mediaKind, workerData.mediaKey, workerData.alertId, new Date().toISOString()],
                  });
                  await tx.commit();
                  parentPort.postMessage({ committed: true });
                } catch (err) {
                  await tx.rollback().catch(() => {});
                  parentPort.postMessage({ committed: false, error: err instanceof Error ? err.message : String(err) });
                }
              } finally {
                client.close();
              }
            }).catch((err) => {
              parentPort.postMessage({ committed: false, error: err instanceof Error ? err.message : String(err) });
            });
          `;
          const worker = new Worker(workerCode, {
            eval: true,
            workerData: { fileUrl, ...params },
          });
          worker.once("message", (msg) => resolve(msg));
          worker.once("error", reject);
        });

      await applySqlMigrations(connA);
      const adapterA = new TursoMediaStorageAdapter(connA);
      const adapterB = new TursoMediaStorageAdapter(connB);
      await adapterA.reconcileUsages();

      // Order 1: Quarantine wins on connA -> connB attempts atomic [INSERT alert + INSERT media_usages] -> MUST ROLL BACK!
      const asset1 = await adapterA.put({ kind: "job-cover", ownerKey: "mc-order1", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
      const q1 = await adapterA.quarantineById(asset1.id, "adminA", "Quarantine first");
      expect(q1.ok).toBe(true);

      const txAttach1 = await connB.transaction("write");
      let attachThrew = false;
      try {
        await txAttach1.execute({
          sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (101, 'Broken Attempt', 'PENDING', 'https://customs.gov.ng/101', ?)",
          args: [asset1.url],
        });
        for (const stmt of buildEntityUsageSyncStatements({
          entityType: "alert",
          entityId: 101,
          dedicatedRole: "job_cover",
          dedicatedUrl: asset1.url,
        })) {
          await txAttach1.execute(stmt);
        }
        await txAttach1.commit();
      } catch (err: unknown) {
        attachThrew = /MEDIA_ASSET_INACTIVE_OR_MISSING/i.test(err instanceof Error ? err.message : String(err));
        await txAttach1.rollback().catch(() => {});
      }
      expect(attachThrew).toBe(true);
      // Rolled-back alert MUST NOT exist
      expect((await connB.execute("SELECT id FROM alerts WHERE id = 101")).rows.length).toBe(0);

      // Order 2: Attach wins on connB -> connA attempts quarantine -> MUST REFUSE (409 IN_USE)!
      const asset2 = await adapterA.put({ kind: "job-cover", ownerKey: "mc-order2", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
      const txAttach2 = await connB.transaction("write");
      await txAttach2.execute({
        sql: "INSERT INTO alerts (id, title, status, source_url, cover_image_url) VALUES (102, 'Attached First', 'PENDING', 'https://customs.gov.ng/102', ?)",
        args: [asset2.url],
      });
      for (const stmt of buildEntityUsageSyncStatements({
        entityType: "alert",
        entityId: 102,
        dedicatedRole: "job_cover",
        dedicatedUrl: asset2.url,
      })) {
        await txAttach2.execute(stmt);
      }
      await txAttach2.commit();

      const q2 = await adapterA.quarantineById(asset2.id, "adminA", "Try after attach");
      expect(q2.ok).toBe(false);
      if (!q2.ok) expect(q2.code).toBe("IN_USE");
      expect(await adapterB.get("job-cover", "mc-order2")).not.toBeNull();

      // Order 3: True multi-thread concurrent race between connA quarantine and worker-thread atomic attach
      const asset3 = await adapterA.put({ kind: "job-cover", ownerKey: "mc-race", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
      const [q3Result, attach3Result] = await Promise.all([
        adapterA.quarantineById(asset3.id, "adminA", "Concurrent quarantine"),
        runWorkerAttach({
          alertId: 103,
          title: "Concurrent Race",
          sourceUrl: "https://customs.gov.ng/103",
          coverUrl: asset3.url,
          mediaKind: "job-cover",
          mediaKey: "mc-race",
        }),
      ]);

      // UNIVERSAL INVARIANT: Never a live alert pointing to a quarantined/missing asset!
      const alert103Exists = (await connA.execute("SELECT id FROM alerts WHERE id = 103")).rows.length > 0;
      const asset3Active = (await adapterA.get("job-cover", "mc-race")) !== null;
      expect(alert103Exists).toBe(asset3Active);
      // Exactly one of the two mutually exclusive operations must have won
      expect(q3Result.ok !== attach3Result.committed).toBe(true);
      if (q3Result.ok) {
        expect(attach3Result.error || "").toMatch(/MEDIA_ASSET_INACTIVE_OR_MISSING/i);
      } else {
        expect(q3Result.code).toBe("IN_USE");
      }

      // Order 4: Multi-thread concurrent reconcileUsages() on connA vs atomic attach in worker thread -> usage NEVER lost!
      const asset4 = await adapterA.put({ kind: "job-cover", ownerKey: "mc-reconcile-race", mimeType: "image/png", dataBase64: PNG_1X1_B64 });
      const [, attach4Result] = await Promise.all([
        adapterA.reconcileUsages(),
        runWorkerAttach({
          alertId: 104,
          title: "Reconcile Race",
          sourceUrl: "https://customs.gov.ng/104",
          coverUrl: asset4.url,
          mediaKind: "job-cover",
          mediaKey: "mc-reconcile-race",
        }),
      ]);
      expect(attach4Result.committed).toBe(true);

      const usagesAfterRace = await connA.execute({
        sql: "SELECT COUNT(*) AS c FROM media_usages WHERE media_kind = 'job-cover' AND media_key = 'mc-reconcile-race'",
        args: [],
      });
      expect(Number(usagesAfterRace.rows[0].c)).toBe(1);
      const q4 = await adapterA.quarantineById(asset4.id, "adminA", "Must refuse");
      expect(q4.ok).toBe(false);
      if (!q4.ok) expect(q4.code).toBe("IN_USE");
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

  it("rolls back alert, uploaded cover, and media_usages atomically when cover attachment fails inside a single transaction", async () => {
    const client = createClient({ url: ":memory:" });
    await applySqlMigrations(client);
    const adapter = new TursoMediaStorageAdapter(client);
    await adapter.reconcileUsages();

    // Inject a failure during cover_image_url attachment after INSERT alert + put(cover, tx)
    await client.execute(`CREATE TRIGGER test_fail_cover_attach
      BEFORE UPDATE OF cover_image_url ON alerts
      WHEN NEW.title = 'Atomic Cover Fail Test'
      BEGIN
        SELECT RAISE(ABORT, 'INJECTED_COVER_ATTACH_FAILURE');
      END`);

    const tx = await client.transaction("write");
    let threw = false;
    try {
      const ins = await tx.execute({
        sql: "INSERT INTO alerts (title, status, source_url, cover_image_url) VALUES ('Atomic Cover Fail Test', 'PENDING', 'https://customs.gov.ng/atomic-fail', NULL) RETURNING id",
        args: [],
      });
      const alertId = Number(ins.rows[0].id);
      const key = await adapter.allocateUniqueOwnerKey("job-cover", `00${alertId}-GA`, "abcdef0123456789", tx);
      const stored = await adapter.put(
        { kind: "job-cover", ownerKey: key, mimeType: "image/png", dataBase64: PNG_1X1_B64, uploadedBy: "admin" },
        tx,
      );
      await tx.execute({
        sql: "UPDATE alerts SET cover_image_url = ? WHERE id = ?",
        args: [stored.url, alertId],
      });
      for (const stmt of buildEntityUsageSyncStatements({
        entityType: "alert",
        entityId: alertId,
        dedicatedRole: "job_cover",
        dedicatedUrl: stored.url,
      })) {
        await tx.execute(stmt);
      }
      await tx.commit();
    } catch (err: unknown) {
      threw = /INJECTED_COVER_ATTACH_FAILURE/i.test(err instanceof Error ? err.message : String(err));
      await tx.rollback().catch(() => {});
    }

    expect(threw).toBe(true);
    // Zero committed partial alert, zero leaked media_assets row, zero leaked media_usages row
    expect((await client.execute("SELECT id FROM alerts WHERE title = 'Atomic Cover Fail Test'")).rows.length).toBe(0);
    expect((await client.execute("SELECT id FROM media_assets")).rows.length).toBe(0);
    expect((await client.execute("SELECT id FROM media_usages")).rows.length).toBe(0);

    // After removing the fault, the exact same atomic transaction commits cleanly
    await client.execute("DROP TRIGGER test_fail_cover_attach");
    const txRetry = await client.transaction("write");
    const ins2 = await txRetry.execute({
      sql: "INSERT INTO alerts (title, status, source_url, cover_image_url) VALUES ('Atomic Cover Fail Test', 'PENDING', 'https://customs.gov.ng/atomic-fail', NULL) RETURNING id",
      args: [],
    });
    const retryId = Number(ins2.rows[0].id);
    const retryKey = await adapter.allocateUniqueOwnerKey("job-cover", `00${retryId}-GA`, "abcdef0123456789", txRetry);
    const retryStored = await adapter.put(
      { kind: "job-cover", ownerKey: retryKey, mimeType: "image/png", dataBase64: PNG_1X1_B64, uploadedBy: "admin" },
      txRetry,
    );
    await txRetry.execute({
      sql: "UPDATE alerts SET cover_image_url = ? WHERE id = ?",
      args: [retryStored.url, retryId],
    });
    for (const stmt of buildEntityUsageSyncStatements({
      entityType: "alert",
      entityId: retryId,
      dedicatedRole: "job_cover",
      dedicatedUrl: retryStored.url,
    })) {
      await txRetry.execute(stmt);
    }
    await txRetry.commit();

    expect((await client.execute("SELECT id, cover_image_url FROM alerts WHERE title = 'Atomic Cover Fail Test'")).rows.length).toBe(1);
    expect((await client.execute("SELECT id FROM media_assets")).rows.length).toBe(1);
    expect((await client.execute("SELECT id FROM media_usages")).rows.length).toBe(1);
    client.close();
  });
});
