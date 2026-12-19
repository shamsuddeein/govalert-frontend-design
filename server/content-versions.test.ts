import { createClient } from "@libsql/client";
import { describe, expect, it } from "vitest";
import zlib from "node:zlib";
import { applySqlMigrations } from "./schema-migrations";
import { TursoMediaStorageAdapter } from "./media-storage";
import {
  ContentVersionError,
  buildAuditLogsCsv,
  computeObjectDiff,
  listContentVersions,
  recordContentVersion,
  restoreContentVersion,
  sanitizeCsvCell,
  sanitizeForAuditJson,
  snapshotAgencyRecord,
  snapshotAlertRecord,
  snapshotBlogRecord,
} from "./content-versions";

function makeValidPngBase64(width = 2, height = 2): string {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer) => {
    let c = 0xffffffff;
    for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const typeBuf = Buffer.from(type, "ascii");
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4), 255);
  for (let y = 0; y < height; y++) raw[y * (1 + width * 4)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]).toString("base64");
}

async function setupSeededVersioningDb() {
  const client = createClient({ url: ":memory:" });
  await applySqlMigrations(client);
  const mediaStorage = new TursoMediaStorageAdapter(client);
  await mediaStorage.ensureSchema();

  const pngB64 = makeValidPngBase64(2, 2);
  const logoAsset = await mediaStorage.put({
    kind: "logo",
    ownerKey: "ncs-custom",
    mimeType: "image/png",
    dataBase64: pngB64,
    uploadedBy: "owner",
  });
  const coverAsset = await mediaStorage.put({
    kind: "job-cover",
    ownerKey: "0001-ga",
    mimeType: "image/png",
    dataBase64: pngB64,
    uploadedBy: "owner",
  });
  const blogCoverAsset = await mediaStorage.put({
    kind: "blog-cover",
    ownerKey: "guide-slug",
    mimeType: "image/png",
    dataBase64: pngB64,
    uploadedBy: "owner",
  });

  await client.execute({
    sql: `INSERT INTO agencies (id, name, acronym, slug, official_domains, logo_url, category, is_active, vetted_score, description)
          VALUES (1, 'Nigeria Customs Service', 'NCS', 'ncs', ?, ?, 'Security and Law Enforcement', 1, 95, 'Official Nigerian Customs agency.')`,
    args: [JSON.stringify(["customs.gov.ng"]), logoAsset.url],
  });

  await client.execute({
    sql: `INSERT INTO alerts (
            id, event_type, title, positions, deadline, closing_date, original_published_date,
            location_state, location, intro, description, requirements, source_url,
            cover_image_url, trust_score, status, is_verified, verified_at, agency_id
          ) VALUES (
            1, 'RECRUITMENT_OPEN', 'NCS Officer Cadre Recruitment 2026', 'Superintendent Cadre',
            '28 December 2026', '2099-12-28', '2026-12-10', 'FCT', 'Abuja',
            'Official intake', '## Eligibility\n\n- Degree required', 'B.Sc / HND',
            'https://recruitment.customs.gov.ng/vacancies/2026', ?, 96, 'APPROVED', 1, '2026-12-10T10:00:00.000Z', 1
          )`,
    args: [coverAsset.url],
  });

  await client.execute({
    sql: `INSERT INTO blog_posts (id, title, slug, excerpt, content, body, category, author, read_time, is_published, cover_image_url)
          VALUES (1, 'How to Verify Federal Portal Links', 'verify-federal-links', 'Safety checklist', '## Check HTTPS', '## Check HTTPS', 'Scam Prevention', 'Editorial Desk', '4 min read', 1, ?)`,
    args: [blogCoverAsset.url],
  });

  await mediaStorage.reconcileUsages();

  return { client, mediaStorage, logoAsset, coverAsset, blogCoverAsset };
}

describe("Gate 6 — Content Versioning, Audit Diffs, Safe CSV Export & Correction D Restore", () => {
  it("redacts secrets in audit diffs, ignores volatile timestamps, and neutralizes CSV formula injection", () => {
    const sanitized = sanitizeForAuditJson({
      username: "editor",
      password: "SuperSecretPassword!",
      invite_token: "raw-secret-token",
      cover_data_url: `data:image/png;base64,${"A".repeat(250)}`,
      inline_preview: `data:image/png;base64,${"B".repeat(250)}`,
    }) as Record<string, unknown>;
    expect(sanitized.username).toBe("editor");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.invite_token).toBe("[REDACTED]");
    expect(sanitized.cover_data_url).toBe("[REDACTED]");
    expect(String(sanitized.inline_preview)).toContain("[REDACTED_DATA_URL:");

    const diffRes = computeObjectDiff(
      { title: "Old Title", status: "PENDING", updated_at: "2026-12-01" },
      { title: "New Title", status: "PENDING", updated_at: "2026-12-02" },
    );
    expect(diffRes.changedFields).toEqual(["title"]);
    expect(diffRes.diff).toEqual({ title: { before: "Old Title", after: "New Title" } });

    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell("+1+1")).toBe("'+1+1");
    expect(sanitizeCsvCell("-100")).toBe("'-100");
    expect(sanitizeCsvCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvCell("\t=evil()")).toBe("'\t=evil()");

    const csv = buildAuditLogsCsv([
      {
        id: 1,
        created_at: "2026-12-19T00:00:00.000Z",
        action: "TEST_ACTION",
        actor: "owner",
        ip_address: "127.0.0.1",
        entity_type: "alert",
        entity_id: "1",
        details: '=HYPERLINK("http://evil.example","click")',
        diff_json: JSON.stringify({ title: { before: "A", after: "B" } }),
        before_json: null,
        after_json: null,
      },
    ]);
    expect(csv).toContain("id,created_at,action,actor");
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://evil.example\"\",\"\"click\"\")\"");
  });

  it("enforces append-only immutability on audit_logs and content_versions at DB trigger level", async () => {
    const { client } = await setupSeededVersioningDb();

    await client.execute({
      sql: "INSERT INTO audit_logs (action, details, actor) VALUES ('TEST_EVENT', 'immutable row', 'owner')",
      args: [],
    });
    const aRow = (await client.execute("SELECT * FROM alerts WHERE id = 1")).rows[0] as Record<string, unknown>;
    await recordContentVersion(client, {
      entityType: "alert",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snapshotAlertRecord(aRow),
    });

    await expect(client.execute("UPDATE audit_logs SET action = 'TAMPERED' WHERE id = 1")).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/i);
    await expect(client.execute("DELETE FROM audit_logs WHERE id = 1")).rejects.toThrow(/AUDIT_LOG_IMMUTABLE/i);
    await expect(client.execute("UPDATE content_versions SET actor = 'tamper' WHERE entity_id = 1")).rejects.toThrow(/CONTENT_VERSION_HISTORY_IMMUTABLE/i);
    await expect(client.execute("DELETE FROM content_versions WHERE entity_id = 1")).rejects.toThrow(/CONTENT_VERSION_HISTORY_IMMUTABLE/i);

    client.close();
  });

  it("enforces Correction D on alerts: never auto-reinstates APPROVED/verified and re-runs domain, logo, date, cover, and duplicate gates", async () => {
    const { client, mediaStorage, coverAsset } = await setupSeededVersioningDb();

    // Record v1 (APPROVED + is_verified=1), then modify alert and record v2 (HELD + modified title)
    const rowV1 = (await client.execute("SELECT * FROM alerts WHERE id = 1")).rows[0] as Record<string, unknown>;
    const snapV1 = snapshotAlertRecord(rowV1);
    await recordContentVersion(client, {
      entityType: "alert",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snapV1,
    });

    await client.execute("UPDATE alerts SET title = 'Modified Draft Title', status = 'HELD', is_verified = 0 WHERE id = 1");
    const rowV2 = (await client.execute("SELECT * FROM alerts WHERE id = 1")).rows[0] as Record<string, unknown>;
    await recordContentVersion(client, {
      entityType: "alert",
      entityId: 1,
      action: "HELD",
      actor: "editor",
      beforeSnapshot: snapV1,
      afterSnapshot: snapshotAlertRecord(rowV2),
    });

    // Gate check 1: Valid restore from APPROVED v1 -> MUST restore as PENDING & is_verified=0 (never auto-APPROVED!)
    const restored = await restoreContentVersion(client, {
      entityType: "alert",
      entityId: 1,
      targetVersion: 1,
      actor: "editor",
      reason: "Revert erroneous title edit for fresh review",
      mediaStorage,
      requireCoverForPublish: true,
      verifiedTrustThreshold: 90,
    });
    expect(restored.restoredStatus).toBe("PENDING");
    expect(restored.requiresReview).toBe(true);
    expect(restored.version.version).toBe(3);
    expect(restored.version.action).toBe("RESTORED");

    const liveAfterRestore = (await client.execute("SELECT title, status, is_verified, verified_at FROM alerts WHERE id = 1")).rows[0];
    expect(liveAfterRestore.title).toBe("NCS Officer Cadre Recruitment 2026");
    expect(liveAfterRestore.status).toBe("PENDING");
    expect(Number(liveAfterRestore.is_verified)).toBe(0);
    expect(liveAfterRestore.verified_at).toBeNull();

    // Gate check 2: Revoking agency official domain blocks subsequent restore
    await client.execute("UPDATE agencies SET official_domains = '[]' WHERE id = 1");
    await expect(
      restoreContentVersion(client, {
        entityType: "alert",
        entityId: 1,
        targetVersion: 1,
        actor: "editor",
        mediaStorage,
        requireCoverForPublish: true,
        verifiedTrustThreshold: 90,
      }),
    ).rejects.toMatchObject({ code: "RESTORE_GATE_FAILED", status: 400 });

    // Restore agency domain, unlink cover from live alert & quarantine cover -> must block restore
    await client.execute({ sql: "UPDATE agencies SET official_domains = ? WHERE id = 1", args: [JSON.stringify(["customs.gov.ng"])] });
    await client.execute("UPDATE alerts SET cover_image_url = NULL WHERE id = 1");
    await client.execute("DELETE FROM media_usages WHERE entity_type = 'alert' AND entity_id = 1");
    const qRes = await mediaStorage.quarantineByExactKey("job-cover", coverAsset.ownerKey, "owner", "test quarantine");
    expect(qRes.ok).toBe(true);
    await expect(
      restoreContentVersion(client, {
        entityType: "alert",
        entityId: 1,
        targetVersion: 1,
        actor: "editor",
        mediaStorage,
        requireCoverForPublish: true,
        verifiedTrustThreshold: 90,
      }),
    ).rejects.toBeInstanceOf(ContentVersionError);

    // Restore asset via restoreById, create an expired historical version v4 -> must block restore
    await mediaStorage.restoreById(coverAsset.id, "owner");
    const expiredSnap = { ...snapV1, closing_date: "2020-01-01" };
    await recordContentVersion(client, {
      entityType: "alert",
      entityId: 1,
      action: "UPDATED",
      actor: "editor",
      beforeSnapshot: snapV1,
      afterSnapshot: expiredSnap,
    });
    await expect(
      restoreContentVersion(client, {
        entityType: "alert",
        entityId: 1,
        targetVersion: 4,
        actor: "editor",
        mediaStorage,
        requireCoverForPublish: true,
        verifiedTrustThreshold: 90,
      }),
    ).rejects.toMatchObject({ code: "RESTORE_GATE_FAILED" });

    // Replacing agency logo with initials-only unknown acronym fails genuine logo gate
    await client.execute("UPDATE agencies SET acronym = 'UNKNOWN_AGENCY', logo_url = '' WHERE id = 1");
    await expect(
      restoreContentVersion(client, {
        entityType: "alert",
        entityId: 1,
        targetVersion: 1,
        actor: "editor",
        mediaStorage,
        requireCoverForPublish: true,
        verifiedTrustThreshold: 90,
      }),
    ).rejects.toMatchObject({ code: "RESTORE_GATE_FAILED" });

    const history = await listContentVersions(client, "alert", 1);
    expect(history.length).toBe(4);
    expect(history[0].version).toBe(4);
    client.close();
  });

  it("enforces Correction D on blog posts (draft-only restore) and agencies (never overwrites official_domains)", async () => {
    const { client, mediaStorage } = await setupSeededVersioningDb();

    // Blog v1 is is_published=1; v2 edits title
    const b1 = (await client.execute("SELECT * FROM blog_posts WHERE id = 1")).rows[0] as Record<string, unknown>;
    const snapB1 = snapshotBlogRecord(b1);
    await recordContentVersion(client, {
      entityType: "blog_post",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snapB1,
    });
    await client.execute("UPDATE blog_posts SET title = 'Edited Post', is_published = 1 WHERE id = 1");
    const b2 = (await client.execute("SELECT * FROM blog_posts WHERE id = 1")).rows[0] as Record<string, unknown>;
    await recordContentVersion(client, {
      entityType: "blog_post",
      entityId: 1,
      action: "UPDATED",
      actor: "editor",
      beforeSnapshot: snapB1,
      afterSnapshot: snapshotBlogRecord(b2),
    });

    const blogRestore = await restoreContentVersion(client, {
      entityType: "blog_post",
      entityId: 1,
      targetVersion: 1,
      actor: "editor",
      mediaStorage,
      requireCoverForPublish: true,
      verifiedTrustThreshold: 90,
    });
    expect(blogRestore.restoredStatus).toBe("DRAFT");
    const liveBlog = (await client.execute("SELECT title, is_published FROM blog_posts WHERE id = 1")).rows[0];
    expect(liveBlog.title).toBe("How to Verify Federal Portal Links");
    expect(Number(liveBlog.is_published)).toBe(0);

    // Agency v1 had ["customs.gov.ng"], then domain was revoked to [] -> restoring v1 MUST NOT reinstate old domains!
    const a1 = (await client.execute("SELECT * FROM agencies WHERE id = 1")).rows[0] as Record<string, unknown>;
    const snapA1 = snapshotAgencyRecord(a1);
    await recordContentVersion(client, {
      entityType: "agency",
      entityId: 1,
      action: "CREATED",
      actor: "owner",
      afterSnapshot: snapA1,
    });
    await client.execute("UPDATE agencies SET description = 'Edited desc', official_domains = '[]' WHERE id = 1");

    const agencyRestore = await restoreContentVersion(client, {
      entityType: "agency",
      entityId: 1,
      targetVersion: 1,
      actor: "admin",
      mediaStorage,
      requireCoverForPublish: false,
      verifiedTrustThreshold: 90,
    });
    expect(agencyRestore.warnings.some((w) => /official domains/i.test(w))).toBe(true);
    const liveAgency = (await client.execute("SELECT description, official_domains FROM agencies WHERE id = 1")).rows[0];
    expect(liveAgency.description).toBe("Official Nigerian Customs agency.");
    expect(liveAgency.official_domains).toBe("[]");

    client.close();
  });
});
